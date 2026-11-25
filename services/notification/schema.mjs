// Tables owned by the notification service. No other table is touched.
export const notificationSchemaSql = `
CREATE TABLE IF NOT EXISTS notification_subscribers (
    id BIGSERIAL PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    name TEXT,
    email_notifications_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    -- Locations this subscriber follows. Empty means every location.
    locations TEXT[] NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- One row per hazard event per recipient email, so a replayed event is not emailed twice.
-- Keyed by email because recipients come from notification_subscribers and users.
CREATE TABLE IF NOT EXISTS notification_log (
    event_id TEXT NOT NULL,
    recipient_email TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('sent', 'failed')),
    error TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (event_id, recipient_email)
);
`;

export async function initializeSchema(db) {
  await db.query(notificationSchemaSql);
}
