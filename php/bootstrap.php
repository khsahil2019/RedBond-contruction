<?php
/**
 * REDBOND CMS Core Bootstrap (PHP 8.x)
 */

declare(strict_types=1);

define('REDBOND_ROOT', dirname(__DIR__));

function app_config(): array
{
    static $cfg = null;
    if ($cfg !== null) {
        return $cfg;
    }
    $cfgPath = REDBOND_ROOT . '/config.php';
    if (!file_exists($cfgPath)) {
        $cfgPath = REDBOND_ROOT . '/config.example.php';
    }
    $cfg = require $cfgPath;
    return $cfg;
}

function start_app_session(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    $cfg = app_config();
    $isHttps = !empty($cfg['cookie_secure'])
        || (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');

    $sessionDir = REDBOND_ROOT . '/storage/sessions';
    if (!is_dir($sessionDir)) {
        @mkdir($sessionDir, 0775, true);
    }
    if (is_dir($sessionDir) && is_writable($sessionDir)) {
        session_save_path($sessionDir);
    }

    session_name((string) ($cfg['session_name'] ?? 'REDBOND_SID'));
    session_set_cookie_params([
        'lifetime' => (int) ($cfg['session_lifetime_seconds'] ?? 28800),
        'path' => '/',
        'domain' => '',
        'secure' => $isHttps,
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
}

function asset_version_suffix(string $relPath): string
{
    $full = REDBOND_ROOT . '/' . ltrim($relPath, '/');
    $mtime = @filemtime($full);
    return $mtime ? ('?v=' . $mtime) : '?v=20270102';
}

function send_security_headers(bool $isHtml = false, bool $noIndex = true): void
{
    header('X-Content-Type-Options: nosniff');
    header('X-Frame-Options: SAMEORIGIN');
    header('Referrer-Policy: strict-origin-when-cross-origin');
    if ($isHtml) {
        if ($noIndex) {
            header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
            header('Pragma: no-cache');
            header('X-LiteSpeed-Cache-Control: no-cache');
            header('X-Robots-Tag: noindex, nofollow');
        }
        header(
            "Content-Security-Policy: default-src 'self'; "
            . "script-src 'self'; "
            . "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
            . "font-src 'self' https://fonts.gstatic.com; "
            . "img-src 'self' data: blob: https://maps.gstatic.com https://*.googleapis.com; "
            . "frame-src 'self' https://maps.google.com https://www.google.com; "
            . "connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self';"
        );
    }
}

function json_response(array $payload, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
    header('X-LiteSpeed-Cache-Control: no-cache');
    header('X-Robots-Tag: noindex, nofollow');
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function json_error(string $message, int $status = 400): never
{
    json_response(['error' => $message], $status);
}

function read_json_body(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        return is_array($_POST) ? $_POST : [];
    }
    $decoded = json_decode($raw, true);
    if (is_array($decoded)) {
        return $decoded;
    }
    return is_array($_POST) ? $_POST : [];
}

function request_method(): string
{
    return strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'));
}

function normalize_row_types(?array $row, array $boolCols = [], array $intCols = [], array $jsonCols = []): ?array
{
    if ($row === null) {
        return null;
    }
    foreach ($boolCols as $col) {
        if (array_key_exists($col, $row)) {
            $row[$col] = ((int) $row[$col]) === 1 || $row[$col] === true || $row[$col] === 't' || $row[$col] === 'true';
        }
    }
    foreach ($intCols as $col) {
        if (array_key_exists($col, $row) && $row[$col] !== null) {
            $row[$col] = (int) $row[$col];
        }
    }
    foreach ($jsonCols as $col) {
        if (array_key_exists($col, $row) && is_string($row[$col])) {
            $decoded = json_decode($row[$col], true);
            $row[$col] = is_array($decoded) ? $decoded : [];
        }
    }
    return $row;
}

function normalize_rows(array $rows, array $boolCols = [], array $intCols = [], array $jsonCols = []): array
{
    return array_map(
        static fn ($r) => normalize_row_types($r, $boolCols, $intCols, $jsonCols),
        $rows
    );
}

function favicon_mime_for_path(string $url): string
{
    $clean = strtolower((string) strtok($url, '?'));
    if (str_ends_with($clean, '.png')) {
        return 'image/png';
    }
    if (str_ends_with($clean, '.svg')) {
        return 'image/svg+xml';
    }
    if (str_ends_with($clean, '.webp')) {
        return 'image/webp';
    }
    if (str_ends_with($clean, '.jpg') || str_ends_with($clean, '.jpeg')) {
        return 'image/jpeg';
    }
    return 'image/x-icon';
}

function current_site_favicon(): array
{
    $default = 'assets/images/redbond-favicon.png';
    try {
        if (function_exists('db_fetch_one')) {
            $row = db_fetch_one('SELECT favicon_url, updated_at FROM website_settings WHERE id = 1');
            $url = trim((string) ($row['favicon_url'] ?? ''));
            if ($url !== '') {
                $href = (str_starts_with($url, 'http://') || str_starts_with($url, 'https://') || str_starts_with($url, '/'))
                    ? $url
                    : ('/' . ltrim($url, '/'));
                $ver = !empty($row['updated_at']) ? strtotime((string) $row['updated_at']) : false;
                $sep = str_contains($href, '?') ? '&' : '?';
                return [
                    'href' => $ver ? ($href . $sep . 'v=' . $ver) : $href,
                    'type' => favicon_mime_for_path($url),
                ];
            }
        }
    } catch (Throwable) {
        // Fallback below
    }
    return ['href' => '/' . $default, 'type' => 'image/png'];
}
