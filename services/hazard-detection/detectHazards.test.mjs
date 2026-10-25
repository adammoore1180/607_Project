
import test from "node:test";
import assert from "node:assert/strict";

import { detectHazards } from "./detectHazards.mjs";

// Helper function to create test observations.
function makeWeather(overrides = {}) {
    return {
        location: "Calgary",
        temperatureC: 20,
        windSpeedKmh: 15,
        observedAt: "2026-10-24T14:00:00Z",
        ...overrides
    };
}

// Test 1: Extreme heat
test("Detects extreme heat", () => {
    const hazards = detectHazards(
        makeWeather({ temperatureC: 38 })
    );

    assert.equal(hazards.length, 1);
    assert.equal(hazards[0].hazardType, "Extreme heat");
    assert.equal(hazards[0].location, "Calgary");
});

// Test 2: Extreme cold
test("Detects extreme cold", () => {
    const hazards = detectHazards(
        makeWeather({ temperatureC: -35 })
    );

    assert.equal(hazards.length, 1);
    assert.equal(hazards[0].hazardType, "Extreme cold");
});

// Test 3: High wind
test("Detects high wind", () => {
    const hazards = detectHazards(
        makeWeather({ windSpeedKmh: 80 })
    );

    assert.equal(hazards.length, 1);
    assert.equal(hazards[0].hazardType, "High wind");
});

// Test 4: Multiple hazards
test("Detects multiple simultaneous hazards", () => {
    const hazards = detectHazards(
        makeWeather({
            temperatureC: -35,
            windSpeedKmh: 80
        })
    );

    assert.equal(hazards.length, 2);

    const types = hazards.map(hazard => hazard.hazardType);

    assert.ok(types.includes("Extreme cold"));
    assert.ok(types.includes("High wind"));
});

// Test 5: No hazards
test("Returns an empty array for normal weather", () => {
    const hazards = detectHazards(makeWeather());

    assert.deepEqual(hazards, []);
});

// Test 6: Heat threshold boundary
test("Detects heat exactly at the threshold", () => {
    const hazards = detectHazards(
        makeWeather({ temperatureC: 35 })
    );

    assert.equal(hazards[0].hazardType, "Extreme heat");
});

// Test 7: Below heat threshold
test("Does not detect heat below the threshold", () => {
    const hazards = detectHazards(
        makeWeather({ temperatureC: 34.9 })
    );

    assert.deepEqual(hazards, []);
});

// Test 8: Cold threshold boundary
test("Detects cold exactly at the threshold", () => {
    const hazards = detectHazards(
        makeWeather({ temperatureC: -30 })
    );

    assert.equal(hazards[0].hazardType, "Extreme cold");
});

// Test 9: Wind threshold boundary
test("Detects wind exactly at the threshold", () => {
    const hazards = detectHazards(
        makeWeather({ windSpeedKmh: 70 })
    );

    assert.equal(hazards[0].hazardType, "High wind");
});

// Test 10: Invalid temperature
test("Rejects nonnumeric temperature", () => {
    assert.throws(() => {
        detectHazards(
            makeWeather({ temperatureC: "hot" })
        );
    });
});

// Test 11: Missing location
test("Rejects missing location", () => {
    assert.throws(() => {
        detectHazards(
            makeWeather({ location: undefined })
        );
    });
});

// Test 12: Invalid wind speed
test("Rejects negative wind speed", () => {
    assert.throws(() => {
        detectHazards(
            makeWeather({ windSpeedKmh: -10 })
        );
    });
});

// Test 13: Invalid observation timestamp
test("Rejects invalid observation timestamp", () => {
    assert.throws(() => {
        detectHazards(
            makeWeather({ observedAt: "not-a-date" })
        );
    });
});
