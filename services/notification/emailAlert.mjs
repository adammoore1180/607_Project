// Pure hazard-notification rules, usable in tests without Kafka/PostgreSQL.
// Returns why an event will NOT be emailed, or null when it should be.

export function emailSkipReason(
  event,
  allowSimulated = false,
  now = Date.now()
) {
  if (
    !event ||
    !['HazardDetected', 'HazardUpdated'].includes(event.eventType)
  ) {
    return 'This event type is not emailed.';
  }

  if (
    !event.eventId ||
    event.data?.status !== 'active' ||
    !event.data?.location
  ) {
    return 'Hazard is not active or has no location.';
  }

  if (
    event.data.source !== 'live' &&
    !(allowSimulated && event.data.source === 'simulated')
  ) {
    return 'Simulated hazard emails are disabled.';
  }

  const observed = Date.parse(event.data.observedAt);
  const raised = Date.parse(event.raisedAt);

  if (!Number.isFinite(observed) || !Number.isFinite(raised)) {
    return 'Invalid hazard timestamps.';
  }

  if (
    observed > now + 5 * 60_000 ||
    raised > now + 5 * 60_000
  ) {
    return 'Hazard timestamps are in the future.';
  }

  if (
    now - observed > 2 * 60 * 60_000 ||
    now - raised > 2 * 60 * 60_000
  ) {
    return 'Hazard event is older than two hours.';
  }

  return null;
}

export function shouldEmailHazard(event, allowSimulated = false, now = Date.now()) {
  return emailSkipReason(event, allowSimulated, now) === null;
}

export function buildHazardEmail(event) {
  const data = event.data;
  const title = String(data.hazardType).replace(/[\r\n]/g, ' ').slice(0, 45);
  const city = String(data.location).replace(/[\r\n]/g, ' ').slice(0, 50);
  const severity = String(data.severity || 'unspecified').replace(/[\r\n]/g, ' ').slice(0, 25);
  const reason = String(data.reason || 'Hazard conditions were detected.').slice(0, 600);
  const isUpdate = event.eventType === 'HazardUpdated';
  const subject = `Weather Sentry: ${isUpdate ? 'Updated ' : ''}${title} in ${city}`.slice(0, 120);
  const appUrl = (process.env.APP_PUBLIC_URL || 'http://localhost:5173').replace(/\/$/, '');
  const text = [
    `Weather Sentry ${isUpdate ? 'hazard update' : 'hazard detection'}`,
    '',
    `City: ${city}`,
    `Hazard: ${title}`,
    `Severity: ${severity}`,
    `Observed: ${data.observedAt}`,
    '',
    reason,
    '',
    `View active detections in Weather Sentry: ${appUrl}/warnings`,
    '',
    'This is an experimental weather risk indicator, NOT an official emergency warning.',
    'For urgent threats, follow local authorities and official emergency alerts.'
  ].join('\n');
  return { subject, text };
}
