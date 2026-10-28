
import { Kafka } from "kafkajs";

const kafka = new Kafka({
    clientId: "weather-sentry-test-producer",
    brokers: ["localhost:9092"]
});

const producer = kafka.producer();

const weatherEvent = {
    eventType: "WeatherDataReceived",
    source: "simulation",
    eventId: crypto.randomUUID(),
    data: {
        location: "Calgary",
        temperatureC: 38,
        windSpeedKmh: 80,
        observedAt: new Date().toISOString()
    }
};

try {
    await producer.connect();

    await producer.send({
        topic: "weather.data.received",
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
