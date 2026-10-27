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
);`;
