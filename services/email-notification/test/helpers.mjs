// In-memory stand-ins so the notification logic can be tested without Postgres or Kafka.

export function hazardEvent(overrides = {}, dataOverrides = {}) {
    return {
        eventType: "HazardDetected",
        eventId: "hazard-1",
        sourceEventId: "weather-1",
        data: { hazardType: "Extreme heat", location: "Calgary", temperatureC: 38, observedAt: "2026-10-30T18:00:00Z", ...dataOverrides },
        ...overrides
    };
}

export class FakeRepository {
    constructor(subscribers = []) {
        this.subscribers = subscribers;
        this.notifications = new Map(); // key -> row
        this.attempts = [];
        this.nextId = 1;
    }
    async findRecipients(location) {
        return this.subscribers.filter(s => s.email_notifications_enabled !== false &&
            (!s.locations?.length || s.locations.some(l => l.toLowerCase() === location.toLowerCase())));
    }
    key(alert, recipient) { return `${alert.dedupeKey}|${recipient.email.toLowerCase()}`; }
    async claimNotification({ alert, recipient, subject }) {
        const key = this.key(alert, recipient);
        const existing = this.notifications.get(key);
        if (existing && !(existing.status === "failed" && existing.retryable)) {
            return { claimed: false, id: existing.id, existingStatus: existing.status };
        }
        const row = existing ?? { id: this.nextId++, attempts: 0 };
        Object.assign(row, { status: "sending", alert, recipient, subject, createdAt: new Date() });
        this.notifications.set(key, row);
        return { claimed: true, id: row.id };
    }
    rowById(id) { return [...this.notifications.values()].find(r => r.id === id); }
    async hasRecentNotification({ recipientEmail, location, hazardType }) {
        return [...this.notifications.values()].some(r => r.status === "sent" && r.recipient.email === recipientEmail &&
            r.alert.location === location && r.alert.hazardType === hazardType);
    }
    async recordSkipped({ alert, recipient, reason }) {
        this.notifications.set(this.key(alert, recipient), { id: this.nextId++, status: "skipped", alert, recipient, reason });
    }
    async recordAttempt(a) { this.attempts.push(a); }
    async markSent({ id, attempts, provider, providerMessageId }) {
        Object.assign(this.rowById(id), { status: "sent", attempts: this.rowById(id).attempts + attempts, provider, providerMessageId });
    }
    async markFailed({ id, attempts, error, retryable }) {
        Object.assign(this.rowById(id), { status: "failed", attempts: this.rowById(id).attempts + attempts, error, retryable });
    }
}

/** Provider that fails with the given errors in order, then succeeds. */
export function scriptedProvider(failures = []) {
    const sent = [];
    let call = 0;
    return {
        name: "fake",
        sent,
        get calls() { return call; },
        async send(message) {
            const failure = failures[call++];
            if (failure) throw failure;
            sent.push(message);
            return { providerMessageId: `msg-${call}` };
        }
    };
}

export const noSleep = async () => {};
