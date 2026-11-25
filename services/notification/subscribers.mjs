const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(value) {
  return typeof value === 'string' && EMAIL_PATTERN.test(value.trim());
}

// Adds a subscriber, or updates the name and locations if the email already exists.
export async function addSubscriber(db, { email, name = null, locations = [] }) {
  if (!isValidEmail(email)) {
    throw new Error(`Invalid email address: ${email}`);
  }

  const cleanLocations = locations
    .map(location => location.trim())
    .filter(Boolean);

  const { rows } = await db.query(`
    INSERT INTO notification_subscribers (email, name, locations)
    VALUES ($1, $2, $3)
    ON CONFLICT (email) DO UPDATE SET
      name = EXCLUDED.name,
      locations = EXCLUDED.locations,
      email_notifications_enabled = TRUE
    RETURNING *
  `, [email.trim().toLowerCase(), name, cleanLocations]);

  return rows[0];
}

export async function removeSubscriber(db, email) {
  const { rowCount } = await db.query(
    'DELETE FROM notification_subscribers WHERE email = $1',
    [String(email).trim().toLowerCase()]
  );

  return rowCount > 0;
}

export async function listSubscribers(db) {
  const { rows } = await db.query(
    'SELECT * FROM notification_subscribers ORDER BY id'
  );

  return rows;
}

const SUBSCRIBERS_SQL = `
  SELECT email, name
  FROM notification_subscribers
  WHERE email_notifications_enabled
    AND (
      cardinality(locations) = 0
      OR lower($1) IN (SELECT lower(l) FROM unnest(locations) AS l)
    )
`;

// Signed-up app users whose profile city matches. Read only. A subscriber row with
// notifications turned off also opts that email out here.
const USERS_SQL = `
  SELECT lower(u.email) AS email, u.name
  FROM users AS u
  WHERE lower(u.city) = lower($1)
    AND NOT EXISTS (
      SELECT 1 FROM notification_subscribers AS s
      WHERE s.email = lower(u.email) AND NOT s.email_notifications_enabled
    )
`;

// The users table belongs to the API; it may not exist yet when this service starts.
async function usersTableExists(db) {
  const { rows } = await db.query(
    "SELECT to_regclass('public.users') IS NOT NULL AS exists"
  );

  return rows[0].exists;
}

// Everyone to email for this location: matching subscribers (CLI) plus signed-up users
// whose city matches, one row per email address.
export async function findRecipientsForLocation(db, location) {
  const sources = await usersTableExists(db)
    ? `${SUBSCRIBERS_SQL} UNION ALL ${USERS_SQL}`
    : SUBSCRIBERS_SQL;

  const { rows } = await db.query(`
    SELECT DISTINCT ON (email) email, name
    FROM (${sources}) AS recipients
    ORDER BY email, name NULLS LAST
  `, [location]);

  return rows;
}
