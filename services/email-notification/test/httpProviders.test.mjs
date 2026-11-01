import test from "node:test";
import assert from "node:assert/strict";
import { createResendProvider, createSendGridProvider } from "../src/providers/httpProviders.mjs";
import { EmailService } from "../src/emailService.mjs";

const message = { to: "ada@example.com", subject: "Hi", html: "<p>Hi</p>", text: "Hi", idempotencyKey: "obs-1:extreme-heat:ada@example.com" };

function fakeFetch(responses) {
    const calls = [];
    const fn = async (url, init) => {
        calls.push({ url, init, body: JSON.parse(init.body) });
        const r = responses[Math.min(calls.length - 1, responses.length - 1)];
        if (r instanceof Error) throw r;
        return new Response(r.body ?? "", { status: r.status, headers: r.headers });
    };
    fn.calls = calls;
    return fn;
}

test("SendGrid: sends the expected payload and returns the message id", async () => {
    const fetchFn = fakeFetch([{ status: 202, headers: { "x-message-id": "sg-123" } }]);
    const provider = createSendGridProvider({ apiKey: "SG.key" }, { fetchFn });
    const result = await provider.send({ ...message, from: "Weather Sentry <alerts@x.org>" });
    const call = fetchFn.calls[0];
    assert.equal(call.url, "https://api.sendgrid.com/v3/mail/send");
    assert.equal(call.init.headers.Authorization, "Bearer SG.key");
    assert.deepEqual(call.body.from, { name: "Weather Sentry", email: "alerts@x.org" });
    assert.deepEqual(call.body.personalizations, [{ to: [{ email: "ada@example.com" }] }]);
    assert.equal(result.providerMessageId, "sg-123");
});

test("Resend: sends an Idempotency-Key so a retried request cannot create a second email", async () => {
    const fetchFn = fakeFetch([{ status: 200, body: JSON.stringify({ id: "re_1" }) }]);
    const provider = createResendProvider({ apiKey: "re_key" }, { fetchFn });
    const result = await provider.send({ ...message, from: "alerts@x.org" });
    assert.equal(fetchFn.calls[0].init.headers["Idempotency-Key"], message.idempotencyKey);
    assert.deepEqual(fetchFn.calls[0].body.to, ["ada@example.com"]);
    assert.equal(result.providerMessageId, "re_1");
});

test("429 and 5xx are retried, honouring Retry-After; 401 is not", async () => {
    const fetchFn = fakeFetch([{ status: 429, headers: { "retry-after": "2" } }, { status: 503 }, { status: 200, body: "{\"id\":\"ok\"}" }]);
    const waits = [];
    const service = new EmailService({ provider: createResendProvider({ apiKey: "k" }, { fetchFn }), from: "a@x.org", retry: { maxAttempts: 3, baseDelayMs: 10 }, sleepFn: async ms => waits.push(ms) });
    const result = await service.send(message);
    assert.equal(result.attempts, 3);
    assert.ok(waits[0] >= 2000);

    const authFail = fakeFetch([{ status: 401, body: "{\"message\":\"bad key\"}" }]);
    const failing = new EmailService({ provider: createSendGridProvider({ apiKey: "bad" }, { fetchFn: authFail }), from: "a@x.org", retry: { maxAttempts: 3 }, sleepFn: async () => {} });
    await assert.rejects(failing.send(message), err => err.transient === false && err.statusCode === 401 && err.attempts === 1);
    assert.equal(authFail.calls.length, 1);
});

test("network failures are temporary", async () => {
    const fetchFn = fakeFetch([Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNRESET" } }), { status: 202 }]);
    const service = new EmailService({ provider: createSendGridProvider({ apiKey: "k" }, { fetchFn }), from: "a@x.org", retry: { maxAttempts: 2 }, sleepFn: async () => {} });
    assert.equal((await service.send(message)).attempts, 2);
});

test("invalid recipient is rejected before calling the provider", async () => {
    const fetchFn = fakeFetch([{ status: 202 }]);
    const service = new EmailService({ provider: createSendGridProvider({ apiKey: "k" }, { fetchFn }), from: "a@x.org" });
    await assert.rejects(service.send({ ...message, to: "not-an-email" }), /Invalid recipient/);
    assert.equal(fetchFn.calls.length, 0);
});
