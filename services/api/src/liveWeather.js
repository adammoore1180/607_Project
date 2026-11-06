// Open-Meteo observations and short-range forecasts.

export const coordinates = {
    Calgary: {
        latitude: 51.0447,
        longitude: -114.0719
    },
    Edmonton: {
        latitude: 53.5461,
        longitude: -113.4938
    },
    Lethbridge: {
        latitude: 49.6956,
        longitude: -112.8451
    },
    Airdrie: {
        latitude: 51.2917,
        longitude: -114.0144
    }
};

const currentFields = [
    'temperature_2m',
    'apparent_temperature',
    'relative_humidity_2m',
    'wind_speed_10m',
    'wind_gusts_10m',
    'wind_direction_10m',
    'precipitation',
    'rain',
    'snowfall',
    'cloud_cover',
    'pressure_msl',
    'weather_code',
    'visibility'
];

const hourlyFields = [
    'rain',
    'snowfall',
    'wind_speed_10m',
    'visibility',
    'snow_depth',
    'weather_code',
    'precipitation_probability'
];

const numberOrNull = value =>
typeof value === 'number' && Number.isFinite(value)
    ? value
    : null;

const sum = values =>
values.reduce((total, value) =>
total + (numberOrNull(value) ?? 0), 0
);

export function mapOpenMeteoWeather(city, data) {
    const current = data?.current;

    if (
        !current ||
        !Number.isFinite(current.temperature_2m) ||
        !Number.isFinite(current.wind_speed_10m) ||
        typeof current.time !== 'string' ||
        !Number.isFinite(Date.parse(`${current.time}Z`))
    ) {
        throw new Error('Invalid current weather data');
    }

    const hourly = data.hourly ?? {};
    const times = Array.isArray(hourly.time)
        ? hourly.time
        : [];

    const observedTime = Date.parse(`${current.time}Z`);

    const past = [];
    const future = [];

    for (let i = 0; i < times.length; i++) {
        const time = Date.parse(`${times[i]}Z`);

        if (!Number.isFinite(time)) continue;

        if (
            time > observedTime - 24 * 3600000 &&
            time <= observedTime
        ) {
            past.push(i);
        }

        if (
            time > observedTime &&
            time <= observedTime + 24 * 3600000
        ) {
            future.push(i);
        }
    }

    const values = (name, indices) =>
    indices.map(i => numberOrNull(hourly[name]?.[i]));

    const rainPast = values('rain', past);
    const rainNext = values('rain', future);
    const snowNext = values('snowfall', future);

    const hourlyComplete =
        future.length >= 24 &&
        rainNext.every(v => v !== null) &&
    snowNext.every(v => v !== null);

    // Detect consecutive forecast hours of possible
    // blizzard-like conditions.
    let consecutive = 0;
    let maximum = 0;

    const blizzardDataAvailable =
        future.length >= 24 &&
        future.every(i =>
        Number.isFinite(hourly.wind_speed_10m?.[i]) &&
    Number.isFinite(hourly.visibility?.[i]) &&
    (
        Number.isFinite(hourly.snowfall?.[i]) ||
    Number.isFinite(hourly.snow_depth?.[i])
)
);

    if (blizzardDataAvailable) {
        for (const i of future) {
            const snowPresent =
                (hourly.snowfall?.[i] ?? 0) > 0 ||
            (hourly.snow_depth?.[i] ?? 0) > 0;

            if (
                hourly.wind_speed_10m[i] >= 40 &&
                hourly.visibility[i] <= 400 &&
                snowPresent
            ) {
                consecutive++;
                maximum = Math.max(maximum, consecutive);
            } else {
                consecutive = 0;
            }
        }
    }

    return {
        location: city,
        observedAt: `${current.time}Z`,

        temperatureC: current.temperature_2m,
        windSpeedKmh: current.wind_speed_10m,

        apparentTemperatureC:
            numberOrNull(current.apparent_temperature),

        humidityPercent:
            numberOrNull(current.relative_humidity_2m),

        windGustKmh:
            numberOrNull(current.wind_gusts_10m),

        windDirectionDegrees:
            numberOrNull(current.wind_direction_10m),

        precipitationMm:
            numberOrNull(current.precipitation),

        rainMm:
            numberOrNull(current.rain),

        snowfallCm:
            numberOrNull(current.snowfall),

        cloudCoverPercent:
            numberOrNull(current.cloud_cover),

        pressureHpa:
            numberOrNull(current.pressure_msl),

        visibilityM:
            numberOrNull(current.visibility),

        weatherCode:
            Number.isInteger(current.weather_code)
                ? current.weather_code
                : null,

        rainLast24hMm:
        rainPast.length >= 24 &&
        rainPast.every(v => v !== null)
    ? +sum(rainPast).toFixed(1)
        : null,

        rainNext24hMm:
    hourlyComplete
        ? +sum(rainNext).toFixed(1)
        : null,

        snowNext24hCm:
    hourlyComplete
        ? +sum(snowNext).toFixed(1)
        : null,

        blizzardHoursNext24h:
    blizzardDataAvailable ? maximum : null,

        // Do not assume live hail forecasting is
        // supported by the selected Alberta model.
        hailCodeSupported: false
};
}

export async function getCurrentWeather(city, signal) {
    const location = coordinates[city];

    if (!location) {
        const error = new Error('Unsupported city');
        error.status = 400;
        throw error;
    }

    const params = new URLSearchParams({
            ...location,
        current: currentFields.join(','),
        hourly: hourlyFields.join(','),
        past_hours: '24',
        forecast_hours: '25',
        temperature_unit: 'celsius',
        wind_speed_unit: 'kmh',
        precipitation_unit: 'mm',
        timezone: 'UTC'
});

    const response = await fetch(
        `https://api.open-meteo.com/v1/forecast?${params}`,
        { signal }
    );

    if (!response.ok) {
        throw new Error(
            `Open-Meteo returned status ${response.status}`
        );
    }

    return mapOpenMeteoWeather(
        city,
        await response.json()
);
}