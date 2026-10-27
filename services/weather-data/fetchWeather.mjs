
import { randomUUID } from "node:crypto";
import { Kafka } from "kafkajs";

const url = "https://api.open-meteo.com/v1/forecast?latitude=51.05&longitude=-114.07&current=temperature_2m,wind_speed_10m&wind_speed_unit=kmh&timezone=GMT";

const kafka = new Kafka({
    clientId: "weather-data-service",
    brokers: ["localhost:9092"]
});

const producer = kafka.producer();

async function fetchWeather() {
    const response = await fetch(url);

    if (!response.ok) {
        throw new Error(`Weather API request failed: ${response.status}`);
    }

    const weather = await response.json();

    return {
        eventType: "WeatherDataReceived",
        eventId: randomUUID(),
        data: {
            location: "Calgary",
            temperatureC: weather.current.temperature_2m,
            windSpeedKmh: weather.current.wind_speed_10m,
            observedAt: `${weather.current.time}:00Z`
        }
    };
}

async function main() {
    const weatherEvent = await fetchWeather();

    console.log("Weather retrieved:", weatherEvent);

    await producer.connect();

    try {
        await producer.send({
            topic: "weather.data.received",
            messages: [
                { value: JSON.stringify(weatherEvent) }
            ]
        });

        console.log("Weather event published to Kafka!");
    } finally {
        await producer.disconnect();
    }
}

main().catch(error => {
    console.error("Weather Data service failed:", error);
    process.exitCode = 1;
});
