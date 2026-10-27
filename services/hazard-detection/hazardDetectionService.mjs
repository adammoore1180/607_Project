
import { Kafka } from "kafkajs";
import { processWeatherEvent } from "./processWeatherEvent.mjs";

const kafka = new Kafka({
    clientId: "weather-sentry-hazard-detection",
    brokers: (process.env.KAFKA_BROKERS || "localhost:9092").split(",")
});

const consumer = kafka.consumer({
    groupId: "hazard-detection-group"
});

const producer = kafka.producer();

let shuttingDown = false;
let producerConnected = false;
let consumerConnected = false;
let consumerStarted = false;

async function shutdown(signal) {
    if (shuttingDown) {
        return;
    }

    shuttingDown = true;
    console.log(`\n${signal} received. Shutting down...`);

    if (consumerStarted) {
        try {
            await consumer.stop();
            console.log("Consumer stopped.");
        } catch (error) {
            console.error("Error stopping consumer:", error);
        }
    }

    if (consumerConnected) {
        try {
            await consumer.disconnect();
            console.log("Consumer disconnected.");
        } catch (error) {
            console.error("Error disconnecting consumer:", error);
        }
    }

    if (producerConnected) {
        try {
            await producer.disconnect();
            console.log("Producer disconnected.");
        } catch (error) {
            console.error("Error disconnecting producer:", error);
        }
    }

    console.log("Shutdown complete.");
}

process.once("SIGINT", () => {
    shutdown("SIGINT").catch(error => {
        console.error("Shutdown failed:", error);
        process.exitCode = 1;
    });
});

process.once("SIGTERM", () => {
    shutdown("SIGTERM").catch(error => {
        console.error("Shutdown failed:", error);
        process.exitCode = 1;
    });
});

async function start() {
    await producer.connect();
    producerConnected = true;

    await consumer.connect();
    consumerConnected = true;

    // Topic created by infra/kafka/create-topics.sh; the API publishes demo weather here.
    await consumer.subscribe({
        topic: "weather.observations.raw",
        fromBeginning: true
    });

    console.log("Hazard Detection is listening for weather events...");

    consumerStarted = true;

    await consumer.run({
        eachMessage: async ({ message }) => {
            try {
                const weatherEvent = JSON.parse(
                    message.value.toString()
                );

                console.log("Received weather event:", weatherEvent);

                const hazardEvents = processWeatherEvent(weatherEvent);

                for (const hazardEvent of hazardEvents) {
                    await producer.send({
                        topic: "hazards.detected",
                        messages: [
                            {
                                key: hazardEvent.data.location,
                                value: JSON.stringify(hazardEvent)
                            }
                        ]
                    });

                    console.log(
                        "Published hazard:",
                        hazardEvent.data.hazardType
                    );
                }

                if (hazardEvents.length === 0) {
                    console.log("No hazards detected.");
                }
            } catch (error) {
                console.error("Failed to process weather event:", error);
                throw error;
            }
        }
    });
}

start().catch(async error => {
    console.error("Hazard Detection service failed:", error);

    await shutdown("Startup failure");
    process.exitCode = 1;
});
