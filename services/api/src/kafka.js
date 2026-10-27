import { Kafka } from "kafkajs";

const kafka = new Kafka({
    clientId: "weather-sentry-api",
    brokers: (process.env.KAFKA_BROKERS || "localhost:9092").split(",")
});

const producer = kafka.producer();
export async function connectKafka() {
    await producer.connect();
    console.log("Kafka producer is connected.");
}

export async function sendWeatherEvent(event) {
    await producer.send({
        topic: "weather.observations.raw",
        messages: [{ key: event.data.location, value: JSON.stringify(event) }]
    });
}

export async function disconnectKafka() {
    await producer.disconnect();
}
