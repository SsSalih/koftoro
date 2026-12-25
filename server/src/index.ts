import { initDb, closeDb } from './db/database.js';
import { createApp } from './app.js';

const PORT = Number(process.env.PORT ?? 3000);
const HOST = process.env.HOST ?? '0.0.0.0';

initDb(process.env.DATABASE_PATH);
const app = createApp({ clientDist: process.env.CLIENT_DIST });

const server = app.listen(PORT, HOST, () => {
  console.log(`[koftoro] Sunucu http://${HOST}:${PORT} adresinde çalışıyor.`);
});

function shutdown(signal: string) {
  console.log(`[koftoro] ${signal} alındı, kapatılıyor...`);
  server.close(() => {
    closeDb();
    process.exit(0);
  });
  setTimeout(() => {
    closeDb();
    process.exit(1);
  }, 5000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
