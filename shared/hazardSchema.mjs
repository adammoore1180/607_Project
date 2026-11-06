// Shared PostgreSQL schema used by the API and the hazard-storage consumer.
// This records DETECTED hazards for the demo. It is not an official warning service.
export const createHazardTableSql = `
CREATE TABLE IF NOT EXISTS hazard_events (
    event_id TEXT PRIMARY KEY,
    source_event_id TEXT NOT NULL,
    hazard_type TEXT NOT NULL,
    location TEXT NOT NULL,
    temperature_c DOUBLE PRECISION,
    wind_speed_kmh DOUBLE PRECISION,
    observed_at TIMESTAMPTZ NOT NULL,
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    payload JSONB NOT NULL
);

ALTER TABLE hazard_events
ADD COLUMN IF NOT EXISTS
    status TEXT NOT NULL DEFAULT 'active';

ALTER TABLE hazard_events
ADD COLUMN IF NOT EXISTS severity TEXT;

ALTER TABLE hazard_events
ADD COLUMN IF NOT EXISTS reason TEXT;

CREATE INDEX IF NOT EXISTS hazard_events_history_idx
ON hazard_events (recorded_at DESC);
`;

export const createHazardStateSql = `
CREATE TABLE IF NOT EXISTS hazard_states (
    location_key TEXT NOT NULL,
    location TEXT NOT NULL,
    source TEXT NOT NULL,
    hazard_type TEXT NOT NULL,

    status TEXT NOT NULL
        CHECK (status IN ('active', 'clear')),

    severity TEXT,
    reason TEXT,

    observed_at TIMESTAMPTZ NOT NULL,
    last_changed_at TIMESTAMPTZ
        NOT NULL DEFAULT NOW(),

    last_event_id TEXT,
    last_weather JSONB NOT NULL,

    PRIMARY KEY (
        location_key,
        source,
        hazard_type
    )
);

CREATE TABLE IF NOT EXISTS weather_cursors (
    location_key TEXT NOT NULL,
    source TEXT NOT NULL,
    observed_at TIMESTAMPTZ NOT NULL,
    risk_signature TEXT,

    PRIMARY KEY (location_key, source)
);

ALTER TABLE weather_cursors
ADD COLUMN IF NOT EXISTS risk_signature TEXT;

CREATE TABLE IF NOT EXISTS hazard_outbox (
    event_id TEXT PRIMARY KEY,
    payload JSONB NOT NULL,
    created_at TIMESTAMPTZ
        NOT NULL DEFAULT NOW(),
    published_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS
    hazard_outbox_unpublished_idx
ON hazard_outbox (created_at)
WHERE published_at IS NULL;
`;