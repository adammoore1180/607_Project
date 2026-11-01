import { notificationSchemaSql } from "./schema.mjs";

// A 'sending' row older than this is treated as abandoned (for example the service
// crashed mid-send) and may be claimed again.
const STALE_SENDING_MINUTES = 10;

const normalizeEmail = email => String(email).trim().toLowerCase();
const normalizeLocations = locations => [...new Set((locations ?? []).map(l => String(l).trim()).filter(Boolean))];

export class NotificationRepository {
    constructor(pool) {
        this.pool = pool;
    }

    async init() {
        const client = await this.pool.connect();
        try {
            await client.query("BEGIN");
            // Serialises schema creation if two copies of the service start together.
            await client.query("SELECT pg_advisory_xact_lock(hashtext('weather-sentry-email-notification-schema'))");
            await client.query(notificationSchemaSql);
            await client.query("COMMIT");
        } catch (error) {
            await client.query("ROLLBACK").catch(() => {});
            throw error;
        } finally {
            client.release();
        }
    }

    // ---- Recipients -------------------------------------------------------------

    /** Subscribers with email alerts on who follow this location (or follow all locations). */
    async findRecipients(location) {
        const { rows } = await this.pool.query(`
            SELECT id, email, name, locations
            FROM notification_subscribers
            WHERE email_notifications_enabled
              AND (cardinality(locations) = 0
                   OR EXISTS (SELECT 1 FROM unnest(locations) AS l WHERE lower(l) = lower($1)))
            ORDER BY id`, [location]);
        return rows;
    }

    // ---- De-duplication ---------------------------------------------------------

    /**
     * Atomically reserves (alert, recipient). Returns { claimed: true, id } when this
     * process should send the email, or { claimed: false, existingStatus } when another
     * delivery already exists. A failed delivery whose last error was temporary, or an
     * abandoned 'sending' row, can be claimed again.
     */
    async claimNotification({ alert, recipient, subject }) {
        const { rows } = await this.pool.query(`
            INSERT INTO email_notifications
                (dedupe_key, hazard_event_id, source_event_id, subscriber_id, recipient_email,
                 hazard_type, location, severity, subject, status)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'sending')
            ON CONFLICT (dedupe_key, recipient_email) DO UPDATE
                SET status = 'sending', hazard_event_id = EXCLUDED.hazard_event_id,
                    last_error = NULL, updated_at = NOW()
                WHERE (email_notifications.status = 'failed' AND email_notifications.retryable)
                   OR (email_notifications.status = 'sending'
                       AND email_notifications.updated_at < NOW() - make_interval(mins => ${STALE_SENDING_MINUTES}))
            RETURNING id, attempts`,
            [alert.dedupeKey, alert.eventId, alert.sourceEventId, recipient.id ?? null, normalizeEmail(recipient.email),
             alert.hazardType, alert.location, alert.severity, subject]);
        if (rows.length) return { claimed: true, id: rows[0].id, previousAttempts: rows[0].attempts };
        const existing = await this.pool.query(
            "SELECT id, status FROM email_notifications WHERE dedupe_key = $1 AND recipient_email = $2",
            [alert.dedupeKey, normalizeEmail(recipient.email)]);
        return { claimed: false, id: existing.rows[0]?.id, existingStatus: existing.rows[0]?.status };
    }

    /** True if this recipient already got the same hazard type for the same location recently. */
    async hasRecentNotification({ recipientEmail, location, hazardType, windowMinutes }) {
        const { rows } = await this.pool.query(`
            SELECT 1 FROM email_notifications
            WHERE recipient_email = $1 AND hazard_type = $2 AND lower(location) = lower($3)
              AND status = 'sent' AND created_at > NOW() - make_interval(mins => $4)
            LIMIT 1`, [normalizeEmail(recipientEmail), hazardType, location, windowMinutes]);
        return rows.length > 0;
    }

    async recordSkipped({ alert, recipient, subject, reason }) {
        await this.pool.query(`
            INSERT INTO email_notifications
                (dedupe_key, hazard_event_id, source_event_id, subscriber_id, recipient_email,
                 hazard_type, location, severity, subject, status, last_error)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'skipped', $10)
            ON CONFLICT (dedupe_key, recipient_email) DO NOTHING`,
            [alert.dedupeKey, alert.eventId, alert.sourceEventId, recipient.id ?? null, normalizeEmail(recipient.email),
             alert.hazardType, alert.location, alert.severity, subject, reason]);
    }

    // ---- Delivery log -----------------------------------------------------------

    async recordAttempt({ notificationId, attempt, outcome, provider, statusCode, error }) {
        await this.pool.query(`
            INSERT INTO email_delivery_attempts (notification_id, attempt_number, outcome, provider, status_code, error)
            VALUES ($1, $2, $3, $4, $5, $6)`,
            [notificationId, attempt, outcome, provider ?? null, statusCode ?? null, error ? String(error).slice(0, 1000) : null]);
    }

    async markSent({ id, attempts, provider, providerMessageId }) {
        await this.pool.query(`
            UPDATE email_notifications
            SET status = 'sent', attempts = attempts + $2, provider = $3, provider_message_id = $4,
                retryable = FALSE, last_error = NULL, sent_at = NOW(), updated_at = NOW()
            WHERE id = $1`, [id, attempts, provider, providerMessageId ?? null]);
    }

    async markFailed({ id, attempts, provider, error, retryable }) {
        await this.pool.query(`
            UPDATE email_notifications
            SET status = 'failed', attempts = attempts + $2, provider = $3, last_error = $4,
                retryable = $5, updated_at = NOW()
            WHERE id = $1`, [id, attempts, provider ?? null, String(error ?? "Unknown error").slice(0, 1000), Boolean(retryable)]);
    }

    async listNotifications({ limit = 50, status } = {}) {
        const params = [Math.min(Math.max(Number(limit) || 50, 1), 500)];
        let where = "";
        if (status) { params.push(status); where = "WHERE n.status = $2"; }
        const { rows } = await this.pool.query(`
            SELECT n.id, n.dedupe_key AS "dedupeKey", n.hazard_event_id AS "hazardEventId",
                   n.recipient_email AS "recipientEmail", n.hazard_type AS "hazardType", n.location,
                   n.severity, n.subject, n.status, n.attempts, n.provider,
                   n.provider_message_id AS "providerMessageId", n.last_error AS "lastError",
                   n.created_at AS "createdAt", n.sent_at AS "sentAt",
                   COALESCE(json_agg(json_build_object(
                       'attempt', a.attempt_number, 'outcome', a.outcome, 'statusCode', a.status_code,
                       'error', a.error, 'at', a.created_at) ORDER BY a.id) FILTER (WHERE a.id IS NOT NULL), '[]') AS "deliveryAttempts"
            FROM email_notifications n
            LEFT JOIN email_delivery_attempts a ON a.notification_id = n.id
            ${where}
            GROUP BY n.id
            ORDER BY n.created_at DESC, n.id DESC
            LIMIT $1`, params);
        return rows;
    }

    // ---- Subscriber management --------------------------------------------------

    async listSubscribers() {
        const { rows } = await this.pool.query(`
            SELECT id, email, name, email_notifications_enabled AS "emailNotificationsEnabled",
                   locations, created_at AS "createdAt", updated_at AS "updatedAt"
            FROM notification_subscribers ORDER BY id`);
        return rows;
    }

    /** Creates a subscriber, or updates the existing one with the same email. */
    async upsertSubscriber({ email, name, emailNotificationsEnabled = true, locations = [] }) {
        const { rows } = await this.pool.query(`
            INSERT INTO notification_subscribers (email, name, email_notifications_enabled, locations)
            VALUES ($1, $2, $3, $4)
            ON CONFLICT (email) DO UPDATE
                SET name = COALESCE(EXCLUDED.name, notification_subscribers.name),
                    email_notifications_enabled = EXCLUDED.email_notifications_enabled,
                    locations = EXCLUDED.locations, updated_at = NOW()
            RETURNING id, email, name, email_notifications_enabled AS "emailNotificationsEnabled",
                      locations, created_at AS "createdAt", updated_at AS "updatedAt"`,
            [normalizeEmail(email), name ?? null, Boolean(emailNotificationsEnabled), normalizeLocations(locations)]);
        return rows[0];
    }

    async updateSubscriber(id, { name, emailNotificationsEnabled, locations }) {
        const { rows } = await this.pool.query(`
            UPDATE notification_subscribers
            SET name = COALESCE($2, name),
                email_notifications_enabled = COALESCE($3, email_notifications_enabled),
                locations = COALESCE($4, locations),
                updated_at = NOW()
            WHERE id = $1
            RETURNING id, email, name, email_notifications_enabled AS "emailNotificationsEnabled",
                      locations, created_at AS "createdAt", updated_at AS "updatedAt"`,
            [id, name ?? null, typeof emailNotificationsEnabled === "boolean" ? emailNotificationsEnabled : null,
             Array.isArray(locations) ? normalizeLocations(locations) : null]);
        return rows[0] ?? null;
    }

    async deleteSubscriber(id) {
        const { rowCount } = await this.pool.query("DELETE FROM notification_subscribers WHERE id = $1", [id]);
        return rowCount > 0;
    }

    async ping() {
        await this.pool.query("SELECT 1");
    }
}
