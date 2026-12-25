import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import healthRouter from './routes/health.js';
import authRouter from './routes/auth.js';
import habitsRouter from './routes/habits.js';
import todayRouter from './routes/today.js';
import logsRouter from './routes/logs.js';
import reportsRouter from './routes/reports.js';
import coachRouter from './routes/coach.js';
import challengesRouter from './routes/challenges.js';
import goalsRouter from './routes/goals.js';
import pausesRouter from './routes/pauses.js';
import notificationsRouter from './routes/notifications.js';
import backupRouter from './routes/backup.js';
import { errorHandler } from './middleware/error.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface AppOptions {
  clientDist?: string;
}

export function createApp(options: AppOptions = {}) {
  const app = express();

  app.disable('x-powered-by');

  app.use(
    cors({
      origin: true,
      credentials: false,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Origin', 'Content-Type', 'Authorization', 'Accept'],
      exposedHeaders: ['Content-Disposition'],
    })
  );

  app.use(express.json({ limit: '10mb' }));

  app.use('/api/health', healthRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/habits', habitsRouter);
  app.use('/api/today', todayRouter);
  app.use('/api/logs', logsRouter);
  app.use('/api/reports', reportsRouter);
  app.use('/api/coach', coachRouter);
  app.use('/api/challenges', challengesRouter);
  app.use('/api/goals', goalsRouter);
  app.use('/api/pauses', pausesRouter);
  app.use('/api/notifications', notificationsRouter);
  app.use('/api/backup', backupRouter);

  app.use('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API uç noktası bulunamadı.' });
  });

  // Resolve client/dist for static SPA serving when present
  const defaultDist = path.resolve(__dirname, '..', '..', 'client', 'dist');
  const clientDist = options.clientDist ?? process.env.CLIENT_DIST ?? defaultDist;
  const resolvedDist = path.resolve(clientDist);

  if (fs.existsSync(path.join(resolvedDist, 'index.html'))) {
    app.use(express.static(resolvedDist, { index: 'index.html', maxAge: '1h' }));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(resolvedDist, 'index.html'));
    });
  }

  app.use(errorHandler);
  return app;
}
