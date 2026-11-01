import nodemailer from "nodemailer";
import { EmailDeliveryError, isTransientNetworkError } from "./errors.mjs";

// SMTP through Nodemailer: works with Mailpit (local testing), Gmail, Outlook, Mailgun SMTP, etc.
export function createSmtpProvider({ host, port, secure, user, pass }, { transport } = {}) {
    const transporter = transport ?? nodemailer.createTransport({
        host,
        port,
        secure,
        auth: user ? { user, pass } : undefined,
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 20_000
    });

    return {
        name: "smtp",
        async send({ from, to, replyTo, subject, html, text, headers }) {
            try {
                const info = await transporter.sendMail({ from, to, replyTo, subject, html, text, headers });
                if (Array.isArray(info.rejected) && info.rejected.length > 0) {
                    throw new EmailDeliveryError(`SMTP server rejected ${info.rejected.join(", ")}`, { provider: "smtp", transient: false });
                }
                return { providerMessageId: info.messageId };
            } catch (error) {
                if (error instanceof EmailDeliveryError) throw error;
                throw classifySmtpError(error);
            }
        },
        async verify() {
            await transporter.verify();
        },
        close() {
            transporter.close?.();
        }
    };
}

export function classifySmtpError(error) {
    const responseCode = Number(error?.responseCode);
    let transient;
    // The server's reply code decides first: a 421/450 on a recipient arrives with
    // code EENVELOPE but still means "try again later".
    if (error?.code === "EAUTH") transient = false;                                  // wrong username/password
    else if (responseCode >= 400 && responseCode < 500) transient = true;           // 4xx = try again later
    else if (responseCode >= 500) transient = false;                                // 5xx = permanent rejection
    else if (error?.code === "EENVELOPE" || error?.code === "EMESSAGE") transient = false; // malformed address/message
    else transient = isTransientNetworkError(error);
    return new EmailDeliveryError(`SMTP send failed: ${error?.message ?? error}`, {
        provider: "smtp",
        transient,
        statusCode: Number.isFinite(responseCode) ? responseCode : undefined,
        code: error?.code,
        cause: error
    });
}
