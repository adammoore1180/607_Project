// Utilities kept separate from React so data handling can be tested without a browser.
export function belongsToCity(location, city) {
  return typeof location === 'string' && location.toLowerCase().includes(city.toLowerCase());
}

export function formatReading(value, unit) {
  return typeof value === 'number' && Number.isFinite(value)
    ? `${Math.round(value * 10) / 10}${unit}`
    : '—';
}

// A single weather observation may produce several separate hazard events.
// Merge readings from those related events instead of picking one hazard row,
// because an extreme-heat event may hold temperature while a wind event holds wind.
export function latestDetectedObservation(hazards) {
  const observations = new Map();
  for (const hazard of hazards) {
    if (!hazard || !Number.isFinite(Date.parse(hazard.observedAt))) continue;
    const key = hazard.sourceEventId || `${hazard.location}/${hazard.observedAt}`;
    const prior = observations.get(key) || {
      observedAt: hazard.observedAt,
      temperatureC: null,
      windSpeedKmh: null
    };
    if (typeof hazard.temperatureC === 'number' && Number.isFinite(hazard.temperatureC)) prior.temperatureC = hazard.temperatureC;
    if (typeof hazard.windSpeedKmh === 'number' && Number.isFinite(hazard.windSpeedKmh)) prior.windSpeedKmh = hazard.windSpeedKmh;
    observations.set(key, prior);
  }
  return [...observations.values()]
    .filter(row => row.temperatureC !== null || row.windSpeedKmh !== null)
    .sort((a, b) => Date.parse(b.observedAt) - Date.parse(a.observedAt))[0] || null;
}
