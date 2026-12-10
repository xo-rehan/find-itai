import admin from 'firebase-admin';
import { getFirestore as getAdminFirestore } from 'firebase-admin/firestore';
import { env } from './env.js';

export type FirebaseAuthMode =
  | 'service_account_env'
  | 'local_adc'
  | 'cloud_run_adc'
  | 'unconfigured';

let initialized = false;
let initError: string | null = null;
let authMode: FirebaseAuthMode = 'unconfigured';

export function resetFirebaseAdminForTests() {
  initialized = false;
  initError = null;
  authMode = 'unconfigured';
}

export function initializeFirebaseAdmin(): {
  ready: boolean;
  error: string | null;
  authMode: FirebaseAuthMode;
} {
  if (initialized) {
    return {
      ready: admin.apps.length > 0,
      error: initError,
      authMode
    };
  }
  initialized = true;

  try {
    if (admin.apps.length > 0) {
      if (authMode === 'unconfigured') authMode = 'cloud_run_adc';
      return { ready: true, error: null, authMode };
    }

    const resolvedProjectId =
      (
        process.env.FIREBASE_PROJECT_ID ??
        process.env.GOOGLE_CLOUD_PROJECT ??
        process.env.GCLOUD_PROJECT ??
        ''
      ).trim() || env.firebaseProjectId;
    const resolvedBucket =
      (process.env.FIREBASE_STORAGE_BUCKET ?? '').trim() || env.firebaseStorageBucket;

    if (
      resolvedProjectId &&
      env.firebaseClientEmail &&
      env.firebasePrivateKey
    ) {
      admin.initializeApp({
        credential: admin.credential.cert({
          projectId: resolvedProjectId,
          clientEmail: env.firebaseClientEmail,
          privateKey: env.firebasePrivateKey
        }),
        projectId: resolvedProjectId,
        storageBucket: resolvedBucket || undefined
      });
      authMode = 'service_account_env';
      return { ready: true, error: null, authMode };
    }

    if (process.env.GOOGLE_APPLICATION_CREDENTIALS || env.googleApplicationCredentials) {
      admin.initializeApp({
        credential: admin.credential.applicationDefault(),
        projectId: resolvedProjectId,
        storageBucket: resolvedBucket || undefined
      });
      authMode = 'local_adc';
      return { ready: true, error: null, authMode };
    }

    // On Google Cloud Run, Application Default Credentials are supplied via the attached runtime service account
    if (
      process.env.K_SERVICE ||
      process.env.CLOUD_RUN_JOB ||
      process.env.FIREBASE_USE_ADC === 'true'
    ) {
      admin.initializeApp({
        credential: admin.credential.applicationDefault(),
        projectId: resolvedProjectId,
        storageBucket: resolvedBucket || undefined
      });
      authMode = 'cloud_run_adc';
      return { ready: true, error: null, authMode };
    }

    authMode = 'unconfigured';
    initError =
      'Firebase Admin credentials are not configured (locally set GOOGLE_APPLICATION_CREDENTIALS or service-account env vars; on Cloud Run ADC initializes automatically via K_SERVICE).';
    return { ready: false, error: initError, authMode };
  } catch (err) {
    authMode = 'unconfigured';
    initError =
      err instanceof Error ? err.message : 'Failed to initialize Firebase Admin';
    return { ready: false, error: initError, authMode };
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
