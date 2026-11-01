import { EmailDeliveryError, isTransientHttpStatus, isTransientNetworkError, parseRetryAfter } from "./errors.mjs";

// SendGrid and Resend are plain HTTPS APIs, so they are called with fetch instead of extra SDKs.

async function postJson({ provider, url, apiKey, body, headers = {}, fetchFn = fetch, timeoutMs = 15_000 }) {
    let response;
    try {
        response = await fetchFn(url, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}`, ...headers },
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(timeoutMs)
        });
    } catch (error) {
        throw new EmailDeliveryError(`${provider} request failed: ${error.message}`, {
            provider, transient: isTransientNetworkError(error) || error?.name === "TypeError", code: error?.code, cause: error
        });
    }
    const raw = await response.text().catch(() => "");
    if (!response.ok) {
        throw new EmailDeliveryError(`${provider} responded ${response.status}: ${raw.slice(0, 300)}`, {
            provider,
            transient: isTransientHttpStatus(response.status),
            statusCode: response.status,
            retryAfterMs: parseRetryAfter(response.headers.get("retry-after"))
        });
    }
    let json = {};
    try { json = raw ? JSON.parse(raw) : {}; } catch { /* SendGrid returns an empty 202 body */ }
    return { response, json };
}

function parseAddress(value) {
    // "Weather Sentry <alerts@example.com>" -> { name, email }
    const match = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(value || "");
    return match ? { name: match[1] || undefined, email: match[2] } : { email: value };
}

export function createSendGridProvider({ apiKey }, { fetchFn } = {}) {
    return {
        name: "sendgrid",
        async send({ from, to, replyTo, subject, html, text, idempotencyKey }) {
            const body = {
                personalizations: [{ to: [{ email: to }] }],
                from: parseAddress(from),
                subject,
                content: [{ type: "text/plain", value: text }, { type: "text/html", value: html }],
                custom_args: idempotencyKey ? { notification_key: idempotencyKey } : undefined
            };
            if (replyTo) body.reply_to = parseAddress(replyTo);
            const { response } = await postJson({ provider: "sendgrid", url: "https://api.sendgrid.com/v3/mail/send", apiKey, body, fetchFn });
            return { providerMessageId: response.headers.get("x-message-id") || undefined };
        }
    };
}

export function createResendProvider({ apiKey }, { fetchFn } = {}) {
    return {
        name: "resend",
        async send({ from, to, replyTo, subject, html, text, idempotencyKey }) {
            const body = { from, to: [to], subject, html, text };
            if (replyTo) body.reply_to = replyTo;
            // Resend drops a repeated request with the same Idempotency-Key, which protects
            // against a duplicate email if a retry happens after a send that actually succeeded.
            const headers = idempotencyKey ? { "Idempotency-Key": idempotencyKey.slice(0, 256) } : {};
            const { json } = await postJson({ provider: "resend", url: "https://api.resend.com/emails", apiKey, body, headers, fetchFn });
            return { providerMessageId: json.id };
        }
    };
}
