<?php
/**
 * Local PHP Built-in Server Router (`php -S 127.0.0.1:8080 router.php`)
 * Replicates Hostinger Apache .htaccess rewrite rules cleanly for local use.
 */

declare(strict_types=1);

$uriPath = (string) parse_url((string) ($_SERVER['REQUEST_URI'] ?? '/'), PHP_URL_PATH);
$uriPath = '/' . ltrim($uriPath, '/');

// Block direct HTTP access to internal folders and sensitive config files
if (
    preg_match('#^/(php|database|storage|logs)(/|$)#i', $uriPath)
    || preg_match('#^/(config(\.example)?\.php|router\.php|\.htaccess|\.user\.ini|HOSTING-GUIDE\.md)#i', $uriPath)
) {
    http_response_code(403);
    header('Content-Type: text/plain; charset=utf-8');
    echo '403 Forbidden';
    exit;
}

// Clean Admin routes (supports /admin, /admin/dashboard, /admin/team, /admin/settings, etc.)
if ($uriPath === '/admin/login' || $uriPath === '/admin/login/' || $uriPath === '/admin/login.php' || $uriPath === '/admin/login.html') {
    require __DIR__ . '/admin/login.php';
    exit;
}

if (
    $uriPath === '/admin'
    || $uriPath === '/admin/'
    || $uriPath === '/admin/index.php'
    || $uriPath === '/admin/index.html'
    || preg_match('#^/admin/[a-z0-9-]+/?$#i', $uriPath)
) {
    require __DIR__ . '/admin/index.php';
    exit;
}

// Clean API routes
if (preg_match('#^/api/auth/(.+)$#', $uriPath, $m)) {
    $_GET['action'] = $m[1];
    require __DIR__ . '/api/auth.php';
    exit;
}

if (preg_match('#^/api/public/(.+)$#', $uriPath, $m)) {
    $_GET['action'] = $m[1];
    require __DIR__ . '/api/public.php';
    exit;
}

if (preg_match('#^/api/admin/(.+)$#', $uriPath, $m)) {
    $_GET['route'] = $m[1];
    require __DIR__ . '/api/admin.php';
    exit;
}

if (str_starts_with($uriPath, '/api/')) {
    http_response_code(404);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['error' => 'API endpoint not found.']);
    exit;
}

// Serve static assets cleanly with no-cache revalidation headers
$filePath = realpath(__DIR__ . $uriPath);
$rootReal = realpath(__DIR__);

if ($uriPath === '/favicon.ico') {
    header('Cache-Control: no-cache, must-revalidate');
    header('Content-Type: image/x-icon');
    readfile(__DIR__ . '/assets/favicon.ico');
    exit;
}

if ($uriPath === '/sitemap.xml') {
    $_GET['doc'] = 'sitemap';
    require __DIR__ . '/api/seo.php';
    exit;
}

if ($uriPath === '/robots.txt') {
    $_GET['doc'] = 'robots';
    require __DIR__ . '/api/seo.php';
    exit;
}

if ($uriPath === '/' || $uriPath === '/index.html' || $uriPath === '/index.php') {
    require __DIR__ . '/index.php';
    exit;
}

if ($uriPath === '/install.php' && is_file(__DIR__ . '/install.php')) {
    require __DIR__ . '/install.php';
    exit;
}

if ($filePath !== false && $rootReal !== false && str_starts_with($filePath, $rootReal . DIRECTORY_SEPARATOR) && is_file($filePath)) {
    $ext = strtolower(pathinfo($filePath, PATHINFO_EXTENSION));
    $mimeMap = [
        'html' => 'text/html; charset=utf-8',
        'css' => 'text/css; charset=utf-8',
        'js' => 'application/javascript; charset=utf-8',
        'json' => 'application/json; charset=utf-8',
        'png' => 'image/png',
        'jpg' => 'image/jpeg',
        'jpeg' => 'image/jpeg',
        'webp' => 'image/webp',
        'svg' => 'image/svg+xml',
        'ico' => 'image/x-icon',
        'pdf' => 'application/pdf',
    ];
    if (isset($mimeMap[$ext])) {
        header('Content-Type: ' . $mimeMap[$ext]);
    }
    header('Cache-Control: no-cache, must-revalidate');
    readfile($filePath);
    exit;
}

http_response_code(404);
header('Content-Type: text/plain; charset=utf-8');
echo '404 Not Found';
