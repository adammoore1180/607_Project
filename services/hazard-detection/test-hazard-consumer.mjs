
import { Kafka } from "kafkajs";

const kafka = new Kafka({
    clientId: "weather-sentry-hazard-verification",
    brokers: ["localhost:9092"]
});

const consumer = kafka.consumer({
    groupId: "hazard-verification-group"
});

try {
    await consumer.connect();

    await consumer.subscribe({
        topic: "hazards.detected",
        fromBeginning: true
    });

    console.log("Waiting for published hazard events...");

    await consumer.run({
        eachMessage: async ({ message }) => {
            const hazardEvent = JSON.parse(
                message.value.toString()
            );

            console.log("Verified hazard event:", hazardEvent);
        }
    });
} catch (error) {
    console.error("Verification consumer failed:", error);
    process.exitCode = 1;
}
