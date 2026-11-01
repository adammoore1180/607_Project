import express from "express";
import { timingSafeEqual } from "node:crypto";
import { isValidEmail } from "../emailService.mjs";
import { renderTestEmail } from "../templates/index.mjs";

// Small admin API for managing who receives alerts and checking delivery history.
// It listens on 127.0.0.1 only (see docker-compose.email.yml). Set EMAIL_ADMIN_TOKEN to
// also require "Authorization: Bearer <token>" on every route except /health.

function requireToken(token) {
    if (!token) return (_req, _res, next) => next();
    const expected = Buffer.from(token);
    return (req, res, next) => {
        const supplied = Buffer.from((req.get("authorization") || "").replace(/^Bearer\s+/i, ""));
        if (supplied.length === expected.length && timingSafeEqual(supplied, expected)) return next();
        res.status(401).json({ error: "Missing or wrong admin token." });
    };
}

function parseSubscriberBody(body, { partial = false } = {}) {
    const errors = [];
    const out = {};
    if (!partial || body.email !== undefined) {
        if (!isValidEmail(body.email)) errors.push("email must be a valid email address.");
        else out.email = body.email;
    }
    if (body.name !== undefined) {
        if (typeof body.name !== "string" || body.name.length > 120) errors.push("name must be text up to 120 characters.");
        else out.name = body.name.trim() || null;
    }
    if (body.emailNotificationsEnabled !== undefined) {
        if (typeof body.emailNotificationsEnabled !== "boolean") errors.push("emailNotificationsEnabled must be true or false.");
        else out.emailNotificationsEnabled = body.emailNotificationsEnabled;
    }
    if (body.locations !== undefined) {
        if (!Array.isArray(body.locations) || body.locations.some(l => typeof l !== "string" || l.length > 120) || body.locations.length > 50) {
            errors.push("locations must be a list of up to 50 location names.");
        } else out.locations = body.locations;
    }
    return { errors, value: out };
}

export function createHttpApp({ repository, emailService, config, logger }) {
    const app = express();
    app.use(express.json({ limit: "20kb" }));

    app.get("/health", async (_req, res) => {
        try {
            await repository.ping();
            res.json({ status: "ok", service: "email-notification", provider: emailService.provider.name });
        } catch {
            res.status(503).json({ status: "degraded", service: "email-notification", error: "Database unreachable" });
        }
    });

    app.use(requireToken(config.http.adminToken));

    app.get("/subscribers", async (_req, res, next) => {
        try { res.json({ data: await repository.listSubscribers() }); } catch (e) { next(e); }
    });

    app.post("/subscribers", async (req, res, next) => {
        const { errors, value } = parseSubscriberBody(req.body ?? {});
        if (errors.length) return res.status(400).json({ errors });
        try {
            const subscriber = await repository.upsertSubscriber(value);
            logger.info("subscriber.saved", { subscriberId: subscriber.id, enabled: subscriber.emailNotificationsEnabled });
            res.status(201).json({ data: subscriber });
        } catch (e) { next(e); }
    });

    app.patch("/subscribers/:id", async (req, res, next) => {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id < 1) return res.status(400).json({ errors: ["id must be a positive whole number."] });
        const body = { ...(req.body ?? {}) };
        delete body.email; // changing the address = delete and re-add, to keep history clear
        const { errors, value } = parseSubscriberBody(body, { partial: true });
        if (errors.length) return res.status(400).json({ errors });
        try {
            const subscriber = await repository.updateSubscriber(id, value);
            if (!subscriber) return res.status(404).json({ error: "Subscriber not found." });
            logger.info("subscriber.updated", { subscriberId: id, enabled: subscriber.emailNotificationsEnabled });
            res.json({ data: subscriber });
        } catch (e) { next(e); }
    });

    app.delete("/subscribers/:id", async (req, res, next) => {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id < 1) return res.status(400).json({ errors: ["id must be a positive whole number."] });
        try {
            if (!(await repository.deleteSubscriber(id))) return res.status(404).json({ error: "Subscriber not found." });
            logger.info("subscriber.deleted", { subscriberId: id });
            res.status(204).end();
        } catch (e) { next(e); }
    });

    // Delivery history: every email, its status and each attempt.
    app.get("/notifications", async (req, res, next) => {
        const status = typeof req.query.status === "string" ? req.query.status : undefined;
        if (status && !["sending", "sent", "failed", "skipped"].includes(status)) {
            return res.status(400).json({ errors: ["status must be sending, sent, failed or skipped."] });
        }
        try { res.json({ data: await repository.listNotifications({ limit: req.query.limit, status }) }); } catch (e) { next(e); }
    });

    // Sends one sample email to check that provider settings work.
    app.post("/notifications/test", async (req, res) => {
        const to = req.body?.to;
        if (!isValidEmail(to)) return res.status(400).json({ errors: ["to must be a valid email address."] });
        const email = renderTestEmail({ dashboardUrl: config.email.dashboardUrl, timezone: config.email.timezone });
        try {
            const result = await emailService.send({ to, ...email });
            res.json({ status: "sent", ...result });
        } catch (error) {
            res.status(502).json({ status: "failed", error: error.message, transient: Boolean(error.transient), attempts: error.attempts ?? 0 });
        }
    });

    app.use((_req, res) => res.status(404).json({ error: "Route not found" }));
    // eslint-disable-next-line no-unused-vars
    app.use((error, _req, res, _next) => {
        if (error?.type === "entity.parse.failed") return res.status(400).json({ error: "Request body must be valid JSON." });
        logger.error("http.error", { error: error.message });
        res.status(500).json({ error: "Request failed; check the email-notification logs." });
    });
    return app;
}
