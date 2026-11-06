import { hazardThresholds as t }
  from './hazardConfig.mjs';

const present = value =>
  typeof value === 'number' &&
  Number.isFinite(value);

const status = (
  known,
  level = null,
  reason = ''
) => ({
  status: !known
    ? 'unknown'
    : level
      ? 'active'
      : 'clear',

  severity: level,
  reason
});

export function assessHazards(weather) {
  if (
    !weather ||
    typeof weather !== 'object' ||
    Array.isArray(weather) ||
    typeof weather.location !== 'string' ||
    !weather.location.trim() ||
    typeof weather.observedAt !== 'string' ||
    !Number.isFinite(Date.parse(weather.observedAt)) ||
    !present(weather.temperatureC) ||
    !present(weather.windSpeedKmh) ||
    weather.windSpeedKmh < 0
  ) {
    throw new Error('Invalid weather observation');
  }

  const a = {};

  // 1. EXTREME HEAT
  a['Extreme heat'] = status(
    true,
    weather.temperatureC >= t.extremeHeatC
      ? 'warning'
      : null,
    `Temperature ${weather.temperatureC} °C`
  );

  // 2. EXTREME COLD
  a['Extreme cold'] = status(
    true,
    weather.temperatureC <= t.extremeColdC
      ? 'warning'
      : null,
    `Temperature ${weather.temperatureC} °C`
  );

  // 3. HIGH WIND
  a['High wind'] = status(
    true,
    weather.windSpeedKmh >= t.highWindKmh
      ? 'warning'
      : null,
    `Sustained wind ${weather.windSpeedKmh} km/h`
  );

  // 4. HEAVY SNOWFALL
  a['Heavy snowfall forecast'] = status(
    present(weather.snowNext24hCm),

    !present(weather.snowNext24hCm)
      ? null
      : weather.snowNext24hCm >=
        t.heavySnowWarningCm24h
        ? 'warning'
        : weather.snowNext24hCm >=
          t.heavySnowWatchCm24h
          ? 'watch'
          : null,

    `Forecast snow next 24h: ${
      weather.snowNext24hCm ?? 'unavailable'
    } cm`
  );

  // 5. BLIZZARD-LIKE CONDITIONS
  a['Blizzard-like conditions forecast'] = status(
    present(weather.blizzardHoursNext24h),

    present(weather.blizzardHoursNext24h) &&
    weather.blizzardHoursNext24h >= t.blizzardHours
      ? 'warning'
      : null,

    `Consecutive forecast hours: ${
      weather.blizzardHoursNext24h ?? 'unavailable'
    }`
  );

  // 6. FIRE-WEATHER CONDITIONS
  const fireKnown = [
    weather.temperatureC,
    weather.humidityPercent,
    weather.windSpeedKmh,
    weather.rainLast24hMm
  ].every(present);

  const fireRisk =
    fireKnown &&
    weather.temperatureC >= t.fireTempC &&
    weather.humidityPercent <=
      t.fireHumidityMaxPercent &&
    weather.windSpeedKmh >= t.fireWindKmh &&
    weather.rainLast24hMm < t.fireRainMaxMm24h;

  const fireWarning =
    fireRisk &&
    weather.temperatureC >= t.fireWarningTempC &&
    weather.humidityPercent <=
      t.fireWarningHumidityMaxPercent &&
    weather.windSpeedKmh >= t.fireWarningWindKmh;

  a['Elevated fire-weather conditions'] = status(
    fireKnown,
    fireWarning
      ? 'warning'
      : fireRisk
        ? 'watch'
        : null,
    'Warm, dry and windy conditions; screening only'
  );

  // 7. RAINFALL-RELATED FLOOD POTENTIAL
  const floodKnown = present(
    weather.rainNext24hMm
  );

  a['Rainfall-related flood potential'] = status(
    floodKnown,

    !floodKnown
      ? null
      : weather.rainNext24hMm >=
        t.floodRainWarningMm24h
        ? 'warning'
        : weather.rainNext24hMm >=
          t.floodRainWatchMm24h
          ? 'watch'
          : null,

    `Forecast rain next 24h: ${
      weather.rainNext24hMm ?? 'unavailable'
    } mm`
  );

  // 8. FREEZING RAIN
  const codeKnown = Number.isInteger(
    weather.weatherCode
  );

  a['Freezing rain indicated'] = status(
    codeKnown,
    codeKnown &&
    [66, 67].includes(weather.weatherCode)
      ? 'watch'
      : null,
    `Weather code: ${
      weather.weatherCode ?? 'unavailable'
    }`
  );

  // 9. THUNDERSTORM
  a['Thunderstorm indicated'] = status(
    codeKnown,
    codeKnown &&
    [95, 96, 99].includes(weather.weatherCode)
      ? 'watch'
      : null,
    `Weather code: ${
      weather.weatherCode ?? 'unavailable'
    }`
  );

  // 10. HAIL
  // Only assess when the source explicitly supports it.
  const hailKnown =
    codeKnown &&
    weather.hailCodeSupported === true;

  a['Hail indicated'] = status(
    hailKnown,

    hailKnown &&
    [96, 99].includes(weather.weatherCode)
      ? 'watch'
      : null,

    hailKnown
      ? `Hail-capable code ${weather.weatherCode}`
      : 'Hail forecast not supported by source'
  );

  return a;
}

// Backwards-compatible helper: return active hazards.
export function detectHazards(weather) {
  return Object.entries(assessHazards(weather))
    .filter(([, result]) =>
      result.status === 'active'
    )
    .map(([hazardType, result]) => ({
      hazardType,
      location: weather.location,
      observedAt: weather.observedAt,
      temperatureC: weather.temperatureC,
      windSpeedKmh: weather.windSpeedKmh,
      severity: result.severity,
      reason: result.reason
    }));
}