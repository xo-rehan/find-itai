import admin from 'firebase-admin';
import { getFirestore as getAdminFirestore } from 'firebase-admin/firestore';
import { env } from './env.js';

let initialized = false;
let initError: string | null = null;

export function initializeFirebaseAdmin(): {
  ready: boolean;
  error: string | null;
} {
  if (initialized) {
    return { ready: admin.apps.length > 0, error: initError };
  }
  initialized = true;

  try {
    if (admin.apps.length > 0) {
      return { ready: true, error: null };
    }

    if (
      env.firebaseProjectId &&
      env.firebaseClientEmail &&
      env.firebasePrivateKey
    ) {
      admin.initializeApp({
        credential: admin.credential.cert({
          projectId: env.firebaseProjectId,
          clientEmail: env.firebaseClientEmail,
          privateKey: env.firebasePrivateKey
        }),
        storageBucket: env.firebaseStorageBucket || undefined
      });
      return { ready: true, error: null };
    }

    if (env.googleApplicationCredentials) {
      admin.initializeApp({
        credential: admin.credential.applicationDefault(),
        storageBucket: env.firebaseStorageBucket || undefined
      });
      return { ready: true, error: null };
    }

    // On Google Cloud Run, applicationDefault() works automatically via attached service account
    if (process.env.K_SERVICE) {
      admin.initializeApp({
        credential: admin.credential.applicationDefault(),
        projectId: env.firebaseProjectId || undefined,
        storageBucket: env.firebaseStorageBucket || undefined
      });
      return { ready: true, error: null };
    }

    initError =
      'Firebase Admin credentials are not configured (set GOOGLE_APPLICATION_CREDENTIALS or FIREBASE_PROJECT_ID / FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY).';
    return { ready: false, error: initError };
  } catch (err) {
    initError =
      err instanceof Error ? err.message : 'Failed to initialize Firebase Admin';
    return { ready: false, error: initError };
  }
}

export function isFirebaseReady(): boolean {
  return initializeFirebaseAdmin().ready;
}

export function getFirebaseAuth(): admin.auth.Auth {
  if (!isFirebaseReady()) {
    throw new Error(initError ?? 'Firebase Auth is not initialized');
  }
  return admin.auth();
}

export function getFirestoreDatabaseId(): string {
  return env.firebaseDatabaseId;
}

export function getFirestore(): admin.firestore.Firestore {
  if (!isFirebaseReady()) {
    throw new Error(initError ?? 'Firestore is not initialized');
  }
  return getAdminFirestore(admin.app(), env.firebaseDatabaseId);
}

export function getStorageBucket() {
  if (!isFirebaseReady()) {
    throw new Error(initError ?? 'Firebase Storage is not initialized');
  }
  if (!env.firebaseStorageBucket) {
    throw new Error('FIREBASE_STORAGE_BUCKET is not configured');
  }
  return admin.storage().bucket(env.firebaseStorageBucket);
}
