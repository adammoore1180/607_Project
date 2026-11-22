// Shared PostgreSQL schema for user accounts (Google sign-in).
// Passwords are never stored: Google handles authentication.
export const createUserTableSql = `
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    google_id TEXT UNIQUE NOT NULL,
    email TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    phone TEXT,
    city TEXT,
    latitude DOUBLE PRECISION,
    longitude DOUBLE PRECISION,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_login_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Add the column to new and existing databases without resetting user data.
-- The home city is stored in city. An empty array means no additional cities.
ALTER TABLE users ADD COLUMN IF NOT EXISTS notification_cities TEXT[] NOT NULL DEFAULT '{}';
`;
