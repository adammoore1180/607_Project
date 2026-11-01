import { withRetry } from "./retry.mjs";
import { maskEmail, silentLogger } from "./logger.mjs";

const EMAIL_PATTERN = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
export const isValidEmail = value => typeof value === "string" && value.length <= 254 && EMAIL_PATTERN.test(value);

// Reusable email sender. Any part of the backend can call send(); it handles validation,
// retries for temporary failures and logs every attempt. It knows nothing about weather.
export class EmailService {
    constructor({ provider, from, replyTo, retry = {}, logger = silentLogger, sleepFn }) {
        if (!provider?.send) throw new Error("EmailService needs a provider with a send() method.");
        this.provider = provider;
        this.from = from;
        this.replyTo = replyTo;
        this.retry = retry;
        this.logger = logger;
        this.sleepFn = sleepFn;
    }

    /**
     * @param {object} message { to, subject, html, text, idempotencyKey?, headers? }
     * @param {object} [options] { onAttempt(attemptInfo) } called after every attempt
     * @returns {Promise<{ providerMessageId, attempts, provider }>}
     */
    async send(message, { onAttempt } = {}) {
        const { to, subject, html, text } = message;
        if (!isValidEmail(to)) throw Object.assign(new Error(`Invalid recipient address "${to}"`), { transient: false });
        if (!subject || (!html && !text)) throw Object.assign(new Error("An email needs a subject and a body."), { transient: false });

        const recipient = maskEmail(to);
        const { result, attempts } = await withRetry(
            () => this.provider.send({ ...message, from: this.from, replyTo: this.replyTo }),
            {
                ...this.retry,
                sleepFn: this.sleepFn,
                onAttempt: async info => {
                    if (info.outcome === "success") {
                        this.logger.info("email.attempt.succeeded", { provider: this.provider.name, to: recipient, attempt: info.attempt, providerMessageId: info.result?.providerMessageId });
                    } else {
                        this.logger.warn(info.outcome === "retry" ? "email.attempt.failed_will_retry" : "email.attempt.failed", {
                            provider: this.provider.name, to: recipient, attempt: info.attempt,
                            transient: info.retryable, retryInMs: info.delayMs || undefined,
                            statusCode: info.error?.statusCode, error: info.error?.message
                        });
                    }
                    await onAttempt?.({ ...info, provider: this.provider.name });
                }
            }
        );
        return { providerMessageId: result?.providerMessageId, attempts, provider: this.provider.name };
    }
}
