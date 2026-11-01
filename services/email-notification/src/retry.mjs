// Retries an async operation with exponential backoff and jitter.
// Only errors marked `transient` are retried; permanent ones fail immediately.

export const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

export function backoffDelay(attempt, { baseDelayMs = 1000, maxDelayMs = 30000, random = Math.random } = {}) {
    // attempt 1 -> ~base, attempt 2 -> ~2x base, attempt 3 -> ~4x base ... capped at maxDelayMs.
    const exponential = baseDelayMs * 2 ** (attempt - 1);
    const jitter = exponential * 0.2 * random();
    return Math.min(maxDelayMs, Math.round(exponential + jitter));
}

export async function withRetry(operation, {
    maxAttempts = 3,
    baseDelayMs = 1000,
    maxDelayMs = 30000,
    isRetryable = error => Boolean(error?.transient),
    onAttempt = () => {},
    sleepFn = sleep,
    random = Math.random
} = {}) {
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        let result;
        try {
            result = await operation(attempt);
        } catch (error) {
            const retryable = isRetryable(error);
            const willRetry = retryable && attempt < maxAttempts;
            const delayMs = willRetry
                ? Math.min(maxDelayMs, Math.max(error?.retryAfterMs ?? 0, backoffDelay(attempt, { baseDelayMs, maxDelayMs, random })))
                : 0;
            await onAttempt({ attempt, outcome: willRetry ? "retry" : "failure", error, retryable, delayMs });
            if (!willRetry) {
                if (error && typeof error === "object") error.attempts = attempt;
                throw error;
            }
            await sleepFn(delayMs);
            continue;
        }
        // Reported outside the try block: a problem while recording a successful attempt
        // must never be mistaken for a failed send and trigger a second email.
        await onAttempt({ attempt, outcome: "success", result });
        return { result, attempts: attempt };
    }
    throw new Error("withRetry: maxAttempts must be at least 1");
}
