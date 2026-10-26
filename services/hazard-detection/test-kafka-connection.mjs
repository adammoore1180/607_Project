
import { Kafka } from "kafkajs";

const kafka = new Kafka({
    clientId: "weather-sentry-hazard-detection",
    brokers: ["localhost:9092"]
});

const admin = kafka.admin();

try {
    console.log("Connecting to Kafka...");

    await admin.connect();

    console.log("Successfully connected to Kafka!");

    const topics = await admin.listTopics();

    console.log("Available topics:", topics);
} catch (error) {
    console.error("Kafka connection failed:", error);
    process.exitCode = 1;
} finally {
    await admin.disconnect();
}
