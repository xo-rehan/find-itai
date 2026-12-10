import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.js';
import { env } from '../config/env.js';
import { getFirestoreDatabaseId } from '../config/firebase.js';
import { GeminiService } from '../services/geminiService.js';
import { InMemoryDataStore } from '../services/storeService.js';

describe('Firestore Named Database Targeting (find-itai)', () => {
  it('defaults backend Firebase database ID to find-itai and exposes it in /api/health', async () => {
    expect(env.firebaseDatabaseId).toBe('find-itai');
    expect(getFirestoreDatabaseId()).toBe('find-itai');

    const app = createApp({
      store: new InMemoryDataStore(),
      geminiService: new GeminiService('', 'gemini-3.5-flash-lite'),
      isStoreAvailable: () => false
    });

    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.data.firebase.databaseId).toBe('find-itai');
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
    vi.doUnmock('firebase-admin');
    vi.doUnmock('firebase-admin/firestore');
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
