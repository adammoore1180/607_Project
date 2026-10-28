import 'dotenv/config';
import { createApp } from './app.js';
import { createEventStore } from './eventStore.js';
import { createKafkaBridge } from './kafkaBridge.js';

const store = createEventStore();
const bridge = createKafkaBridge(store);
const app = createApp({ store, bridge });
const server = app.listen(Number(process.env.PORT || 3001), '127.0.0.1', () => console.log('Weather Sentry API: http://localhost:3001/api/health'));
void bridge.start();
let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  server.close();
  await bridge.close();
}
process.once('SIGINT', stop);
process.once('SIGTERM', stop);
