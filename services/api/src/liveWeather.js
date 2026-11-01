const coordinates = {
    Calgary: { latitude: 51.0447, longitude: -114.0719 },
    Edmonton: { latitude: 53.5461, longitude: -113.4938 },
    Lethbridge: { latitude: 49.6956, longitude: -112.8451 },
    Airdrie: { latitude: 51.2917, longitude: -114.0144 }
};

export async function getCurrentWeather(city, signal) {
    const location = coordinates[city];

    if (!location) {
        const error = new Error("Unsupported city");
        error.status = 400;
        throw error;
    }

    const url = "https://api.open-meteo.com/v1/forecast";

    const params = new URLSearchParams({
            ...location,
        current: "temperature_2m,wind_speed_10m",
        temperature_unit: "celsius",
        wind_speed_unit: "kmh",
        timezone: "UTC"
});

    const response = await fetch(`${url}?${params}`, { signal });

    if (!response.ok) {
        throw new Error("Unable to fetch Open-Meteo weather");
    }

    const result = await response.json();
    const current = result.current;

    if (
        !Number.isFinite(current?.temperature_2m) ||
    !Number.isFinite(current?.wind_speed_10m) ||
    !current?.time ||
    !Number.isFinite(Date.parse(`${current.time}Z`))
) {
        throw new Error("Invalid weather data returned");
    }

    return {
        location: city,
        temperatureC: current.temperature_2m,
        windSpeedKmh: current.wind_speed_10m,
        observedAt: `${current.time}Z`
    };
}
