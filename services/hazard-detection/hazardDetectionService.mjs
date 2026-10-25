
import { Kafka } from "kafkajs";
import { processWeatherEvent } from "./processWeatherEvent.mjs";

const kafka = new Kafka({
    clientId: "weather-sentry-hazard-detection",
    brokers: ["localhost:9092"]
});

const consumer = kafka.consumer({
    groupId: "hazard-detection-group"
});

const producer = kafka.producer();

async function start() {
    await producer.connect();
    await consumer.connect();

    await consumer.subscribe({
        topic: "weather-data-received",
        fromBeginning: true
    });

    console.log("Hazard Detection is listening for weather events...");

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
                        topic: "hazard-detected",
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

start().catch(error => {
    console.error("Hazard Detection service failed:", error);
    process.exitCode = 1;
});
