<?php
/**
 * REDBOND CMS Image Upload Validation, SVG Sanitization & Local Storage
 */

declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';

function uploads_dir(): string
{
    $dir = REDBOND_ROOT . '/assets/uploads';
    if (!is_dir($dir)) {
        mkdir($dir, 0775, true);
    }
    return $dir;
}

function detect_image_mime_from_bytes(string $bytes, string $origExt = ''): ?string
{
    if (strlen($bytes) < 4) {
        return null;
    }
    $b = array_values(unpack('C4', substr($bytes, 0, 4)));
    if ($b[0] === 0xff && $b[1] === 0xd8 && $b[2] === 0xff) {
        return 'image/jpeg';
    }
    if ($b[0] === 0x89 && $b[1] === 0x50 && $b[2] === 0x4e && $b[3] === 0x47) {
        return 'image/png';
    }
    if (strlen($bytes) >= 12 && substr($bytes, 0, 4) === 'RIFF' && substr($bytes, 8, 4) === 'WEBP') {
        return 'image/webp';
    }
    if ($origExt === '.ico' && $b[0] === 0x00 && $b[1] === 0x00 && $b[2] === 0x01 && $b[3] === 0x00) {
        return 'image/x-icon';
    }
    if ($origExt === '.pdf' && strlen($bytes) >= 5 && substr($bytes, 0, 5) === '%PDF-') {
        return 'application/pdf';
    }
    if ($origExt === '.svg') {
        $head = trim(substr($bytes, 0, 1024));
        if (str_starts_with($head, '<svg') || (str_starts_with($head, '<?xml') && str_contains($head, '<svg'))) {
            return 'image/svg+xml';
        }
    }
    return null;
}

function sanitize_svg_content(string $svg): string
{
    $svg = (string) preg_replace('/<script[\s\S]*?>[\s\S]*?<\/script>/i', '', $svg);
    $svg = (string) preg_replace('/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/i', '', $svg);
    $svg = (string) preg_replace('/\son[a-z]+\s*=\s*("[^"]*"|\'[^\']*\'|[^\s>]+)/i', '', $svg);
    $svg = (string) preg_replace('/(href|xlink:href)\s*=\s*["\']\s*javascript:[^"\']*["\']/i', '', $svg);
    return $svg;
}

function read_image_dimensions(string $filePath, string $mime): array
{
    if ($mime === 'application/pdf') {
        return ['width' => null, 'height' => null];
    }
    if ($mime === 'image/svg+xml') {
        $head = (string) @file_get_contents($filePath, false, null, 0, 4096);
        if (preg_match('/viewBox\s*=\s*["\'][\d.\s-]+?([\d.]+)\s+([\d.]+)["\']/i', $head, $m)) {
            return ['width' => (int) round((float) $m[1]), 'height' => (int) round((float) $m[2])];
        }
        return ['width' => null, 'height' => null];
    }
    $info = @getimagesize($filePath);
    if (is_array($info) && isset($info[0], $info[1]) && $info[0] > 0 && $info[1] > 0) {
        return ['width' => (int) $info[0], 'height' => (int) $info[1]];
    }
    return ['width' => null, 'height' => null];
}

function normalize_uploaded_files_array(): array
{
    $out = [];
    if (!isset($_FILES) || !is_array($_FILES)) {
        return $out;
    }
    foreach ($_FILES as $entry) {
        if (!isset($entry['name'])) {
            continue;
        }
        if (is_array($entry['name'])) {
            $count = count($entry['name']);
            for ($i = 0; $i < $count; $i++) {
                $out[] = [
                    'name' => $entry['name'][$i] ?? '',
                    'type' => $entry['type'][$i] ?? '',
                    'tmp_name' => $entry['tmp_name'][$i] ?? '',
                    'error' => $entry['error'][$i] ?? UPLOAD_ERR_NO_FILE,
                    'size' => (int) ($entry['size'][$i] ?? 0),
                ];
            }
        } else {
            $out[] = $entry;
        }
    }
    return $out;
}

function process_and_store_uploaded_file(array $file): array
{
    $errCode = (int) ($file['error'] ?? UPLOAD_ERR_NO_FILE);
    if ($errCode === UPLOAD_ERR_INI_SIZE || $errCode === UPLOAD_ERR_FORM_SIZE) {
        $phpCap = ini_get('upload_max_filesize') ?: 'server limit';
        json_error("Uploaded file exceeds the server upload limit ({$phpCap}).", 400);
    }
    if ($errCode !== UPLOAD_ERR_OK || !is_uploaded_file((string) ($file['tmp_name'] ?? ''))) {
        json_error('File upload failed.', 400);
    }

    $origName = (string) ($file['name'] ?? 'file');
    $origExt = strtolower('.' . pathinfo($origName, PATHINFO_EXTENSION));
    $allowedExts = ['.jpg', '.jpeg', '.png', '.webp', '.svg', '.ico', '.pdf'];
    if (!in_array($origExt, $allowedExts, true)) {
        json_error('Unsupported file format. Allowed formats: JPG, PNG, WEBP, SVG, ICO, PDF.', 400);
    }

    $maxBytes = $origExt === '.pdf' ? (25 * 1024 * 1024) : (5 * 1024 * 1024);
    if (((int) ($file['size'] ?? 0)) > $maxBytes) {
        $capLabel = $origExt === '.pdf' ? '25 MB' : '5 MB';
        json_error("Uploaded file exceeds the {$capLabel} size limit.", 400);
    }

    $bytes = (string) file_get_contents((string) $file['tmp_name']);
    if (strlen($bytes) > $maxBytes) {
        $capLabel = $origExt === '.pdf' ? '25 MB' : '5 MB';
        json_error("Uploaded file exceeds the {$capLabel} size limit.", 400);
    }

    $detectedMime = detect_image_mime_from_bytes($bytes, $origExt);
    $extMap = [
        'image/jpeg' => '.jpg',
        'image/png' => '.png',
        'image/webp' => '.webp',
        'image/svg+xml' => '.svg',
        'image/x-icon' => '.ico',
        'application/pdf' => '.pdf',
    ];

    if ($detectedMime === null || !isset($extMap[$detectedMime])) {
        json_error('Invalid or corrupted upload file "' . clean_str($origName, 80) . '".', 400);
    }

    if ($detectedMime === 'image/svg+xml') {
        $bytes = sanitize_svg_content($bytes);
    }

    $base = pathinfo($origName, PATHINFO_FILENAME);
    $safeBase = strtolower((string) preg_replace('/[^a-z0-9-]+/i', '-', $base));
    $safeBase = trim($safeBase, '-');
    $safeBase = substr($safeBase !== '' ? $safeBase : 'media', 0, 48);

    $ext = $extMap[$detectedMime];
    $filename = $safeBase . '-' . (string) round(microtime(true) * 1000) . '-' . bin2hex(random_bytes(4)) . $ext;
    $destPath = uploads_dir() . '/' . $filename;

    if (file_put_contents($destPath, $bytes) === false) {
        json_error('Unable to write uploaded file to disk.', 500);
    }

    $dims = read_image_dimensions($destPath, $detectedMime);

    return [
        'filename' => $filename,
        'originalName' => mb_substr($origName, 0, 200, 'UTF-8'),
        'urlPath' => 'assets/uploads/' . $filename,
        'storageProvider' => 'local',
        'mimeType' => $detectedMime,
        'fileSizeBytes' => strlen($bytes),
        'width' => $dims['width'],
        'height' => $dims['height'],
    ];
}

function delete_uploaded_file_by_url(string $urlPath): bool
{
    if (!str_starts_with($urlPath, 'assets/uploads/')) {
        return false;
    }
    $uploadsReal = realpath(uploads_dir());
    $targetReal = realpath(REDBOND_ROOT . '/' . $urlPath);
    if ($uploadsReal === false || $targetReal === false) {
        return false;
    }
    if (!str_starts_with($targetReal, $uploadsReal . DIRECTORY_SEPARATOR)) {
        return false;
    }
    return is_file($targetReal) ? @unlink($targetReal) : false;
}
