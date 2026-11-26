// The users table belongs to the API; it may not exist yet when this service starts.
async function usersTableExists(db) {
  const { rows } = await db.query(
    "SELECT to_regclass('public.users') IS NOT NULL AS exists"
  );

  return rows[0].exists;
}

// Users who signed up through the login page and whose profile city matches the
// hazard location (case-insensitive), one row per email. Users without a city are
// skipped. Read only.
export async function findRecipientsForLocation(db, location) {
  if (!(await usersTableExists(db))) return [];

  const { rows } = await db.query(`
    SELECT DISTINCT ON (lower(email)) lower(email) AS email, name
    FROM users
    WHERE lower(city) = lower($1)
    ORDER BY lower(email), name NULLS LAST
  `, [location]);

  return rows;
}
