import { Kafka, logLevel } from "kafkajs";

// Listens to hazards.detected (published by services/hazard-detection) and hands each
// event to the NotificationService. Uses its own consumer group, so warning-storage
// keeps receiving every event as before.
export function createHazardConsumer({ config, notificationService, logger }) {
    const kafka = new Kafka({
        clientId: "weather-sentry-email-notification",
        brokers: config.kafka.brokers,
        logLevel: logLevel.WARN
    });
    const consumer = kafka.consumer({ groupId: config.kafka.groupId });
    let running = false;

    return {
        async start() {
            await consumer.connect();
            await consumer.subscribe({ topic: config.kafka.topic, fromBeginning: config.kafka.fromBeginning });
            running = true;
            logger.info("kafka.listening", { topic: config.kafka.topic, groupId: config.kafka.groupId });
            await consumer.run({
                eachMessage: async ({ topic, partition, message }) => {
                    let event;
                    try {
                        event = JSON.parse(message.value?.toString() ?? "");
                    } catch {
                        // A malformed message is logged and skipped rather than retried forever.
                        logger.warn("kafka.message.unparseable", { topic, partition, offset: message.offset });
                        return;
                    }
                    // Database errors propagate so kafkajs retries this message.
                    await notificationService.handleHazardEvent(event);
                }
            });
        },
        async stop() {
            if (!running) return;
            running = false;
            await consumer.disconnect();
        }
    };
}
