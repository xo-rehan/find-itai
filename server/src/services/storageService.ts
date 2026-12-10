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

export interface StorageAvailability {
  configured: boolean;
  ready: boolean;
  bucket: string;
  message: string;
}

export interface UploadImageOutcome {
  uploaded: StoredImageResult | null;
  warning?: string;
}

export class StorageService {
  private cachedAvailability: { checkedAt: number; value: StorageAvailability } | null = null;

  validateImageFile(file: { mimetype: string; size: number }) {
    if (!ALLOWED_IMAGE_MIME_TYPES.has(file.mimetype)) {
      throw new Error('Only JPEG, PNG, and WebP images are supported.');
    }
    if (file.size > MAX_IMAGE_BYTES) {
      throw new Error('Image size must not exceed 5 MB.');
    }
  }

  async checkAvailability(): Promise<StorageAvailability> {
    const bucketName = env.firebaseStorageBucket || '';
    if (!bucketName) {
      return {
        configured: false,
        ready: false,
        bucket: '',
        message: 'FIREBASE_STORAGE_BUCKET is not configured.'
      };
    }

    if (!isFirebaseReady()) {
      return {
        configured: true,
        ready: false,
        bucket: bucketName,
        message: 'Firebase Admin is not initialized; Storage availability unverified.'
      };
    }

    const now = Date.now();
    if (this.cachedAvailability && now - this.cachedAvailability.checkedAt < 30_000) {
      return this.cachedAvailability.value;
    }

    try {
      const bucket = getStorageBucket();
      const [exists] = await Promise.race([
        bucket.exists(),
        new Promise<[boolean]>((_, reject) =>
          setTimeout(() => reject(new Error('Storage availability check timeout')), 5_000)
        )
      ]);
      const value: StorageAvailability = {
        configured: true,
        ready: Boolean(exists),
        bucket: bucketName,
        message: exists
          ? `Bucket ${bucketName} is provisioned and reachable.`
          : `Firebase Storage bucket ${bucketName} is not provisioned yet. Enable Storage in Firebase Console to persist image uploads.`
      };
      this.cachedAvailability = { checkedAt: now, value };
      return value;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to verify Firebase Storage bucket.';
      const value: StorageAvailability = {
        configured: true,
        ready: false,
        bucket: bucketName,
        message
      };
      this.cachedAvailability = { checkedAt: now, value };
      return value;
    }
  }

  async uploadItemImage(params: {
    userId: string;
    folder: 'lost' | 'found' | 'avatars';
    buffer: Buffer;
    mimetype: string;
  }): Promise<UploadImageOutcome> {
    this.validateImageFile({ mimetype: params.mimetype, size: params.buffer.length });

    if (!isFirebaseReady() || !env.firebaseStorageBucket) {
      return {
        uploaded: null,
        warning:
          'Firebase Storage is unavailable in the current environment; photo was analyzed in memory without persistent bucket upload.'
      };
    }

    try {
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

      return { uploaded: { imageURL, storagePath } };
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Storage upload failed';
      return {
        uploaded: null,
        warning: `Firebase Storage upload skipped (${reason}); item report saved and photo analyzed by AI in memory.`
      };
    }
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
