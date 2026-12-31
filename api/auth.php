<?php
/**
 * REDBOND CMS Authentication API (/api/auth/*)
 */

declare(strict_types=1);

require_once dirname(__DIR__) . '/php/auth.php';
require_once dirname(__DIR__) . '/php/validate.php';
require_once dirname(__DIR__) . '/php/activity.php';

send_security_headers(false);
start_app_session();

$action = trim((string) ($_GET['action'] ?? ''), '/');
$method = request_method();

if ($action === 'me' && $method === 'GET') {
    $csrfToken = ensure_csrf_token();
    $admin = current_admin();
    if (!$admin) {
        json_response([
            'authenticated' => false,
            'csrfToken' => $csrfToken,
            'user' => null,
        ]);
    }
    json_response([
        'authenticated' => true,
        'csrfToken' => $csrfToken,
        'user' => $admin,
    ]);
}

if ($action === 'login' && $method === 'POST') {
    check_rate_limit('auth', 30, 900);
    $body = read_json_body();
    $email = strtolower(clean_str($body['email'] ?? '', 160));
    $password = (string) ($body['password'] ?? '');

    if (!is_valid_email($email) || $password === '') {
        json_error('Valid email and password are required.', 400);
    }

    $admin = db_fetch_one(
        'SELECT u.id, u.name, u.email, u.password_hash, u.is_active,
                r.slug AS role_slug, r.name AS role_name, r.permissions
         FROM admin_users u
         JOIN roles r ON r.id = u.role_id
         WHERE LOWER(u.email) = ?',
        [$email]
    );

    if (!$admin) {
        json_error('Invalid email or password.', 401);
    }
    if (((int) $admin['is_active']) !== 1) {
        json_error('This administrator account has been deactivated.', 403);
    }
    if (!password_verify($password, (string) $admin['password_hash'])) {
        json_error('Invalid email or password.', 401);
    }

    session_regenerate_id(true);
    $_SESSION['admin_user_id'] = (int) $admin['id'];
    $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    $csrfToken = $_SESSION['csrf_token'];

    $now = db_now();
    db_execute('UPDATE admin_users SET last_login_at = ?, updated_at = ? WHERE id = ?', [
        $now,
        $now,
        (int) $admin['id'],
    ]);

    log_activity(
        (int) $admin['id'],
        $admin['email'],
        'LOGIN',
        'admin_session',
        (string) $admin['id'],
        "{$admin['name']} ({$admin['role_name']}) signed in to the Admin Dashboard",
        get_client_ip()
    );

    $perms = json_decode((string) $admin['permissions'], true);
    json_response([
        'ok' => true,
        'csrfToken' => $csrfToken,
        'user' => [
            'id' => (int) $admin['id'],
            'name' => $admin['name'],
            'email' => $admin['email'],
            'roleSlug' => $admin['role_slug'],
            'roleName' => $admin['role_name'],
            'permissions' => is_array($perms) ? $perms : [],
        ],
    ]);
}

if ($action === 'logout' && $method === 'POST') {
    verify_csrf();
    $userId = $_SESSION['admin_user_id'] ?? null;
    if ($userId) {
        $row = db_fetch_one('SELECT email, name FROM admin_users WHERE id = ?', [(int) $userId]);
        if ($row) {
            log_activity(
                (int) $userId,
                $row['email'],
                'LOGOUT',
                'admin_session',
                (string) $userId,
                "{$row['name']} signed out",
                get_client_ip()
            );
        }
    }

    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        $params = session_get_cookie_params();
        setcookie(
            session_name(),
            '',
            time() - 42000,
            $params['path'] ?? '/',
            $params['domain'] ?? '',
            (bool) ($params['secure'] ?? false),
            (bool) ($params['httponly'] ?? true)
        );
    }
    session_destroy();
    json_response(['ok' => true]);
}

if ($action === 'forgot-password' && $method === 'POST') {
    check_rate_limit('auth', 30, 900);
    $body = read_json_body();
    $email = strtolower(clean_str($body['email'] ?? '', 160));
    if (!is_valid_email($email)) {
        json_error('Please enter a valid email address.', 400);
    }

    $admin = db_fetch_one('SELECT id, name, email, is_active FROM admin_users WHERE LOWER(email) = ?', [$email]);
    if ($admin && ((int) $admin['is_active']) === 1) {
        $rawToken = bin2hex(random_bytes(32));
        $tokenHash = hash('sha256', $rawToken);
        $now = db_now();
        $expiresAt = gmdate('Y-m-d H:i:s', time() + 3600);

        db_execute(
            'INSERT INTO password_reset_tokens (admin_user_id, token_hash, expires_at, created_at)
             VALUES (?, ?, ?, ?)',
            [(int) $admin['id'], $tokenHash, $expiresAt, $now]
        );

        $resetPath = '/admin/login?resetToken=' . $rawToken;
        $logsDir = REDBOND_ROOT . '/logs';
        if (!is_dir($logsDir)) {
            @mkdir($logsDir, 0775, true);
        }
        @file_put_contents(
            $logsDir . '/dev-reset-links.log',
            sprintf("[%s] %s -> %s\n", gmdate('c'), $admin['email'], $resetPath),
            FILE_APPEND | LOCK_EX
        );

        log_activity(
            (int) $admin['id'],
            $admin['email'],
            'PASSWORD_RESET_REQUEST',
            'admin_user',
            (string) $admin['id'],
            "Password reset token generated for {$admin['email']}",
            get_client_ip()
        );
    }

    json_response([
        'ok' => true,
        'message' => 'If an active administrator account matches that email, a one-hour password reset link has been generated (check logs/dev-reset-links.log when SMTP is not configured).',
    ]);
}

if ($action === 'reset-password' && $method === 'POST') {
    check_rate_limit('auth', 30, 900);
    $body = read_json_body();
    $token = clean_str($body['token'] ?? '', 128);
    $newPassword = (string) ($body['newPassword'] ?? '');

    if ($token === '' || strlen($token) < 32) {
        json_error('Invalid or missing password reset token.', 400);
    }
    if (strlen($newPassword) < 8 || strlen($newPassword) > 128) {
        json_error('New password must be between 8 and 128 characters.', 400);
    }

    $tokenHash = hash('sha256', $token);
    $now = db_now();

    $record = db_fetch_one(
        'SELECT t.id, t.admin_user_id, u.email, u.is_active
         FROM password_reset_tokens t
         JOIN admin_users u ON u.id = t.admin_user_id
         WHERE t.token_hash = ? AND t.used_at IS NULL AND t.expires_at > ?',
        [$tokenHash, $now]
    );

    if (!$record || ((int) $record['is_active']) !== 1) {
        json_error('Reset token is invalid or has expired.', 400);
    }

    $newHash = password_hash($newPassword, PASSWORD_BCRYPT, ['cost' => 12]);
    db_execute('UPDATE admin_users SET password_hash = ?, updated_at = ? WHERE id = ?', [
        $newHash,
        $now,
        (int) $record['admin_user_id'],
    ]);
    db_execute('UPDATE password_reset_tokens SET used_at = ? WHERE id = ?', [$now, (int) $record['id']]);

    log_activity(
        (int) $record['admin_user_id'],
        $record['email'],
        'PASSWORD_RESET',
        'admin_user',
        (string) $record['admin_user_id'],
        "Password reset completed for {$record['email']}",
        get_client_ip()
    );

    json_response(['ok' => true, 'message' => 'Password updated successfully. You may now sign in.']);
}

if ($action === 'change-password' && $method === 'POST') {
    $admin = require_auth();
    verify_csrf();
    $body = read_json_body();
    $currentPassword = (string) ($body['currentPassword'] ?? '');
    $newPassword = (string) ($body['newPassword'] ?? '');

    if ($currentPassword === '' || strlen($newPassword) < 8 || strlen($newPassword) > 128) {
        json_error('Current password and a new password (8–128 characters) are required.', 400);
    }

    $userRow = db_fetch_one('SELECT password_hash FROM admin_users WHERE id = ?', [(int) $admin['id']]);
    if (!$userRow || !password_verify($currentPassword, (string) $userRow['password_hash'])) {
        json_error('Current password is incorrect.', 401);
    }

    $newHash = password_hash($newPassword, PASSWORD_BCRYPT, ['cost' => 12]);
    db_execute('UPDATE admin_users SET password_hash = ?, updated_at = ? WHERE id = ?', [
        $newHash,
        db_now(),
        (int) $admin['id'],
    ]);

    log_activity(
        (int) $admin['id'],
        $admin['email'],
        'UPDATE',
        'admin_user',
        (string) $admin['id'],
        "{$admin['email']} changed their own password",
        get_client_ip()
    );

    json_response(['ok' => true, 'message' => 'Password updated successfully.']);
}

json_error('Auth API endpoint not found.', 404);
