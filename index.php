<?php
/**
 * REDBOND Engineers & Construction — Public Homepage (Server-Rendered SEO Entry)
 */

declare(strict_types=1);

require_once __DIR__ . '/php/seo.php';

send_security_headers(true, false);
header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-cache, must-revalidate');
header('X-Robots-Tag: index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1');

echo render_seo_homepage_html();
