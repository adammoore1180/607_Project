// Every provider turns its own failures into an EmailDeliveryError so the retry logic
// only has to ask one question: is this worth trying again?

export class EmailDeliveryError extends Error {
    constructor(message, { transient = false, provider, statusCode, code, retryAfterMs, cause } = {}) {
        super(message);
        this.name = "EmailDeliveryError";
        this.transient = transient;
        this.provider = provider;
        this.statusCode = statusCode;
        this.code = code;
        this.retryAfterMs = retryAfterMs;
        if (cause) this.cause = cause;
    }
}

// Network-level failures are almost always temporary.
const TRANSIENT_NETWORK_CODES = new Set([
    "ECONNRESET", "ECONNREFUSED", "ETIMEDOUT", "ESOCKET", "ECONNECTION", "EDNS",
    "ENOTFOUND", "EAI_AGAIN", "EPIPE", "EHOSTUNREACH", "ENETUNREACH", "UND_ERR_CONNECT_TIMEOUT",
    "UND_ERR_SOCKET", "ABORT_ERR"
]);

export function isTransientNetworkError(error) {
    const code = error?.code || error?.cause?.code;
    return TRANSIENT_NETWORK_CODES.has(code) || error?.name === "AbortError" || error?.name === "TimeoutError";
}

// HTTP APIs (SendGrid, Resend): 408, 429 and 5xx are temporary; other 4xx mean the
// request itself is wrong (bad key, bad address) and repeating it will not help.
export function isTransientHttpStatus(status) {
    return status === 408 || status === 429 || (status >= 500 && status <= 599);
}

export function parseRetryAfter(headerValue) {
    if (!headerValue) return undefined;
    const seconds = Number(headerValue);
    if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
    const date = Date.parse(headerValue);
    return Number.isFinite(date) ? Math.max(0, date - Date.now()) : undefined;
}
