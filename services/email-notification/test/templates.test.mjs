import test from "node:test";
import assert from "node:assert/strict";
import { buildAlert, classifySeverity, validateHazardEvent } from "../src/alerts.mjs";
import { renderAlertEmail, renderTestEmail } from "../src/templates/index.mjs";
import { hazardEvent } from "./helpers.mjs";

test("severity follows the detection thresholds", () => {
    assert.equal(classifySeverity("Extreme heat", { temperatureC: 36 }), "Severe");
    assert.equal(classifySeverity("Extreme heat", { temperatureC: 41 }), "Extreme");
    assert.equal(classifySeverity("Extreme cold", { temperatureC: -32 }), "Severe");
    assert.equal(classifySeverity("Extreme cold", { temperatureC: -45 }), "Extreme");
    assert.equal(classifySeverity("High wind", { windSpeedKmh: 80 }), "Severe");
    assert.equal(classifySeverity("High wind", { windSpeedKmh: 110 }), "Extreme");
    assert.equal(classifySeverity("Hail", {}), "Moderate");
});

test("alert contains title, severity, location, conditions, time and precautions", () => {
    const alert = buildAlert(hazardEvent(), { timezone: "America/Edmonton" });
    assert.equal(alert.title, "Extreme heat warning for Calgary");
    assert.equal(alert.severity, "Severe");
    assert.equal(alert.location, "Calgary");
    assert.deepEqual(alert.conditions, [{ label: "Temperature", value: "38 °C" }]);
    assert.match(alert.description, /38 °C was recorded in Calgary, at or above the 35 °C/);
    assert.match(alert.observedAtText, /October 30, 2026/);
    assert.match(alert.observedAtText, /12:00/); // 18:00 UTC = noon in Alberta (MDT)
    assert.ok(alert.precautions.length >= 3);
});

test("dedupe key is stable across redelivery and reprocessing of the same observation", () => {
    const first = buildAlert(hazardEvent({ eventId: "a" }));
    const reprocessed = buildAlert(hazardEvent({ eventId: "b" })); // new hazard id, same observation
    const wind = buildAlert(hazardEvent({ eventId: "c" }, { hazardType: "High wind", windSpeedKmh: 80 }));
    assert.equal(first.dedupeKey, reprocessed.dedupeKey);
    assert.notEqual(first.dedupeKey, wind.dedupeKey);
});

test("each hazard type gets its own template", () => {
    const heat = renderAlertEmail(buildAlert(hazardEvent()));
    const wind = renderAlertEmail(buildAlert(hazardEvent({}, { hazardType: "High wind", windSpeedKmh: 85, temperatureC: undefined })));
    const cold = renderAlertEmail(buildAlert(hazardEvent({}, { hazardType: "Extreme cold", temperatureC: -42 })));
    assert.equal(heat.subject, "[Severe] Extreme heat warning for Calgary");
    assert.match(heat.html, /Extreme heat in Calgary/);
    assert.match(wind.html, /High winds in Calgary/);
    assert.match(wind.text, /Wind speed: 85 km\/h/);
    assert.match(cold.subject, /^\[Extreme\]/);
    assert.match(cold.text, /frostbite/);
    for (const email of [heat, wind, cold]) {
        assert.match(email.text, /Recommended safety precautions/);
        assert.match(email.html, /<li>/);
    }
});

test("user-supplied text is escaped in HTML and newlines are removed from the subject", () => {
    const email = renderAlertEmail(buildAlert(hazardEvent({}, { location: "<script>alert(1)</script>\nBcc: x@y.z" })), { recipientName: "<b>Eze</b>" });
    assert.ok(!email.html.includes("<script>"));
    assert.ok(email.html.includes("&lt;script&gt;"));
    assert.ok(email.html.includes("&lt;b&gt;Eze&lt;/b&gt;"));
    assert.ok(!/[\r\n]/.test(email.subject));
});

test("invalid events are rejected with a reason", () => {
    assert.equal(validateHazardEvent(hazardEvent()), null);
    assert.match(validateHazardEvent({ eventType: "WeatherDataReceived" }), /Unexpected eventType/);
    assert.match(validateHazardEvent(hazardEvent({}, { observedAt: "yesterday" })), /observedAt/);
    assert.match(validateHazardEvent(hazardEvent({}, { location: " " })), /location/);
});

test("test email renders", () => {
    const email = renderTestEmail({ dashboardUrl: "http://localhost:5173" });
    assert.equal(email.subject, "Weather Sentry test notification");
    assert.match(email.html, /Email alerts are working/);
});
