import { describe, expect, it, vi } from 'vitest';

describe('Client Firestore Database Targeting (find-itai)', () => {
  it('initializes client Firestore against database ID find-itai', async () => {
    vi.resetModules();
    vi.stubEnv('VITE_FIREBASE_API_KEY', 'test-api-key');
    vi.stubEnv('VITE_FIREBASE_AUTH_DOMAIN', 'find-it-ai-8d510.firebaseapp.com');
    vi.stubEnv('VITE_FIREBASE_PROJECT_ID', 'find-it-ai-8d510');
    vi.stubEnv('VITE_FIREBASE_STORAGE_BUCKET', 'find-it-ai-8d510.firebasestorage.app');
    vi.stubEnv('VITE_FIREBASE_MESSAGING_SENDER_ID', '80255991638');
    vi.stubEnv('VITE_FIREBASE_APP_ID', '1:80255991638:web:57c09c64c55619555e20f7');
    vi.stubEnv('VITE_FIREBASE_DATABASE_ID', 'find-itai');

    const fakeApp = { name: '[DEFAULT]' };
    const getFirestoreMock = vi.fn(() => ({ type: 'firestore' }));

    vi.doMock('firebase/app', () => ({
      getApps: () => [],
      initializeApp: vi.fn(() => fakeApp)
    }));
    vi.doMock('firebase/auth', () => ({
      browserLocalPersistence: {},
      getAuth: vi.fn(() => ({})),
      setPersistence: vi.fn(() => Promise.resolve())
    }));
    vi.doMock('firebase/firestore', () => ({
      getFirestore: getFirestoreMock
    }));
    vi.doMock('firebase/storage', () => ({
      getStorage: vi.fn(() => ({}))
    }));

    const mod = await import('../lib/firebase');
    expect(mod.firebaseDatabaseId).toBe('find-itai');
    expect(getFirestoreMock).toHaveBeenCalledWith(fakeApp, 'find-itai');

    vi.unstubAllEnvs();
    vi.doUnmock('firebase/app');
    vi.doUnmock('firebase/auth');
    vi.doUnmock('firebase/firestore');
    vi.doUnmock('firebase/storage');
  });
});
