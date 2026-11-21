import { createHash } from 'node:crypto';
import { assessHazards } from './detectHazards.mjs';

export function processWeatherEvent(
  event,
  priorStates = {}
) {
  if (
    !event ||
    typeof event !== 'object' ||
    event.eventType !== 'WeatherDataReceived' ||
    typeof event.eventId !== 'string' ||
    !event.eventId.trim()
  ) {
    throw new Error('Invalid weather event');
  }

  const data = event.data;

  const source =
    data?.source === 'live'
      ? 'live'
      : 'simulated';

  const assessments = assessHazards(data);

  const transitions = [];

  for (const [hazardType, assessment]
    of Object.entries(assessments)) {

    // Do not clear alerts when data is missing.
    if (assessment.status === 'unknown') {
      continue;
    }

    const prior = priorStates[hazardType];

    // Already clear. No new notification required.
    if (
      assessment.status === 'clear' &&
      prior?.status !== 'active'
    ) {
      continue;
    }

    // Still active at the same severity.
    // Suppress duplicate notification.
    if (
      assessment.status === 'active' &&
      prior?.status === 'active' &&
      assessment.severity === prior?.severity
    ) {
      continue;
    }

    let eventType;

    if (assessment.status === 'clear') {
      eventType = 'HazardCleared';
    } else if (prior?.status === 'active') {
      eventType = 'HazardUpdated';
    } else {
      eventType = 'HazardDetected';
    }

    // Deterministic event identifier.
    const eventId = createHash('sha256')
      .update([
        event.eventId,
        source,
        data.location.toLowerCase(),
        hazardType,
        assessment.status,
        assessment.severity || 'none'
      ].join('|'))
      .digest('hex');

    transitions.push({
      eventType,
      eventId,
      sourceEventId: event.eventId,
      raisedAt: new Date().toISOString(),
      data: {
        hazardType,
        location: data.location,
        source,

        status: assessment.status,
        severity: assessment.severity,
        reason: assessment.reason,

        temperatureC: data.temperatureC,
        windSpeedKmh: data.windSpeedKmh,
        observedAt: data.observedAt,

        measurements: data
      }
    });
  }

  return transitions;
}