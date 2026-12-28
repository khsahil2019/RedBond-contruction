import { query } from '../config/db.js';

export async function logActivity({
  adminUserId = null,
  adminEmail = 'system',
  action,
  entityType,
  entityId = '',
  summary,
  ipAddress = '',
}) {
  try {
    await query(
      `INSERT INTO activity_logs (admin_user_id, admin_email, action, entity_type, entity_id, summary, ip_address)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        adminUserId,
        String(adminEmail).slice(0, 160),
        String(action).slice(0, 40),
        String(entityType).slice(0, 60),
        String(entityId).slice(0, 60),
        String(summary).slice(0, 500),
        String(ipAddress).slice(0, 64),
      ]
    );
  } catch (err) {
    console.error('[Activity Log Error]', err.message);
  }
}
