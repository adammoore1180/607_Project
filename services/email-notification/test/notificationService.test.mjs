import test from "node:test";
import assert from "node:assert/strict";
import { EmailService } from "../src/emailService.mjs";
import { NotificationService } from "../src/notificationService.mjs";
import { EmailDeliveryError } from "../src/providers/errors.mjs";
import { loadConfig } from "../src/config.mjs";
import { createLogger } from "../src/logger.mjs";
import { FakeRepository, hazardEvent, noSleep, scriptedProvider } from "./helpers.mjs";

const subscribers = () => [
    { id: 1, email: "ada@example.com", name: "Ada", locations: [] },                       // all locations
    { id: 2, email: "bo@example.com", name: "Bo", locations: ["calgary"] },                // follows Calgary
    { id: 3, email: "cy@example.com", name: "Cy", locations: ["Edmonton"] },               // other city
    { id: 4, email: "di@example.com", name: "Di", locations: [], email_notifications_enabled: false } // opted out
];

function setup({ failures = [], subs = subscribers(), settings = {} } = {}) {
    const repository = new FakeRepository(subs);
    const provider = scriptedProvider(failures);
    const emailService = new EmailService({ provider, from: "Weather Sentry <alerts@test.local>", retry: { maxAttempts: 3, baseDelayMs: 1 }, sleepFn: noSleep });
    const service = new NotificationService({ repository, emailService, settings });
    return { repository, provider, service };
}

test("emails only enabled subscribers who follow the location", async () => {
    const { provider, service } = setup();
    const outcome = await service.handleHazardEvent(hazardEvent());
    assert.deepEqual(provider.sent.map(m => m.to).sort(), ["ada@example.com", "bo@example.com"]);
    assert.deepEqual(outcome.summary, { sent: 2 });
    assert.equal(provider.sent[0].subject, "[Severe] Extreme heat warning for Calgary");
});

test("the same alert is never emailed twice to the same person", async () => {
    const { provider, service } = setup();
    await service.handleHazardEvent(hazardEvent());
    const redelivered = await service.handleHazardEvent(hazardEvent());
    const reprocessed = await service.handleHazardEvent(hazardEvent({ eventId: "hazard-new-id" }));
    assert.equal(provider.sent.length, 2);
    assert.deepEqual(redelivered.summary, { duplicate: 2 });
    assert.deepEqual(reprocessed.summary, { duplicate: 2 });
});

test("a different hazard from the same observation is a separate alert", async () => {
    const { provider, service } = setup();
    await service.handleHazardEvent(hazardEvent());
    await service.handleHazardEvent(hazardEvent({ eventId: "hazard-2" }, { hazardType: "High wind", windSpeedKmh: 80 }));
    assert.equal(provider.sent.length, 4);
});

test("temporary failures are retried and every attempt is logged", async () => {
    const busy = new EmailDeliveryError("421 try later", { transient: true, statusCode: 421 });
    const { provider, repository, service } = setup({ failures: [busy], subs: [subscribers()[0]] });
    const outcome = await service.handleHazardEvent(hazardEvent());
    assert.equal(outcome.results[0].status, "sent");
    assert.equal(outcome.results[0].attempts, 2);
    assert.equal(provider.calls, 2);
    assert.deepEqual(repository.attempts.map(a => a.outcome), ["retry", "success"]);
    assert.equal(repository.attempts[0].statusCode, 421);
});

test("permanent failure is stored as failed without retrying and does not throw", async () => {
    const rejected = new EmailDeliveryError("550 mailbox unavailable", { transient: false });
    const { provider, repository, service } = setup({ failures: [rejected], subs: [subscribers()[0]] });
    const outcome = await service.handleHazardEvent(hazardEvent());
    assert.equal(outcome.results[0].status, "failed");
    assert.equal(provider.calls, 1);
    const row = repository.rowById(outcome.results[0].notificationId);
    assert.equal(row.status, "failed");
    assert.equal(row.retryable, false);
    assert.match(row.error, /550/);
});

test("a delivery that failed temporarily is attempted again if the alert arrives again", async () => {
    const down = new EmailDeliveryError("timeout", { transient: true });
    const { provider, service } = setup({ failures: [down, down, down], subs: [subscribers()[0]] });
    const first = await service.handleHazardEvent(hazardEvent());
    assert.equal(first.results[0].status, "failed");
    const second = await service.handleHazardEvent(hazardEvent());
    assert.equal(second.results[0].status, "sent");
    assert.equal(provider.sent.length, 1);
});

test("optional time window suppresses repeat alerts for the same city and hazard", async () => {
    const { provider, service } = setup({ subs: [subscribers()[0]], settings: { dedupWindowMinutes: 60 } });
    await service.handleHazardEvent(hazardEvent());
    const resubmitted = await service.handleHazardEvent(hazardEvent({ eventId: "h2", sourceEventId: "weather-2" }));
    assert.equal(provider.sent.length, 1);
    assert.equal(resubmitted.results[0].status, "skipped");
});

test("alerts below the minimum severity are not sent", async () => {
    const { provider, service } = setup({ settings: { minSeverity: "Extreme" } });
    const outcome = await service.handleHazardEvent(hazardEvent());
    assert.equal(outcome.status, "below_min_severity");
    assert.equal(provider.sent.length, 0);
});

test("malformed events are ignored without throwing", async () => {
    const { provider, service } = setup();
    const outcome = await service.handleHazardEvent({ eventType: "HazardDetected", data: {} });
    assert.equal(outcome.status, "ignored");
    assert.equal(provider.sent.length, 0);
});

test("configuration requires credentials for the chosen provider and never logs secrets", () => {
    assert.throws(() => loadConfig({ EMAIL_PROVIDER: "sendgrid" }), /SENDGRID_API_KEY is required/);
    assert.throws(() => loadConfig({ EMAIL_PROVIDER: "carrier-pigeon" }), /EMAIL_PROVIDER must be one of/);
    assert.equal(loadConfig({}).email.provider, "console");

    const lines = [];
    createLogger({ write: l => lines.push(l) }).info("x", { smtpPass: "hunter2", apiKey: "sk-123", nested: { authorization: "Bearer t" } });
    assert.ok(!lines[0].includes("hunter2") && !lines[0].includes("sk-123") && !lines[0].includes("Bearer t"));
});
