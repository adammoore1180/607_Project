import { randomUUID } from 'node:crypto';

export const topics = {
  weather: 'weather.data.received',
  hazards: 'hazards.detected',
  processed: 'weather.processing.completed',
};
export const scenarios = {
  heat: { label: 'Extreme heat', temperatureC: 38, windSpeedKmh: 15 },
  cold: { label: 'Extreme cold', temperatureC: -35, windSpeedKmh: 15 },
  wind: { label: 'High wind', temperatureC: 12, windSpeedKmh: 80 },
  combined: { label: 'Heat + wind', temperatureC: 38, windSpeedKmh: 80 },
  normal: { label: 'Below thresholds', temperatureC: 18, windSpeedKmh: 15 },
};
export function simulatedWeather(name) {
  const scenario = scenarios[name];
  if (!Object.hasOwn(scenarios, name)) throw new Error('Unknown scenario');
  return {
    eventType: 'WeatherDataReceived', eventId: randomUUID(), source: 'simulation',
    scenario: scenario.label,
    data: { location: 'Calgary', temperatureC: scenario.temperatureC,
      windSpeedKmh: scenario.windSpeedKmh, observedAt: new Date().toISOString() },
  };
}
export async function fetchLiveWeather(fetchImpl = fetch) {
  const url = 'https://api.open-meteo.com/v1/forecast?latitude=51.05&longitude=-114.07&current=temperature_2m,wind_speed_10m&wind_speed_unit=kmh&timezone=GMT&timeformat=unixtime';
  const response = await fetchImpl(url, { signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error(`Open-Meteo returned HTTP ${response.status}`);
  const weather = await response.json();
  const current = weather.current;
  if (!current || !Number.isFinite(current.temperature_2m) ||
      !Number.isFinite(current.wind_speed_10m) || current.wind_speed_10m < 0 ||
      !Number.isFinite(current.time)) throw new Error('Open-Meteo returned invalid measurements');
  return {
    eventType: 'WeatherDataReceived', eventId: randomUUID(), source: 'open-meteo',
    data: { location: 'Calgary', temperatureC: current.temperature_2m,
      windSpeedKmh: current.wind_speed_10m, observedAt: new Date(current.time * 1000).toISOString() },
  };
}
