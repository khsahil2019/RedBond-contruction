<?php
/**
 * REDBOND CMS Input Validation & Sanitization Helpers
 */

declare(strict_types=1);

function clean_str(mixed $value, int $maxLen = 500): string
{
    if ($value === null) {
        return '';
    }
    $str = str_replace("\0", '', (string) $value);
    $str = trim($str);
    return mb_substr($str, 0, $maxLen, 'UTF-8');
}

function clean_int(mixed $value, int $fallback = 0, int $min = -100000, int $max = 100000): int
{
    if ($value === null || $value === '') {
        return $fallback;
    }
    if (!is_numeric($value)) {
        return $fallback;
    }
    $num = (int) round((float) $value);
    return max($min, min($max, $num));
}

function clean_bool(mixed $value, bool $fallback = false): bool
{
    if (is_bool($value)) {
        return $value;
    }
    if ($value === 1 || $value === '1' || $value === 'true' || $value === 'on') {
        return true;
    }
    if ($value === 0 || $value === '0' || $value === 'false' || $value === 'off') {
        return false;
    }
    return $fallback;
}

function is_valid_email(string $value): bool
{
    $v = strtolower(clean_str($value, 160));
    return (bool) preg_match('/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/', $v);
}

function is_valid_phone(string $value): bool
{
    $v = clean_str($value, 40);
    if (!preg_match('/^[+\d\s()-]+$/', $v)) {
        return false;
    }
    $digits = preg_replace('/\D/', '', $v);
    $len = strlen((string) $digits);
    return $len >= 8 && $len <= 15;
}

function sanitize_url(mixed $value, string $fallback = ''): string
{
    $v = clean_str($value, 600);
    if ($v === '') {
        return $fallback;
    }
    $lower = strtolower((string) preg_replace('/\s+/', '', $v));
    if (
        str_starts_with($lower, 'javascript:')
        || str_starts_with($lower, 'data:')
        || str_starts_with($lower, 'vbscript:')
    ) {
        return $fallback;
    }
    if (
        str_starts_with($v, '#')
        || str_starts_with($v, '/')
        || str_starts_with($v, 'assets/')
        || preg_match('/^https?:\/\//i', $v)
        || preg_match('/^mailto:/i', $v)
        || preg_match('/^tel:/i', $v)
    ) {
        return $v;
    }
    return $fallback;
}

function sanitize_hex_color(mixed $value, string $fallback = '#e05319'): string
{
    $v = clean_str($value, 20);
    return preg_match('/^#[0-9a-fA-F]{6}$/', $v) ? strtolower($v) : $fallback;
}

function to_slug(string $text, string $fallback = 'item'): string
{
    $base = strtolower(clean_str($text, 160));
    $base = (string) preg_replace('/[^a-z0-9]+/', '-', $base);
    $base = trim($base, '-');
    return $base !== '' ? $base : ($fallback . '-' . time());
}

function get_client_ip(): string
{
    $fwd = $_SERVER['HTTP_X_FORWARDED_FOR'] ?? '';
    if (is_string($fwd) && $fwd !== '') {
        return clean_str(explode(',', $fwd)[0], 64);
    }
    return clean_str($_SERVER['REMOTE_ADDR'] ?? '', 64);
}
