import { buildAlert, severityRank, validateHazardEvent } from "./alerts.mjs";
import { renderAlertEmail } from "./templates/index.mjs";
import { maskEmail, silentLogger } from "./logger.mjs";

// Decides who gets an email for a detected hazard, makes sure nobody gets the same
// alert twice, sends through EmailService and records the outcome.
export class NotificationService {
    constructor({ repository, emailService, logger = silentLogger, settings = {} }) {
        this.repository = repository;
        this.emailService = emailService;
        this.logger = logger;
        this.settings = {
            timezone: "America/Edmonton",
            dashboardUrl: undefined,
            minSeverity: "Moderate",
            dedupWindowMinutes: 0,
            ...settings
        };
    }

    /**
     * Handles one HazardDetected event. Never throws for a bad event or a failed email
     * (those are logged and stored). It does throw if the database is unreachable, so the
     * Kafka consumer retries the message later instead of losing the alert.
     */
    async handleHazardEvent(event) {
        const problem = validateHazardEvent(event);
        if (problem) {
            this.logger.warn("hazard.event.ignored", { reason: problem, eventId: event?.eventId });
            return { status: "ignored", reason: problem, results: [] };
        }

        const alert = buildAlert(event, { timezone: this.settings.timezone });
        if (severityRank(alert.severity) < severityRank(this.settings.minSeverity)) {
            this.logger.info("hazard.below_min_severity", { eventId: alert.eventId, severity: alert.severity, minSeverity: this.settings.minSeverity });
            return { status: "below_min_severity", alert, results: [] };
        }

        const recipients = await this.repository.findRecipients(alert.location);
        this.logger.info("hazard.received", {
            eventId: alert.eventId, hazardType: alert.hazardType, location: alert.location,
            severity: alert.severity, recipients: recipients.length
        });

        const results = [];
        for (const recipient of recipients) {
            results.push(await this.notifyRecipient(alert, recipient));
        }

        const summary = results.reduce((acc, r) => ({ ...acc, [r.status]: (acc[r.status] ?? 0) + 1 }), {});
        this.logger.info("hazard.notifications.completed", { eventId: alert.eventId, dedupeKey: alert.dedupeKey, ...summary });
        return { status: "processed", alert, results, summary };
    }

    async notifyRecipient(alert, recipient) {
        const to = maskEmail(recipient.email);
        const email = renderAlertEmail(alert, { recipientName: recipient.name, dashboardUrl: this.settings.dashboardUrl });

        if (this.settings.dedupWindowMinutes > 0 && await this.repository.hasRecentNotification({
            recipientEmail: recipient.email, location: alert.location, hazardType: alert.hazardType,
            windowMinutes: this.settings.dedupWindowMinutes
        })) {
            await this.repository.recordSkipped({ alert, recipient, subject: email.subject, reason: `Same alert sent within ${this.settings.dedupWindowMinutes} minutes` });
            this.logger.info("notification.skipped_recent", { dedupeKey: alert.dedupeKey, to });
            return { status: "skipped", recipient: recipient.email };
        }

        const claim = await this.repository.claimNotification({ alert, recipient, subject: email.subject });
        if (!claim.claimed) {
            this.logger.info("notification.duplicate_skipped", { dedupeKey: alert.dedupeKey, to, existingStatus: claim.existingStatus });
            return { status: "duplicate", recipient: recipient.email, existingStatus: claim.existingStatus };
        }

        try {
            const sent = await this.emailService.send(
                { to: recipient.email, subject: email.subject, html: email.html, text: email.text, idempotencyKey: `${alert.dedupeKey}:${recipient.email}` },
                { onAttempt: info => this.recordAttemptSafely(claim.id, info) }
            );
            await this.repository.markSent({ id: claim.id, attempts: sent.attempts, provider: sent.provider, providerMessageId: sent.providerMessageId });
            this.logger.info("notification.sent", { notificationId: claim.id, dedupeKey: alert.dedupeKey, to, attempts: sent.attempts, provider: sent.provider });
            return { status: "sent", recipient: recipient.email, notificationId: claim.id, attempts: sent.attempts };
        } catch (error) {
            await this.repository.markFailed({
                id: claim.id, attempts: error.attempts ?? 0, provider: error.provider ?? this.emailService.provider?.name,
                error: error.message, retryable: Boolean(error.transient)
            });
            this.logger.error("notification.failed", { notificationId: claim.id, dedupeKey: alert.dedupeKey, to, attempts: error.attempts ?? 0, transient: Boolean(error.transient), error: error.message });
            return { status: "failed", recipient: recipient.email, notificationId: claim.id, error: error.message };
        }
    }

    // A logging problem must not interrupt or repeat a send, so failures here are only warned about.
    async recordAttemptSafely(notificationId, info) {
        try {
            await this.repository.recordAttempt({
                notificationId, attempt: info.attempt, outcome: info.outcome, provider: info.provider,
                statusCode: info.error?.statusCode, error: info.error?.message
            });
        } catch (error) {
            this.logger.warn("notification.attempt_log_failed", { notificationId, error: error.message });
        }
    }
}
