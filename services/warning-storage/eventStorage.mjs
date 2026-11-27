// Pure, side-effect-free helpers for validating and persisting Kafka hazard events.
// The storage consumer invokes these before issuing its database INSERT.
export function parseHazardStorageEvent(raw) {
  const event = typeof raw === 'string' ? JSON.parse(raw) : raw;
  const allowedTypes = ['HazardDetected', 'HazardUpdated', 'HazardCleared'];
  if (!event || typeof event !== 'object' ||
      !allowedTypes.includes(event.eventType) ||
      !event.eventId || !event.sourceEventId ||
      !event.data?.hazardType || !event.data?.location ||
      !event.data?.observedAt) {
    throw new Error('Invalid hazard event');
  }
  return event;
}

export function hazardInsertParams(event) {
  const { hazardType, location, temperatureC, windSpeedKmh,
    observedAt, status, severity, reason } = event.data;
  return [
    event.eventId, event.sourceEventId, hazardType, location,
    temperatureC ?? null, windSpeedKmh ?? null, observedAt,
    event, status || 'active', severity ?? null, reason ?? null
  ];
}

// Integration seam: the consumer and real-PostgreSQL tests share the exact INSERT.
// PostgreSQL's unique event_id makes replayed Kafka messages safe to ingest.
export async function persistHazardEvent(db, raw) {
  const event = parseHazardStorageEvent(raw);
  await db.query(`
    INSERT INTO hazard_events (
      event_id, source_event_id, hazard_type, location,
      temperature_c, wind_speed_kmh, observed_at, payload,
      status, severity, reason
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
    ON CONFLICT (event_id) DO NOTHING
  `, hazardInsertParams(event));
  return event;
}
