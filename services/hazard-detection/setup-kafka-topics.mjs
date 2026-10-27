
import { Kafka } from "kafkajs";

const kafka = new Kafka({
    clientId: "weather-sentry-hazard-setup",
    brokers: (process.env.KAFKA_BROKERS || "localhost:9092").split(",")
});

const admin = kafka.admin();

try {
    await admin.connect();

    await admin.createTopics({
        waitForLeaders: true,
        topics: [
            {
                topic: "weather.observations.raw",
                numPartitions: 1,
                replicationFactor: 1
            },
            {
                topic: "hazards.detected",
                numPartitions: 1,
                replicationFactor: 1
            }
        ]
    });

    console.log("Kafka topics are ready!");

    const topics = await admin.listTopics();

    console.log("Available topics:", topics);
} catch (error) {
    console.error("Failed to create Kafka topics:", error);
    process.exitCode = 1;
} finally {
    await admin.disconnect();
}
