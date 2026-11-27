import express from "express";
import cors from "cors";
import { randomUUID } from "node:crypto";
import { sendWeatherEvent } from "./kafka.js";
import { getCurrentWeather } from "./liveWeather.js";
import { coordinates } from "../../../shared/monitoredCities.mjs";
import { getShelterDirectory } from "./shelters.js";
import {getActiveHazards, getHazards } from './db.js';
import authRoutes from './auth.js';
import routeRoutes from './routeRoutes.js';


const app = express();
app.use(cors({ origin: process.env.CORS_ORIGIN || "http://localhost:5173" }));
app.use(express.json());
app.use('/api', authRoutes);
app.use('/api', routeRoutes);

app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", service: "weather-sentry-api", timestamp: new Date().toISOString() });
});

// Use the shared city configuration so profile options track actual weather coverage.
app.get("/api/monitored-cities", (_req, res) => {
    res.json(Object.keys(coordinates).sort());
});

const OPTIONAL_NUMBERS = [
    'apparentTemperatureC',
    'humidityPercent',
    'windGustKmh',
    'windDirectionDegrees',
    'precipitationMm',
    'rainMm',
    'snowfallCm',
    'cloudCoverPercent',
    'pressureHpa',
    'visibilityM',
    'rainLast24hMm',
    'rainNext24hMm',
    'snowNext24hCm',
    'blizzardHoursNext24h',
    'weatherCode'
];

app.post('/api/weather/demo', async (req, res, next) => {
    const {
        location,
        temperatureC,
        windSpeedKmh
    } = req.body ?? {};

if (
    typeof location !== 'string' ||
    !location.trim() ||
    location.length > 120 ||
    typeof temperatureC !== 'number' ||
    !Number.isFinite(temperatureC) ||
    typeof windSpeedKmh !== 'number' ||
    !Number.isFinite(windSpeedKmh) ||
    windSpeedKmh < 0
) {
    return res.status(400).json({
        error: 'Invalid location, temperature or wind speed'
    });
}

const extras = {};

for (const name of OPTIONAL_NUMBERS) {
    const value = req.body[name];

    if (value === undefined || value === null) {
        continue;
    }

    if (
        typeof value !== 'number' ||
        !Number.isFinite(value) ||
        (
            ['weatherCode', 'blizzardHoursNext24h']
                .includes(name) &&
            !Number.isInteger(value)
        ) ||
        (
            name === 'humidityPercent' &&
            (value < 0 || value > 100)
        ) ||
        (
            [
                'rainLast24hMm',
                'rainNext24hMm',
                'snowNext24hCm',
                'blizzardHoursNext24h',
                'visibilityM'
            ].includes(name) &&
            value < 0
        )
    ) {
        return res.status(400).json({
            error: `Invalid field ${name}`
        });
    }

    extras[name] = value;
}

if (
    req.body.hailCodeSupported !== undefined &&
    typeof req.body.hailCodeSupported !== 'boolean'
) {
    return res.status(400).json({
        error: 'hailCodeSupported must be boolean'
    });
}

const event = {
        eventType: 'WeatherDataReceived',
        eventId: randomUUID(),

        data: {
            location: location.trim(),
            temperatureC,
            windSpeedKmh,
            ...extras,

        ...(
            req.body.hailCodeSupported === true
                ? { hailCodeSupported: true }
                : {}
            ),

    observedAt: new Date().toISOString(),
    source: 'simulated'
}
};

try {
    await sendWeatherEvent(event);

    res.status(202).json({
        status: 'queued',
        eventId: event.eventId,
        message:
            'Weather queued. Only hazard state changes trigger notifications.'
    });

} catch (error) {
    next(error);
}
});

// Published shelter occupancy data
app.get("/api/shelters", async (req, res, next) => {
    try {
        const rawCity =
            typeof req.query.city === "string"
                ? req.query.city.trim()
                : "";

const city = rawCity
    ? ["Calgary", "Edmonton", "Lethbridge", "Airdrie"]
    .find(
        value =>
value.toLowerCase() ===
rawCity.toLowerCase()
) || rawCity
    : "";

const result = await getShelterDirectory(city);

res.json(result);

} catch (error) {
    if (error.status === 400) {
        return res.status(400).json({
            error: error.message
        });
    }

    next(error);
}
});

// Read stored detected hazards (not official weather alerts).
app.get('/api/warnings', async (_req, res, next) => {
    try {
        const results = await getActiveHazards(50);

res.json({
    data: results,
    count: results.length,
    source: 'postgres',
    note: 'Experimental risk indicators, not official alerts'
});
} catch (error) {
    next(error);
}
});

app.get('/api/history', async (_req, res, next) => {
    try {
        const results = await getHazards(100);

res.json({
    data: results,
    count: results.length,
    source: 'postgres'
});
} catch (error) {
    next(error);
}
});

// Development-only simulator: submits synthetic observations to Kafka.
// Do not expose this endpoint publicly without authentication and authorization.

app.post("/api/weather/live", async (req, res, next) => {
    const controller = new AbortController();
const timeout = setTimeout(() => controller.abort(), 10000);

try {
    const { city } = req.body ?? {};

    const weather = await getCurrentWeather(
        city,
        controller.signal
    );

    const event = {
        eventType: "WeatherDataReceived",
        eventId: randomUUID(),
        data: {
            ...weather,
        source: "live"
    }
};

    // Publish live weather through the existing Kafka producer
    await sendWeatherEvent(event);

    res.status(202).json({
        data: weather,
        source: "open-meteo",
        status: "queued",
        eventId: event.eventId
    });

} catch (error) {
    if (controller.signal.aborted) {
        return res.status(504).json({
            error: "Open-Meteo request timed out"
        });
    }

    if (error.status === 400) {
        return res.status(400).json({
            error: error.message
        });
    }

    next(error);
} finally {
    clearTimeout(timeout);
}
});

app.post('/api/weather/demo', async (req, res, next) => {
    const {
        location,
        temperatureC,
        windSpeedKmh
    } = req.body ?? {};

if (
    typeof location !== 'string' ||
    !location.trim() ||
    location.length > 120 ||
    typeof temperatureC !== 'number' ||
    !Number.isFinite(temperatureC) ||
    typeof windSpeedKmh !== 'number' ||
    !Number.isFinite(windSpeedKmh) ||
    windSpeedKmh < 0
) {
    return res.status(400).json({
        error: 'Invalid location, temperature or wind speed'
    });
}

const extras = {};

for (const name of OPTIONAL_NUMBERS) {
    const value = req.body[name];

    if (value === undefined || value === null) {
        continue;
    }

    if (
        typeof value !== 'number' ||
        !Number.isFinite(value) ||
        (
            ['weatherCode', 'blizzardHoursNext24h']
                .includes(name) &&
            !Number.isInteger(value)
        ) ||
        (
            name === 'humidityPercent' &&
            (value < 0 || value > 100)
        ) ||
        (
            [
                'rainLast24hMm',
                'rainNext24hMm',
                'snowNext24hCm',
                'blizzardHoursNext24h',
                'visibilityM'
            ].includes(name) &&
            value < 0
        )
    ) {
        return res.status(400).json({
            error: `Invalid field ${name}`
        });
    }

    extras[name] = value;
}

if (
    req.body.hailCodeSupported !== undefined &&
    typeof req.body.hailCodeSupported !== 'boolean'
) {
    return res.status(400).json({
        error: 'hailCodeSupported must be boolean'
    });
}

const event = {
        eventType: 'WeatherDataReceived',
        eventId: randomUUID(),

        data: {
            location: location.trim(),
            temperatureC,
            windSpeedKmh,
            ...extras,

        ...(
            req.body.hailCodeSupported === true
                ? { hailCodeSupported: true }
                : {}
            ),

    observedAt: new Date().toISOString(),
    source: 'simulated'
}
};

try {
    await sendWeatherEvent(event);

    res.status(202).json({
        status: 'queued',
        eventId: event.eventId,
        message:
            'Weather queued. Only hazard state changes trigger notifications.'
    });

} catch (error) {
    next(error);
}
});

app.use((_req, res) => res.status(404).json({ error: "Route not found" }));
app.use((err, _req, res, _next) => {
    console.error(err);
    res.status(500).json({ error: "Request failed; check API logs." });
});
export default app;
