// Reads every setting from environment variables so no credential ever lives in code.
// Locally: copy .env.example to .env in this folder (it is git-ignored).
// In Docker: docker-compose.email.yml passes the same variables in.

export const SUPPORTED_PROVIDERS = ["console", "smtp", "sendgrid", "resend"];
export const SEVERITY_LEVELS = ["Moderate", "Severe", "Extreme"];

function toNumber(value, fallback) {
    if (value === undefined || value === null || String(value).trim() === "") return fallback;
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
}

function toBool(value, fallback = false) {
    if (value === undefined || value === "") return fallback;
    return ["1", "true", "yes", "on"].includes(String(value).toLowerCase());
}

export function loadConfig(env = process.env) {
    const config = {
        kafka: {
            brokers: (env.KAFKA_BROKERS || "localhost:9092").split(",").map(s => s.trim()).filter(Boolean),
            topic: env.EMAIL_HAZARD_TOPIC || "hazards.detected",
            groupId: env.EMAIL_CONSUMER_GROUP || "email-notification-group",
            // false = only hazards detected after the service first starts are emailed,
            // so a new deployment does not mail out a week of old detections.
            fromBeginning: toBool(env.EMAIL_CONSUME_FROM_BEGINNING, false)
        },
        postgres: {
            host: env.POSTGRES_HOST || "127.0.0.1",
            port: toNumber(env.POSTGRES_PORT, 5432),
            user: env.POSTGRES_USER,
            password: env.POSTGRES_PASSWORD,
            database: env.POSTGRES_DB
        },
        http: {
            port: toNumber(env.EMAIL_SERVICE_PORT, 3002),
            adminToken: env.EMAIL_ADMIN_TOKEN || ""
        },
        email: {
            provider: (env.EMAIL_PROVIDER || "console").trim().toLowerCase(),
            from: env.EMAIL_FROM || "Weather Sentry <alerts@weather-sentry.local>",
            replyTo: env.EMAIL_REPLY_TO || undefined,
            timezone: env.EMAIL_TIMEZONE || "America/Edmonton",
            dashboardUrl: env.EMAIL_DASHBOARD_URL || "http://localhost:5173",
            minSeverity: env.EMAIL_MIN_SEVERITY || "Moderate",
            // Optional extra guard: skip the same hazard type for the same location and
            // recipient within this many minutes. 0 turns it off.
            dedupWindowMinutes: toNumber(env.EMAIL_DEDUP_WINDOW_MINUTES, 0)
        },
        retry: {
            maxAttempts: toNumber(env.EMAIL_MAX_ATTEMPTS, 3),
            baseDelayMs: toNumber(env.EMAIL_RETRY_BASE_DELAY_MS, 1000),
            maxDelayMs: toNumber(env.EMAIL_RETRY_MAX_DELAY_MS, 30000)
        },
        smtp: {
            host: env.SMTP_HOST,
            port: toNumber(env.SMTP_PORT, 587),
            secure: toBool(env.SMTP_SECURE, false),
            user: env.SMTP_USER || undefined,
            pass: env.SMTP_PASS || undefined
        },
        sendgrid: { apiKey: env.SENDGRID_API_KEY },
        resend: { apiKey: env.RESEND_API_KEY }
    };
    validateConfig(config);
    return config;
}

export function validateConfig(config) {
    const problems = [];
    const { provider } = config.email;
    if (!SUPPORTED_PROVIDERS.includes(provider)) {
        problems.push(`EMAIL_PROVIDER must be one of ${SUPPORTED_PROVIDERS.join(", ")} (got "${provider}").`);
    }
    if (provider === "smtp" && !config.smtp.host) problems.push("SMTP_HOST is required when EMAIL_PROVIDER=smtp.");
    if (provider === "sendgrid" && !config.sendgrid.apiKey) problems.push("SENDGRID_API_KEY is required when EMAIL_PROVIDER=sendgrid.");
    if (provider === "resend" && !config.resend.apiKey) problems.push("RESEND_API_KEY is required when EMAIL_PROVIDER=resend.");
    if (!SEVERITY_LEVELS.includes(config.email.minSeverity)) {
        problems.push(`EMAIL_MIN_SEVERITY must be one of ${SEVERITY_LEVELS.join(", ")}.`);
    }
    if (!Number.isInteger(config.retry.maxAttempts) || config.retry.maxAttempts < 1) {
        problems.push("EMAIL_MAX_ATTEMPTS must be a whole number of at least 1.");
    }
    if (problems.length) {
        const error = new Error(`Invalid email-notification configuration:\n - ${problems.join("\n - ")}`);
        error.problems = problems;
        throw error;
    }
}

// Safe summary for startup logs: shows which settings are in use, never the secrets.
export function describeConfig(config) {
    return {
        provider: config.email.provider,
        from: config.email.from,
        kafkaTopic: config.kafka.topic,
        kafkaGroup: config.kafka.groupId,
        postgres: `${config.postgres.host}:${config.postgres.port}/${config.postgres.database}`,
        smtpHost: config.email.provider === "smtp" ? `${config.smtp.host}:${config.smtp.port}` : undefined,
        smtpAuth: config.email.provider === "smtp" ? Boolean(config.smtp.user) : undefined,
        apiKeyConfigured: config.email.provider === "sendgrid" ? Boolean(config.sendgrid.apiKey)
            : config.email.provider === "resend" ? Boolean(config.resend.apiKey) : undefined,
        maxAttempts: config.retry.maxAttempts,
        adminTokenRequired: Boolean(config.http.adminToken)
    };
}
