// Manage notification subscribers from the command line.
//   npm run subscriber -- add <email> [locations] [name]   locations: comma-separated, empty = all
//   npm run subscriber -- remove <email>
//   npm run subscriber -- list
// In Docker: docker compose exec notification npm run subscriber -- list
import pg from 'pg';

import { loadConfig } from './config.mjs';
import { initializeSchema } from './schema.mjs';
import {
  addSubscriber,
  removeSubscriber,
  listSubscribers
} from './subscribers.mjs';

const [command, email, locations = '', name = null] = process.argv.slice(2);

const usage =
  'Usage: subscriber add <email> [locations] [name] | remove <email> | list';

const pool = new pg.Pool(loadConfig().postgres);

try {
  await initializeSchema(pool);

  if (command === 'add' && email) {
    const subscriber = await addSubscriber(pool, {
      email,
      name,
      locations: locations.split(',')
    });

    const follows = subscriber.locations.length
      ? subscriber.locations.join(', ')
      : 'all locations';

    console.log(`Subscribed ${subscriber.email} to ${follows}.`);
  } else if (command === 'remove' && email) {
    const removed = await removeSubscriber(pool, email);
    console.log(removed ? `Removed ${email}.` : `${email} was not subscribed.`);
  } else if (command === 'list') {
    for (const s of await listSubscribers(pool)) {
      const follows = s.locations.length ? s.locations.join(', ') : 'all locations';
      console.log(`${s.email}  ${s.name || ''}  [${follows}]`);
    }
  } else {
    console.log(usage);
    process.exitCode = 1;
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
