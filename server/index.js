import env from './config/env.js';
import { initializeDatabase } from './db/seed.js';
import { storageProvider } from './services/storage.js';
import { createApp } from './app.js';

async function start() {
  await storageProvider.ensureReady();
  await initializeDatabase();

  const app = createApp();
  app.listen(env.port, '127.0.0.1', () => {
    console.log(`REDBOND CMS Server running at http://127.0.0.1:${env.port}`);
    console.log(`Public website:  http://127.0.0.1:${env.port}/`);
    console.log(`Admin dashboard: http://127.0.0.1:${env.port}/admin`);
  });
}

start().catch((err) => {
  console.error('Failed to start REDBOND CMS server:', err);
  process.exit(1);
});
