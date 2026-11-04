import express from "express";
import cors from "cors";
import { randomUUID } from "node:crypto";
import { getHazards } from "./db.js";
import { sendWeatherEvent } from "./kafka.js";
import { getCurrentWeather } from "./liveWeather.js";
import { getShelterDirectory } from "./shelters.js";

const app = express();
app.use(cors({ origin: process.env.CORS_ORIGIN || "http://localhost:5173" }));
app.use(express.json());

app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", service: "weather-sentry-api", timestamp: new Date().toISOString() });
});

// Existing fictional shelter examples retained. No real emergency facilities are represented.

/*const shelters = [
    // Coordinates are illustrative map markers only; NOT actual shelter locations.
    { id: "demo-shelter-001", name: "Demo Shelter A", city: "Calgary", isOpen: false, capacity: 50, accessible: false, latitude: 51.054, longitude: -114.084, locationSource: "synthetic" },
    { id: "demo-shelter-002", name: "Demo Shelter B", city: "Edmonton", isOpen: false, capacity: 70, accessible: false, latitude: 53.556, longitude: -113.505, locationSource: "synthetic" },
    { id: "demo-shelter-003", name: "Demo Shelter C", city: "Lethbridge", isOpen: true, capacity: 60, accessible: false, latitude: 49.6892, longitude: -112.801, locationSource: "synthetic" },
    { id: "demo-shelter-004", name: "Demo Shelter D", city: "Airdrie", isOpen: false, capacity: 87, accessible: false, latitude: 51.2817, longitude: -114.0244, locationSource: "synthetic" },
    { id: "demo-shelter-005", name: "Demo Shelter E", city: "Calgary", isOpen: true, capacity: 75, accessible: true, latitude: 51.014, longitude: -114.054, locationSource: "synthetic" }
];*/


/*app.get("/api/shelters", (req, res) => {
    const city = typeof req.query.city === "string" ? req.query.city.trim().toLowerCase() : "";
    const results = city ? shelters.filter(s => s.city.toLowerCase() === city) : shelters;
    res.json({ data: results, count: results.length, source: "mock" });
});*/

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
app.get("/api/warnings", async (_req, res, next) => {
    try {
        const results = await getHazards(30);
        res.json({ data: results, count: results.length, source: "postgres", note: "Demo detections only" });
    } catch (error) { next(error); }
});

app.get("/api/history", async (_req, res, next) => {
    try {
        const results = await getHazards(100);
        res.json({ data: results, count: results.length, source: "postgres" });
    } catch (error) { next(error); }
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

app.post("/api/weather/demo", async (req, res, next) => {
    const { location, temperatureC, windSpeedKmh } = req.body ?? {};
    if (typeof location !== "string" || !location.trim() || location.length > 120 ||
        typeof temperatureC !== "number" || !Number.isFinite(temperatureC) ||
        typeof windSpeedKmh !== "number" || !Number.isFinite(windSpeedKmh) || windSpeedKmh < 0) {
        return res.status(400).json({ error: "Provide location, numeric temperatureC and nonnegative numeric windSpeedKmh." });
    }

    const event = {
        eventType: "WeatherDataReceived",
        eventId: randomUUID(),
        data: { location: location.trim(), temperatureC, windSpeedKmh, observedAt: new Date().toISOString(), source: "simulated" }
    };
    try {
        await sendWeatherEvent(event);
        res.status(202).json({ status: "queued", eventId: event.eventId, message: "Synthetic weather data queued for hazard detection." });
    } catch (error) { next(error); }
});

app.use((_req, res) => res.status(404).json({ error: "Route not found" }));
app.use((err, _req, res, _next) => {
    console.error(err);
    res.status(500).json({ error: "Request failed; check API logs." });
});
export default app;
