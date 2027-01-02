<?php
/**
 * REDBOND CMS Protected Admin API (/api/admin/*)
 */

declare(strict_types=1);

require_once dirname(__DIR__) . '/php/auth.php';
require_once dirname(__DIR__) . '/php/validate.php';
require_once dirname(__DIR__) . '/php/image_meta.php';
require_once dirname(__DIR__) . '/php/activity.php';

send_security_headers(false);
$admin = require_auth();
verify_csrf();

$route = trim((string) ($_GET['route'] ?? ''), '/');
$method = request_method();
$segments = $route === '' ? [] : explode('/', $route);
$resource = $segments[0] ?? '';
$param = $segments[1] ?? null;

$ALLOWED_FOLDERS = [
    'general', 'hero', 'about', 'services', 'projects', 'testimonials', 'team', 'branding', 'documents',
];

function csv_safe_cell(mixed $val): string
{
    $str = $val === null ? '' : (string) $val;
    if (preg_match('/^[=+\-@\t\r]/', $str)) {
        $str = "'" . $str;
    }
    return '"' . str_replace('"', '""', $str) . '"';
}

function build_enquiry_where(array $q): array
{
    $clauses = [];
    $vals = [];

    $search = clean_str($q['q'] ?? '', 120);
    if ($search !== '') {
        $like = '%' . strtolower($search) . '%';
        $clauses[] = '(LOWER(e.customer_name) LIKE ? OR LOWER(e.phone) LIKE ? OR LOWER(e.email) LIKE ? OR LOWER(e.message) LIKE ?)';
        array_push($vals, $like, $like, $like, $like);
    }

    $status = clean_str($q['status'] ?? '', 32);
    if ($status !== '' && $status !== 'all') {
        $clauses[] = 'e.status = ?';
        $vals[] = $status;
    }

    $service = clean_str($q['service'] ?? '', 140);
    if ($service !== '' && $service !== 'all') {
        $clauses[] = 'e.service_requested = ?';
        $vals[] = $service;
    }

    $dateFrom = clean_str($q['dateFrom'] ?? '', 20);
    if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateFrom)) {
        $clauses[] = 'DATE(e.created_at) >= ?';
        $vals[] = $dateFrom;
    }

    $dateTo = clean_str($q['dateTo'] ?? '', 20);
    if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateTo)) {
        $clauses[] = 'DATE(e.created_at) <= ?';
        $vals[] = $dateTo;
    }

    return [
        'whereSql' => $clauses ? ('WHERE ' . implode(' AND ', $clauses)) : '',
        'vals' => $vals,
    ];
}

/* ==========================================================================
   1. Dashboard Overview & Analytics
   ========================================================================== */
if ($resource === 'dashboard' && $param === null && $method === 'GET') {
    $visitorsTotal = (int) (db_fetch_one('SELECT COUNT(*) AS total FROM site_visits')['total'] ?? 0);

    $startDay = gmdate('Y-m-d', strtotime('-6 days'));
    $visitRows = db_fetch_all(
        'SELECT visited_on AS day, COUNT(*) AS visits
         FROM site_visits
         WHERE visited_on >= ?
         GROUP BY visited_on
         ORDER BY visited_on ASC',
        [$startDay]
    );
    $visitsMap = [];
    foreach ($visitRows as $r) {
        $visitsMap[substr((string) $r['day'], 0, 10)] = (int) $r['visits'];
    }
    $visitorsChart = [];
    for ($i = 6; $i >= 0; $i--) {
        $day = gmdate('Y-m-d', strtotime("-{$i} days"));
        $visitorsChart[] = ['day' => $day, 'visits' => $visitsMap[$day] ?? 0];
    }

    $enqRow = db_fetch_one(
        "SELECT
           COUNT(*) AS total,
           SUM(CASE WHEN status = 'new' THEN 1 ELSE 0 END) AS new_count,
           SUM(CASE WHEN status = 'contacted' THEN 1 ELSE 0 END) AS contacted_count,
           SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END) AS in_progress_count,
           SUM(CASE WHEN status = 'converted' THEN 1 ELSE 0 END) AS converted_count,
           SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) AS rejected_count
         FROM enquiries"
    );

    $projRow = db_fetch_one(
        'SELECT COUNT(*) AS total, SUM(CASE WHEN is_published = 1 THEN 1 ELSE 0 END) AS published FROM projects'
    );
    $svcRow = db_fetch_one(
        'SELECT COUNT(*) AS total, SUM(CASE WHEN is_published = 1 THEN 1 ELSE 0 END) AS published FROM services'
    );
    $testRow = db_fetch_one(
        'SELECT COUNT(*) AS total, SUM(CASE WHEN is_enabled = 1 THEN 1 ELSE 0 END) AS enabled FROM testimonials'
    );
    $mediaCount = (int) (db_fetch_one('SELECT COUNT(*) AS total FROM media_library')['total'] ?? 0);

    $recentEnquiries = normalize_rows(
        db_fetch_all(
            'SELECT id, customer_name, phone, email, service_requested, status, created_at
             FROM enquiries ORDER BY created_at DESC, id DESC LIMIT 6'
        ),
        [],
        ['id']
    );

    $recentActivities = normalize_rows(
        db_fetch_all(
            'SELECT id, admin_email, action, entity_type, entity_id, summary, created_at
             FROM activity_logs ORDER BY created_at DESC, id DESC LIMIT 10'
        ),
        [],
        ['id']
    );

    json_response([
        'stats' => [
            'totalVisitors' => $visitorsTotal,
            'totalEnquiries' => (int) ($enqRow['total'] ?? 0),
            'newEnquiries' => (int) ($enqRow['new_count'] ?? 0),
            'enquiryBreakdown' => [
                'total' => (int) ($enqRow['total'] ?? 0),
                'new_count' => (int) ($enqRow['new_count'] ?? 0),
                'contacted_count' => (int) ($enqRow['contacted_count'] ?? 0),
                'in_progress_count' => (int) ($enqRow['in_progress_count'] ?? 0),
                'converted_count' => (int) ($enqRow['converted_count'] ?? 0),
                'rejected_count' => (int) ($enqRow['rejected_count'] ?? 0),
            ],
            'totalProjects' => (int) ($projRow['total'] ?? 0),
            'publishedProjects' => (int) ($projRow['published'] ?? 0),
            'totalServices' => (int) ($svcRow['total'] ?? 0),
            'publishedServices' => (int) ($svcRow['published'] ?? 0),
            'totalTestimonials' => (int) ($testRow['total'] ?? 0),
            'enabledTestimonials' => (int) ($testRow['enabled'] ?? 0),
            'totalMedia' => $mediaCount,
        ],
        'visitorsChart' => $visitorsChart,
        'recentEnquiries' => $recentEnquiries,
        'recentActivities' => $recentActivities,
    ]);
}

/* ==========================================================================
   2. Homepage Management (Content, Sections, Stats)
   ========================================================================== */
if ($resource === 'homepage' && $param === null) {
    if ($method === 'GET') {
        $content = normalize_row_types(db_fetch_one('SELECT * FROM homepage_content WHERE id = 1'), [], ['id']) ?: [];
        $sections = normalize_rows(
            db_fetch_all('SELECT * FROM homepage_sections ORDER BY sort_order ASC, id ASC'),
            ['is_visible'],
            ['id', 'sort_order']
        );
        $stats = normalize_rows(
            db_fetch_all('SELECT * FROM homepage_stats ORDER BY sort_order ASC, id ASC'),
            ['is_visible'],
            ['id', 'sort_order']
        );
        json_response(['content' => $content, 'sections' => $sections, 'stats' => $stats]);
    }

    if ($method === 'PUT') {
        $b = read_json_body();
        db_execute(
            'UPDATE homepage_content SET
               hero_eyebrow = ?, hero_title = ?, hero_tagline_prefix = ?, hero_tagline_highlight = ?,
               hero_description = ?, hero_image_url = ?, hero_cta_primary_text = ?, hero_cta_primary_url = ?,
               hero_cta_secondary_text = ?, hero_cta_secondary_url = ?, spec_card_kicker = ?, spec_card_location = ?,
               banner_eyebrow = ?, banner_title = ?, banner_cta_text = ?, banner_cta_url = ?, updated_at = ?
             WHERE id = 1',
            [
                clean_str($b['hero_eyebrow'] ?? '', 160),
                clean_str($b['hero_title'] ?? '', 120),
                clean_str($b['hero_tagline_prefix'] ?? '', 140),
                clean_str($b['hero_tagline_highlight'] ?? '', 140),
                clean_str($b['hero_description'] ?? '', 1000),
                sanitize_url($b['hero_image_url'] ?? '', 'assets/images/hero-construction-pro.jpg'),
                clean_str($b['hero_cta_primary_text'] ?? '', 80),
                sanitize_url($b['hero_cta_primary_url'] ?? '', '#contact'),
                clean_str($b['hero_cta_secondary_text'] ?? '', 80),
                sanitize_url($b['hero_cta_secondary_url'] ?? '', '#projects'),
                clean_str($b['spec_card_kicker'] ?? '', 100),
                clean_str($b['spec_card_location'] ?? '', 120),
                clean_str($b['banner_eyebrow'] ?? '', 140),
                clean_str($b['banner_title'] ?? '', 180),
                clean_str($b['banner_cta_text'] ?? '', 80),
                sanitize_url($b['banner_cta_url'] ?? '', '#contact-form-heading'),
                db_now(),
            ]
        );

        $content = normalize_row_types(db_fetch_one('SELECT * FROM homepage_content WHERE id = 1'), [], ['id']);
        log_activity($admin['id'], $admin['email'], 'UPDATE', 'homepage_content', '1', 'Updated hero content and planning CTA banner', get_client_ip());
        json_response(['ok' => true, 'content' => $content]);
    }
}

if ($resource === 'sections' && $param === null && $method === 'PUT') {
    $b = read_json_body();
    $sections = is_array($b['sections'] ?? null) ? $b['sections'] : [];
    if (!$sections) {
        json_error('Sections array is required.', 400);
    }

    db_transaction(static function () use ($sections): void {
        $now = db_now();
        foreach ($sections as $sec) {
            db_execute(
                'UPDATE homepage_sections SET eyebrow = ?, heading = ?, subheading = ?, is_visible = ?, sort_order = ?, updated_at = ? WHERE id = ?',
                [
                    clean_str($sec['eyebrow'] ?? '', 140),
                    clean_str($sec['heading'] ?? '', 200),
                    clean_str($sec['subheading'] ?? '', 1000),
                    clean_bool($sec['is_visible'] ?? true, true) ? 1 : 0,
                    clean_int($sec['sort_order'] ?? 1, 1, 0, 1000),
                    $now,
                    clean_int($sec['id'] ?? 0, 0, 1, 100000),
                ]
            );
        }
    });

    $rows = normalize_rows(
        db_fetch_all('SELECT * FROM homepage_sections ORDER BY sort_order ASC, id ASC'),
        ['is_visible'],
        ['id', 'sort_order']
    );
    log_activity($admin['id'], $admin['email'], 'UPDATE', 'homepage_sections', 'bulk', 'Updated homepage section visibility, headings, and display order', get_client_ip());
    json_response(['ok' => true, 'sections' => $rows]);
}

if ($resource === 'stats') {
    if ($param === null && $method === 'POST') {
        $b = read_json_body();
        $label = clean_str($b['label'] ?? '', 100);
        $value = clean_str($b['value'] ?? '', 40);
        if ($label === '' || $value === '') {
            json_error('Stat label and value are required.', 400);
        }
        $now = db_now();
        db_execute(
            'INSERT INTO homepage_stats (label, value, note, sort_order, is_visible, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
            [
                $label,
                $value,
                clean_str($b['note'] ?? '', 220),
                clean_int($b['sort_order'] ?? 10, 10, 0, 1000),
                clean_bool($b['is_visible'] ?? true, true) ? 1 : 0,
                $now,
            ]
        );
        $id = db_insert_id();
        $stat = normalize_row_types(db_fetch_one('SELECT * FROM homepage_stats WHERE id = ?', [$id]), ['is_visible'], ['id', 'sort_order']);
        log_activity($admin['id'], $admin['email'], 'CREATE', 'homepage_stat', (string) $id, "Added statistic \"{$label}: {$value}\"", get_client_ip());
        json_response(['ok' => true, 'stat' => $stat], 201);
    }

    if ($param !== null && $method === 'PUT') {
        $id = clean_int($param, 0, 1, 1000000);
        $b = read_json_body();
        $label = clean_str($b['label'] ?? '', 100);
        $value = clean_str($b['value'] ?? '', 40);
        if ($label === '' || $value === '') {
            json_error('Stat label and value are required.', 400);
        }
        $existing = db_fetch_one('SELECT id FROM homepage_stats WHERE id = ?', [$id]);
        if (!$existing) {
            json_error('Statistic not found.', 404);
        }
        db_execute(
            'UPDATE homepage_stats SET label = ?, value = ?, note = ?, sort_order = ?, is_visible = ?, updated_at = ? WHERE id = ?',
            [
                $label,
                $value,
                clean_str($b['note'] ?? '', 220),
                clean_int($b['sort_order'] ?? 1, 1, 0, 1000),
                clean_bool($b['is_visible'] ?? true, true) ? 1 : 0,
                db_now(),
                $id,
            ]
        );
        $stat = normalize_row_types(db_fetch_one('SELECT * FROM homepage_stats WHERE id = ?', [$id]), ['is_visible'], ['id', 'sort_order']);
        log_activity($admin['id'], $admin['email'], 'UPDATE', 'homepage_stat', (string) $id, "Updated statistic \"{$label}: {$value}\"", get_client_ip());
        json_response(['ok' => true, 'stat' => $stat]);
    }

    if ($param !== null && $method === 'DELETE') {
        $id = clean_int($param, 0, 1, 1000000);
        $existing = db_fetch_one('SELECT label FROM homepage_stats WHERE id = ?', [$id]);
        if (!$existing) {
            json_error('Statistic not found.', 404);
        }
        db_execute('DELETE FROM homepage_stats WHERE id = ?', [$id]);
        log_activity($admin['id'], $admin['email'], 'DELETE', 'homepage_stat', (string) $id, "Deleted statistic \"{$existing['label']}\"", get_client_ip());
        json_response(['ok' => true]);
    }
}

/* ==========================================================================
   3. About Us & Team Members
   ========================================================================== */
if ($resource === 'about' && $param === null) {
    if ($method === 'GET') {
        $about = normalize_row_types(
            db_fetch_one('SELECT * FROM about_content WHERE id = 1'),
            [],
            ['id'],
            ['values_json', 'execution_phases_json']
        ) ?: [];
        $team = normalize_rows(
            db_fetch_all('SELECT * FROM team_members ORDER BY sort_order ASC, id ASC'),
            ['is_founder', 'is_visible'],
            ['id', 'sort_order']
        );
        json_response(['about' => $about, 'team' => $team]);
    }

    if ($method === 'PUT') {
        $b = read_json_body();
        $values = [];
        if (is_array($b['values_json'] ?? null)) {
            foreach ($b['values_json'] as $v) {
                $t = clean_str($v['title'] ?? '', 120);
                if ($t !== '') {
                    $values[] = ['title' => $t, 'subtitle' => clean_str($v['subtitle'] ?? '', 200)];
                }
            }
        }

        $phases = null;
        if (is_array($b['execution_phases_json'] ?? null)) {
            $phases = [];
            foreach ($b['execution_phases_json'] as $idx => $p) {
                $stages = [];
                foreach ((is_array($p['stages'] ?? null) ? $p['stages'] : []) as $s) {
                    $stages[] = [
                        'num' => clean_str($s['num'] ?? '', 30),
                        'title' => clean_str($s['title'] ?? '', 100),
                        'desc' => clean_str($s['desc'] ?? '', 400),
                    ];
                }
                $phases[] = [
                    'id' => clean_str($p['id'] ?? ('phase-' . ($idx + 1)), 40),
                    'tabLabel' => clean_str($p['tabLabel'] ?? '', 80),
                    'stages' => $stages,
                ];
            }
        }

        $existingAbout = db_fetch_one('SELECT execution_phases_json FROM about_content WHERE id = 1');
        $phasesEncoded = $phases !== null
            ? json_encode($phases, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)
            : (string) ($existingAbout['execution_phases_json'] ?? '[]');

        db_execute(
            'UPDATE about_content SET
               eyebrow = ?, heading = ?, introduction = ?, history = ?, established_year = ?, founders_summary = ?,
               image_url = ?, vision_eyebrow = ?, vision_title = ?, vision_text = ?,
               mission_eyebrow = ?, mission_title = ?, mission_text = ?, values_json = ?, execution_phases_json = ?, updated_at = ?
             WHERE id = 1',
            [
                clean_str($b['eyebrow'] ?? '', 120),
                clean_str($b['heading'] ?? '', 200),
                clean_str($b['introduction'] ?? '', 2000),
                clean_str($b['history'] ?? '', 2000),
                clean_str($b['established_year'] ?? '', 20),
                clean_str($b['founders_summary'] ?? '', 400),
                sanitize_url($b['image_url'] ?? '', 'assets/images/about-construction-team.jpg'),
                clean_str($b['vision_eyebrow'] ?? '', 100),
                clean_str($b['vision_title'] ?? '', 180),
                clean_str($b['vision_text'] ?? '', 1500),
                clean_str($b['mission_eyebrow'] ?? '', 100),
                clean_str($b['mission_title'] ?? '', 180),
                clean_str($b['mission_text'] ?? '', 1500),
                json_encode($values, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                $phasesEncoded,
                db_now(),
            ]
        );

        $about = normalize_row_types(
            db_fetch_one('SELECT * FROM about_content WHERE id = 1'),
            [],
            ['id'],
            ['values_json', 'execution_phases_json']
        );
        log_activity($admin['id'], $admin['email'], 'UPDATE', 'about_content', '1', 'Updated About Us, Vision, Mission, Values, or Execution Workflow', get_client_ip());
        json_response(['ok' => true, 'about' => $about]);
    }
}

if ($resource === 'team') {
    if ($param === null && $method === 'GET') {
        $team = normalize_rows(
            db_fetch_all('SELECT * FROM team_members ORDER BY sort_order ASC, id ASC'),
            ['is_founder', 'is_visible'],
            ['id', 'sort_order']
        );
        json_response(['team' => $team]);
    }

    if ($param === null && $method === 'POST') {
        $b = read_json_body();
        $name = clean_str($b['name'] ?? '', 140);
        $roleTitle = clean_str($b['role_title'] ?? '', 180);
        if ($name === '' || $roleTitle === '') {
            json_error('Member name and role title are required.', 400);
        }
        $now = db_now();
        db_execute(
            'INSERT INTO team_members (name, role_title, qualification, bio, photo_url, is_founder, sort_order, is_visible, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [
                $name,
                $roleTitle,
                clean_str($b['qualification'] ?? '', 140),
                clean_str($b['bio'] ?? '', 1200),
                sanitize_url($b['photo_url'] ?? '', ''),
                clean_bool($b['is_founder'] ?? false, false) ? 1 : 0,
                clean_int($b['sort_order'] ?? 10, 10, 0, 1000),
                clean_bool($b['is_visible'] ?? true, true) ? 1 : 0,
                $now,
                $now,
            ]
        );
        $id = db_insert_id();
        $member = normalize_row_types(db_fetch_one('SELECT * FROM team_members WHERE id = ?', [$id]), ['is_founder', 'is_visible'], ['id', 'sort_order']);
        log_activity($admin['id'], $admin['email'], 'CREATE', 'team_member', (string) $id, "Added team member \"{$name}\"", get_client_ip());
        json_response(['ok' => true, 'member' => $member], 201);
    }

    if ($param !== null && $method === 'PUT') {
        $id = clean_int($param, 0, 1, 1000000);
        $b = read_json_body();
        $name = clean_str($b['name'] ?? '', 140);
        $roleTitle = clean_str($b['role_title'] ?? '', 180);
        if ($name === '' || $roleTitle === '') {
            json_error('Member name and role title are required.', 400);
        }
        if (!db_fetch_one('SELECT id FROM team_members WHERE id = ?', [$id])) {
            json_error('Team member not found.', 404);
        }
        db_execute(
            'UPDATE team_members SET name = ?, role_title = ?, qualification = ?, bio = ?, photo_url = ?, is_founder = ?, sort_order = ?, is_visible = ?, updated_at = ? WHERE id = ?',
            [
                $name,
                $roleTitle,
                clean_str($b['qualification'] ?? '', 140),
                clean_str($b['bio'] ?? '', 1200),
                sanitize_url($b['photo_url'] ?? '', ''),
                clean_bool($b['is_founder'] ?? false, false) ? 1 : 0,
                clean_int($b['sort_order'] ?? 1, 1, 0, 1000),
                clean_bool($b['is_visible'] ?? true, true) ? 1 : 0,
                db_now(),
                $id,
            ]
        );
        $member = normalize_row_types(db_fetch_one('SELECT * FROM team_members WHERE id = ?', [$id]), ['is_founder', 'is_visible'], ['id', 'sort_order']);
        log_activity($admin['id'], $admin['email'], 'UPDATE', 'team_member', (string) $id, "Updated team member \"{$name}\"", get_client_ip());
        json_response(['ok' => true, 'member' => $member]);
    }

    if ($param !== null && $method === 'DELETE') {
        $id = clean_int($param, 0, 1, 1000000);
        $existing = db_fetch_one('SELECT name FROM team_members WHERE id = ?', [$id]);
        if (!$existing) {
            json_error('Team member not found.', 404);
        }
        db_execute('DELETE FROM team_members WHERE id = ?', [$id]);
        log_activity($admin['id'], $admin['email'], 'DELETE', 'team_member', (string) $id, "Removed team member \"{$existing['name']}\"", get_client_ip());
        json_response(['ok' => true]);
    }
}

/* ==========================================================================
   4. Services Management (Complete CRUD)
   ========================================================================== */
if ($resource === 'services') {
    if ($param === null && $method === 'GET') {
        $services = normalize_rows(
            db_fetch_all('SELECT * FROM services ORDER BY sort_order ASC, id ASC'),
            ['is_featured', 'is_published'],
            ['id', 'sort_order']
        );
        json_response(['services' => $services]);
    }

    if ($param === null && $method === 'POST') {
        $b = read_json_body();
        $title = clean_str($b['title'] ?? '', 140);
        $shortDesc = clean_str($b['short_description'] ?? '', 600);
        if ($title === '' || $shortDesc === '') {
            json_error('Service title and short description are required.', 400);
        }
        $slug = to_slug(clean_str($b['slug'] ?? $title, 140), 'service') . '-' . random_int(100, 999);
        $now = db_now();

        db_execute(
            'INSERT INTO services (service_number, title, slug, short_description, detailed_description, icon_name, image_url, is_featured, is_published, sort_order, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [
                clean_str($b['service_number'] ?? '08', 24),
                $title,
                $slug,
                $shortDesc,
                clean_str($b['detailed_description'] ?? '', 2500),
                clean_str($b['icon_name'] ?? 'layers', 60),
                sanitize_url($b['image_url'] ?? '', 'assets/images/new-construction.jpg'),
                clean_bool($b['is_featured'] ?? true, true) ? 1 : 0,
                clean_bool($b['is_published'] ?? true, true) ? 1 : 0,
                clean_int($b['sort_order'] ?? 10, 10, 0, 1000),
                $now,
                $now,
            ]
        );
        $id = db_insert_id();
        $svc = normalize_row_types(db_fetch_one('SELECT * FROM services WHERE id = ?', [$id]), ['is_featured', 'is_published'], ['id', 'sort_order']);
        log_activity($admin['id'], $admin['email'], 'CREATE', 'service', (string) $id, "Created service \"{$title}\"", get_client_ip());
        json_response(['ok' => true, 'service' => $svc], 201);
    }

    if ($param !== null && $method === 'PUT') {
        $id = clean_int($param, 0, 1, 1000000);
        $b = read_json_body();
        $title = clean_str($b['title'] ?? '', 140);
        $shortDesc = clean_str($b['short_description'] ?? '', 600);
        if ($title === '' || $shortDesc === '') {
            json_error('Service title and short description are required.', 400);
        }
        if (!db_fetch_one('SELECT id FROM services WHERE id = ?', [$id])) {
            json_error('Service not found.', 404);
        }
        db_execute(
            'UPDATE services SET service_number = ?, title = ?, short_description = ?, detailed_description = ?, icon_name = ?, image_url = ?, is_featured = ?, is_published = ?, sort_order = ?, updated_at = ? WHERE id = ?',
            [
                clean_str($b['service_number'] ?? '01', 24),
                $title,
                $shortDesc,
                clean_str($b['detailed_description'] ?? '', 2500),
                clean_str($b['icon_name'] ?? 'layers', 60),
                sanitize_url($b['image_url'] ?? '', 'assets/images/new-construction.jpg'),
                clean_bool($b['is_featured'] ?? true, true) ? 1 : 0,
                clean_bool($b['is_published'] ?? true, true) ? 1 : 0,
                clean_int($b['sort_order'] ?? 1, 1, 0, 1000),
                db_now(),
                $id,
            ]
        );
        $svc = normalize_row_types(db_fetch_one('SELECT * FROM services WHERE id = ?', [$id]), ['is_featured', 'is_published'], ['id', 'sort_order']);
        log_activity($admin['id'], $admin['email'], 'UPDATE', 'service', (string) $id, "Updated service \"{$title}\"", get_client_ip());
        json_response(['ok' => true, 'service' => $svc]);
    }

    if ($param !== null && $method === 'DELETE') {
        $id = clean_int($param, 0, 1, 1000000);
        $existing = db_fetch_one('SELECT title FROM services WHERE id = ?', [$id]);
        if (!$existing) {
            json_error('Service not found.', 404);
        }
        db_execute('DELETE FROM services WHERE id = ?', [$id]);
        log_activity($admin['id'], $admin['email'], 'DELETE', 'service', (string) $id, "Deleted service \"{$existing['title']}\"", get_client_ip());
        json_response(['ok' => true]);
    }
}

/* ==========================================================================
   5. Projects & Multi-Image Portfolio Gallery
   ========================================================================== */
if ($resource === 'projects') {
    if ($param === null && $method === 'GET') {
        $projRows = normalize_rows(
            db_fetch_all('SELECT * FROM projects ORDER BY sort_order ASC, id ASC'),
            ['is_featured', 'is_published'],
            ['id', 'sort_order']
        );
        $imgRows = normalize_rows(
            db_fetch_all('SELECT * FROM project_images ORDER BY sort_order ASC, id ASC'),
            ['show_in_gallery'],
            ['id', 'project_id', 'sort_order']
        );

        $imgsByProj = [];
        $standalone = [];
        foreach ($imgRows as $img) {
            if ($img['project_id'] !== null) {
                $imgsByProj[$img['project_id']][] = $img;
            } else {
                $standalone[] = $img;
            }
        }

        $projects = array_map(static function (array $p) use ($imgsByProj): array {
            $p['images'] = $imgsByProj[$p['id']] ?? [];
            return $p;
        }, $projRows);

        json_response(['projects' => $projects, 'standaloneGallery' => $standalone]);
    }

    if ($param === null && $method === 'POST') {
        $b = read_json_body();
        $title = clean_str($b['title'] ?? '', 160);
        if ($title === '') {
            json_error('Project title is required.', 400);
        }
        $coverUrl = sanitize_url($b['cover_image_url'] ?? '', 'assets/images/arun-goyel-project.jpg');
        $slug = to_slug($title, 'project') . '-' . random_int(100, 999);
        $now = db_now();

        $created = db_transaction(static function () use ($b, $title, $coverUrl, $slug, $now): array {
            db_execute(
                'INSERT INTO projects (title, slug, location, category, scope_badge, description, completion_date, status, cover_image_url, is_featured, is_published, sort_order, created_at, updated_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                [
                    $title,
                    $slug,
                    clean_str($b['location'] ?? '', 160),
                    clean_str($b['category'] ?? 'Projects', 80),
                    clean_str($b['scope_badge'] ?? '', 120),
                    clean_str($b['description'] ?? '', 2500),
                    clean_str($b['completion_date'] ?? '', 40),
                    clean_str($b['status'] ?? 'Completed', 40),
                    $coverUrl,
                    clean_bool($b['is_featured'] ?? false, false) ? 1 : 0,
                    clean_bool($b['is_published'] ?? true, true) ? 1 : 0,
                    clean_int($b['sort_order'] ?? 10, 10, 0, 1000),
                    $now,
                    $now,
                ]
            );
            $projId = db_insert_id();
            $proj = normalize_row_types(db_fetch_one('SELECT * FROM projects WHERE id = ?', [$projId]), ['is_featured', 'is_published'], ['id', 'sort_order']);

            $galleryList = (is_array($b['images'] ?? null) && count($b['images']) > 0)
                ? $b['images']
                : [['image_url' => $coverUrl, 'caption' => $title, 'category_tag' => clean_str($b['category'] ?? 'Projects', 80), 'show_in_gallery' => true]];

            $insertedImgs = [];
            $order = 1;
            foreach ($galleryList as $img) {
                $imgUrl = sanitize_url(is_array($img) ? ($img['image_url'] ?? '') : $img, '');
                if ($imgUrl === '') {
                    continue;
                }
                db_execute(
                    'INSERT INTO project_images (project_id, image_url, caption, category_tag, show_in_gallery, sort_order, created_at)
                     VALUES (?, ?, ?, ?, ?, ?, ?)',
                    [
                        $projId,
                        $imgUrl,
                        clean_str(is_array($img) ? ($img['caption'] ?? $title) : $title, 200),
                        clean_str(is_array($img) ? ($img['category_tag'] ?? ($b['category'] ?? 'Projects')) : ($b['category'] ?? 'Projects'), 80),
                        clean_bool(is_array($img) ? ($img['show_in_gallery'] ?? true) : true, true) ? 1 : 0,
                        $order++,
                        $now,
                    ]
                );
                $imgId = db_insert_id();
                $insertedImgs[] = normalize_row_types(db_fetch_one('SELECT * FROM project_images WHERE id = ?', [$imgId]), ['show_in_gallery'], ['id', 'project_id', 'sort_order']);
            }
            $proj['images'] = $insertedImgs;
            return $proj;
        });

        log_activity($admin['id'], $admin['email'], 'CREATE', 'project', (string) $created['id'], "Created project \"{$title}\" (" . count($created['images']) . " gallery image(s))", get_client_ip());
        json_response(['ok' => true, 'project' => $created], 201);
    }

    if ($param !== null && $method === 'PUT') {
        $id = clean_int($param, 0, 1, 1000000);
        $b = read_json_body();
        $title = clean_str($b['title'] ?? '', 160);
        if ($title === '') {
            json_error('Project title is required.', 400);
        }
        if (!db_fetch_one('SELECT id FROM projects WHERE id = ?', [$id])) {
            json_error('Project not found.', 404);
        }
        $coverUrl = sanitize_url($b['cover_image_url'] ?? '', 'assets/images/arun-goyel-project.jpg');
        $now = db_now();

        $updated = db_transaction(static function () use ($id, $b, $title, $coverUrl, $now): array {
            db_execute(
                'UPDATE projects SET title = ?, location = ?, category = ?, scope_badge = ?, description = ?, completion_date = ?, status = ?, cover_image_url = ?, is_featured = ?, is_published = ?, sort_order = ?, updated_at = ? WHERE id = ?',
                [
                    $title,
                    clean_str($b['location'] ?? '', 160),
                    clean_str($b['category'] ?? 'Projects', 80),
                    clean_str($b['scope_badge'] ?? '', 120),
                    clean_str($b['description'] ?? '', 2500),
                    clean_str($b['completion_date'] ?? '', 40),
                    clean_str($b['status'] ?? 'Completed', 40),
                    $coverUrl,
                    clean_bool($b['is_featured'] ?? false, false) ? 1 : 0,
                    clean_bool($b['is_published'] ?? true, true) ? 1 : 0,
                    clean_int($b['sort_order'] ?? 1, 1, 0, 1000),
                    $now,
                    $id,
                ]
            );

            if (is_array($b['images'] ?? null)) {
                db_execute('DELETE FROM project_images WHERE project_id = ?', [$id]);
                $order = 1;
                foreach ($b['images'] as $img) {
                    $imgUrl = sanitize_url(is_array($img) ? ($img['image_url'] ?? '') : $img, '');
                    if ($imgUrl === '') {
                        continue;
                    }
                    db_execute(
                        'INSERT INTO project_images (project_id, image_url, caption, category_tag, show_in_gallery, sort_order, created_at)
                         VALUES (?, ?, ?, ?, ?, ?, ?)',
                        [
                            $id,
                            $imgUrl,
                            clean_str(is_array($img) ? ($img['caption'] ?? $title) : $title, 200),
                            clean_str(is_array($img) ? ($img['category_tag'] ?? ($b['category'] ?? 'Projects')) : ($b['category'] ?? 'Projects'), 80),
                            clean_bool(is_array($img) ? ($img['show_in_gallery'] ?? true) : true, true) ? 1 : 0,
                            $order++,
                            $now,
                        ]
                    );
                }
            }

            $proj = normalize_row_types(db_fetch_one('SELECT * FROM projects WHERE id = ?', [$id]), ['is_featured', 'is_published'], ['id', 'sort_order']);
            $proj['images'] = normalize_rows(
                db_fetch_all('SELECT * FROM project_images WHERE project_id = ? ORDER BY sort_order ASC, id ASC', [$id]),
                ['show_in_gallery'],
                ['id', 'project_id', 'sort_order']
            );
            return $proj;
        });

        log_activity($admin['id'], $admin['email'], 'UPDATE', 'project', (string) $id, "Updated project \"{$title}\"", get_client_ip());
        json_response(['ok' => true, 'project' => $updated]);
    }

    if ($param !== null && $method === 'DELETE') {
        $id = clean_int($param, 0, 1, 1000000);
        $existing = db_fetch_one('SELECT title FROM projects WHERE id = ?', [$id]);
        if (!$existing) {
            json_error('Project not found.', 404);
        }
        db_execute('DELETE FROM projects WHERE id = ?', [$id]);
        log_activity($admin['id'], $admin['email'], 'DELETE', 'project', (string) $id, "Deleted project \"{$existing['title']}\"", get_client_ip());
        json_response(['ok' => true]);
    }
}

if ($resource === 'gallery-images' && $param === null && $method === 'POST') {
    $b = read_json_body();
    $imageUrl = sanitize_url($b['image_url'] ?? '', '');
    $caption = clean_str($b['caption'] ?? '', 200);
    if ($imageUrl === '' || $caption === '') {
        json_error('Image URL and caption are required.', 400);
    }
    $projectId = !empty($b['project_id']) ? clean_int($b['project_id'], 0, 1, 1000000) : null;
    db_execute(
        'INSERT INTO project_images (project_id, image_url, caption, category_tag, show_in_gallery, sort_order, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)',
        [
            $projectId,
            $imageUrl,
            $caption,
            clean_str($b['category_tag'] ?? 'Projects', 80),
            clean_bool($b['show_in_gallery'] ?? true, true) ? 1 : 0,
            clean_int($b['sort_order'] ?? 10, 10, 0, 1000),
            db_now(),
        ]
    );
    $id = db_insert_id();
    $img = normalize_row_types(db_fetch_one('SELECT * FROM project_images WHERE id = ?', [$id]), ['show_in_gallery'], ['id', 'project_id', 'sort_order']);
    log_activity($admin['id'], $admin['email'], 'CREATE', 'gallery_image', (string) $id, "Added gallery photo \"{$caption}\"", get_client_ip());
    json_response(['ok' => true, 'image' => $img], 201);
}

if ($resource === 'project-images' && $param !== null && $method === 'DELETE') {
    $id = clean_int($param, 0, 1, 1000000);
    $existing = db_fetch_one('SELECT caption FROM project_images WHERE id = ?', [$id]);
    if (!$existing) {
        json_error('Gallery image not found.', 404);
    }
    db_execute('DELETE FROM project_images WHERE id = ?', [$id]);
    log_activity($admin['id'], $admin['email'], 'DELETE', 'gallery_image', (string) $id, "Removed gallery image \"{$existing['caption']}\"", get_client_ip());
    json_response(['ok' => true]);
}

/* ==========================================================================
   6. Testimonials Management
   ========================================================================== */
if ($resource === 'testimonials') {
    if ($param === null && $method === 'GET') {
        $rows = normalize_rows(
            db_fetch_all('SELECT * FROM testimonials ORDER BY sort_order ASC, id ASC'),
            ['is_enabled'],
            ['id', 'rating', 'sort_order']
        );
        json_response(['testimonials' => $rows]);
    }

    if ($param === null && $method === 'POST') {
        $b = read_json_body();
        $customerName = clean_str($b['customer_name'] ?? '', 120);
        $reviewText = clean_str($b['review_text'] ?? '', 1500);
        if ($customerName === '' || $reviewText === '') {
            json_error('Customer name and review text are required.', 400);
        }
        $now = db_now();
        db_execute(
            'INSERT INTO testimonials (customer_name, designation, company_or_project, photo_url, review_text, rating, is_enabled, sort_order, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [
                $customerName,
                clean_str($b['designation'] ?? '', 140),
                clean_str($b['company_or_project'] ?? '', 140),
                sanitize_url($b['photo_url'] ?? '', ''),
                $reviewText,
                clean_int($b['rating'] ?? 5, 5, 1, 5),
                clean_bool($b['is_enabled'] ?? true, true) ? 1 : 0,
                clean_int($b['sort_order'] ?? 10, 10, 0, 1000),
                $now,
                $now,
            ]
        );
        $id = db_insert_id();
        $row = normalize_row_types(db_fetch_one('SELECT * FROM testimonials WHERE id = ?', [$id]), ['is_enabled'], ['id', 'rating', 'sort_order']);
        log_activity($admin['id'], $admin['email'], 'CREATE', 'testimonial', (string) $id, "Added testimonial from \"{$customerName}\"", get_client_ip());
        json_response(['ok' => true, 'testimonial' => $row], 201);
    }

    if ($param !== null && $method === 'PUT') {
        $id = clean_int($param, 0, 1, 1000000);
        $b = read_json_body();
        $customerName = clean_str($b['customer_name'] ?? '', 120);
        $reviewText = clean_str($b['review_text'] ?? '', 1500);
        if ($customerName === '' || $reviewText === '') {
            json_error('Customer name and review text are required.', 400);
        }
        if (!db_fetch_one('SELECT id FROM testimonials WHERE id = ?', [$id])) {
            json_error('Testimonial not found.', 404);
        }
        db_execute(
            'UPDATE testimonials SET customer_name = ?, designation = ?, company_or_project = ?, photo_url = ?, review_text = ?, rating = ?, is_enabled = ?, sort_order = ?, updated_at = ? WHERE id = ?',
            [
                $customerName,
                clean_str($b['designation'] ?? '', 140),
                clean_str($b['company_or_project'] ?? '', 140),
                sanitize_url($b['photo_url'] ?? '', ''),
                $reviewText,
                clean_int($b['rating'] ?? 5, 5, 1, 5),
                clean_bool($b['is_enabled'] ?? true, true) ? 1 : 0,
                clean_int($b['sort_order'] ?? 1, 1, 0, 1000),
                db_now(),
                $id,
            ]
        );
        $row = normalize_row_types(db_fetch_one('SELECT * FROM testimonials WHERE id = ?', [$id]), ['is_enabled'], ['id', 'rating', 'sort_order']);
        log_activity($admin['id'], $admin['email'], 'UPDATE', 'testimonial', (string) $id, "Updated testimonial from \"{$customerName}\"", get_client_ip());
        json_response(['ok' => true, 'testimonial' => $row]);
    }

    if ($param !== null && $method === 'DELETE') {
        $id = clean_int($param, 0, 1, 1000000);
        $existing = db_fetch_one('SELECT customer_name FROM testimonials WHERE id = ?', [$id]);
        if (!$existing) {
            json_error('Testimonial not found.', 404);
        }
        db_execute('DELETE FROM testimonials WHERE id = ?', [$id]);
        log_activity($admin['id'], $admin['email'], 'DELETE', 'testimonial', (string) $id, "Deleted testimonial from \"{$existing['customer_name']}\"", get_client_ip());
        json_response(['ok' => true]);
    }
}

/* ==========================================================================
   7. Enquiries CRM & CSV Export
   ========================================================================== */
if ($resource === 'enquiries') {
    if ($param === 'export.csv' && $method === 'GET') {
        $built = build_enquiry_where($_GET);
        $rows = db_fetch_all(
            "SELECT e.id, e.customer_name, e.phone, e.email, e.service_requested,
                    e.message, e.status, e.internal_notes, u.name AS assigned_to_name, e.created_at
             FROM enquiries e
             LEFT JOIN admin_users u ON u.id = e.assigned_to_user_id
             {$built['whereSql']}
             ORDER BY e.created_at DESC",
            $built['vals']
        );

        $headers = ['ID', 'Customer Name', 'Phone', 'Email', 'Service Requested', 'Message', 'Status', 'Assigned To', 'Internal Notes', 'Submitted At'];
        $lines = [implode(',', array_map('csv_safe_cell', $headers))];
        foreach ($rows as $r) {
            $lines[] = implode(',', array_map('csv_safe_cell', [
                $r['id'],
                $r['customer_name'],
                $r['phone'],
                $r['email'],
                $r['service_requested'],
                $r['message'],
                $r['status'],
                $r['assigned_to_name'] ?? '',
                $r['internal_notes'],
                $r['created_at'],
            ]));
        }

        log_activity($admin['id'], $admin['email'], 'EXPORT', 'enquiries_csv', (string) count($rows), 'Exported ' . count($rows) . ' enquiry record(s) to CSV', get_client_ip());
        header('Content-Type: text/csv; charset=utf-8');
        header('Content-Disposition: attachment; filename="redbond-enquiries.csv"');
        echo implode("\r\n", $lines);
        exit;
    }

    if ($param === null && $method === 'GET') {
        $page = clean_int($_GET['page'] ?? 1, 1, 1, 10000);
        $limit = clean_int($_GET['limit'] ?? 15, 15, 1, 100);
        $offset = ($page - 1) * $limit;

        $built = build_enquiry_where($_GET);
        $total = (int) (db_fetch_one("SELECT COUNT(*) AS total FROM enquiries e {$built['whereSql']}", $built['vals'])['total'] ?? 0);
        $rows = normalize_rows(
            db_fetch_all(
                "SELECT e.*, u.name AS assigned_to_name
                 FROM enquiries e
                 LEFT JOIN admin_users u ON u.id = e.assigned_to_user_id
                 {$built['whereSql']}
                 ORDER BY e.created_at DESC
                 LIMIT ? OFFSET ?",
                [...$built['vals'], $limit, $offset]
            ),
            [],
            ['id', 'assigned_to_user_id']
        );
        $assignees = normalize_rows(
            db_fetch_all('SELECT id, name, email FROM admin_users WHERE is_active = 1 ORDER BY name ASC'),
            [],
            ['id']
        );

        json_response([
            'enquiries' => $rows,
            'total' => $total,
            'page' => $page,
            'limit' => $limit,
            'assignees' => $assignees,
        ]);
    }

    if ($param !== null && $method === 'PATCH') {
        $id = clean_int($param, 0, 1, 1000000);
        $b = read_json_body();
        $status = clean_str($b['status'] ?? '', 32);
        $allowedStatuses = ['new', 'contacted', 'in_progress', 'converted', 'rejected'];
        if ($status !== '' && !in_array($status, $allowedStatuses, true)) {
            json_error('Invalid enquiry status.', 400);
        }
        $existing = db_fetch_one('SELECT * FROM enquiries WHERE id = ?', [$id]);
        if (!$existing) {
            json_error('Enquiry not found.', 404);
        }
        $assignedId = !empty($b['assigned_to_user_id']) ? clean_int($b['assigned_to_user_id'], 0, 1, 1000000) : null;
        $notes = clean_str($b['internal_notes'] ?? '', 2000);

        db_execute(
            'UPDATE enquiries SET status = ?, internal_notes = ?, assigned_to_user_id = ?, updated_at = ? WHERE id = ?',
            [$status !== '' ? $status : $existing['status'], $notes, $assignedId, db_now(), $id]
        );
        $row = normalize_row_types(db_fetch_one('SELECT * FROM enquiries WHERE id = ?', [$id]), [], ['id', 'assigned_to_user_id']);
        log_activity($admin['id'], $admin['email'], 'UPDATE', 'enquiry', (string) $id, "Updated enquiry #{$id} ({$row['customer_name']}) -> status: {$row['status']}", get_client_ip());
        json_response(['ok' => true, 'enquiry' => $row]);
    }

    if ($param !== null && $method === 'DELETE') {
        require_role($admin, 'super_admin');
        $id = clean_int($param, 0, 1, 1000000);
        $existing = db_fetch_one('SELECT customer_name FROM enquiries WHERE id = ?', [$id]);
        if (!$existing) {
            json_error('Enquiry not found.', 404);
        }
        db_execute('DELETE FROM enquiries WHERE id = ?', [$id]);
        log_activity($admin['id'], $admin['email'], 'DELETE', 'enquiry', (string) $id, "Deleted enquiry #{$id} ({$existing['customer_name']})", get_client_ip());
        json_response(['ok' => true]);
    }
}

/* ==========================================================================
   8. Media Library
   ========================================================================== */
if ($resource === 'media') {
    if ($param === null && $method === 'GET') {
        $folder = clean_str($_GET['folder'] ?? '', 60);
        $mediaType = clean_str($_GET['type'] ?? '', 20);
        $search = clean_str($_GET['q'] ?? '', 120);
        $page = clean_int($_GET['page'] ?? 1, 1, 1, 10000);
        $limit = clean_int($_GET['limit'] ?? 24, 24, 1, 100);
        $offset = ($page - 1) * $limit;

        $clauses = [];
        $vals = [];
        if ($folder !== '' && $folder !== 'all') {
            $clauses[] = 'folder = ?';
            $vals[] = $folder;
        }
        if ($mediaType === 'pdf') {
            $clauses[] = "mime_type = 'application/pdf'";
        } elseif ($mediaType === 'images') {
            $clauses[] = "mime_type != 'application/pdf'";
        }
        if ($search !== '') {
            $like = '%' . strtolower($search) . '%';
            $clauses[] = '(LOWER(original_name) LIKE ? OR LOWER(alt_text) LIKE ? OR LOWER(url_path) LIKE ?)';
            array_push($vals, $like, $like, $like);
        }
        $whereSql = $clauses ? ('WHERE ' . implode(' AND ', $clauses)) : '';

        $total = (int) (db_fetch_one("SELECT COUNT(*) AS total FROM media_library {$whereSql}", $vals)['total'] ?? 0);
        $media = normalize_rows(
            db_fetch_all("SELECT * FROM media_library {$whereSql} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?", [...$vals, $limit, $offset]),
            [],
            ['id', 'file_size_bytes', 'width', 'height', 'uploaded_by']
        );
        $folders = normalize_rows(
            db_fetch_all('SELECT folder, COUNT(*) AS cnt FROM media_library GROUP BY folder ORDER BY folder ASC'),
            [],
            ['cnt']
        );

        json_response(['media' => $media, 'total' => $total, 'page' => $page, 'limit' => $limit, 'folders' => $folders]);
    }

    if ($param === 'upload' && $method === 'POST') {
        $files = normalize_uploaded_files_array();
        if (!$files) {
            json_error('Please select at least one image file to upload.', 400);
        }
        if (count($files) > 12) {
            json_error('Maximum 12 files per upload batch.', 400);
        }
        $reqFolder = clean_str($_POST['folder'] ?? 'general', 60);
        $folder = in_array($reqFolder, $ALLOWED_FOLDERS, true) ? $reqFolder : 'general';
        $customAlt = clean_str($_POST['alt_text'] ?? '', 240);

        $savedItems = [];
        $now = db_now();
        foreach ($files as $f) {
            $meta = process_and_store_uploaded_file($f);
            $alt = $customAlt !== '' ? $customAlt : substr((string) preg_replace('/[-_]+/', ' ', pathinfo($meta['originalName'], PATHINFO_FILENAME)), 0, 200);
            db_execute(
                'INSERT INTO media_library (filename, original_name, url_path, storage_provider, folder, mime_type, file_size_bytes, width, height, alt_text, uploaded_by, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                [
                    $meta['filename'],
                    $meta['originalName'],
                    $meta['urlPath'],
                    $meta['storageProvider'],
                    $folder,
                    $meta['mimeType'],
                    $meta['fileSizeBytes'],
                    $meta['width'],
                    $meta['height'],
                    $alt,
                    (int) $admin['id'],
                    $now,
                ]
            );
            $id = db_insert_id();
            $savedItems[] = normalize_row_types(
                db_fetch_one('SELECT * FROM media_library WHERE id = ?', [$id]),
                [],
                ['id', 'file_size_bytes', 'width', 'height', 'uploaded_by']
            );
        }

        $ids = implode(',', array_map(static fn ($m) => (string) $m['id'], $savedItems));
        log_activity($admin['id'], $admin['email'], 'CREATE', 'media_library', $ids, 'Uploaded ' . count($savedItems) . " file(s) to folder \"{$folder}\"", get_client_ip());
        json_response(['ok' => true, 'media' => $savedItems], 201);
    }

    if ($param !== null && $method === 'PATCH') {
        $id = clean_int($param, 0, 1, 1000000);
        $b = read_json_body();
        $reqFolder = clean_str($b['folder'] ?? '', 60);
        $folder = in_array($reqFolder, $ALLOWED_FOLDERS, true) ? $reqFolder : 'general';
        $alt = clean_str($b['alt_text'] ?? '', 240);

        if (!db_fetch_one('SELECT id FROM media_library WHERE id = ?', [$id])) {
            json_error('Media item not found.', 404);
        }
        db_execute('UPDATE media_library SET folder = ?, alt_text = ? WHERE id = ?', [$folder, $alt, $id]);
        $row = normalize_row_types(db_fetch_one('SELECT * FROM media_library WHERE id = ?', [$id]), [], ['id', 'file_size_bytes', 'width', 'height', 'uploaded_by']);
        log_activity($admin['id'], $admin['email'], 'UPDATE', 'media_library', (string) $id, "Updated media metadata for \"{$row['original_name']}\"", get_client_ip());
        json_response(['ok' => true, 'media' => $row]);
    }

    if ($param !== null && $method === 'DELETE') {
        $id = clean_int($param, 0, 1, 1000000);
        $existing = db_fetch_one('SELECT * FROM media_library WHERE id = ?', [$id]);
        if (!$existing) {
            json_error('Media item not found.', 404);
        }
        db_execute('DELETE FROM media_library WHERE id = ?', [$id]);
        delete_uploaded_file_by_url((string) $existing['url_path']);
        log_activity($admin['id'], $admin['email'], 'DELETE', 'media_library', (string) $id, "Deleted media \"{$existing['original_name']}\" ({$existing['url_path']})", get_client_ip());
        json_response(['ok' => true]);
    }
}

/* ==========================================================================
   9. Navigation Management
   ========================================================================== */
if ($resource === 'navigation') {
    if ($param === null && $method === 'GET') {
        $rows = normalize_rows(
            db_fetch_all('SELECT * FROM navigation_items ORDER BY location ASC, sort_order ASC, id ASC'),
            ['is_enabled', 'open_in_new_tab'],
            ['id', 'sort_order']
        );
        json_response(['items' => $rows]);
    }

    if ($param === null && $method === 'POST') {
        $b = read_json_body();
        $loc = ($b['location'] ?? '') === 'footer' ? 'footer' : 'header';
        $label = clean_str($b['label'] ?? '', 80);
        $url = sanitize_url($b['url'] ?? '', '');
        if ($label === '' || $url === '') {
            json_error('Navigation label and valid URL are required.', 400);
        }
        $now = db_now();
        db_execute(
            'INSERT INTO navigation_items (location, label, url, sort_order, is_enabled, open_in_new_tab, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            [
                $loc,
                $label,
                $url,
                clean_int($b['sort_order'] ?? 10, 10, 0, 1000),
                clean_bool($b['is_enabled'] ?? true, true) ? 1 : 0,
                clean_bool($b['open_in_new_tab'] ?? false, false) ? 1 : 0,
                $now,
                $now,
            ]
        );
        $id = db_insert_id();
        $row = normalize_row_types(db_fetch_one('SELECT * FROM navigation_items WHERE id = ?', [$id]), ['is_enabled', 'open_in_new_tab'], ['id', 'sort_order']);
        log_activity($admin['id'], $admin['email'], 'CREATE', 'navigation_item', (string) $id, "Added {$loc} navigation link \"{$label}\" -> {$url}", get_client_ip());
        json_response(['ok' => true, 'item' => $row], 201);
    }

    if ($param !== null && $method === 'PUT') {
        $id = clean_int($param, 0, 1, 1000000);
        $b = read_json_body();
        $loc = ($b['location'] ?? '') === 'footer' ? 'footer' : 'header';
        $label = clean_str($b['label'] ?? '', 80);
        $url = sanitize_url($b['url'] ?? '', '');
        if ($label === '' || $url === '') {
            json_error('Navigation label and valid URL are required.', 400);
        }
        if (!db_fetch_one('SELECT id FROM navigation_items WHERE id = ?', [$id])) {
            json_error('Navigation item not found.', 404);
        }
        db_execute(
            'UPDATE navigation_items SET location = ?, label = ?, url = ?, sort_order = ?, is_enabled = ?, open_in_new_tab = ?, updated_at = ? WHERE id = ?',
            [
                $loc,
                $label,
                $url,
                clean_int($b['sort_order'] ?? 1, 1, 0, 1000),
                clean_bool($b['is_enabled'] ?? true, true) ? 1 : 0,
                clean_bool($b['open_in_new_tab'] ?? false, false) ? 1 : 0,
                db_now(),
                $id,
            ]
        );
        $row = normalize_row_types(db_fetch_one('SELECT * FROM navigation_items WHERE id = ?', [$id]), ['is_enabled', 'open_in_new_tab'], ['id', 'sort_order']);
        log_activity($admin['id'], $admin['email'], 'UPDATE', 'navigation_item', (string) $id, "Updated {$loc} link \"{$label}\"", get_client_ip());
        json_response(['ok' => true, 'item' => $row]);
    }

    if ($param !== null && $method === 'DELETE') {
        $id = clean_int($param, 0, 1, 1000000);
        $existing = db_fetch_one('SELECT label FROM navigation_items WHERE id = ?', [$id]);
        if (!$existing) {
            json_error('Navigation item not found.', 404);
        }
        db_execute('DELETE FROM navigation_items WHERE id = ?', [$id]);
        log_activity($admin['id'], $admin['email'], 'DELETE', 'navigation_item', (string) $id, "Removed navigation link \"{$existing['label']}\"", get_client_ip());
        json_response(['ok' => true]);
    }
}

/* ==========================================================================
   10. Website Global Settings & Contact Information
   ========================================================================== */
if ($resource === 'settings' && $param === null) {
    if ($method === 'GET') {
        $row = normalize_row_types(
            db_fetch_one('SELECT * FROM website_settings WHERE id = 1'),
            ['whatsapp_enabled'],
            ['id'],
            ['social_links', 'theme_colors']
        ) ?: [];
        json_response(['settings' => $row]);
    }

    if ($method === 'PUT') {
        require_role($admin, 'super_admin');
        $b = read_json_body();
        $social = [
            'linkedin' => sanitize_url($b['linkedin'] ?? ($b['social_links']['linkedin'] ?? ''), ''),
            'instagram' => sanitize_url($b['instagram'] ?? ($b['social_links']['instagram'] ?? ''), ''),
            'facebook' => sanitize_url($b['facebook'] ?? ($b['social_links']['facebook'] ?? ''), ''),
        ];
        $shapeRaw = (string) ($b['logo_shape'] ?? ($b['theme_colors']['logoShape'] ?? 'rounded'));
        $theme = [
            'primary' => sanitize_hex_color($b['theme_primary'] ?? ($b['theme_colors']['primary'] ?? '#e05319'), '#e05319'),
            'steelDark' => sanitize_hex_color($b['theme_steel_dark'] ?? ($b['theme_colors']['steelDark'] ?? '#12161b'), '#12161b'),
            'limestoneBg' => sanitize_hex_color($b['theme_limestone_bg'] ?? ($b['theme_colors']['limestoneBg'] ?? '#f6f4ef'), '#f6f4ef'),
            'logoBgMode' => (($b['logo_bg_mode'] ?? ($b['theme_colors']['logoBgMode'] ?? 'none')) === 'light-pill') ? 'light-pill' : 'none',
            'logoShape' => in_array($shapeRaw, ['circle', 'square'], true) ? $shapeRaw : 'rounded',
            'logoHideText' => clean_bool($b['logo_hide_text'] ?? ($b['theme_colors']['logoHideText'] ?? false), false),
        ];

        $emailVal = strtolower(clean_str($b['email'] ?? '', 160));
        if ($emailVal !== '' && !is_valid_email($emailVal)) {
            json_error('Please provide a valid email address or leave it empty.', 400);
        }

        $waDigits = (string) preg_replace('/\D/', '', clean_str($b['whatsapp_number'] ?? '', 30));

        db_execute(
            'UPDATE website_settings SET
               company_name = ?, legal_name = ?, tagline = ?, website_title = ?,
               meta_description = ?, seo_keywords = ?, logo_text = ?, logo_image_url = ?, favicon_url = ?,
               phone = ?, whatsapp_number = ?, whatsapp_enabled = ?, email = ?,
               office_address = ?, city_label = ?, google_maps_embed_url = ?, google_maps_link_url = ?,
               business_hours = ?, company_profile_pdf_url = ?, header_cta_text = ?, header_cta_url = ?,
               footer_tagline = ?, copyright_text = ?, social_links = ?, theme_colors = ?, updated_at = ?
             WHERE id = 1',
            [
                clean_str($b['company_name'] ?? 'REDBOND', 140),
                clean_str($b['legal_name'] ?? 'REDBOND Engineers & Construction Pvt. Ltd.', 180),
                clean_str($b['tagline'] ?? '', 220),
                clean_str($b['website_title'] ?? '', 180),
                clean_str($b['meta_description'] ?? '', 500),
                clean_str($b['seo_keywords'] ?? '', 500),
                clean_str($b['logo_text'] ?? 'R', 16),
                sanitize_url($b['logo_image_url'] ?? '', ''),
                sanitize_url($b['favicon_url'] ?? '', 'assets/images/redbond-favicon.png'),
                clean_str($b['phone'] ?? '', 40),
                $waDigits,
                clean_bool($b['whatsapp_enabled'] ?? true, true) ? 1 : 0,
                $emailVal,
                clean_str($b['office_address'] ?? '', 255),
                clean_str($b['city_label'] ?? '', 120),
                sanitize_url($b['google_maps_embed_url'] ?? '', ''),
                sanitize_url($b['google_maps_link_url'] ?? '', ''),
                clean_str($b['business_hours'] ?? '', 180),
                sanitize_url($b['company_profile_pdf_url'] ?? '', 'assets/downloads/redbond-company-profile.pdf'),
                clean_str($b['header_cta_text'] ?? 'Request Quote', 80),
                sanitize_url($b['header_cta_url'] ?? '', '#contact'),
                clean_str($b['footer_tagline'] ?? '', 500),
                clean_str($b['copyright_text'] ?? '', 200),
                json_encode($social, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                json_encode($theme, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                db_now(),
            ]
        );

        $row = normalize_row_types(
            db_fetch_one('SELECT * FROM website_settings WHERE id = 1'),
            ['whatsapp_enabled'],
            ['id'],
            ['social_links', 'theme_colors']
        );
        log_activity($admin['id'], $admin['email'], 'UPDATE', 'website_settings', '1', 'Updated global website settings, contact details, SEO, and theme', get_client_ip());
        json_response(['ok' => true, 'settings' => $row]);
    }
}

/* ==========================================================================
   11. Admin Users & Roles (Super Admin Only)
   ========================================================================== */
if ($resource === 'users') {
    require_role($admin, 'super_admin');

    if ($param === null && $method === 'GET') {
        $users = normalize_rows(
            db_fetch_all(
                'SELECT u.id, u.name, u.email, u.is_active, u.last_login_at, u.created_at,
                        r.id AS role_id, r.slug AS role_slug, r.name AS role_name
                 FROM admin_users u
                 JOIN roles r ON r.id = u.role_id
                 ORDER BY u.created_at ASC'
            ),
            ['is_active'],
            ['id', 'role_id']
        );
        $roles = normalize_rows(
            db_fetch_all('SELECT id, slug, name, permissions FROM roles ORDER BY id ASC'),
            [],
            ['id'],
            ['permissions']
        );
        json_response(['users' => $users, 'roles' => $roles]);
    }

    if ($param === null && $method === 'POST') {
        $b = read_json_body();
        $name = clean_str($b['name'] ?? '', 100);
        $email = strtolower(clean_str($b['email'] ?? '', 160));
        $password = (string) ($b['password'] ?? '');
        $roleSlug = ($b['role_slug'] ?? '') === 'super_admin' ? 'super_admin' : 'editor';

        if ($name === '' || !is_valid_email($email)) {
            json_error('Valid name and email address are required.', 400);
        }
        if (strlen($password) < 8 || strlen($password) > 128) {
            json_error('Password must be 8 to 128 characters long.', 400);
        }
        if (db_fetch_one('SELECT id FROM admin_users WHERE LOWER(email) = ?', [$email])) {
            json_error('An admin account with this email already exists.', 409);
        }

        $role = db_fetch_one('SELECT id FROM roles WHERE slug = ?', [$roleSlug]);
        $hash = password_hash($password, PASSWORD_BCRYPT, ['cost' => 12]);
        $now = db_now();

        db_execute(
            'INSERT INTO admin_users (role_id, name, email, password_hash, is_active, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)',
            [(int) $role['id'], $name, $email, $hash, clean_bool($b['is_active'] ?? true, true) ? 1 : 0, $now, $now]
        );
        $id = db_insert_id();
        $user = normalize_row_types(
            db_fetch_one('SELECT id, name, email, is_active, created_at FROM admin_users WHERE id = ?', [$id]),
            ['is_active'],
            ['id']
        );
        log_activity($admin['id'], $admin['email'], 'CREATE', 'admin_user', (string) $id, "Created {$roleSlug} account for {$email}", get_client_ip());
        json_response(['ok' => true, 'user' => $user], 201);
    }

    if ($param !== null && $method === 'PATCH') {
        $id = clean_int($param, 0, 1, 1000000);
        $b = read_json_body();
        if ($id === (int) $admin['id'] && (($b['is_active'] ?? true) === false || ($b['role_slug'] ?? '') === 'editor')) {
            json_error('You cannot deactivate or demote your own active Super Admin session.', 400);
        }
        $name = clean_str($b['name'] ?? '', 100);
        $roleSlug = ($b['role_slug'] ?? '') === 'super_admin' ? 'super_admin' : 'editor';
        $isActive = clean_bool($b['is_active'] ?? true, true) ? 1 : 0;
        $role = db_fetch_one('SELECT id FROM roles WHERE slug = ?', [$roleSlug]);

        if (!db_fetch_one('SELECT id, email FROM admin_users WHERE id = ?', [$id])) {
            json_error('Admin user not found.', 404);
        }

        $params = [$name, (int) $role['id'], $isActive, db_now()];
        $pwSql = '';
        if (!empty($b['new_password'])) {
            $pw = (string) $b['new_password'];
            if (strlen($pw) < 8 || strlen($pw) > 128) {
                json_error('New password must be 8 to 128 characters.', 400);
            }
            $pwSql = ', password_hash = ?';
            $params[] = password_hash($pw, PASSWORD_BCRYPT, ['cost' => 12]);
        }
        $params[] = $id;

        db_execute("UPDATE admin_users SET name = ?, role_id = ?, is_active = ?, updated_at = ? {$pwSql} WHERE id = ?", $params);
        $user = normalize_row_types(
            db_fetch_one('SELECT id, name, email, is_active FROM admin_users WHERE id = ?', [$id]),
            ['is_active'],
            ['id']
        );
        log_activity($admin['id'], $admin['email'], 'UPDATE', 'admin_user', (string) $id, "Updated admin user {$user['email']} (role: {$roleSlug}, active: {$isActive})", get_client_ip());
        json_response(['ok' => true, 'user' => $user]);
    }

    if ($param !== null && $method === 'DELETE') {
        $id = clean_int($param, 0, 1, 1000000);
        if ($id === (int) $admin['id']) {
            json_error('You cannot delete your own account.', 400);
        }
        $existing = db_fetch_one('SELECT email FROM admin_users WHERE id = ?', [$id]);
        if (!$existing) {
            json_error('Admin user not found.', 404);
        }
        db_execute('DELETE FROM admin_users WHERE id = ?', [$id]);
        log_activity($admin['id'], $admin['email'], 'DELETE', 'admin_user', (string) $id, "Deleted admin user {$existing['email']}", get_client_ip());
        json_response(['ok' => true]);
    }
}

/* ==========================================================================
   12. Activity Logs
   ========================================================================== */
if ($resource === 'activity-logs' && $param === null && $method === 'GET') {
    $page = clean_int($_GET['page'] ?? 1, 1, 1, 10000);
    $limit = clean_int($_GET['limit'] ?? 25, 25, 1, 100);
    $offset = ($page - 1) * $limit;
    $actionFilter = clean_str($_GET['action'] ?? '', 40);
    $search = clean_str($_GET['q'] ?? '', 120);

    $clauses = [];
    $vals = [];
    if ($actionFilter !== '' && $actionFilter !== 'all') {
        $clauses[] = 'action = ?';
        $vals[] = $actionFilter;
    }
    if ($search !== '') {
        $like = '%' . strtolower($search) . '%';
        $clauses[] = '(LOWER(admin_email) LIKE ? OR LOWER(entity_type) LIKE ? OR LOWER(summary) LIKE ?)';
        array_push($vals, $like, $like, $like);
    }
    $whereSql = $clauses ? ('WHERE ' . implode(' AND ', $clauses)) : '';
    $total = (int) (db_fetch_one("SELECT COUNT(*) AS total FROM activity_logs {$whereSql}", $vals)['total'] ?? 0);
    $logs = normalize_rows(
        db_fetch_all("SELECT * FROM activity_logs {$whereSql} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?", [...$vals, $limit, $offset]),
        [],
        ['id', 'admin_user_id']
    );

    json_response(['logs' => $logs, 'total' => $total, 'page' => $page, 'limit' => $limit]);
}

json_error('Admin API endpoint not found.', 404);
