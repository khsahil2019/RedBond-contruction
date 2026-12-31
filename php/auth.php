<?php
/**
 * REDBOND CMS Session, CSRF & RBAC Auth Middleware
 */

declare(strict_types=1);

require_once __DIR__ . '/db.php';

function ensure_csrf_token(): string
{
    start_app_session();
    if (empty($_SESSION['csrf_token']) || !is_string($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf_token'];
}

function get_csrf_header_value(): string
{
    if (!empty($_SERVER['HTTP_X_CSRF_TOKEN'])) {
        return (string) $_SERVER['HTTP_X_CSRF_TOKEN'];
    }
    if (function_exists('getallheaders')) {
        foreach (getallheaders() as $k => $v) {
            if (strcasecmp((string) $k, 'X-CSRF-Token') === 0) {
                return (string) $v;
            }
        }
    }
    return '';
}

function verify_csrf(): void
{
    $method = request_method();
    if ($method === 'GET' || $method === 'HEAD' || $method === 'OPTIONS') {
        return;
    }
    $sessionToken = (string) ($_SESSION['csrf_token'] ?? '');
    $headerToken = get_csrf_header_value();
    if ($sessionToken === '' || $headerToken === '' || !hash_equals($sessionToken, $headerToken)) {
        json_error('Invalid or missing CSRF security token. Please refresh and retry.', 403);
    }
}

function current_admin(): ?array
{
    start_app_session();
    $userId = $_SESSION['admin_user_id'] ?? null;
    if (!$userId) {
        return null;
    }
    $row = db_fetch_one(
        'SELECT u.id, u.name, u.email, u.is_active, u.last_login_at,
                r.slug AS role_slug, r.name AS role_name, r.permissions
         FROM admin_users u
         JOIN roles r ON r.id = u.role_id
         WHERE u.id = ?',
        [(int) $userId]
    );
    if (!$row || ((int) $row['is_active']) !== 1) {
        return null;
    }
    $perms = json_decode((string) $row['permissions'], true);
    return [
        'id' => (int) $row['id'],
        'name' => $row['name'],
        'email' => $row['email'],
        'roleSlug' => $row['role_slug'],
        'roleName' => $row['role_name'],
        'permissions' => is_array($perms) ? $perms : [],
        'lastLoginAt' => $row['last_login_at'],
    ];
}

function require_auth(): array
{
    $admin = current_admin();
    if (!$admin) {
        json_error('Authentication required.', 401);
    }
    return $admin;
}

function require_role(array $admin, string ...$allowedRoles): void
{
    if (!in_array($admin['roleSlug'], $allowedRoles, true)) {
        json_error('You do not have permission to perform this action.', 403);
    }
}

function check_rate_limit(string $bucket, int $maxAttempts = 25, int $windowSeconds = 900): void
{
    $dir = REDBOND_ROOT . '/storage/ratelimit';
    if (!is_dir($dir)) {
        @mkdir($dir, 0775, true);
    }
    $ip = get_client_ip() ?: 'unknown';
    $file = $dir . '/' . hash('sha256', $bucket . ':' . $ip) . '.json';
    $now = time();
    $hits = [];

    if (is_file($file)) {
        $raw = @file_get_contents($file);
        $decoded = is_string($raw) ? json_decode($raw, true) : [];
        if (is_array($decoded)) {
            $hits = array_values(array_filter($decoded, static fn ($ts) => ($now - (int) $ts) < $windowSeconds));
        }
    }

    if (count($hits) >= $maxAttempts) {
        json_error('Too many requests from this IP. Please try again later.', 429);
    }

    $hits[] = $now;
    @file_put_contents($file, json_encode($hits), LOCK_EX);
}
