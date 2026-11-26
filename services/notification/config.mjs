// Settings for the notification service. 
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

    // Gmail SMTP:
    smtp: {
      host: env.SMTP_HOST || 'smtp.gmail.com',
      port: Number(env.SMTP_PORT || 587),
      user: env.SMTP_USER || '',
      pass: env.SMTP_PASS || '',
      // Gmail only sends as the signed-in address, so From defaults to it.
      from: env.EMAIL_FROM || (env.SMTP_USER ? `Weather Sentry <${env.SMTP_USER}>` : '')
    }
  };
}
