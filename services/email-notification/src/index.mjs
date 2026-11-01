// Entry point: wires config, database, email provider, Kafka consumer and admin API.
import pg from "pg";
import { describeConfig, loadConfig } from "./config.mjs";
import { createLogger } from "./logger.mjs";
import { NotificationRepository } from "./db/repository.mjs";
import { createProvider } from "./providers/index.mjs";
import { EmailService } from "./emailService.mjs";
import { NotificationService } from "./notificationService.mjs";
import { createHazardConsumer } from "./kafkaConsumer.mjs";
import { createHttpApp } from "./http/app.mjs";

const logger = createLogger();

let config;
try {
    config = loadConfig();
} catch (error) {
    logger.error("config.invalid", { problems: error.problems ?? [error.message] });
    process.exit(1);
}
logger.info("service.starting", describeConfig(config));

const pool = new pg.Pool(config.postgres);
const repository = new NotificationRepository(pool);
const provider = createProvider(config);
const emailService = new EmailService({ provider, from: config.email.from, replyTo: config.email.replyTo, retry: config.retry, logger });
const notificationService = new NotificationService({ repository, emailService, logger, settings: config.email });
const consumer = createHazardConsumer({ config, notificationService, logger });

let server;
let stopping = false;

async function shutdown(reason) {
    if (stopping) return;
    stopping = true;
    logger.info("service.stopping", { reason });
    await new Promise(resolve => (server ? server.close(() => resolve()) : resolve()));
    try { await consumer.stop(); } catch (error) { logger.error("kafka.stop_failed", { error: error.message }); }
    try { provider.close?.(); } catch { /* nothing to clean up */ }
    try { await pool.end(); } catch (error) { logger.error("postgres.close_failed", { error: error.message }); }
    logger.info("service.stopped");
}

process.once("SIGINT", () => shutdown("SIGINT").finally(() => process.exit(0)));
process.once("SIGTERM", () => shutdown("SIGTERM").finally(() => process.exit(0)));

try {
    await repository.init();
    logger.info("postgres.ready", { tables: ["notification_subscribers", "email_notifications", "email_delivery_attempts"] });

    if (provider.verify) {
        // Checks the SMTP login early so a wrong password shows up in the logs at startup.
        await provider.verify().then(
            () => logger.info("email.provider.verified", { provider: provider.name }),
            error => logger.warn("email.provider.verify_failed", { provider: provider.name, error: error.message })
        );
    }

    server = createHttpApp({ repository, emailService, config, logger }).listen(config.http.port, () => {
        logger.info("http.listening", { url: `http://localhost:${config.http.port}/health` });
    });

    await consumer.start();
} catch (error) {
    logger.error("service.start_failed", { error: error.message });
    await shutdown("startup failure");
    process.exit(1);
}
