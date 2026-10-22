# Step 0 — Backend project setup (Node.js + Express)

```
STEP 0.1  INIT Node project in /backend
STEP 0.2  INSTALL dependencies
    express, cors, helmet          -- REST API
    pg (node-postgres)             -- PostgreSQL
    kafkajs                        -- Kafka producer/consumer
    bcrypt, jsonwebtoken           -- auth
    axios                          -- weather API + OpenRouteService calls
    nodemailer                     -- email alerts
    socket.io (or ws)              -- push live updates to the map
    dotenv, zod/joi (validation), winston/pino (logging)
    dev: jest, supertest, nodemon

STEP 0.3  CREATE folder structure
    backend/
      src/
        config/          env loading (DB_URL, KAFKA_BROKERS, JWT_SECRET, WEATHER_API_KEY, ORS_API_KEY, SMTP_*)
        db/              pool + repositories (queries from database/03_queries)
        events/          kafka client, topic names, event schemas, publish(), subscribe()
        api/             routes, controllers, middleware (auth, validation, errors)
        services/
          weatherData/
          hazardDetection/
          emergencyResource/
          locationMatching/
          recommendation/
          routing/
          notification/
          warningStorage/
          dashboardUpdate/
        simulation/      scenario JSON files + runner
        server.js        starts Express + socket server
        workers.js       starts all Kafka consumers (or one process per service)
      tests/

STEP 0.4  CREATE docker-compose.yml for local dev
    services: postgres, zookeeper (or KRaft mode), kafka, (optional) kafka-ui
STEP 0.5  CREATE .env.example (never commit real keys)
STEP 0.6  ADD npm scripts: start:api, start:workers, simulate <scenario>, test
```
