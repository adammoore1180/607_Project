// The users table belongs to the API; 
async function usersColumns(db) {
  const { rows } = await db.query(`
    SELECT column_name FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'users'
  `);

  return new Set(rows.map(row => row.column_name));
}

// Signed-up users who selected the hazard's location:
export async function findRecipientsForLocation(db, location) {
  const columns = await usersColumns(db);
  if (!columns.has('email') || !columns.has('city')) return [];

  const extraCities = columns.has('notification_cities')
    ? 'OR lower($1) IN (SELECT lower(c) FROM unnest(notification_cities) AS c)'
    : '';

  const { rows } = await db.query(`
    SELECT DISTINCT ON (lower(email)) lower(email) AS email, name
    FROM users
    WHERE email IS NOT NULL
      AND (lower(city) = lower($1) ${extraCities})
    ORDER BY lower(email), name NULLS LAST
  `, [location]);

  return rows;
}
