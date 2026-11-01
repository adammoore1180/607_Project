// Tables owned by the email-notification service. They are created with IF NOT EXISTS
// on startup and do not touch any existing table (hazard_events is left alone).

export const notificationSchemaSql = `
-- Users who can receive alerts. Until the app has real accounts, subscribers are added
-- through this service's /subscribers endpoint.
CREATE TABLE IF NOT EXISTS notification_subscribers (
    id BIGSERIAL PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    name TEXT,
    email_notifications_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    -- Locations this user follows. Empty means every location.
    locations TEXT[] NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- One row per alert per recipient. The UNIQUE constraint is what prevents duplicates.
CREATE TABLE IF NOT EXISTS email_notifications (
    id BIGSERIAL PRIMARY KEY,
    dedupe_key TEXT NOT NULL,
    hazard_event_id TEXT NOT NULL,
    source_event_id TEXT,
    subscriber_id BIGINT REFERENCES notification_subscribers(id) ON DELETE SET NULL,
    recipient_email TEXT NOT NULL,
    hazard_type TEXT NOT NULL,
    location TEXT NOT NULL,
    severity TEXT NOT NULL,
    subject TEXT,
    status TEXT NOT NULL CHECK (status IN ('sending', 'sent', 'failed', 'skipped')),
    attempts INTEGER NOT NULL DEFAULT 0,
    retryable BOOLEAN NOT NULL DEFAULT FALSE,
    provider TEXT,
    provider_message_id TEXT,
    last_error TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    sent_at TIMESTAMPTZ,
    CONSTRAINT email_notifications_once_per_recipient UNIQUE (dedupe_key, recipient_email)
);

CREATE INDEX IF NOT EXISTS email_notifications_recent_idx
    ON email_notifications (recipient_email, hazard_type, created_at DESC);

-- Every delivery attempt and its outcome, including retries.
CREATE TABLE IF NOT EXISTS email_delivery_attempts (
    id BIGSERIAL PRIMARY KEY,
    notification_id BIGINT NOT NULL REFERENCES email_notifications(id) ON DELETE CASCADE,
    attempt_number INTEGER NOT NULL,
    outcome TEXT NOT NULL CHECK (outcome IN ('success', 'retry', 'failure')),
    provider TEXT,
    status_code INTEGER,
    error TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS email_delivery_attempts_notification_idx
    ON email_delivery_attempts (notification_id);
`;
