import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { env } from '../../config/env.js';
import { badRequest } from '../../utils/httpError.js';

export interface StoredFile {
  key: string;
  url: string;
  width?: number;
  height?: number;
}

/**
 * Storage abstraction. Only file references (key + public URL) are stored in PostgreSQL.
 * To move to S3-compatible storage, implement this interface (e.g. with @aws-sdk/client-s3)
 * and select it with STORAGE_DRIVER.
 */
export interface StorageDriver {
  put(key: string, data: Buffer, contentType: string): Promise<string>; // returns public URL
  remove(key: string): Promise<void>;
  publicUrl(key: string): string;
}

class LocalStorageDriver implements StorageDriver {
  constructor(private root: string, private baseUrl: string) {}

  private resolve(key: string) {
    const full = path.resolve(this.root, key);
    if (!full.startsWith(path.resolve(this.root) + path.sep)) throw new Error('Invalid storage key');
    return full;
  }

  async put(key: string, data: Buffer): Promise<string> {
    const full = this.resolve(key);
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, data, { mode: 0o644 });
    return this.publicUrl(key);
  }

  async remove(key: string) {
    try {
      await unlink(this.resolve(key));
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
    }
  }

  publicUrl(key: string) {
    return `${this.baseUrl.replace(/\/$/, '')}/${key}`;
  }
}

export const storage: StorageDriver = new LocalStorageDriver(path.resolve(env.UPLOAD_DIR), env.UPLOAD_PUBLIC_URL);

/** Recognise real image content regardless of the client-declared MIME type. */
export function sniffImageType(buf: Buffer): 'jpeg' | 'png' | 'webp' | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpeg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return 'webp';
  return null;
}

/**
 * Validates, strips metadata and re-encodes an uploaded image to WebP, then stores it.
 * Re-encoding defeats polyglot files and removes EXIF (e.g. GPS location from phone photos).
 */
export async function storeImage(buf: Buffer, folder: 'products' | 'reviews' | 'banners' | 'bundles' | 'categories'): Promise<StoredFile> {
  if (!sniffImageType(buf)) throw badRequest('Only JPEG, PNG or WebP images are allowed.');
  let output: { data: Buffer; info: sharp.OutputInfo };
  try {
    output = await sharp(buf, { limitInputPixels: 40_000_000 })
      .rotate()
      .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer({ resolveWithObject: true });
  } catch {
    throw badRequest('The image could not be processed.');
  }
  const key = `${folder}/${randomUUID()}.webp`;
  const url = await storage.put(key, output.data, 'image/webp');
  return { key, url, width: output.info.width, height: output.info.height };
}
