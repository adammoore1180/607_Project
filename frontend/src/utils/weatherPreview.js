// Keep a successfully queued manual simulation visible when navigating
// from Warnings back to Dashboard in the same browser tab.
const KEY = 'weather-sentry:pending-simulation';

export function saveSimulatedWeather(observation) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(observation));
  } catch {
    // Browsers can restrict session storage; Kafka publishing still succeeds.
  }
}

export function readSimulatedWeather() {
  try {
    const stored = sessionStorage.getItem(KEY);
    if (!stored) return null;
    const observation = JSON.parse(stored);
    if (
      typeof observation?.location !== 'string' ||
      !observation.location.trim() ||
      !Number.isFinite(observation.temperatureC) ||
      !Number.isFinite(observation.windSpeedKmh) ||
      !Number.isFinite(Date.parse(observation.observedAt))
    ) return null;
    return observation;
  } catch {
    return null;
  }
}

export function clearSimulatedWeather() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // No persisted preview to clear.
  }
}
