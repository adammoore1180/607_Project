
import { hazardThresholds } from "./hazardConfig.mjs";

export function detectHazards(weatherData) {

    // Validate the weather observation.
    if (
        weatherData === null ||
        typeof weatherData !== "object" ||
        Array.isArray(weatherData)
    ) {
        throw new Error("Weather data must be an object.");
    }

    if (
        typeof weatherData.location !== "string" ||
        weatherData.location.trim() === ""
    ) {
        throw new Error("A valid location is required.");
    }

    if (
        typeof weatherData.observedAt !== "string" ||
        !Number.isFinite(Date.parse(weatherData.observedAt))
    ) {
        throw new Error("A valid observation timestamp is required.");
    }

    const { temperatureC, windSpeedKmh } = weatherData;

    if (
        typeof temperatureC !== "number" ||
        !Number.isFinite(temperatureC) ||
        typeof windSpeedKmh !== "number" ||
        !Number.isFinite(windSpeedKmh) ||
        windSpeedKmh < 0
    ) {
        throw new Error("Invalid weather measurements.");
    }

    // Store all hazards detected for this observation.
    const hazards = [];

    // Extreme heat detection.
    if (temperatureC >= hazardThresholds.extremeHeatC) {
        hazards.push({
            hazardType: "Extreme heat",
            location: weatherData.location,
            temperatureC,
            observedAt: weatherData.observedAt
        });
    }

    // Extreme cold detection.
    if (temperatureC <= hazardThresholds.extremeColdC) {
        hazards.push({
            hazardType: "Extreme cold",
            location: weatherData.location,
            temperatureC,
            observedAt: weatherData.observedAt
        });
    }

    // High wind detection.
    if (windSpeedKmh >= hazardThresholds.highWindKmh) {
        hazards.push({
            hazardType: "High wind",
            location: weatherData.location,
            windSpeedKmh,
            observedAt: weatherData.observedAt
        });
    }

    return hazards;
}
