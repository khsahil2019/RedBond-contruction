import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { PROJECT_ROOT } from '../config/env.js';

const UPLOADS_DIR = path.join(PROJECT_ROOT, 'assets', 'uploads');

/**
 * Storage provider abstraction.
 * Currently uses LocalStorageProvider (assets/uploads/).
 * To migrate to S3/GCS/Cloudinary later, swap saveBuffer/deleteByUrlPath
 * without modifying route handlers.
 */
export const storageProvider = {
  name: 'local',

  async ensureReady() {
    await fs.mkdir(UPLOADS_DIR, { recursive: true });
  },

  async saveBuffer({ buffer, ext, originalName }) {
    await this.ensureReady();
    const safeBase = path
      .basename(originalName, path.extname(originalName))
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/(^-|-$)/g, '')
      .slice(0, 48) || 'media';
    const uniqueSuffix = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    const filename = `${safeBase}-${uniqueSuffix}${ext}`;
    const destPath = path.join(UPLOADS_DIR, filename);

    await fs.writeFile(destPath, buffer);

    return {
      filename,
      absolutePath: destPath,
      urlPath: `assets/uploads/${filename}`,
      provider: 'local',
    };
  },

  async deleteByUrlPath(urlPath) {
    if (!urlPath || !urlPath.startsWith('assets/uploads/')) {
      return false;
    }
    const resolved = path.resolve(PROJECT_ROOT, urlPath);
    if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
      return false;
    }
    try {
      await fs.unlink(resolved);
      return true;
    } catch (err) {
      if (err.code === 'ENOENT') return false;
      throw err;
    }
  },
};
