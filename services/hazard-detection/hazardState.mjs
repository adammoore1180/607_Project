import { createHash } from 'node:crypto';

import { assessHazards }
  from './detectHazards.mjs';

import { processWeatherEvent }
  from './processWeatherEvent.mjs';

export async function recordWeatherState(pool, event) {
  const weather = event?.data;

  const assessments = assessHazards(weather);

  // Hash the hazard statuses and severity levels.
  const riskSignature = createHash('sha256')
    .update(JSON.stringify(
      Object.entries(assessments).map(
        ([name, value]) => [
          name,
          value.status,
          value.severity
        ]
      )
    ))
    .digest('hex');

  const locationKey =
    weather.location.trim().toLowerCase();

  const source =
    weather.source === 'live'
      ? 'live'
      : 'simulated';

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Serialize state changes for each location/source.
    await client.query(
      'SELECT pg_advisory_xact_lock(hashtext($1))',
      [`${source}|${locationKey}`]
    );

    // Find the last processed weather observation.
    const cursor = await client.query(`
      SELECT observed_at, risk_signature
      FROM weather_cursors
      WHERE location_key = $1
        AND source = $2
      FOR UPDATE
    `, [locationKey, source]);

    const last = cursor.rows[0];

    // Ignore older observations and identical
    // risk states at the same observation time.
    if (
      last &&
      (
        Date.parse(weather.observedAt) <
        new Date(last.observed_at).getTime() ||
        (
          Date.parse(weather.observedAt) ===
          new Date(last.observed_at).getTime() &&
          last.risk_signature === riskSignature
        )
      )
    ) {
      await client.query('COMMIT');

      return {
        skipped: true,
        published: 0
      };
    }

    // Retrieve previous hazard states.
    const oldStates = await client.query(`
      SELECT hazard_type, status, severity
      FROM hazard_states
      WHERE location_key = $1
        AND source = $2
      FOR UPDATE
    `, [locationKey, source]);

    const previous = Object.fromEntries(
      oldStates.rows.map(row => [
        row.hazard_type,
        {
          status: row.status,
          severity: row.severity
        }
      ])
    );

    // Only changed states become transitions.
    const transitions = processWeatherEvent(
      event,
      previous
    );

    const transitionsByType = new Map(
      transitions.map(t => [
        t.data.hazardType,
        t
      ])
    );

    // Persist the latest known state of each hazard.
    for (const [type, outcome]
      of Object.entries(assessments)) {

      if (outcome.status === 'unknown') continue;

      if (
        outcome.status === 'clear' &&
        !previous[type]
      ) {
        continue;
      }

      const transition =
        transitionsByType.get(type);

      await client.query(`
        INSERT INTO hazard_states (
          location_key,
          location,
          source,
          hazard_type,
          status,
          severity,
          reason,
          observed_at,
          last_changed_at,
          last_event_id,
          last_weather
        )
        VALUES (
          $1,$2,$3,$4,$5,$6,$7,$8,
          NOW(),$9,$10
        )

        ON CONFLICT (
          location_key,
          source,
          hazard_type
        )
        DO UPDATE SET
          location = EXCLUDED.location,
          status = EXCLUDED.status,
          severity = EXCLUDED.severity,
          reason = EXCLUDED.reason,
          observed_at = EXCLUDED.observed_at,

          last_changed_at =
            CASE WHEN
              hazard_states.status IS DISTINCT
                FROM EXCLUDED.status
              OR
              hazard_states.severity IS DISTINCT
                FROM EXCLUDED.severity
            THEN NOW()
            ELSE hazard_states.last_changed_at
            END,

          last_event_id = COALESCE(
            EXCLUDED.last_event_id,
            hazard_states.last_event_id
          ),

          last_weather = EXCLUDED.last_weather
      `, [
        locationKey,
        weather.location.trim(),
        source,
        type,
        outcome.status,
        outcome.severity,
        outcome.reason,
        weather.observedAt,
        transition?.eventId ?? null,
        JSON.stringify(weather)
      ]);
    }

    // Save outgoing alerts to the durable outbox.
    for (const transition of transitions) {
      await client.query(`
        INSERT INTO hazard_outbox (
          event_id,
          payload
        )
        VALUES ($1,$2)
        ON CONFLICT (event_id) DO NOTHING
      `, [
        transition.eventId,
        JSON.stringify(transition)
      ]);
    }

    // Update the most recent processed observation.
    await client.query(`
      INSERT INTO weather_cursors (
        location_key,
        source,
        observed_at,
        risk_signature
      )
      VALUES ($1,$2,$3,$4)

      ON CONFLICT (location_key, source)
      DO UPDATE SET
        observed_at = EXCLUDED.observed_at,
        risk_signature = EXCLUDED.risk_signature
    `, [
      locationKey,
      source,
      weather.observedAt,
      riskSignature
    ]);

    await client.query('COMMIT');

    return {
      skipped: false,
      published: transitions.length
    };

  } catch (error) {
    await client.query('ROLLBACK');
    throw error;

  } finally {
    client.release();
  }
}

// Publish pending warnings from the PostgreSQL outbox.
// Run one publisher instance for this prototype.
export async function flushHazardOutbox(pool, producer) {
  const result = await pool.query(`
    SELECT event_id, payload
    FROM hazard_outbox
    WHERE published_at IS NULL
    ORDER BY created_at, event_id
    LIMIT 100
  `);

  for (const row of result.rows) {
    await producer.send({
      topic: 'hazards.detected',

      messages: [{
        key:
          `${row.payload.data.source}|` +
          row.payload.data.location.toLowerCase(),

        value: JSON.stringify(row.payload)
      }]
    });

    await pool.query(`
      UPDATE hazard_outbox
      SET published_at = NOW()
      WHERE event_id = $1
    `, [row.event_id]);
  }

  return result.rows.length;
}