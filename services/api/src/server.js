import "dotenv/config"; // Root .env is loaded by the npm start/dev scripts.
import app from "./app.js";
import { db, initializeDatabase } from "./db.js";
import { connectKafka, disconnectKafka } from "./kafka.js";
import { startWeatherMonitor } from './weatherMonitor.js';

const PORT = Number(process.env.PORT || 3001);
try {
    await initializeDatabase();
    await connectKafka();
    const stopWeatherMonitor = startWeatherMonitor();

    const server = app.listen(PORT, () => {
        console.log(`Weather Sentry API running: http://localhost:${PORT}/api/health`);
    });
    let stopping = false;
    async function shutdown() {
        if (stopping) return;
        stopping = true;
        stopWeatherMonitor();
        server.close(async () => {
            try { await disconnectKafka(); await db.end(); }
            catch (error) { console.error("Shutdown error", error); }
            process.exit(0);
        });
    }
    process.once("SIGINT", shutdown);
    process.once("SIGTERM", shutdown);
} catch (error) {
    console.error("API startup failed. Check Docker services and root .env:", error);
    try { await disconnectKafka(); } catch {}
    await db.end();
    process.exitCode = 1;
}

