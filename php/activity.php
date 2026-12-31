<?php
/**
 * REDBOND CMS Audit Activity Logger
 */

declare(strict_types=1);

require_once __DIR__ . '/db.php';

function log_activity(?int $adminUserId, string $adminEmail, string $action, string $entityType, string $entityId, string $summary, string $ipAddress): void
{
    try {
        db_execute(
            'INSERT INTO activity_logs (admin_user_id, admin_email, action, entity_type, entity_id, summary, ip_address, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            [
                $adminUserId,
                substr($adminEmail !== '' ? $adminEmail : 'system', 0, 160),
                substr($action, 0, 40),
                substr($entityType, 0, 60),
                substr($entityId, 0, 60),
                $summary,
                substr($ipAddress, 0, 64),
                db_now(),
            ]
        );
    } catch (Throwable) {
        // Non-blocking audit trail
    }
}
