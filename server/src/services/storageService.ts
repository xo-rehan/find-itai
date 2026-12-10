import { randomUUID } from 'node:crypto';
import { getStorageBucket, isFirebaseReady } from '../config/firebase.js';
import { env } from '../config/env.js';

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp'
]);
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

export interface StoredImageResult {
  imageURL: string;
  storagePath: string;
}

export class StorageService {
  validateImageFile(file: { mimetype: string; size: number }) {
    if (!ALLOWED_IMAGE_MIME_TYPES.has(file.mimetype)) {
      throw new Error('Only JPEG, PNG, and WebP images are supported.');
    }
    if (file.size > MAX_IMAGE_BYTES) {
      throw new Error('Image size must not exceed 5 MB.');
    }
  }

  async uploadItemImage(params: {
    userId: string;
    folder: 'lost' | 'found' | 'avatars';
    buffer: Buffer;
    mimetype: string;
  }): Promise<StoredImageResult | null> {
    this.validateImageFile({ mimetype: params.mimetype, size: params.buffer.length });

    if (!isFirebaseReady() || !env.firebaseStorageBucket) {
      return null;
    }

    const ext =
      params.mimetype === 'image/png'
        ? 'png'
        : params.mimetype === 'image/webp'
          ? 'webp'
          : 'jpg';
    const storagePath = `items/${params.folder}/${params.userId}/${randomUUID()}.${ext}`;
    const bucket = getStorageBucket();
    const file = bucket.file(storagePath);
    const downloadToken = randomUUID();

    await file.save(params.buffer, {
      metadata: {
        contentType: params.mimetype,
        metadata: {
          firebaseStorageDownloadTokens: downloadToken,
          uploadedBy: params.userId
        }
      }
    });

    const encodedPath = encodeURIComponent(storagePath);
    const imageURL = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodedPath}?alt=media&token=${downloadToken}`;

    return { imageURL, storagePath };
  }

  async deleteImage(storagePath?: string): Promise<void> {
    if (!storagePath || !isFirebaseReady() || !env.firebaseStorageBucket) {
      return;
    }
    try {
      const bucket = getStorageBucket();
      await bucket.file(storagePath).delete({ ignoreNotFound: true });
    } catch {
      // Deletion failures should not crash item withdrawal/deletion
    }
  }
}
