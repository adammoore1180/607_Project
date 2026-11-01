// One JSON object per line, so `docker compose logs email-notification` stays searchable.
// Values under secret-looking keys are masked before anything is printed.

const SECRET_KEY = /pass|secret|token|api[_-]?key|authorization/i;

function redact(value, depth = 0) {
    if (depth > 6 || value === null || typeof value !== "object") return value;
    if (value instanceof Error) return { name: value.name, message: value.message, code: value.code };
    if (Array.isArray(value)) return value.map(v => redact(v, depth + 1));
    const out = {};
    for (const [key, v] of Object.entries(value)) {
        out[key] = SECRET_KEY.test(key) && v ? "[redacted]" : redact(v, depth + 1);
    }
    return out;
}

export function maskEmail(email) {
    if (typeof email !== "string" || !email.includes("@")) return email;
    const [name, domain] = email.split("@");
    return `${name.slice(0, 2)}***@${domain}`;
}

export function createLogger({ service = "email-notification", write = line => console.log(line), level = process.env.LOG_LEVEL || "info" } = {}) {
    const order = { debug: 10, info: 20, warn: 30, error: 40 };
    const min = order[level] ?? 20;
    const log = (lvl, event, fields = {}) => {
        if ((order[lvl] ?? 20) < min) return;
        write(JSON.stringify({ time: new Date().toISOString(), level: lvl, service, event, ...redact(fields) }));
    };
    return {
        debug: (event, fields) => log("debug", event, fields),
        info: (event, fields) => log("info", event, fields),
        warn: (event, fields) => log("warn", event, fields),
        error: (event, fields) => log("error", event, fields)
    };
}

export const silentLogger = { debug() {}, info() {}, warn() {}, error() {} };
