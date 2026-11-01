import { renderLayout, renderText } from "./layout.mjs";
import { formatAlertTime } from "../alerts.mjs";

// One template per notification type. Each sets its own colour, heading and intro
// while sharing the layout, so a new hazard type only needs a new entry here.
const FOOTER = "Weather Sentry is a student project. Detections are generated from submitted observations and are not official government warnings. Always follow Environment and Climate Change Canada and local authorities.";

export const TEMPLATES = {
    "Extreme heat": {
        accent: "#c2410c",
        heading: alert => `Extreme heat in ${alert.location}`,
        intro: () => "Dangerously high temperatures have been detected in a location you follow. Heat illness can develop quickly, so plan to stay cool and hydrated."
    },
    "Extreme cold": {
        accent: "#1e40af",
        heading: alert => `Extreme cold in ${alert.location}`,
        intro: () => "Dangerously low temperatures have been detected in a location you follow. Exposed skin can freeze quickly in these conditions."
    },
    "High wind": {
        accent: "#0f766e",
        heading: alert => `High winds in ${alert.location}`,
        intro: () => "Damaging wind speeds have been detected in a location you follow. Flying debris and power outages are possible."
    },
    default: {
        accent: "#334155",
        heading: alert => `${alert.hazardType} in ${alert.location}`,
        intro: () => "A severe weather condition has been detected in a location you follow."
    }
};

export function templateFor(hazardType) {
    return TEMPLATES[hazardType] ?? TEMPLATES.default;
}

/** Builds { subject, html, text } for a weather alert email. */
export function renderAlertEmail(alert, { recipientName, dashboardUrl } = {}) {
    const template = templateFor(alert.hazardType);
    const parts = {
        accent: template.accent,
        heading: template.heading(alert),
        intro: template.intro(alert),
        alert,
        recipientName,
        dashboardUrl,
        footerNote: FOOTER
    };
    // Subject lines are plain text, so newlines are stripped to keep the header valid.
    const subject = `[${alert.severity}] ${alert.title}`.replace(/[\r\n]+/g, " ").slice(0, 200);
    return { subject, html: renderLayout(parts), text: renderText(parts) };
}

/** A sample alert used by the "send test email" endpoint to check provider settings. */
export function renderTestEmail({ recipientName, dashboardUrl, timezone } = {}) {
    const now = new Date();
    const alert = {
        hazardType: "Test",
        title: "Test notification",
        severity: "Moderate",
        location: "Weather Sentry",
        conditions: [],
        observedAtText: formatAlertTime(now.toISOString(), timezone || "America/Edmonton"),
        description: "This is a test message confirming that Weather Sentry can send you email alerts.",
        precautions: ["No action is needed. Real alerts will list safety precautions here."]
    };
    const parts = { accent: "#334155", heading: "Email alerts are working", intro: "Your email settings are configured correctly.", alert, recipientName, dashboardUrl, footerNote: FOOTER };
    return { subject: "Weather Sentry test notification", html: renderLayout(parts), text: renderText(parts) };
}
