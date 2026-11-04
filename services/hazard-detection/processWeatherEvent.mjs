import { randomUUID } from "node:crypto";
import { detectHazards } from "./detectHazards.mjs";

export function processWeatherEvent(event) {
    if (
        event === null ||
        typeof event !== "object" ||
        event.eventType !== "WeatherDataReceived" ||
        typeof event.eventId !== "string" ||
        event.eventId.trim() === ""
    ) {
        throw new Error("Invalid weather event.");
    }

    const hazards = detectHazards(event.data);

    return hazards.map(hazard => ({
        eventType: "HazardDetected",
        eventId: randomUUID(),
        sourceEventId: event.eventId,
        data: {
                ...hazard,
                source: event.data.source === "live"
                  ? "live"
                  : "simulated"
              }
    }));
}