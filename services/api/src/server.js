import "dotenv/config";
import app from "./app.js";

const PORT = Number(process.env.PORT || 3001);

app.listen(PORT, () => {
    console.log(`Weather Sentry API running on port ${PORT}`);
console.log(`Health check: http://localhost:${PORT}/api/health`);
});
