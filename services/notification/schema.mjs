// Table owned by the notification service. Recipients come from the API's users table.
export const notificationSchemaSql = `
-- One row per hazard event per recipient email, so a replayed event is not emailed twice.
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
