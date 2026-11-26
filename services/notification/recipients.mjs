// Integration: the API owns users, cities and user_notification_cities, and initializes
// both before this worker starts (see the API health dependency in Docker Compose).

// Find only registered users subscribed to the city in the hazard event.
export async function findRecipientsForLocation(db, location) {
  // Integration: resolve the hazard city name through the cities table. Each row
  // in user_notification_cities links a user ID to a city ID.
  // A user with no subscriptions cannot match this query.
  const { rows } = await db.query(`
    SELECT DISTINCT ON (lower(u.email)) lower(u.email) AS email, u.name
    FROM users u
    JOIN user_notification_cities unc ON unc.user_id = u.id
    JOIN cities c ON c.id = unc.city_id
    WHERE u.email IS NOT NULL
      AND lower(c.name) = lower($1)
    ORDER BY lower(u.email), u.name NULLS LAST
  `, [location]);

  // Preserve the existing case-insensitive email deduplication and return shape.
  return rows;
}
