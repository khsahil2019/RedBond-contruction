import { query } from '../config/db.js';

export async function requireAuth(req, res, next) {
  try {
    const userId = req.session?.adminUserId;
    if (!userId) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    const { rows } = await query(
      `SELECT u.id, u.name, u.email, u.is_active, u.last_login_at,
              r.id AS role_id, r.slug AS role_slug, r.name AS role_name, r.permissions
       FROM admin_users u
       JOIN roles r ON r.id = u.role_id
       WHERE u.id = $1`,
      [userId]
    );

    const admin = rows[0];
    if (!admin || !admin.is_active) {
      req.session.destroy(() => {});
      return res.status(401).json({ error: 'Session expired or account disabled.' });
    }

    req.admin = {
      id: admin.id,
      name: admin.name,
      email: admin.email,
      roleId: admin.role_id,
      roleSlug: admin.role_slug,
      roleName: admin.role_name,
      permissions: admin.permissions,
      lastLoginAt: admin.last_login_at,
    };
    next();
  } catch (err) {
    next(err);
  }
}

export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.admin) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!allowedRoles.includes(req.admin.roleSlug)) {
      return res.status(403).json({
        error: 'Permission denied. Super Admin access is required for this operation.',
      });
    }
    next();
  };
}
