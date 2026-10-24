import express from "express";
import cors from "cors";

const app = express();

app.use(cors({
    origin: process.env.CORS_ORIGIN || "http://localhost:5173"
}));

app.use(express.json());

// Health check
app.get("/api/health", (req, res) => {
    res.json({
    status: "ok",
    service: "weather-sentry-api",
    timestamp: new Date().toISOString()
});
});

// Temporary demonstration data.
// These are fictional shelters, not real emergency facilities.
const shelters = [
    {
        id: "demo-shelter-001",
        name: "Demo Shelter A",
        city: "Calgary",
        isOpen: true,
        capacity: 50,
        accessible: true
    },
    {
        id: "demo-shelter-002",
        name: "Demo Shelter B",
        city: "Edmonton",
        isOpen: true,
        capacity: 100,
        accessible: false
    }
];

// Get shelters
app.get("/api/shelters", (req, res) => {
    const city = req.query.city;

let results = shelters;

if (typeof city === "string" && city.trim()) {
    results = shelters.filter(
            (shelter) =>
        shelter.city.toLowerCase() === city.trim().toLowerCase()
);
}

res.json({
    data: results,
    count: results.length,
    source: "mock"
});
});

// Get weather warnings
app.get("/api/warnings", (req, res) => {
    res.json({
    data: [],
    count: 0,
    source: "mock"
});
});

// Handle unknown endpoints
app.use((req, res) => {
    res.status(404).json({
    error: "Route not found"
});
});

// Error-handling middleware
app.use((err, req, res, next) => {
    console.error(err);

res.status(500).json({
    error: "Internal server error"
});
});

export default app;
