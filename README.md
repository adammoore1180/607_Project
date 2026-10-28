# Weather Sentry

ENSF 607 Group 5 weather-event demonstration. See [DEMO_SETUP.md](DEMO_SETUP.md) for installation, startup commands, a presentation sequence, and current limitations.

Start infrastructure with `docker compose up -d`, then run the API, hazard detector, and frontend in separate WSL terminals. The API and dashboard demonstrate real Kafka weather-event transport; shelter recommendations and PostgreSQL storage are not yet implemented.
