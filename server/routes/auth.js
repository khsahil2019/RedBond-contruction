import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import express from 'express';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import { query } from '../config/db.js';
import { PROJECT_ROOT } from '../config/env.js';
import { requireAuth } from '../middleware/auth.js';
import { ensureCsrfToken, verifyCsrf } from '../middleware/csrf.js';
import { cleanStr, getClientIp, isValidEmail } from '../middleware/validate.js';
import { logActivity } from '../services/activity.js';

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please wait 15 minutes and try again.' },
});

router.get('/me', async (req, res, next) => {
  try {
    const csrfToken = ensureCsrfToken(req);
    const userId = req.session?.adminUserId;
    if (!userId) {
      return res.json({ authenticated: false, csrfToken, user: null });
    }

    const { rows } = await query(
      `SELECT u.id, u.name, u.email, u.is_active, u.last_login_at,
              r.slug AS role_slug, r.name AS role_name, r.permissions
       FROM admin_users u
       JOIN roles r ON r.id = u.role_id
       WHERE u.id = $1`,
      [userId]
    );
    const user = rows[0];
    if (!user || !user.is_active) {
      return res.json({ authenticated: false, csrfToken, user: null });
    }

    res.json({
      authenticated: true,
      csrfToken,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        roleSlug: user.role_slug,
        roleName: user.role_name,
        permissions: user.permissions,
        lastLoginAt: user.last_login_at,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/login', authLimiter, async (req, res, next) => {
  try {
    const email = cleanStr(req.body?.email, 160).toLowerCase();
    const password = String(req.body?.password || '');

    if (!isValidEmail(email) || !password) {
      return res.status(400).json({ error: 'Valid email and password are required.' });
    }

    const { rows } = await query(
      `SELECT u.id, u.name, u.email, u.password_hash, u.is_active,
              r.slug AS role_slug, r.name AS role_name, r.permissions
       FROM admin_users u
       JOIN roles r ON r.id = u.role_id
       WHERE u.email = $1`,
      [email]
    );

    const admin = rows[0];
    if (!admin) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    if (!admin.is_active) {
      return res.status(403).json({ error: 'This administrator account has been deactivated.' });
    }

    const matches = await bcrypt.compare(password, admin.password_hash);
    if (!matches) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    await new Promise((resolve, reject) => {
      req.session.regenerate((err) => (err ? reject(err) : resolve()));
    });

    req.session.adminUserId = admin.id;
    const csrfToken = ensureCsrfToken(req);

    await query('UPDATE admin_users SET last_login_at = NOW(), updated_at = NOW() WHERE id = $1', [admin.id]);

    await logActivity({
      adminUserId: admin.id,
      adminEmail: admin.email,
      action: 'LOGIN',
      entityType: 'admin_session',
      entityId: String(admin.id),
      summary: `${admin.name} (${admin.role_name}) signed in to the Admin Dashboard`,
      ipAddress: getClientIp(req),
    });

    res.json({
      ok: true,
      csrfToken,
      user: {
        id: admin.id,
        name: admin.name,
        email: admin.email,
        roleSlug: admin.role_slug,
        roleName: admin.role_name,
        permissions: admin.permissions,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', verifyCsrf, async (req, res, next) => {
  try {
    const userId = req.session?.adminUserId;
    if (userId) {
      const { rows } = await query('SELECT email, name FROM admin_users WHERE id = $1', [userId]);
      if (rows[0]) {
        await logActivity({
          adminUserId: userId,
          adminEmail: rows[0].email,
          action: 'LOGOUT',
          entityType: 'admin_session',
          entityId: String(userId),
          summary: `${rows[0].name} signed out`,
          ipAddress: getClientIp(req),
        });
      }
    }

    req.session.destroy((err) => {
      if (err) return next(err);
      res.clearCookie('redbond.sid');
      res.json({ ok: true });
    });
  } catch (err) {
    next(err);
  }
});

router.post('/forgot-password', authLimiter, async (req, res, next) => {
  try {
    const email = cleanStr(req.body?.email, 160).toLowerCase();
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    const { rows } = await query(
      'SELECT id, name, email, is_active FROM admin_users WHERE email = $1',
      [email]
    );
    const admin = rows[0];

    if (admin && admin.is_active) {
      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

      await query(
        `INSERT INTO password_reset_tokens (admin_user_id, token_hash, expires_at)
         VALUES ($1, $2, NOW() + INTERVAL '1 hour')`,
        [admin.id, tokenHash]
      );

      const resetPath = `/admin/login?resetToken=${rawToken}`;
      const logsDir = path.join(PROJECT_ROOT, 'logs');
      await fs.mkdir(logsDir, { recursive: true });
      await fs.appendFile(
        path.join(logsDir, 'dev-reset-links.log'),
        `[${new Date().toISOString()}] ${admin.email} -> ${resetPath}\n`,
        'utf8'
      );
      console.log(`[Password Reset Link for ${admin.email}]: ${resetPath}`);

      await logActivity({
        adminUserId: admin.id,
        adminEmail: admin.email,
        action: 'PASSWORD_RESET_REQUEST',
        entityType: 'admin_user',
        entityId: String(admin.id),
        summary: `Password reset token generated for ${admin.email}`,
        ipAddress: getClientIp(req),
      });
    }

    // Generic response prevents account enumeration
    res.json({
      ok: true,
      message:
        'If an active administrator account matches that email, a one-hour password reset link has been generated (check server logs / logs/dev-reset-links.log in local mode when SMTP is not configured).',
    });
  } catch (err) {
    next(err);
  }
});

router.post('/reset-password', authLimiter, async (req, res, next) => {
  try {
    const token = cleanStr(req.body?.token, 128);
    const newPassword = String(req.body?.newPassword || '');

    if (!token || token.length < 32) {
      return res.status(400).json({ error: 'Invalid or missing password reset token.' });
    }
    if (newPassword.length < 8 || newPassword.length > 128) {
      return res.status(400).json({ error: 'New password must be between 8 and 128 characters.' });
    }

    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

    const { rows } = await query(
      `SELECT t.id, t.admin_user_id, u.email, u.is_active
       FROM password_reset_tokens t
       JOIN admin_users u ON u.id = t.admin_user_id
       WHERE t.token_hash = $1 AND t.used_at IS NULL AND t.expires_at > NOW()`,
      [tokenHash]
    );
    const record = rows[0];
    if (!record || !record.is_active) {
      return res.status(400).json({ error: 'Reset token is invalid or has expired.' });
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await query('UPDATE admin_users SET password_hash = $1, updated_at = NOW() WHERE id = $2', [
      passwordHash,
      record.admin_user_id,
    ]);
    await query('UPDATE password_reset_tokens SET used_at = NOW() WHERE id = $1', [record.id]);

    await logActivity({
      adminUserId: record.admin_user_id,
      adminEmail: record.email,
      action: 'PASSWORD_RESET',
      entityType: 'admin_user',
      entityId: String(record.admin_user_id),
      summary: `Password reset completed for ${record.email}`,
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true, message: 'Password updated successfully. You may now sign in.' });
  } catch (err) {
    next(err);
  }
});

router.post('/change-password', requireAuth, verifyCsrf, async (req, res, next) => {
  try {
    const currentPassword = String(req.body?.currentPassword || '');
    const newPassword = String(req.body?.newPassword || '');

    if (!currentPassword || newPassword.length < 8 || newPassword.length > 128) {
      return res.status(400).json({
        error: 'Current password and a new password (8–128 characters) are required.',
      });
    }

    const { rows } = await query('SELECT password_hash FROM admin_users WHERE id = $1', [req.admin.id]);
    const valid = await bcrypt.compare(currentPassword, rows[0].password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Current password is incorrect.' });
    }

    const newHash = await bcrypt.hash(newPassword, 12);
    await query('UPDATE admin_users SET password_hash = $1, updated_at = NOW() WHERE id = $2', [
      newHash,
      req.admin.id,
    ]);

    await logActivity({
      adminUserId: req.admin.id,
      adminEmail: req.admin.email,
      action: 'UPDATE',
      entityType: 'admin_user',
      entityId: String(req.admin.id),
      summary: `${req.admin.email} changed their own password`,
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true, message: 'Password updated successfully.' });
  } catch (err) {
    next(err);
  }
});

export default router;
