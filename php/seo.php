<?php
/**
 * REDBOND Technical & Local SEO Helper (SSR Meta, Schema.org JSON-LD, Canonical)
 */

declare(strict_types=1);

require_once __DIR__ . '/db.php';
require_once __DIR__ . '/validate.php';

function seo_base_url(): string
{
    $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
    $scheme = $https ? 'https' : 'http';

    $rawHost = (string) ($_SERVER['HTTP_HOST'] ?? '');
    $cleanHost = (string) preg_replace('/[^a-zA-Z0-9.\-:]/', '', $rawHost);
    if ($cleanHost === '') {
        return 'https://redbondengineers.in';
    }
    return $scheme . '://' . $cleanHost;
}

function seo_abs_url(string $pathOrUrl, string $baseUrl): string
{
    $raw = trim($pathOrUrl);
    if ($raw === '') {
        return $baseUrl . '/assets/images/hero-construction-pro.jpg';
    }
    if (preg_match('/^https?:\/\//i', $raw)) {
        return $raw;
    }
    return $baseUrl . '/' . ltrim($raw, '/');
}

function seo_faqs(): array
{
    return [
        [
            'question' => 'What construction and civil engineering services does REDBOND provide?',
            'answer' => 'REDBOND Engineers & Construction Pvt. Ltd. delivers 7 specialized divisions under one coordinated engineering team: new residential and commercial construction, basement and roof waterproofing, interior construction and fit-outs, MEP (mechanical, electrical, and plumbing) services, structural repair and rehabilitation, road construction, and complete turnkey project delivery.',
        ],
        [
            'question' => 'Where is REDBOND Engineers & Construction located and which areas do you serve?',
            'answer' => 'REDBOND is headquartered at Engineering Chauraha, Lucknow, Uttar Pradesh, serving residential, commercial, and institutional clients across Lucknow (including Jankipuram, Aliganj, Vikas Nagar, Gomti Nagar, Indira Nagar, and Hazratganj), nearby Uttar Pradesh districts, and hospitality and commercial projects across Delhi NCR and North India.',
        ],
        [
            'question' => 'Do you handle turnkey home and commercial building construction end-to-end?',
            'answer' => 'Yes. Under our turnkey project model, REDBOND manages site survey, structural execution, RCC framing, brickwork, waterproofing, MEP installation, architectural finishes, and quality-checked handover through one accountable B.Tech Civil Engineering leadership team.',
        ],
        [
            'question' => 'What experience and projects has REDBOND delivered?',
            'answer' => 'Led by Co-Founder Directors Shadan Khan and Salahuddin Mohd Sarim Khan (B.Tech Civil Engineers with over 5 years of hands-on site supervision experience each), REDBOND has delivered 10+ residential and commercial works including projects for The Surya Hotel (New Friends Colony, Delhi), The Lemon Tree Hotel (Aerocity, Delhi), and residential developments across Delhi NCR and Lucknow.',
        ],
        [
            'question' => 'How do I request a construction estimate or site inspection in Lucknow or Delhi NCR?',
            'answer' => 'Share your plot location, approximate built-up scope, and required service in the quote form on this page, call our engineering desk on +91 81748 08074 (Mon–Sat, 9:30 AM–6:30 PM), or send project details directly on WhatsApp to schedule an engineering review.',
        ],
    ];
}

function seo_collect_site_context(): array
{
    $baseUrl = seo_base_url();
    $settings = [];
    $homepage = [];
    $services = [];
    $projects = [];
    $team = [];
    $projectImages = [];

    try {
        $settings = normalize_row_types(
            db_fetch_one('SELECT * FROM website_settings WHERE id = 1'),
            ['whatsapp_enabled'],
            ['id'],
            ['social_links', 'theme_colors']
        ) ?: [];
        $homepage = normalize_row_types(db_fetch_one('SELECT * FROM homepage_content WHERE id = 1'), [], ['id']) ?: [];
        $services = normalize_rows(
            db_fetch_all('SELECT * FROM services WHERE is_published = 1 ORDER BY sort_order ASC, id ASC'),
            ['is_featured', 'is_published'],
            ['id', 'sort_order']
        );
        $projects = normalize_rows(
            db_fetch_all('SELECT * FROM projects WHERE is_published = 1 ORDER BY sort_order ASC, id ASC'),
            ['is_featured', 'is_published'],
            ['id', 'sort_order']
        );
        $team = normalize_rows(
            db_fetch_all('SELECT * FROM team_members WHERE is_visible = 1 ORDER BY sort_order ASC, id ASC'),
            ['is_founder', 'is_visible'],
            ['id', 'sort_order']
        );
        $projectImages = db_fetch_all('SELECT image_url, caption, category_tag FROM project_images ORDER BY sort_order ASC, id ASC');
    } catch (Throwable) {
        // Fallback safely to built-in defaults if DB is uninitialized
    }

    $companyName = trim((string) ($settings['company_name'] ?? 'REDBOND'));
    $legalName = trim((string) ($settings['legal_name'] ?? 'REDBOND Engineers & Construction Pvt. Ltd.'));
    $websiteTitle = trim((string) ($settings['website_title'] ?? 'REDBOND Engineers & Construction | Civil Builders Lucknow'));
    $metaDesc = trim((string) ($settings['meta_description'] ?? 'Civil construction, turnkey projects, waterproofing, MEP, interiors & structural repair by REDBOND, Engineering Chauraha, Lucknow across UP & Delhi NCR.'));
    $seoKeywords = trim((string) ($settings['seo_keywords'] ?? 'REDBOND Engineers & Construction, civil contractor in Lucknow, turnkey construction Lucknow, building contractor Engineering Chauraha Lucknow, house construction Lucknow, commercial construction company Lucknow, waterproofing services Lucknow, MEP contractors Lucknow, structural repair Delhi NCR, interior contractor Lucknow'));

    $theme = is_array($settings['theme_colors'] ?? null) ? $settings['theme_colors'] : [];
    $primaryColor = sanitize_hex_color($theme['primary'] ?? '#e05319', '#e05319');
    $favicon = current_site_favicon();

    $heroImgRel = (string) ($homepage['hero_image_url'] ?? 'assets/images/hero-construction-pro.jpg');
    $heroImgAbs = seo_abs_url($heroImgRel, $baseUrl);
    $logoRel = (string) ($settings['logo_image_url'] ?? 'assets/images/redbond-favicon.png');
    $logoAbs = seo_abs_url($logoRel !== '' ? $logoRel : 'assets/images/redbond-favicon.png', $baseUrl);

    $phone = trim((string) ($settings['phone'] ?? '+91 81748 08074'));
    $addressStreet = trim((string) ($settings['office_address'] ?? 'Engineering Chauraha, Lucknow'));
    $email = trim((string) ($settings['email'] ?? ''));

    $socialLinks = [];
    if (is_array($settings['social_links'] ?? null)) {
        foreach ($settings['social_links'] as $url) {
            $cleanUrl = trim((string) $url);
            if ($cleanUrl !== '' && preg_match('/^https?:\/\//i', $cleanUrl)) {
                $socialLinks[] = $cleanUrl;
            }
        }
    }

    $areaNames = [
        'Lucknow',
        'Engineering Chauraha, Lucknow',
        'Jankipuram, Lucknow',
        'Aliganj, Lucknow',
        'Gomti Nagar, Lucknow',
        'Vikas Nagar, Lucknow',
        'Indira Nagar, Lucknow',
        'Uttar Pradesh',
        'Delhi NCR',
        'New Friends Colony, Delhi',
        'Aerocity, Delhi',
    ];
    foreach ($projects as $p) {
        $loc = trim((string) ($p['location'] ?? ''));
        if ($loc !== '' && !in_array($loc, $areaNames, true)) {
            $areaNames[] = $loc;
        }
    }

    $serviceCatalogItems = [];
    foreach ($services as $svc) {
        $serviceCatalogItems[] = [
            '@type' => 'Offer',
            'itemOffered' => [
                '@type' => 'Service',
                'name' => trim((string) ($svc['title'] ?? 'Civil Engineering')),
                'description' => trim((string) ($svc['short_description'] ?? '')),
                'areaServed' => ['Lucknow', 'Uttar Pradesh', 'Delhi NCR'],
                'provider' => ['@id' => $baseUrl . '/#organization'],
            ],
        ];
    }

    $founders = [];
    foreach ($team as $member) {
        if (!empty($member['is_founder'])) {
            $founders[] = [
                '@type' => 'Person',
                'name' => (string) $member['name'],
                'jobTitle' => (string) ($member['role_title'] ?? 'Director & Co-Founder'),
                'description' => (string) ($member['qualification'] ?? 'Civil Engineer · B.Tech'),
            ];
        }
    }

    $projectListItems = [];
    foreach ($projects as $idx => $proj) {
        $projectListItems[] = [
            '@type' => 'ListItem',
            'position' => $idx + 1,
            'name' => trim((string) ($proj['title'] ?? 'Project')) . (!empty($proj['location']) ? (' — ' . $proj['location']) : ''),
            'description' => trim((string) ($proj['scope_badge'] ?? '') . ' ' . (string) ($proj['description'] ?? '')),
        ];
    }

    $faqEntities = [];
    foreach (seo_faqs() as $faq) {
        $faqEntities[] = [
            '@type' => 'Question',
            'name' => $faq['question'],
            'acceptedAnswer' => [
                '@type' => 'Answer',
                'text' => $faq['answer'],
            ],
        ];
    }

    $orgSchema = [
        '@type' => ['GeneralContractor', 'LocalBusiness'],
        '@id' => $baseUrl . '/#organization',
        'name' => $legalName,
        'alternateName' => $companyName,
        'url' => $baseUrl . '/',
        'logo' => $logoAbs,
        'image' => $heroImgAbs,
        'description' => $metaDesc,
        'foundingDate' => '2023',
        'telephone' => $phone,
        'priceRange' => '$$',
        'address' => [
            '@type' => 'PostalAddress',
            'streetAddress' => $addressStreet,
            'addressLocality' => 'Lucknow',
            'addressRegion' => 'UP',
            'addressCountry' => 'IN',
        ],
        'openingHoursSpecification' => [
            [
                '@type' => 'OpeningHoursSpecification',
                'dayOfWeek' => ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
                'opens' => '09:30',
                'closes' => '18:30',
            ],
        ],
        'areaServed' => array_map(
            static fn (string $area): array => ['@type' => 'Place', 'name' => $area],
            $areaNames
        ),
        'knowsAbout' => [
            'Civil Construction',
            'Turnkey Building Projects',
            'Residential & Commercial Construction',
            'Basement and Terrace Waterproofing',
            'MEP Services',
            'Interior Construction',
            'Structural Repair & Rehabilitation',
            'Road Construction',
        ],
    ];
    if ($email !== '') {
        $orgSchema['email'] = $email;
    }
    if ($socialLinks) {
        $orgSchema['sameAs'] = $socialLinks;
    }
    if ($founders) {
        $orgSchema['founder'] = $founders;
    }
    if ($serviceCatalogItems) {
        $orgSchema['hasOfferCatalog'] = [
            '@type' => 'OfferCatalog',
            'name' => 'Civil Construction & Engineering Divisions',
            'itemListElement' => $serviceCatalogItems,
        ];
    }

    $graph = [
        $orgSchema,
        [
            '@type' => 'WebSite',
            '@id' => $baseUrl . '/#website',
            'url' => $baseUrl . '/',
            'name' => $legalName,
            'inLanguage' => 'en-IN',
            'publisher' => ['@id' => $baseUrl . '/#organization'],
        ],
        [
            '@type' => 'FAQPage',
            '@id' => $baseUrl . '/#faq',
            'mainEntity' => $faqEntities,
        ],
    ];
    if ($projectListItems) {
        $graph[] = [
            '@type' => 'ItemList',
            '@id' => $baseUrl . '/#projects-list',
            'name' => 'REDBOND Selected Civil & Commercial Construction Projects',
            'itemListElement' => $projectListItems,
        ];
    }

    $schemaJson = json_encode(
        ['@context' => 'https://schema.org', '@graph' => $graph],
        JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES
    ) ?: '{}';

    return [
        'baseUrl' => $baseUrl,
        'companyName' => $companyName,
        'legalName' => $legalName,
        'websiteTitle' => $websiteTitle,
        'metaDescription' => $metaDesc,
        'seoKeywords' => $seoKeywords,
        'primaryColor' => $primaryColor,
        'favicon' => $favicon,
        'heroImageAbs' => $heroImgAbs,
        'logoAbs' => $logoAbs,
        'schemaJson' => $schemaJson,
        'settings' => $settings,
        'services' => $services,
        'projects' => $projects,
        'projectImages' => $projectImages,
    ];
}

function render_seo_homepage_html(): string
{
    $htmlPath = REDBOND_ROOT . '/index.html';
    $html = (string) @file_get_contents($htmlPath);
    if ($html === '') {
        return '<!DOCTYPE html><html lang="en"><body><h1>REDBOND Engineers &amp; Construction</h1></body></html>';
    }

    $ctx = seo_collect_site_context();
    $e = static fn (string $v): string => htmlspecialchars($v, ENT_QUOTES, 'UTF-8');
    $safeJson = str_replace('</script>', '<\/script>', $ctx['schemaJson']);

    $seoBlock = implode("\n  ", [
        '<title id="site-title">' . $e($ctx['websiteTitle']) . '</title>',
        '<meta name="description" id="meta-description" content="' . $e($ctx['metaDescription']) . '">',
        '<meta name="keywords" id="meta-keywords" content="' . $e($ctx['seoKeywords']) . '">',
        '<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">',
        '<meta name="author" content="' . $e($ctx['legalName']) . '">',
        '<meta name="theme-color" id="meta-theme-color" content="' . $e($ctx['primaryColor']) . '">',
        '<meta name="geo.region" content="IN-UP">',
        '<meta name="geo.placename" content="Lucknow, Uttar Pradesh, India">',
        '<link rel="canonical" id="canonical-link" href="' . $e($ctx['baseUrl'] . '/') . '">',
        '<meta property="og:locale" content="en_IN">',
        '<meta property="og:type" content="website">',
        '<meta property="og:site_name" id="og-site-name" content="' . $e($ctx['legalName']) . '">',
        '<meta property="og:title" id="og-title" content="' . $e($ctx['websiteTitle']) . '">',
        '<meta property="og:description" id="og-description" content="' . $e($ctx['metaDescription']) . '">',
        '<meta property="og:url" id="og-url" content="' . $e($ctx['baseUrl'] . '/') . '">',
        '<meta property="og:image" id="og-image" content="' . $e($ctx['heroImageAbs']) . '">',
        '<meta property="og:image:alt" content="' . $e($ctx['legalName'] . ' civil engineering and construction site') . '">',
        '<meta name="twitter:card" content="summary_large_image">',
        '<meta name="twitter:title" id="twitter-title" content="' . $e($ctx['websiteTitle']) . '">',
        '<meta name="twitter:description" id="twitter-description" content="' . $e($ctx['metaDescription']) . '">',
        '<meta name="twitter:image" id="twitter-image" content="' . $e($ctx['heroImageAbs']) . '">',
        '<script type="application/ld+json" id="seo-structured-data">' . $safeJson . '</script>',
    ]);

    if (preg_match('/<!--\s*SEO:START\s*-->[\s\S]*?<!--\s*SEO:END\s*-->/', $html)) {
        $html = (string) preg_replace(
            '/<!--\s*SEO:START\s*-->[\s\S]*?<!--\s*SEO:END\s*-->/',
            "<!-- SEO:START -->\n  " . $seoBlock . "\n  <!-- SEO:END -->",
            $html,
            1
        );
    }

    // Also keep SSR favicon & asset version stamps fresh on live site
    $favHref = ltrim($ctx['favicon']['href'], '/');
    $html = (string) preg_replace(
        '/<link rel="icon" id="site-favicon"[^>]*>/',
        '<link rel="icon" id="site-favicon" href="' . $e($favHref) . '" type="' . $e($ctx['favicon']['type']) . '">',
        $html,
        1
    );
    $html = (string) preg_replace(
        '/<link rel="apple-touch-icon" id="site-apple-icon"[^>]*>/',
        '<link rel="apple-touch-icon" id="site-apple-icon" href="' . $e($favHref) . '">',
        $html,
        1
    );

    $cssVer = ltrim(asset_version_suffix('style.css'), '?');
    $jsVer = ltrim(asset_version_suffix('script.js'), '?');
    $html = (string) preg_replace('/href="style\.css(?:\?[^"]*)?"/', 'href="style.css?' . $e($cssVer) . '"', $html, 1);
    $html = (string) preg_replace('/src="script\.js(?:\?[^"]*)?"/', 'src="script.js?' . $e($jsVer) . '"', $html, 1);

    return $html;
}
