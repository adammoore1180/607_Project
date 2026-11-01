// Shared email layout. Email clients ignore <style> blocks and modern CSS, so the
// markup uses tables and inline styles. Every dynamic value goes through escapeHtml,
// because location names come from user input.

export function escapeHtml(value) {
    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#39;");
}

const SEVERITY_COLORS = {
    Extreme: { bg: "#7f1d1d", fg: "#ffffff" },
    Severe: { bg: "#b45309", fg: "#ffffff" },
    Moderate: { bg: "#1d4ed8", fg: "#ffffff" }
};

export function renderLayout({ accent, heading, intro, alert, recipientName, dashboardUrl, footerNote }) {
    const badge = SEVERITY_COLORS[alert.severity] ?? SEVERITY_COLORS.Moderate;
    const rows = [
        ["Severity", alert.severity],
        ["Location", alert.location],
        ...alert.conditions.map(c => [c.label, c.value]),
        ["Observed", alert.observedAtText]
    ];
    const greeting = recipientName ? `Hello ${escapeHtml(recipientName)},` : "Hello,";

    return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(alert.title)}</title></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:24px 12px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:8px;overflow:hidden;border:1px solid #e2e8f0;">
  <tr><td style="background:${accent};padding:20px 24px;color:#ffffff;">
    <div style="font-size:12px;letter-spacing:1px;text-transform:uppercase;opacity:.9;">Weather Sentry alert</div>
    <div style="font-size:22px;font-weight:bold;margin-top:4px;">${escapeHtml(heading)}</div>
  </td></tr>
  <tr><td style="padding:24px;">
    <p style="margin:0 0 12px;">${greeting}</p>
    <p style="margin:0 0 16px;line-height:1.5;">${escapeHtml(intro)}</p>
    <span style="display:inline-block;background:${badge.bg};color:${badge.fg};font-weight:bold;font-size:13px;padding:4px 10px;border-radius:4px;">${escapeHtml(alert.severity)} severity</span>
    <h2 style="font-size:18px;margin:20px 0 8px;">${escapeHtml(alert.title)}</h2>
    <p style="margin:0 0 16px;line-height:1.5;">${escapeHtml(alert.description)}</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:0 0 20px;">
      ${rows.map(([label, value]) => `<tr><td style="padding:8px 0;border-bottom:1px solid #e2e8f0;color:#475569;width:40%;">${escapeHtml(label)}</td><td style="padding:8px 0;border-bottom:1px solid #e2e8f0;font-weight:bold;">${escapeHtml(value)}</td></tr>`).join("\n      ")}
    </table>
    <h3 style="font-size:16px;margin:0 0 8px;">Recommended safety precautions</h3>
    <ul style="margin:0 0 20px;padding-left:20px;line-height:1.6;">
      ${alert.precautions.map(p => `<li>${escapeHtml(p)}</li>`).join("\n      ")}
    </ul>
    ${dashboardUrl ? `<p style="margin:0 0 20px;"><a href="${escapeHtml(dashboardUrl)}" style="display:inline-block;background:${accent};color:#ffffff;text-decoration:none;padding:10px 16px;border-radius:4px;font-weight:bold;">Open the Weather Sentry dashboard</a></p>` : ""}
    <p style="margin:0;font-size:12px;color:#64748b;line-height:1.5;">${escapeHtml(footerNote)}</p>
  </td></tr>
</table>
<p style="font-size:11px;color:#94a3b8;margin:12px 0 0;">You receive this because email alerts are turned on for your Weather Sentry account. Turn them off in your profile to stop these messages.</p>
</td></tr></table>
</body></html>`;
}

export function renderText({ heading, intro, alert, recipientName, dashboardUrl, footerNote }) {
    return [
        `WEATHER SENTRY ALERT: ${heading}`,
        "",
        recipientName ? `Hello ${recipientName},` : "Hello,",
        "",
        intro,
        "",
        `${alert.title}`,
        `Severity: ${alert.severity}`,
        `Location: ${alert.location}`,
        ...alert.conditions.map(c => `${c.label}: ${c.value}`),
        `Observed: ${alert.observedAtText}`,
        "",
        alert.description,
        "",
        "Recommended safety precautions:",
        ...alert.precautions.map(p => `- ${p}`),
        "",
        dashboardUrl ? `Dashboard: ${dashboardUrl}` : "",
        "",
        footerNote,
        "",
        "You receive this because email alerts are turned on for your Weather Sentry account."
    ].filter(line => line !== undefined).join("\n");
}
