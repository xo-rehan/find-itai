import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.js';
import { env } from '../config/env.js';
import { getFirestoreDatabaseId } from '../config/firebase.js';
import { GeminiService } from '../services/geminiService.js';
import { InMemoryDataStore } from '../services/storeService.js';

describe('Firestore Named Database Targeting (find-itai) & Cloud Run ADC', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.doUnmock('firebase-admin');
    vi.doUnmock('firebase-admin/firestore');
  });

  it('defaults backend Firebase project & database IDs and exposes them in /api/health', async () => {
    expect(env.firebaseProjectId).toBe('find-it-ai-8d510');
    expect(env.firebaseDatabaseId).toBe('find-itai');
    expect(getFirestoreDatabaseId()).toBe('find-itai');

    const app = createApp({
      store: new InMemoryDataStore(),
      geminiService: new GeminiService('', 'gemini-3.5-flash-lite'),
      isStoreAvailable: () => false
    });

    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.data.firebase.projectId).toBe('find-it-ai-8d510');
    expect(res.body.data.firebase.databaseId).toBe('find-itai');
    expect(res.body.data.firebase.storageBucket).toBe('find-it-ai-8d510.firebasestorage.app');
  });

  it('initializes Firebase Admin using Application Default Credentials on Cloud Run (K_SERVICE)', async () => {
    vi.resetModules();
    vi.stubEnv('K_SERVICE', 'findit-ai');
    vi.stubEnv('GOOGLE_APPLICATION_CREDENTIALS', '');
    vi.stubEnv('FIREBASE_CLIENT_EMAIL', '');
    vi.stubEnv('FIREBASE_PRIVATE_KEY', '');

    const initializeAppMock = vi.fn();
    const appDefaultMock = vi.fn(() => ({ type: 'adc' }));

    vi.doMock('firebase-admin', () => ({
      default: {
        apps: [],
        app: vi.fn(),
        initializeApp: initializeAppMock,
        credential: {
          applicationDefault: appDefaultMock,
          cert: vi.fn()
        },
        auth: vi.fn(),
        storage: vi.fn()
      }
    }));
    vi.doMock('firebase-admin/firestore', () => ({
      getFirestore: vi.fn()
    }));

    const { initializeFirebaseAdmin, resetFirebaseAdminForTests } = await import(
      '../config/firebase.js'
    );
    resetFirebaseAdminForTests();
    const status = initializeFirebaseAdmin();

    expect(status.ready).toBe(true);
    expect(status.authMode).toBe('cloud_run_adc');
    expect(appDefaultMock).toHaveBeenCalledTimes(1);
    expect(initializeAppMock).toHaveBeenCalledWith({
      credential: { type: 'adc' },
      projectId: 'find-it-ai-8d510',
      storageBucket: 'find-it-ai-8d510.firebasestorage.app'
    });
  });

  it('keeps local mode unconfigured when neither local credentials nor K_SERVICE are present', async () => {
    vi.resetModules();
    vi.stubEnv('K_SERVICE', '');
    vi.stubEnv('CLOUD_RUN_JOB', '');
    vi.stubEnv('FIREBASE_USE_ADC', '');
    vi.stubEnv('GOOGLE_APPLICATION_CREDENTIALS', '');
    vi.stubEnv('FIREBASE_CLIENT_EMAIL', '');
    vi.stubEnv('FIREBASE_PRIVATE_KEY', '');

    vi.doMock('firebase-admin', () => ({
      default: {
        apps: [],
        app: vi.fn(),
        initializeApp: vi.fn(),
        credential: {
          applicationDefault: vi.fn(),
          cert: vi.fn()
        },
        auth: vi.fn(),
        storage: vi.fn()
      }
    }));
    vi.doMock('firebase-admin/firestore', () => ({
      getFirestore: vi.fn()
    }));

    const { initializeFirebaseAdmin, resetFirebaseAdminForTests } = await import(
      '../config/firebase.js'
    );
    resetFirebaseAdminForTests();
    const status = initializeFirebaseAdmin();

    expect(status.ready).toBe(false);
    expect(status.authMode).toBe('unconfigured');
  });

  it('calls firebase-admin/firestore getFirestore with explicit find-itai database ID', async () => {
    vi.resetModules();
    const mockGetAdminFirestore = vi.fn(() => ({ collection: vi.fn() }));
    const fakeApp = { name: '[DEFAULT]' };

    vi.doMock('firebase-admin', () => ({
      default: {
        apps: [fakeApp],
        app: () => fakeApp,
        auth: vi.fn(),
        storage: vi.fn()
      }
    }));
    vi.doMock('firebase-admin/firestore', () => ({
      getFirestore: mockGetAdminFirestore
    }));

    const { getFirestore } = await import('../config/firebase.js');
    getFirestore();

    expect(mockGetAdminFirestore).toHaveBeenCalledWith(fakeApp, 'find-itai');
  });

  it('configures firebase.json multi-database array and Enterprise indexes for find-itai', () => {
    const rootDir = path.resolve(process.cwd(), '..');
    const firebaseJson = JSON.parse(
      fs.readFileSync(path.join(rootDir, 'firebase.json'), 'utf8')
    );
    expect(Array.isArray(firebaseJson.firestore)).toBe(true);
    expect(firebaseJson.firestore[0]).toEqual({
      database: 'find-itai',
      rules: 'firestore.rules',
      indexes: 'firestore.indexes.json'
    });

    const indexesJson = JSON.parse(
      fs.readFileSync(path.join(rootDir, 'firestore.indexes.json'), 'utf8')
    );
    expect(indexesJson.indexes.length).toBeGreaterThanOrEqual(20);
    for (const idx of indexesJson.indexes) {
      expect(idx.density).toBe('DENSE');
    }
  });
});
