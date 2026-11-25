// Settings for the notification service. Inside Docker they come from
// services/notification/docker-compose.yml; 
export function loadConfig(env = process.env) {
  return {
    kafka: {
      clientId: 'weather-sentry-notification',
      brokers: (env.KAFKA_BROKERS || 'localhost:9092').split(','),
      groupId: 'notification-group',
      topic: 'hazards.detected'
    },

    postgres: {
      host: env.POSTGRES_HOST || '127.0.0.1',
      port: Number(env.POSTGRES_PORT || 5432),
      user: env.POSTGRES_USER,
      password: env.POSTGRES_PASSWORD,
      database: env.POSTGRES_DB
    },

    // Brevo SMTP: 
    smtp: {
      host: env.SMTP_HOST || 'smtp-relay.brevo.com',
      port: Number(env.SMTP_PORT || 587),
      user: env.SMTP_USER || '',
      pass: env.SMTP_PASS || '',
      // Must be a sender verified in Brevo (Settings > Senders).
      from: env.EMAIL_FROM || ''
    }
  };
}
