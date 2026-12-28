import path from 'node:path';
import express from 'express';
import helmet from 'helmet';
import session from 'express-session';
import connectPgSimple from 'connect-pg-simple';
import env, { PROJECT_ROOT } from './config/env.js';
import { pool } from './config/db.js';
import authRoutes from './routes/auth.js';
import publicRoutes from './routes/public.js';
import adminRoutes from './routes/admin.js';

const PgSession = connectPgSimple(session);

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  // Security headers with carefully tuned CSP for fonts, Google Maps embed & self
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com'],
          imgSrc: ["'self'", 'data:', 'blob:', 'https://maps.gstatic.com', 'https://*.googleapis.com'],
          frameSrc: ["'self'", 'https://maps.google.com', 'https://www.google.com'],
          connectSrc: ["'self'"],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
        },
      },
      crossOriginEmbedderPolicy: false,
    })
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));

  app.use(
    session({
      name: 'redbond.sid',
      store: new PgSession({
        pool,
        tableName: 'user_sessions',
        createTableIfMissing: false,
      }),
      secret: env.sessionSecret,
      resave: false,
      saveUninitialized: false,
      rolling: true,
      cookie: {
        httpOnly: true,
        sameSite: 'lax',
        secure: env.cookieSecure,
        maxAge: 8 * 60 * 60 * 1000, // 8 hours
      },
    })
  );

  // API routes
  app.use('/api/auth', authRoutes);
  app.use('/api/public', publicRoutes);
  app.use('/api/admin', adminRoutes);

  // Server-protected /admin routes
  app.get('/admin/login', (req, res) => {
    if (req.session?.adminUserId) {
      return res.redirect('/admin');
    }
    res.sendFile(path.join(PROJECT_ROOT, 'admin', 'login.html'));
  });

  app.get('/admin/login.html', (_req, res) => res.redirect('/admin/login'));

  // Protect admin dashboard HTML & root entry on the server
  const serveProtectedDashboard = (req, res) => {
    if (!req.session?.adminUserId) {
      return res.redirect('/admin/login');
    }
    res.sendFile(path.join(PROJECT_ROOT, 'admin', 'index.html'));
  };
  app.get('/admin', serveProtectedDashboard);
  app.get('/admin/', serveProtectedDashboard);
  app.get('/admin/index.html', serveProtectedDashboard);

  // Serve admin static assets (admin.css, admin.js)
  app.use('/admin', express.static(path.join(PROJECT_ROOT, 'admin')));

  // Serve public website static files (never expose server/, .env, package.json)
  app.use('/assets', express.static(path.join(PROJECT_ROOT, 'assets')));
  app.get('/style.css', (_req, res) => res.sendFile(path.join(PROJECT_ROOT, 'style.css')));
  app.get('/script.js', (_req, res) => res.sendFile(path.join(PROJECT_ROOT, 'script.js')));
  app.get('/', (_req, res) => res.sendFile(path.join(PROJECT_ROOT, 'index.html')));

  // Fallback for unknown API endpoints
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Global error handler
  app.use((err, _req, res, _next) => {
    console.error('[Server Error]', err);
    if (err?.code === 'LIMIT_FILE_SIZE' || err?.code === 'LIMIT_FILE_COUNT' || err?.code === 'LIMIT_UNEXPECTED_FILE') {
      return res.status(400).json({ error: err.message || 'Invalid file upload constraints.' });
    }
    const status = err.status || 500;
    res.status(status).json({
      error: status >= 500 && env.isProd ? 'Internal server error.' : err.message || 'Server error.',
    });
  });

  return app;
}
