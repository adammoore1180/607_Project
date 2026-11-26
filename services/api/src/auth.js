// Google sign-in for the Weather Sentry API.
//
// Flow: the React app gets a signed Google ID token ("credential") and POSTs it here.
// We verify it with Google, find or create the user in Postgres, and return OUR OWN
// short-lived token (a JWT). The frontend sends that JWT on later requests.
//
// Needs two env vars: GOOGLE_CLIENT_ID (public) and JWT_SECRET (private, random).
// No Google client SECRET is needed for this flow.
import { Router } from "express";
import { OAuth2Client } from "google-auth-library";
import jwt from "jsonwebtoken";
import { db } from "./db.js";
// Validate profile choices against the same configuration used to seed cities.
import { coordinates } from "../../../shared/monitoredCities.mjs";


const router = Router();
let googleClient = null;

// Read config when a request arrives, so a missing value gives a clear 503
// instead of crashing the whole API at startup (which Docker would report as "unhealthy").
function getConfig() {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    const jwtSecret = process.env.JWT_SECRET;
    if (!clientId || !jwtSecret || jwtSecret.length < 16) return null;
    googleClient ??= new OAuth2Client(clientId);
    return { clientId, jwtSecret, googleClient };
}

const notConfigured = (res) =>
    res.status(503).json({ error: "Sign-in is not configured on the server. Set GOOGLE_CLIENT_ID and JWT_SECRET." });

export function toPublicUser(row) {
    return {
        id: row.id,
        name: row.name,
        email: row.email,
        phone: row.phone,
        notificationCities: row.notification_cities ?? [],
        profileComplete: Boolean(row.phone)
    };
}

// ---------- Validation helpers (exported for tests) ----------

// Accepts "403-555-0100", "(403) 555 0100", "+1 403 555 0100" and returns "+14035550100".
export function normalizePhone(value) {
    if (typeof value !== "string") return null;
    const digits = value.replace(/[\s().-]/g, "");
    const match = digits.match(/^(?:\+?1)?(\d{10})$/);
    return match ? `+1${match[1]}` : null;
}

export function canonicalCity(value) {
    if (typeof value !== "string") return null;
    const wanted = value.trim().toLowerCase();
    return Object.keys(coordinates).find((c) => c.toLowerCase() === wanted) ?? null;
}

// Resolve city IDs to names through the cities table; retain the existing JSON array API.
async function getPublicUser(queryable, userId) {
    const { rows } = await queryable.query(
        `SELECT u.*, ARRAY(SELECT c.name FROM user_notification_cities unc
                           JOIN cities c ON c.id = unc.city_id
                           WHERE unc.user_id = u.id ORDER BY c.name) AS notification_cities
         FROM users u WHERE u.id = $1`, [userId]
    );
    return rows[0] ? toPublicUser(rows[0]) : null;
}

// ---------- Auth middleware ----------

export function requireAuth(req, res, next) {
    const config = getConfig();
    if (!config) return notConfigured(res);
    const [scheme, token] = (req.get("authorization") || "").split(" ");
    if (scheme !== "Bearer" || !token) return res.status(401).json({ error: "Login required." });
    try {
        const payload = jwt.verify(token, config.jwtSecret, { algorithms: ["HS256"] });
        req.userId = payload.sub;
        next();
    } catch {
        res.status(401).json({ error: "Your session has expired. Please log in again." });
    }
}

// ---------- Routes ----------

// POST /api/auth/google   body: { credential }   ->   { token, user, profileComplete }
router.post("/auth/google", async (req, res, next) => {
    const config = getConfig();
    if (!config) return notConfigured(res);

    const { credential } = req.body ?? {};
    if (typeof credential !== "string" || credential.length < 20 || credential.length > 4096) {
        return res.status(400).json({ error: "Missing Google credential." });
    }

    // Ask Google's libraries to check the signature, expiry, issuer and that the token
    // was issued for OUR client ID. Never trust a name or email sent by the browser.
    let google;
    try {
        const ticket = await config.googleClient.verifyIdToken({ idToken: credential, audience: config.clientId });
        google = ticket.getPayload();
    } catch (error) {
        console.warn("Google token rejected:", error.message);
        return res.status(401).json({ error: "Google sign-in could not be verified. Please try again." });
    }
    if (!google?.sub || !google.email || google.email_verified !== true) {
        return res.status(401).json({ error: "Your Google account email is not verified." });
    }

    try {
        // First sign-in creates the account; later sign-ins update email and last login only,
        // so a name the user edits is not overwritten by Google.
        const { rows } = await db.query(
            `INSERT INTO users (google_id, email, name)
             VALUES ($1, $2, $3)
             ON CONFLICT (google_id) DO UPDATE
                SET email = EXCLUDED.email, last_login_at = now()
             RETURNING *`,
            [google.sub, google.email.toLowerCase(), (google.name || google.email).slice(0, 100)]
        );
        const user = await getPublicUser(db, rows[0].id);
        const token = jwt.sign({ sub: user.id }, config.jwtSecret, { algorithm: "HS256", expiresIn: "7d" });
        res.json({ token, user, profileComplete: user.profileComplete });
    } catch (error) { next(error); }
});

// GET /api/me   (requires login)
router.get("/me", requireAuth, async (req, res, next) => {
    try {
        const user = await getPublicUser(db, req.userId);
        if (!user) return res.status(401).json({ error: "Account not found. Please log in again." });
        res.json(user);
    } catch (error) { next(error); }
});

// PUT /api/me   body: { phone, name?, notificationCities? }
router.put("/me", requireAuth, async (req, res, next) => {
    const { phone, name, notificationCities } = req.body ?? {};
    const cleanPhone = normalizePhone(phone);
    if (!cleanPhone) return res.status(400).json({ error: "Enter a valid 10-digit Canadian phone number." });

    // An omitted list keeps saved selections. An empty list clears them.
    let cleanNotificationCities = null;
    if (notificationCities !== undefined) {
        if (!Array.isArray(notificationCities)) {
            return res.status(400).json({ error: "Notification cities must be a list." });
        }
        const cities = notificationCities.map(canonicalCity);
        if (cities.some(city => !city)) {
            return res.status(400).json({ error: "Choose notification cities from the monitored locations." });
        }
        cleanNotificationCities = [...new Set(cities)];
    }

    let cleanName = null;
    if (name !== undefined) {
        if (typeof name !== "string" || !name.trim() || name.length > 100) {
            return res.status(400).json({ error: "Name must be 1 to 100 characters." });
        }
        cleanName = name.trim();
    }

    let client;
    try {
        // Use one transaction so contact details and subscriptions are saved together.
        client = await db.connect();
        await client.query("BEGIN");
        const { rows } = await client.query(
            `UPDATE users SET phone = $2, name = COALESCE($3, name)
             WHERE id = $1 RETURNING id`, [req.userId, cleanPhone, cleanName]
        );
        if (!rows[0]) {
            await client.query("ROLLBACK");
            return res.status(401).json({ error: "Account not found. Please log in again." });
        }
        // Updating the user row also serializes simultaneous saves for that user.
        if (cleanNotificationCities !== null) {
            await client.query("DELETE FROM user_notification_cities WHERE user_id = $1", [req.userId]);
            if (cleanNotificationCities.length) {
                // Resolve validated names to database IDs; never store city names in the join table.
                const inserted = await client.query(
                    `INSERT INTO user_notification_cities (user_id, city_id)
                     SELECT $1, c.id FROM cities c WHERE c.name = ANY($2::text[])`,
                    [req.userId, cleanNotificationCities]
                );
                // A missing seed row must not silently remove a subscription or save partial preferences.
                if (inserted.rowCount !== cleanNotificationCities.length) {
                    throw new Error("Monitored city configuration is not synchronized with the database.");
                }
            }
        }
        const user = await getPublicUser(client, req.userId);
        await client.query("COMMIT");
        res.json(user);
    } catch (error) {
        if (client) {
            try { await client.query("ROLLBACK"); } catch (rollbackError) { console.error(rollbackError); }
        }
        next(error);
    } finally {
        client?.release();
    }
});

export default router;
