
import test from "node:test";
import assert from "node:assert/strict";

import { processWeatherEvent } from "./processWeatherEvent.mjs";

test("Converts a weather event into hazard events", () => {
    const weatherEvent = {
        eventType: "WeatherDataReceived",
        eventId: "weather-001",
        data: {
            location: "Calgary",
            temperatureC: 38,
            windSpeedKmh: 80,
            observedAt: "2026-10-24T14:00:00Z"
        }
    };

    const result = processWeatherEvent(weatherEvent);

    // Heat and high wind should produce two events.
    assert.equal(result.length, 2);

    // Both outgoing events should have the correct type.
    assert.equal(result[0].eventType, "HazardDetected");
    assert.equal(result[1].eventType, "HazardDetected");

    // Both should reference the original weather event.
    assert.equal(result[0].sourceEventId, "weather-001");
    assert.equal(result[1].sourceEventId, "weather-001");

    // Check the detected hazard types.
    assert.equal(result[0].data.hazardType, "Extreme heat");
    assert.equal(result[1].data.hazardType, "High wind");

    // Each outgoing event should have a unique identifier.
    assert.notEqual(result[0].eventId, result[1].eventId);
});

test("Produces no events when no hazards exist", () => {
    const weatherEvent = {
        eventType: "WeatherDataReceived",
        eventId: "weather-002",
        data: {
            location: "Calgary",
            temperatureC: 20,
            windSpeedKmh: 15,
            observedAt: "2026-10-24T14:00:00Z"
        }
    };

    const result = processWeatherEvent(weatherEvent);

    assert.deepEqual(result, []);
});

test("Rejects an event with the wrong type", () => {
    const invalidEvent = {
        eventType: "HazardDetected",
        eventId: "weather-003",
        data: {
            location: "Calgary",
            temperatureC: 38,
            windSpeedKmh: 20,
            observedAt: "2026-10-24T14:00:00Z"
        }
    };

    assert.throws(() => {
        processWeatherEvent(invalidEvent);
    });
});
