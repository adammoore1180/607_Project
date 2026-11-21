import pg from 'pg';

import {
    createHazardTableSql,
    createHazardStateSql
} from '../../../shared/hazardSchema.mjs';

import { createUserTableSql } from '../../../shared/userSchema.mjs';
import { createNotificationTablesSql } from '../../../shared/notificationSchema.mjs';


export const db = new pg.Pool({
    host: process.env.POSTGRES_HOST || '127.0.0.1',
    port: Number(process.env.POSTGRES_PORT || 5432),
    user: process.env.POSTGRES_USER,
    password: process.env.POSTGRES_PASSWORD,
    database: process.env.POSTGRES_DB
});

export async function initializeDatabase() {
    await db.query(createHazardTableSql);
    await db.query(createHazardStateSql);
    await db.query(createUserTableSql);
    await db.query(createNotificationTablesSql);

    console.log('PostgreSQL hazard tables ready');
}

export async function getActiveHazards(limit = 50) {
    const result = await db.query(`
    SELECT
      location_key || '|' ||
      source || '|' ||
      hazard_type AS id,

      hazard_type AS "hazardType",
      location,
      source,
      severity,
      reason,
      status,

      observed_at AS "observedAt",
      last_changed_at AS "lastChangedAt",

      observed_at < NOW() - INTERVAL '3 hours'
        AS "isStale",

      (last_weather ->> 'temperatureC')
        ::double precision AS "temperatureC",

      (last_weather ->> 'windSpeedKmh')
        ::double precision AS "windSpeedKmh"

    FROM hazard_states
    WHERE status = 'active'

    ORDER BY last_changed_at DESC
    LIMIT $1
  `, [limit]);

    return result.rows;
}

export async function getHazards(limit = 100) {
    const result = await db.query(`
    SELECT
      event_id AS id,
      source_event_id AS "sourceEventId",
      hazard_type AS "hazardType",

      location,

      temperature_c AS "temperatureC",
      wind_speed_kmh AS "windSpeedKmh",

      status,
      severity,
      reason,

      observed_at AS "observedAt",
      recorded_at AS "recordedAt",

      COALESCE(
        payload #>> '{data,source}',
        'simulated'
      ) AS "source"

    FROM hazard_events

    ORDER BY recorded_at DESC, event_id DESC
    LIMIT $1
  `, [limit]);

    return result.rows;
}