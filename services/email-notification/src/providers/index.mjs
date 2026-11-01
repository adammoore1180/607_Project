import { randomUUID } from "node:crypto";
import { createSmtpProvider } from "./smtpProvider.mjs";
import { createSendGridProvider, createResendProvider } from "./httpProviders.mjs";

// Development provider: prints the email instead of sending it. Used when EMAIL_PROVIDER
// is not set, so the service runs without any email account configured.
export function createConsoleProvider({ write = line => console.log(line) } = {}) {
    return {
        name: "console",
        async send({ from, to, subject, text }) {
            const id = `console-${randomUUID()}`;
            write(`\n----- EMAIL (console provider, not actually sent) -----\nFrom: ${from}\nTo: ${to}\nSubject: ${subject}\n\n${text}\n----- END EMAIL ${id} -----\n`);
            return { providerMessageId: id };
        }
    };
}

export function createProvider(config) {
    switch (config.email.provider) {
        case "smtp": return createSmtpProvider(config.smtp);
        case "sendgrid": return createSendGridProvider(config.sendgrid);
        case "resend": return createResendProvider(config.resend);
        case "console": return createConsoleProvider();
        default: throw new Error(`Unsupported EMAIL_PROVIDER "${config.email.provider}"`);
    }
}
