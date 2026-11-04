import pg from "pg";
import { createHazardTableSql } from "../../../shared/hazardSchema.mjs";

export const db = new pg.Pool({
    host: process.env.POSTGRES_HOST || "127.0.0.1",
    port: Number(process.env.POSTGRES_PORT || 5432),
    user: process.env.POSTGRES_USER,
    password: process.env.POSTGRES_PASSWORD,
    database: process.env.POSTGRES_DB
});

export async function initializeDatabase() {
    await db.query(createHazardTableSql);
    console.log("PostgreSQL is connected; hazard_events table is ready.");
}

export async function getHazards(limit = 30) {
    const result = await db.query(`
        SELECT event_id AS id,
               source_event_id AS "sourceEventId",
               hazard_type AS "hazardType",
               location,
               temperature_c AS "temperatureC",
               wind_speed_kmh AS "windSpeedKmh",
               observed_at AS "observedAt",
               recorded_at AS "recordedAt",
CASE
  WHEN payload #>> '{data,source}' = 'live'
  THEN 'live'
  ELSE 'simulated'
END AS "source"
        FROM hazard_events
        ORDER BY recorded_at DESC, event_id DESC
        LIMIT $1
    `, [limit]);
    return result.rows;
}
