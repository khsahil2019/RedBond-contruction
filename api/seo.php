<?php
/**
 * Dynamic Search Engine Endpoints: /sitemap.xml and /robots.txt
 */

declare(strict_types=1);

require_once dirname(__DIR__) . '/php/seo.php';

$doc = strtolower(trim((string) ($_GET['doc'] ?? 'sitemap')));
$baseUrl = seo_base_url();

if ($doc === 'robots') {
    header('Content-Type: text/plain; charset=utf-8');
    header('Cache-Control: public, max-age=3600');
    echo "User-agent: *\n";
    echo "Allow: /\n";
    echo "Disallow: /admin\n";
    echo "Disallow: /admin/\n";
    echo "Disallow: /api/\n";
    echo "Disallow: /php/\n";
    echo "Disallow: /storage/\n";
    echo "Disallow: /database/\n";
    echo "Disallow: /logs/\n\n";
    echo "Sitemap: {$baseUrl}/sitemap.xml\n";
    exit;
}

// Default: XML Sitemap with Google Image Extensions
$ctx = seo_collect_site_context();
$xmlEsc = static fn (string $v): string => htmlspecialchars($v, ENT_XML1 | ENT_QUOTES, 'UTF-8');

$updatedAtRaw = (string) ($ctx['settings']['updated_at'] ?? '');
$lastmodTs = $updatedAtRaw !== '' ? strtotime($updatedAtRaw) : false;
$lastmodDate = $lastmodTs ? gmdate('Y-m-d', $lastmodTs) : gmdate('Y-m-d');

$imageEntries = [];
$seenImgs = [];
$pushImage = static function (string $relOrUrl, string $title, string $caption = '') use (&$imageEntries, &$seenImgs, $baseUrl): void {
    $abs = seo_abs_url($relOrUrl, $baseUrl);
    if ($abs === '' || isset($seenImgs[$abs])) {
        return;
    }
    $seenImgs[$abs] = true;
    $imageEntries[] = [
        'loc' => $abs,
        'title' => trim($title),
        'caption' => trim($caption),
    ];
};

$pushImage($ctx['heroImageAbs'], $ctx['legalName'], $ctx['metaDescription']);
foreach ($ctx['services'] as $svc) {
    if (!empty($svc['image_url'])) {
        $pushImage((string) $svc['image_url'], (string) $svc['title'] . ' — REDBOND Lucknow', (string) ($svc['short_description'] ?? ''));
    }
}
foreach ($ctx['projects'] as $proj) {
    if (!empty($proj['cover_image_url'])) {
        $pushImage(
            (string) $proj['cover_image_url'],
            trim((string) $proj['title'] . (!empty($proj['location']) ? (' — ' . $proj['location']) : '')),
            (string) ($proj['scope_badge'] ?? $proj['description'] ?? '')
        );
    }
}
foreach ($ctx['projectImages'] as $pi) {
    if (!empty($pi['image_url'])) {
        $pushImage((string) $pi['image_url'], (string) ($pi['caption'] ?? 'REDBOND Site Work'), (string) ($pi['category_tag'] ?? ''));
    }
}

header('Content-Type: application/xml; charset=utf-8');
header('Cache-Control: public, max-age=3600');

echo '<?xml version="1.0" encoding="UTF-8"?>' . "\n";
echo '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">' . "\n";
echo "  <url>\n";
echo '    <loc>' . $xmlEsc($baseUrl . '/') . "</loc>\n";
echo '    <lastmod>' . $xmlEsc($lastmodDate) . "</lastmod>\n";
echo "    <changefreq>weekly</changefreq>\n";
echo "    <priority>1.0</priority>\n";
foreach ($imageEntries as $img) {
    echo "    <image:image>\n";
    echo '      <image:loc>' . $xmlEsc($img['loc']) . "</image:loc>\n";
    if ($img['title'] !== '') {
        echo '      <image:title>' . $xmlEsc($img['title']) . "</image:title>\n";
    }
    if ($img['caption'] !== '') {
        echo '      <image:caption>' . $xmlEsc($img['caption']) . "</image:caption>\n";
    }
    echo "    </image:image>\n";
}
echo "  </url>\n";
echo "</urlset>\n";
