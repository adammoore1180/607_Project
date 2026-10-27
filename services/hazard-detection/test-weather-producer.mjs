
import { Kafka } from "kafkajs";

const kafka = new Kafka({
    clientId: "weather-sentry-test-producer",
    brokers: (process.env.KAFKA_BROKERS || "localhost:9092").split(",")
});

const producer = kafka.producer();

const weatherEvent = {
    eventType: "WeatherDataReceived",
    eventId: "weather-test-001",
    data: {
        location: "Calgary",
        temperatureC: 38,
        windSpeedKmh: 80,
        observedAt: new Date().toISOString()
    }
};

try {
    await producer.connect();

    // Same input topic the hazard detection service subscribes to.
    await producer.send({
        topic: "weather.observations.raw",
        messages: [
            {
                key: weatherEvent.data.location,
                value: JSON.stringify(weatherEvent)
            }
        ]
    });

    console.log("Weather event published successfully!");
    console.log(weatherEvent);
} catch (error) {
    console.error("Failed to publish weather event:", error);
    process.exitCode = 1;
} finally {
    await producer.disconnect();
}
