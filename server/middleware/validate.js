export function cleanStr(value, maxLen = 500) {
  if (value === null || value === undefined) return '';
  return String(value).replace(/\u0000/g, '').trim().slice(0, maxLen);
}

export function cleanInt(value, fallback = 0, min = -100000, max = 100000) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

export function cleanBool(value, fallback = false) {
  if (typeof value === 'boolean') return value;
  if (value === 'true' || value === '1' || value === 1) return true;
  if (value === 'false' || value === '0' || value === 0) return false;
  return fallback;
}

export function isValidEmail(value) {
  const v = cleanStr(value, 160).toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
}

export function isValidPhone(value) {
  const v = cleanStr(value, 40);
  if (!/^[+\d\s()-]+$/.test(v)) return false;
  const digits = v.replace(/\D/g, '');
  return digits.length >= 8 && digits.length <= 15;
}

export function sanitizeUrl(value, fallback = '') {
  const v = cleanStr(value, 600);
  if (!v) return fallback;
  const lower = v.toLowerCase().replace(/\s+/g, '');
  if (lower.startsWith('javascript:') || lower.startsWith('data:') || lower.startsWith('vbscript:')) {
    return fallback;
  }
  if (
    v.startsWith('#') ||
    v.startsWith('/') ||
    v.startsWith('assets/') ||
    /^https?:\/\//i.test(v) ||
    /^mailto:/i.test(v) ||
    /^tel:/i.test(v)
  ) {
    return v;
  }
  return fallback;
}

export function sanitizeHexColor(value, fallback = '#e05319') {
  const v = cleanStr(value, 20);
  return /^#[0-9a-fA-F]{6}$/.test(v) ? v.toLowerCase() : fallback;
}

export function toSlug(text, fallback = 'item') {
  const base = cleanStr(text, 160)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  return base || `${fallback}-${Date.now()}`;
}

export function getClientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) {
    return fwd.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || '';
}
