import test from "node:test";
import assert from "node:assert/strict";
import { backoffDelay, withRetry } from "../src/retry.mjs";
import { EmailDeliveryError, isTransientHttpStatus, parseRetryAfter } from "../src/providers/errors.mjs";
import { classifySmtpError } from "../src/providers/smtpProvider.mjs";

const noSleep = async () => {};

test("retries temporary failures and then succeeds", async () => {
    let calls = 0;
    const outcomes = [];
    const { result, attempts } = await withRetry(async () => {
        calls++;
        if (calls < 3) throw new EmailDeliveryError("busy", { transient: true });
        return "ok";
    }, { maxAttempts: 3, sleepFn: noSleep, onAttempt: i => outcomes.push(i.outcome) });
    assert.equal(result, "ok");
    assert.equal(attempts, 3);
    assert.deepEqual(outcomes, ["retry", "retry", "success"]);
});

test("does not retry permanent failures", async () => {
    let calls = 0;
    await assert.rejects(withRetry(async () => {
        calls++;
        throw new EmailDeliveryError("bad address", { transient: false });
    }, { maxAttempts: 5, sleepFn: noSleep }), err => err.attempts === 1);
    assert.equal(calls, 1);
});

test("gives up after maxAttempts and reports how many were made", async () => {
    await assert.rejects(withRetry(async () => {
        throw new EmailDeliveryError("down", { transient: true });
    }, { maxAttempts: 3, sleepFn: noSleep }), err => err.attempts === 3);
});

test("an error while recording a success does not trigger a second send", async () => {
    let calls = 0;
    await assert.rejects(withRetry(async () => { calls++; return "sent"; }, {
        maxAttempts: 3, sleepFn: noSleep,
        onAttempt: i => { if (i.outcome === "success") throw new Error("log table down"); }
    }), /log table down/);
    assert.equal(calls, 1);
});

test("backoff grows exponentially and respects the cap", () => {
    const opts = { baseDelayMs: 1000, maxDelayMs: 5000, random: () => 0 };
    assert.deepEqual([1, 2, 3, 4].map(a => backoffDelay(a, opts)), [1000, 2000, 4000, 5000]);
});

test("waits at least as long as Retry-After asks", async () => {
    const delays = [];
    let calls = 0;
    await withRetry(async () => {
        if (calls++ === 0) throw new EmailDeliveryError("rate limited", { transient: true, retryAfterMs: 7000 });
        return "ok";
    }, { baseDelayMs: 100, maxDelayMs: 30000, sleepFn: async ms => delays.push(ms) });
    assert.deepEqual(delays, [7000]);
});

test("HTTP and SMTP errors are classified as temporary or permanent", () => {
    assert.equal(isTransientHttpStatus(429), true);
    assert.equal(isTransientHttpStatus(503), true);
    assert.equal(isTransientHttpStatus(400), false);
    assert.equal(isTransientHttpStatus(401), false);
    assert.equal(classifySmtpError({ responseCode: 421, message: "try later" }).transient, true);
    assert.equal(classifySmtpError({ responseCode: 550, message: "no such user" }).transient, false);
    assert.equal(classifySmtpError({ code: "EAUTH", message: "bad login" }).transient, false);
    assert.equal(classifySmtpError({ code: "ECONNREFUSED", message: "refused" }).transient, true);
    assert.equal(parseRetryAfter("3"), 3000);
});

test("a 4xx reply on a recipient (EENVELOPE) is still treated as temporary", () => {
    assert.equal(classifySmtpError({ code: "EENVELOPE", responseCode: 421, message: "try later" }).transient, true);
    assert.equal(classifySmtpError({ code: "EENVELOPE", responseCode: 550, message: "no such user" }).transient, false);
    assert.equal(classifySmtpError({ code: "EENVELOPE", message: "no recipients" }).transient, false);
});
