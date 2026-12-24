import { loadConfig } from './config.js';
import { createApp } from './app.js';

const config = loadConfig();
const app = createApp(config);

app.server.listen(config.port, config.host, () => {
  console.log(`KDesigner Studio running at http://${config.host}:${config.port}`);
});

async function shutdown(signal) {
  console.log(`\nReceived ${signal}, shutting down KDesigner gracefully...`);
  await app.close();
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
