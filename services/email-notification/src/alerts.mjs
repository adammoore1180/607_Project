// Turns a HazardDetected Kafka event into the alert details an email needs:
// title, severity, conditions, description and safety precautions.

import { SEVERITY_LEVELS } from "./config.mjs";

// Same trigger values as services/hazard-detection/hazardConfig.mjs, plus a higher
// "Extreme" level used only to grade how serious the email sounds.
export const SEVERITY_RULES = {
    "Extreme heat": { field: "temperatureC", unit: "°C", direction: "above", severe: 35, extreme: 40 },
    "Extreme cold": { field: "temperatureC", unit: "°C", direction: "below", severe: -30, extreme: -40 },
    "High wind": { field: "windSpeedKmh", unit: "km/h", direction: "above", severe: 70, extreme: 100 }
};

// General public-safety guidance for each hazard type.
export const SAFETY_PRECAUTIONS = {
    "Extreme heat": [
        "Drink plenty of water, even before you feel thirsty.",
        "Stay in an air-conditioned or shaded place during the hottest part of the day.",
        "Avoid strenuous outdoor activity and wear light, loose clothing.",
        "Check on older adults, young children and neighbours who live alone.",
        "Never leave people or pets in a parked vehicle."
    ],
    "Extreme cold": [
        "Limit time outdoors and cover exposed skin; frostbite can develop in minutes.",
        "Dress in layers with a hat, mittens and a windproof outer layer.",
        "Watch for shivering, confusion or numbness as signs of hypothermia or frostbite.",
        "Keep an emergency kit in your vehicle and tell someone your route before driving.",
        "Bring pets indoors."
    ],
    "High wind": [
        "Secure or bring inside loose outdoor objects such as furniture and garbage bins.",
        "Stay away from windows, trees and downed power lines.",
        "Avoid unnecessary travel; high-sided vehicles are especially at risk.",
        "Be prepared for power outages: charge devices and keep a flashlight handy."
    ]
};

const GENERIC_PRECAUTIONS = [
    "Follow guidance from local authorities and official weather warnings.",
    "Avoid unnecessary travel until conditions improve."
];

export function severityRank(level) {
    return SEVERITY_LEVELS.indexOf(level);
}

export function classifySeverity(hazardType, data) {
    const rule = SEVERITY_RULES[hazardType];
    const value = rule ? data?.[rule.field] : undefined;
    if (!rule || typeof value !== "number" || !Number.isFinite(value)) return "Moderate";
    const beyond = (limit) => rule.direction === "above" ? value >= limit : value <= limit;
    if (beyond(rule.extreme)) return "Extreme";
    if (beyond(rule.severe)) return "Severe";
    return "Moderate";
}

function describeConditions(hazardType, data) {
    const parts = [];
    if (Number.isFinite(data?.temperatureC)) parts.push({ label: "Temperature", value: `${data.temperatureC} °C` });
    if (Number.isFinite(data?.windSpeedKmh)) parts.push({ label: "Wind speed", value: `${data.windSpeedKmh} km/h` });
    const rule = SEVERITY_RULES[hazardType];
    let description;
    if (rule && Number.isFinite(data?.[rule.field])) {
        const reading = `${data[rule.field]} ${rule.unit}`;
        const limit = `${rule.severe} ${rule.unit}`;
        const verb = rule.field === "windSpeedKmh" ? "Wind speeds of" : "A temperature of";
        description = `${verb} ${reading} ${rule.field === "windSpeedKmh" ? "were" : "was"} recorded in ${data.location}, ${rule.direction === "above" ? "at or above" : "at or below"} the ${limit} ${hazardType.toLowerCase()} threshold.`;
    } else {
        description = `${hazardType} conditions were detected in ${data?.location ?? "your area"}.`;
    }
    return { conditions: parts, description };
}

export function formatAlertTime(isoString, timezone = "America/Edmonton") {
    const date = new Date(isoString);
    if (!Number.isFinite(date.getTime())) return "Unknown time";
    return new Intl.DateTimeFormat("en-CA", {
        weekday: "long", year: "numeric", month: "long", day: "numeric",
        hour: "numeric", minute: "2-digit", timeZone: timezone, timeZoneName: "short"
    }).format(date);
}

/** Validates a HazardDetected event; returns an error message, or null when valid. */
export function validateHazardEvent(event) {
    if (!event || typeof event !== "object") return "Event is not an object.";
    if (event.eventType !== "HazardDetected") return `Unexpected eventType "${event.eventType}".`;
    if (typeof event.eventId !== "string" || !event.eventId) return "Missing eventId.";
    const d = event.data;
    if (!d || typeof d.hazardType !== "string" || !d.hazardType.trim()) return "Missing data.hazardType.";
    if (typeof d.location !== "string" || !d.location.trim()) return "Missing data.location.";
    if (typeof d.observedAt !== "string" || !Number.isFinite(Date.parse(d.observedAt))) return "Missing or invalid data.observedAt.";
    return null;
}

/**
 * One alert = one hazard type from one weather observation. The dedupe key stays the
 * same if Kafka redelivers the event or hazard-detection reprocesses the observation
 * (which gives the hazard a new eventId), so each subscriber is emailed only once.
 */
export function buildAlert(event, { timezone } = {}) {
    const d = event.data;
    const hazardType = d.hazardType.trim();
    const severity = classifySeverity(hazardType, d);
    const { conditions, description } = describeConditions(hazardType, d);
    const sourceKey = event.sourceEventId || event.eventId;
    return {
        eventId: event.eventId,
        sourceEventId: event.sourceEventId ?? null,
        dedupeKey: `${sourceKey}:${hazardType.toLowerCase().replace(/\s+/g, "-")}`,
        hazardType,
        title: `${hazardType} warning for ${d.location.trim()}`,
        severity,
        location: d.location.trim(),
        observedAt: d.observedAt,
        observedAtText: formatAlertTime(d.observedAt, timezone),
        conditions,
        description,
        precautions: SAFETY_PRECAUTIONS[hazardType] ?? GENERIC_PRECAUTIONS,
        temperatureC: Number.isFinite(d.temperatureC) ? d.temperatureC : null,
        windSpeedKmh: Number.isFinite(d.windSpeedKmh) ? d.windSpeedKmh : null
    };
}
