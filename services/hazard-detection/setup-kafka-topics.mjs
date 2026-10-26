
import { Kafka } from "kafkajs";

const kafka = new Kafka({
    clientId: "weather-sentry-hazard-setup",
    brokers: ["localhost:9092"]
});

const admin = kafka.admin();

try {
    await admin.connect();

    await admin.createTopics({
        waitForLeaders: true,
        topics: [
            {
                topic: "weather-data-received",
                numPartitions: 1,
                replicationFactor: 1
            },
            {
                topic: "hazard-detected",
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
