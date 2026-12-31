<?php
/**
 * REDBOND CMS Public Website API (/api/public/*)
 */

declare(strict_types=1);

require_once dirname(__DIR__) . '/php/auth.php';
require_once dirname(__DIR__) . '/php/validate.php';

send_security_headers(false);

$action = trim((string) ($_GET['action'] ?? ''), '/');
$method = request_method();

if ($action === 'site' && $method === 'GET') {
    $settings = normalize_row_types(
        db_fetch_one('SELECT * FROM website_settings WHERE id = 1'),
        ['whatsapp_enabled'],
        ['id'],
        ['social_links', 'theme_colors']
    ) ?: [];

    $homepage = normalize_row_types(
        db_fetch_one('SELECT * FROM homepage_content WHERE id = 1'),
        [],
        ['id']
    ) ?: [];

    $sections = normalize_rows(
        db_fetch_all('SELECT * FROM homepage_sections ORDER BY sort_order ASC, id ASC'),
        ['is_visible'],
        ['id', 'sort_order']
    );

    $stats = normalize_rows(
        db_fetch_all('SELECT * FROM homepage_stats WHERE is_visible = 1 ORDER BY sort_order ASC, id ASC'),
        ['is_visible'],
        ['id', 'sort_order']
    );

    $about = normalize_row_types(
        db_fetch_one('SELECT * FROM about_content WHERE id = 1'),
        [],
        ['id'],
        ['values_json', 'execution_phases_json']
    ) ?: [];

    $team = normalize_rows(
        db_fetch_all('SELECT * FROM team_members WHERE is_visible = 1 ORDER BY sort_order ASC, id ASC'),
        ['is_founder', 'is_visible'],
        ['id', 'sort_order']
    );

    $services = normalize_rows(
        db_fetch_all('SELECT * FROM services WHERE is_published = 1 ORDER BY sort_order ASC, id ASC'),
        ['is_featured', 'is_published'],
        ['id', 'sort_order']
    );

    $projectsRaw = normalize_rows(
        db_fetch_all('SELECT * FROM projects WHERE is_published = 1 ORDER BY sort_order ASC, id ASC'),
        ['is_featured', 'is_published'],
        ['id', 'sort_order']
    );

    $projectImagesRaw = db_fetch_all(
        'SELECT pi.*, p.title AS project_title, p.location AS project_location, p.scope_badge AS project_scope, p.is_published AS project_published
         FROM project_images pi
         LEFT JOIN projects p ON p.id = pi.project_id
         WHERE pi.project_id IS NULL OR p.is_published = 1
         ORDER BY pi.sort_order ASC, pi.id ASC'
    );

    $imagesByProject = [];
    $galleryImages = [];

    foreach ($projectImagesRaw as $img) {
        $pid = $img['project_id'] !== null ? (int) $img['project_id'] : null;
        if ($pid !== null) {
            $imagesByProject[$pid][] = [
                'id' => (int) $img['id'],
                'imageUrl' => $img['image_url'],
                'caption' => $img['caption'],
                'categoryTag' => $img['category_tag'],
                'sortOrder' => (int) $img['sort_order'],
            ];
        }
        if (((int) $img['show_in_gallery']) === 1) {
            $galleryImages[] = [
                'id' => (int) $img['id'],
                'projectId' => $pid,
                'projectTitle' => $img['project_title'] ?? '',
                'projectLocation' => $img['project_location'] ?? '',
                'imageUrl' => $img['image_url'],
                'caption' => ($img['caption'] ?: ($img['project_title'] ?: 'Site work')),
                'categoryTag' => $img['category_tag'] ?: 'Projects',
                'sortOrder' => (int) $img['sort_order'],
            ];
        }
    }

    $projects = array_map(static function (array $p) use ($imagesByProject): array {
        $pid = (int) $p['id'];
        $p['images'] = $imagesByProject[$pid] ?? [[
            'id' => 0,
            'imageUrl' => $p['cover_image_url'],
            'caption' => $p['title'],
            'categoryTag' => $p['category'],
            'sortOrder' => 1,
        ]];
        return $p;
    }, $projectsRaw);

    $testimonials = normalize_rows(
        db_fetch_all('SELECT * FROM testimonials WHERE is_enabled = 1 ORDER BY sort_order ASC, id ASC'),
        ['is_enabled'],
        ['id', 'rating', 'sort_order']
    );

    $navItems = normalize_rows(
        db_fetch_all('SELECT * FROM navigation_items WHERE is_enabled = 1 ORDER BY sort_order ASC, id ASC'),
        ['is_enabled', 'open_in_new_tab'],
        ['id', 'sort_order']
    );

    $headerNav = array_values(array_filter($navItems, static fn ($n) => $n['location'] === 'header'));
    $footerNav = array_values(array_filter($navItems, static fn ($n) => $n['location'] === 'footer'));

    json_response([
        'settings' => $settings,
        'homepage' => $homepage,
        'sections' => $sections,
        'stats' => $stats,
        'about' => $about,
        'team' => $team,
        'services' => $services,
        'projects' => $projects,
        'galleryImages' => $galleryImages,
        'testimonials' => $testimonials,
        'navigation' => [
            'header' => $headerNav,
            'footer' => $footerNav,
        ],
    ]);
}

if ($action === 'visit' && $method === 'POST') {
    $body = read_json_body();
    $pagePath = clean_str($body['path'] ?? '/', 160) ?: '/';
    $ua = strtolower((string) ($_SERVER['HTTP_USER_AGENT'] ?? ''));
    $deviceType = 'desktop';
    if (preg_match('/mobile|iphone|android.*mobile/', $ua)) {
        $deviceType = 'mobile';
    } elseif (preg_match('/ipad|tablet/', $ua)) {
        $deviceType = 'tablet';
    }

    $refDomain = '';
    $rawRef = clean_str($body['referrer'] ?? ($_SERVER['HTTP_REFERER'] ?? ''), 300);
    if ($rawRef !== '') {
        $host = parse_url($rawRef, PHP_URL_HOST);
        if (is_string($host)) {
            $refDomain = substr($host, 0, 140);
        }
    }

    db_execute(
        'INSERT INTO site_visits (path, referrer_domain, user_agent_type, visited_on, created_at)
         VALUES (?, ?, ?, ?, ?)',
        [$pagePath, $refDomain, $deviceType, gmdate('Y-m-d'), db_now()]
    );

    json_response(['ok' => true], 201);
}

if ($action === 'enquiries' && $method === 'POST') {
    check_rate_limit('enquiries', 25, 900);
    $body = read_json_body();
    $name = clean_str($body['name'] ?? '', 120);
    $phone = clean_str($body['phone'] ?? '', 40);
    $email = strtolower(clean_str($body['email'] ?? '', 160));
    $service = clean_str($body['service'] ?? 'General enquiry', 140) ?: 'General enquiry';
    $message = clean_str($body['project'] ?? ($body['message'] ?? ''), 1200);

    if (mb_strlen($name, 'UTF-8') < 2) {
        json_error('Please enter your name (at least 2 characters).', 400);
    }
    if (!is_valid_phone($phone)) {
        json_error('Please enter a valid 8 to 15 digit phone number.', 400);
    }
    if ($email !== '' && !is_valid_email($email)) {
        json_error('Please enter a valid email address.', 400);
    }
    if (mb_strlen($message, 'UTF-8') < 10) {
        json_error('Please provide at least 10 characters of project details.', 400);
    }

    $now = db_now();
    db_execute(
        'INSERT INTO enquiries (customer_name, phone, email, service_requested, message, status, internal_notes, source, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [$name, $phone, $email, $service, $message, 'new', '', 'website_form', $now, $now]
    );
    $id = db_insert_id();

    json_response([
        'ok' => true,
        'enquiryId' => $id,
        'createdAt' => $now,
        'message' => 'Your project enquiry has been saved to the REDBOND engineering desk.',
    ], 201);
}

json_error('Public API endpoint not found.', 404);
