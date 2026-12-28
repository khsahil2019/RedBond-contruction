import path from 'node:path';
import multer from 'multer';
import { detectImageMimeFromMagicBytes, getImageDimensions, sanitizeSvgBuffer } from '../services/imageMeta.js';
import { storageProvider } from '../services/storage.js';

const ALLOWED_EXT_MAP = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/svg+xml': '.svg',
  'image/x-icon': '.ico',
};

export const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB per file
    files: 12,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const okExt = ['.jpg', '.jpeg', '.png', '.webp', '.svg', '.ico'].includes(ext);
    const okMime = [
      'image/jpeg',
      'image/jpg',
      'image/png',
      'image/webp',
      'image/svg+xml',
      'image/x-icon',
      'image/vnd.microsoft.icon',
    ].includes(file.mimetype);

    if (!okExt || !okMime) {
      const err = new Error('Unsupported file format. Allowed formats: JPG, PNG, WEBP, SVG, ICO.');
      err.status = 400;
      return cb(err);
    }
    cb(null, true);
  },
});

export async function processAndStoreUploadedFile(file) {
  const origExt = path.extname(file.originalname).toLowerCase();
  const detectedMime = detectImageMimeFromMagicBytes(file.buffer, origExt);
  if (!detectedMime || !ALLOWED_EXT_MAP[detectedMime]) {
    const err = new Error(`Invalid or corrupted image file "${file.originalname}".`);
    err.status = 400;
    throw err;
  }

  let finalBuffer = file.buffer;
  if (detectedMime === 'image/svg+xml') {
    finalBuffer = sanitizeSvgBuffer(file.buffer);
  }

  const ext = ALLOWED_EXT_MAP[detectedMime];
  const saved = await storageProvider.saveBuffer({
    buffer: finalBuffer,
    ext,
    originalName: file.originalname,
  });

  const dims = await getImageDimensions(saved.absolutePath, detectedMime);

  return {
    filename: saved.filename,
    originalName: file.originalname.slice(0, 200),
    urlPath: saved.urlPath,
    storageProvider: saved.provider,
    mimeType: detectedMime,
    fileSizeBytes: finalBuffer.length,
    width: dims.width,
    height: dims.height,
  };
}
