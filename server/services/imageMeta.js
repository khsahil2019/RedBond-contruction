import fs from 'node:fs/promises';
import path from 'node:path';

/**
 * Reads image width & height directly from binary headers (JPEG, PNG, WebP, SVG)
 * with zero native binary dependencies.
 */
export async function getImageDimensions(filePath, mimeType) {
  try {
    const buf = await fs.readFile(filePath);
    if (mimeType === 'image/png' || filePath.toLowerCase().endsWith('.png')) {
      if (buf.length >= 24 && buf.toString('ascii', 1, 4) === 'PNG') {
        return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
      }
    }

    if (
      mimeType === 'image/jpeg' ||
      filePath.toLowerCase().endsWith('.jpg') ||
      filePath.toLowerCase().endsWith('.jpeg')
    ) {
      let i = 2;
      while (i + 9 < buf.length) {
        if (buf[i] !== 0xff) break;
        const marker = buf[i + 1];
        if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
          const height = buf.readUInt16BE(i + 5);
          const width = buf.readUInt16BE(i + 7);
          return { width, height };
        }
        const segLen = buf.readUInt16BE(i + 2);
        if (segLen < 2) break;
        i += 2 + segLen;
      }
    }

    if (mimeType === 'image/webp' || filePath.toLowerCase().endsWith('.webp')) {
      if (buf.length >= 30 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
        const chunk = buf.toString('ascii', 12, 16);
        if (chunk === 'VP8X' && buf.length >= 30) {
          const w = 1 + buf.readUIntLE(24, 3);
          const h = 1 + buf.readUIntLE(27, 3);
          return { width: w, height: h };
        }
        if (chunk === 'VP8 ' && buf.length >= 30) {
          const w = buf.readUInt16LE(26) & 0x3fff;
          const h = buf.readUInt16LE(28) & 0x3fff;
          return { width: w, height: h };
        }
        if (chunk === 'VP8L' && buf.length >= 25) {
          const bits = buf.readUInt32LE(21);
          return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
        }
      }
    }

    if (mimeType === 'image/svg+xml' || filePath.toLowerCase().endsWith('.svg')) {
      const text = buf.toString('utf8', 0, Math.min(buf.length, 4096));
      const vb = text.match(/viewBox\s*=\s*["'][\d.\s-]+?([\d.]+)\s+([\d.]+)["']/i);
      if (vb) {
        return { width: Math.round(Number(vb[1])), height: Math.round(Number(vb[2])) };
      }
    }
  } catch {
    // Fallback below
  }
  return { width: null, height: null };
}

export function detectImageMimeFromMagicBytes(buf, fallbackExt = '') {
  if (!buf || buf.length < 4) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
  if (
    buf.length >= 12 &&
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'image/webp';
  }
  if (buf.length >= 4 && buf[0] === 0x00 && buf[1] === 0x00 && buf[2] === 0x01 && buf[3] === 0x00 && fallbackExt === '.ico') {
    return 'image/x-icon';
  }
  if (fallbackExt === '.svg') {
    const snippet = buf.toString('utf8', 0, Math.min(buf.length, 1024)).trim();
    if (snippet.startsWith('<svg') || (snippet.startsWith('<?xml') && snippet.includes('<svg'))) {
      return 'image/svg+xml';
    }
  }
  return null;
}

export function sanitizeSvgBuffer(buf) {
  let svg = buf.toString('utf8');
  // Strip script elements, foreignObject, and inline event handlers
  svg = svg.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '');
  svg = svg.replace(/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/gi, '');
  svg = svg.replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  svg = svg.replace(/(href|xlink:href)\s*=\s*["']\s*javascript:[^"']*["']/gi, '');
  return Buffer.from(svg, 'utf8');
}

export function inferMimeFromFilename(filename) {
  const ext = path.extname(filename).toLowerCase();
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.svg') return 'image/svg+xml';
  return 'application/octet-stream';
}
