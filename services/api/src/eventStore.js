import { topics, scenarios } from '../../../shared/weather.mjs';
import { hazardThresholds } from '../../hazard-detection/hazardConfig.mjs';

// Session-only read model. Kafka remains the event transport; PostgreSQL is not used here.
export function createEventStore() {
  const records = new Map();
  const events = [];
  const ids = new Set();
  let latestId = null;
  let totalHazards = 0;
  function accept(topic, event) {
    if (!event || typeof event.eventId !== 'string' || !event.eventType) return;
    if (ids.has(event.eventId)) return;
    ids.add(event.eventId);
    const receivedAt = new Date().toISOString();
    events.unshift({ ...event, topic, receivedAt });
    if (events.length > 120) ids.delete(events.pop().eventId);
    const sourceId = topic === topics.weather ? event.eventId : event.sourceEventId;
    if (!sourceId) return;
    const record = records.get(sourceId) || { event: null, hazards: [], processed: false, receivedAt };
    if (topic === topics.weather) {
      record.event = event;
      latestId = sourceId;
    } else if (topic === topics.hazards) {
      record.hazards.push(event);
      totalHazards += 1;
    } else if (topic === topics.processed) {
      record.processed = true;
      record.hazardCount = event.data.hazardCount;
    }
    records.set(sourceId, record);
    while (records.size > 100) records.delete(records.keys().next().value);
  }
  return {
    accept,
    snapshot: () => ({ latest: records.get(latestId) || null, events,
      totalHazards, thresholds: hazardThresholds, scenarios,
      sessionOnly: true, snapshotAt: new Date().toISOString() }),
  };
}
