// The users table belongs to the API; it may not exist yet when this service starts.
async function usersTableExists(db) {
  const { rows } = await db.query(
    "SELECT to_regclass('public.users') IS NOT NULL AS exists"
  );

  return rows[0].exists;
}

// Every user who signed up through the login page, one row per email, whatever
// their profile city. The hazard's location is named in the email itself. Read only.
export async function findRecipients(db) {
  if (!(await usersTableExists(db))) return [];

  const { rows } = await db.query(`
    SELECT DISTINCT ON (lower(email)) lower(email) AS email, name
    FROM users
    WHERE email IS NOT NULL
    ORDER BY lower(email), name NULLS LAST
  `);

  return rows;
}
