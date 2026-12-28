import crypto from 'node:crypto';

export function ensureCsrfToken(req) {
  if (!req.session) return '';
  if (!req.session.csrfToken) {
    req.session.csrfToken = crypto.randomBytes(32).toString('hex');
  }
  return req.session.csrfToken;
}

export function verifyCsrf(req, res, next) {
  const safeMethods = ['GET', 'HEAD', 'OPTIONS'];
  if (safeMethods.includes(req.method)) return next();

  const expected = req.session?.csrfToken;
  const provided = req.get('x-csrf-token') || '';

  if (!expected || !provided || expected.length !== provided.length) {
    return res.status(403).json({ error: 'Invalid or missing CSRF token. Refresh the page and try again.' });
  }

  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(provided, 'utf8');
  if (!crypto.timingSafeEqual(a, b)) {
    return res.status(403).json({ error: 'CSRF token mismatch.' });
  }
  next();
}
