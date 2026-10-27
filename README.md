Weather Sentry Use Case Diagram
[Weather_Sentry.pdf](https://github.com/user-attachments/files/33896455/Weather_Sentry.pdf)


# Weather Sentry — Setup and Run Guide

Follow the steps below to start the Weather Sentry application. Run all commands from the **project root folder** (the folder containing `docker-compose.yml`).

## 1. Start Kafka and PostgreSQL

```bash
docker compose up -d
docker compose ps
```

Wait until **Kafka** and **PostgreSQL** are healthy and Kafka topic initialization has completed before continuing.

## 2. Install Dependencies

```bash
npm --prefix frontend install
npm --prefix services/api install
npm --prefix services/hazard-detection install
npm --prefix services/warning-storage install
```

## 3. Start the Express API

Open a terminal and run:

```bash
npm --prefix services/api start
```

## 4. Start Kafka / PostgreSQL Storage

Open a **new terminal** and run:

```bash
npm --prefix services/warning-storage start
```

## 5. Start the React Frontend

Open another **new terminal** and run:

```bash
npm --prefix frontend run dev
```

## 6. Open the Application

Visit the following address in your browser:

**http://localhost:5173/warnings**

> **Note:** Keep the API, storage service, and frontend terminals running while using the application. If you want incoming Kafka weather observations to be processed into detected hazards, also start the hazard-detection service in a separate terminal:
>
> ```bash
> npm --prefix services/hazard-detection start
> ```
