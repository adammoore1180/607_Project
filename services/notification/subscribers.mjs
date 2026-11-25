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

// Enabled subscribers who follow this location (case-insensitive) or follow all locations.
export async function findSubscribersForLocation(db, location) {
  const { rows } = await db.query(`
    SELECT id, email, name
    FROM notification_subscribers
    WHERE email_notifications_enabled
      AND (
        cardinality(locations) = 0
        OR lower($1) IN (SELECT lower(l) FROM unnest(locations) AS l)
      )
    ORDER BY id
  `, [location]);

  return rows;
}
