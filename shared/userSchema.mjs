// Shared PostgreSQL schema for user accounts (Google sign-in).
// Passwords are never stored: Google handles authentication.
import { coordinates } from "./monitoredCities.mjs";

// Only trusted, local configuration supplies these SQL literals; escape quotes.
// The seed and live weather polling therefore use the same city definitions.
const cityValues = Object.keys(coordinates)
    .map(name => `('${name.replaceAll("'", "''")}')`).join(", ");

export const createUserTableSql = `
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    google_id TEXT UNIQUE NOT NULL,
    email TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    phone TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_login_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- City identities are independent of user subscriptions.
CREATE TABLE IF NOT EXISTS cities (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name TEXT UNIQUE NOT NULL
);
INSERT INTO cities (name) VALUES ${cityValues}
ON CONFLICT (name) DO NOTHING;

-- Resolve the many-to-many relationship with two foreign keys.
CREATE TABLE IF NOT EXISTS user_notification_cities (
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    city_id INTEGER NOT NULL REFERENCES cities(id),
    PRIMARY KEY (user_id, city_id)
);

-- Upgrade the intermediate draft (user_id, city) if it was already deployed.
-- Copy matching subscriptions before removing the old text column and its key.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns
               WHERE table_schema = 'public' AND table_name = 'user_notification_cities' AND column_name = 'city') THEN
        ALTER TABLE user_notification_cities ADD COLUMN city_id INTEGER;
        UPDATE user_notification_cities unc SET city_id = c.id
        FROM cities c WHERE lower(trim(unc.city)) = lower(c.name);
        -- Unsupported legacy names are not monitored; collapse case variants.
        DELETE FROM user_notification_cities WHERE city_id IS NULL;
        DELETE FROM user_notification_cities a USING user_notification_cities b
        WHERE a.user_id = b.user_id AND a.city_id = b.city_id AND a.city > b.city;
        ALTER TABLE user_notification_cities DROP COLUMN city;
        ALTER TABLE user_notification_cities ALTER COLUMN city_id SET NOT NULL,
            ADD PRIMARY KEY (user_id, city_id),
            ADD FOREIGN KEY (city_id) REFERENCES cities(id);
    END IF;
END $$;

-- The primary key supports lookup by user; this index supports lookup by city.
CREATE INDEX IF NOT EXISTS user_notification_cities_city_id_idx
    ON user_notification_cities (city_id);

-- Also support a direct upgrade from the original home-city/array schema.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns
               WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'city') THEN
        INSERT INTO user_notification_cities (user_id, city_id)
        SELECT u.id, c.id FROM users u
        JOIN cities c ON lower(trim(u.city)) = lower(c.name)
        ON CONFLICT DO NOTHING;
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns
               WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'notification_cities') THEN
        INSERT INTO user_notification_cities (user_id, city_id)
        SELECT u.id, c.id FROM users u
        CROSS JOIN LATERAL unnest(u.notification_cities) AS old(city)
        JOIN cities c ON lower(trim(old.city)) = lower(c.name)
        ON CONFLICT DO NOTHING;
    END IF;
END $$;

-- Remove obsolete profile fields only after migrating the subscriptions.
ALTER TABLE users DROP COLUMN IF EXISTS city,
                  DROP COLUMN IF EXISTS latitude,
                  DROP COLUMN IF EXISTS longitude,
                  DROP COLUMN IF EXISTS notification_cities;
`;
