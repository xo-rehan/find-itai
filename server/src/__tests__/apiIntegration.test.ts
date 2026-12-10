import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { TokenVerifier } from '../middleware/auth.js';
import { GeminiService } from '../services/geminiService.js';
import { StorageService } from '../services/storageService.js';
import { InMemoryDataStore } from '../services/storeService.js';

const TOKENS: Record<
  string,
  { uid: string; email: string; name: string; admin?: boolean }
> = {
  'owner-token': { uid: 'owner-1', email: 'owner@campus.edu', name: 'Owner User' },
  'finder-token': { uid: 'finder-1', email: 'finder@campus.edu', name: 'Finder User' },
  'other-token': { uid: 'other-1', email: 'other@campus.edu', name: 'Other User' },
  'admin-token': {
    uid: 'admin-1',
    email: 'admin@campus.edu',
    name: 'Admin User',
    admin: true
  }
};

const mockVerifier: TokenVerifier = async (token) => {
  const user = TOKENS[token];
  if (!user) throw new Error('Invalid token');
  return user;
};

describe('FINDIT AI Backend API Integration & Security', () => {
  let store: InMemoryDataStore;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    store = new InMemoryDataStore();
    app = createApp({
      store,
      geminiService: new GeminiService('', 'gemini-3.5-flash-lite'),
      storageService: new StorageService(),
      tokenVerifier: mockVerifier,
      isStoreAvailable: () => true
    });
  });

  it('rejects unauthenticated requests to protected routes with 401', async () => {
    const res = await request(app).get('/api/items/lost');
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it('returns public health (including storage status) and real database stats without authentication', async () => {
    const health = await request(app).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.body.data.status).toBe('ok');
    expect(health.body.data.storage).toBeDefined();
    expect(health.body.data.storage.bucket).toBe('find-it-ai-8d510.firebasestorage.app');

    const stats = await request(app).get('/api/stats');
    expect(stats.status).toBe(200);
    expect(stats.body.data.totalLostReports).toBe(0);
  });

  it('validates image upload MIME type and saves valid image reports gracefully when Storage is unavailable', async () => {
    const invalidRes = await request(app)
      .post('/api/items/lost')
      .set('Authorization', 'Bearer owner-token')
      .field('itemName', 'Wallet')
      .field('category', 'wallets_cards')
      .field('description', 'Brown leather wallet lost near cafeteria.')
      .field('lostAt', '2026-12-10T10:00:00Z')
      .field('location', 'Cafeteria')
      .attach('image', Buffer.from('not-an-image'), {
        filename: 'script.txt',
        contentType: 'text/plain'
      });

    expect(invalidRes.status).toBe(400);
    expect(invalidRes.body.success).toBe(false);

    const validRes = await request(app)
      .post('/api/items/lost')
      .set('Authorization', 'Bearer owner-token')
      .field('itemName', 'Leather Wallet')
      .field('category', 'wallets_cards')
      .field('description', 'Brown leather wallet with embossed initials lost near cafeteria.')
      .field('lostAt', '2026-12-10T10:00:00Z')
      .field('location', 'Cafeteria')
      .attach('image', Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), {
        filename: 'wallet.png',
        contentType: 'image/png'
      });

    expect(validRes.status).toBe(201);
    expect(validRes.body.data.item.itemName).toBe('Leather Wallet');
    expect(validRes.body.data.storageWarning).toBeTruthy();
  });

  it('enforces admin RBAC and prevents self-role escalation on profile update', async () => {
    const forbiddenRes = await request(app)
      .get('/api/admin/dashboard')
      .set('Authorization', 'Bearer owner-token');
    expect(forbiddenRes.status).toBe(403);

    await request(app)
      .patch('/api/users/profile')
      .set('Authorization', 'Bearer owner-token')
      .send({ name: 'Owner Updated', role: 'admin' });

    const profile = await store.getUser('owner-1');
    expect(profile?.role).toBe('user');

    const adminRes = await request(app)
      .get('/api/admin/dashboard')
      .set('Authorization', 'Bearer admin-token');
    expect(adminRes.status).toBe(200);
    expect(adminRes.body.data.metrics).toBeDefined();
  });

  it('executes full Lost -> Found -> Match -> Private Verification -> Human Handover workflow without leaking private answers', async () => {
    const lostRes = await request(app)
      .post('/api/items/lost')
      .set('Authorization', 'Bearer owner-token')
      .send({
        itemName: 'Silver Casio Watch',
        category: 'jewelry_watches',
        description: 'Silver stainless steel Casio digital watch with tiny scratch on clasp',
        lostAt: '2026-12-10T09:00:00Z',
        location: 'Auditorium Lobby',
        brand: 'Casio',
        colour: 'Silver',
        characteristics: ['scratch on clasp', 'digital face']
      });
    expect(lostRes.status).toBe(201);

    const foundRes = await request(app)
      .post('/api/items/found')
      .set('Authorization', 'Bearer finder-token')
      .send({
        itemName: 'Casio Digital Watch',
        category: 'jewelry_watches',
        description: 'Silver Casio digital watch found near Auditorium Lobby seating',
        foundAt: '2026-12-10T10:30:00Z',
        location: 'Auditorium Lobby',
        safeHandoverLocation: 'Auditorium Security Desk',
        brand: 'Casio',
        colour: 'Silver',
        characteristics: ['scratch on clasp'],
        additionalNotes: 'Alarm is set to 06:45 AM'
      });
    expect(foundRes.status).toBe(201);
    expect(foundRes.body.data.matches.length).toBeGreaterThanOrEqual(1);

    const lostId = lostRes.body.data.item.id;
    const foundId = foundRes.body.data.item.id;
    const matchId = foundRes.body.data.matches[0].id;

    expect(foundRes.body.data.matches[0].explanation).toBeTruthy();
    expect(foundRes.body.data.matches[0].recommendedNextAction).toBeTruthy();

    // Unrelated user cannot view match, private reports, or verification
    expect(
      (await request(app).get(`/api/matches/${matchId}`).set('Authorization', 'Bearer other-token')).status
    ).toBe(403);

    const otherListLost = await request(app)
      .get('/api/items/lost')
      .set('Authorization', 'Bearer other-token');
    expect(otherListLost.status).toBe(200);
    expect(otherListLost.body.data).toHaveLength(0);

    expect(
      (await request(app).get('/api/items/lost?mine=false').set('Authorization', 'Bearer other-token')).status
    ).toBe(403);
    expect(
      (await request(app).get(`/api/items/lost/${lostId}`).set('Authorization', 'Bearer other-token')).status
    ).toBe(403);
    expect(
      (await request(app).get(`/api/items/found/${foundId}`).set('Authorization', 'Bearer other-token')).status
    ).toBe(403);
    expect(
      (await request(app).get(`/api/verifications/${matchId}`).set('Authorization', 'Bearer other-token')).status
    ).toBe(403);

    // Owner fetches verification questions and submits private answers
    const ownerVerifGet = await request(app)
      .get(`/api/verifications/${matchId}`)
      .set('Authorization', 'Bearer owner-token');
    expect(ownerVerifGet.status).toBe(200);
    const questions = ownerVerifGet.body.data.questions;

    const answers = questions.map((q: { id: string }) => ({
      questionId: q.id,
      answer: 'Casio silver watch with clasp scratch and alarm set to 06:45 AM'
    }));

    expect(
      (
        await request(app)
          .post('/api/verifications')
          .set('Authorization', 'Bearer finder-token')
          .send({ matchId, answers })
      ).status
    ).toBe(403);

    const ownerSubmit = await request(app)
      .post('/api/verifications')
      .set('Authorization', 'Bearer owner-token')
      .send({ matchId, answers });
    expect(ownerSubmit.status).toBe(201);
    expect(ownerSubmit.body.data.assessment).toBeDefined();

    // CRITICAL PRIVACY CHECK: Finder views verification -> privateAnswers stripped
    const finderVerifGet = await request(app)
      .get(`/api/verifications/${matchId}`)
      .set('Authorization', 'Bearer finder-token');
    expect(finderVerifGet.status).toBe(200);
    expect(finderVerifGet.body.data.privateAnswers).toBeUndefined();
    expect(finderVerifGet.body.data.privateAnswersRedacted).toBe(true);

    // Owner cannot unilaterally confirm handover without finder/admin human confirmation
    const verifId = ownerVerifGet.body.data.id;
    expect(
      (
        await request(app)
          .post(`/api/verifications/${verifId}/confirm-handover`)
          .set('Authorization', 'Bearer owner-token')
      ).status
    ).toBe(403);

    // Finder confirms physical handover -> items become recovered
    const finderConfirm = await request(app)
      .post(`/api/verifications/${verifId}/confirm-handover`)
      .set('Authorization', 'Bearer finder-token');
    expect(finderConfirm.status).toBe(200);
    expect(finderConfirm.body.data.status).toBe('handover_confirmed');

    // Notifications exist and can be marked read
    const notesRes = await request(app)
      .get('/api/notifications')
      .set('Authorization', 'Bearer owner-token');
    expect(notesRes.status).toBe(200);
    expect(notesRes.body.data.length).toBeGreaterThanOrEqual(1);

    const markReadRes = await request(app)
      .patch(`/api/notifications/${notesRes.body.data[0].id}/read`)
      .set('Authorization', 'Bearer owner-token');
    expect(markReadRes.status).toBe(200);
    expect(markReadRes.body.data.isRead).toBe(true);
  });

  it('allows match participants to reject a false match via PATCH /api/matches/:id/status while blocking outsiders', async () => {
    const lostRes = await request(app)
      .post('/api/items/lost')
      .set('Authorization', 'Bearer owner-token')
      .send({
        itemName: 'Black Umbrella',
        category: 'other',
        description: 'Compact black folding umbrella with wooden handle.',
        lostAt: '2026-12-10T09:00:00Z',
        location: 'Student Center',
        colour: 'Black',
        characteristics: ['wooden handle']
      });
    const foundRes = await request(app)
      .post('/api/items/found')
      .set('Authorization', 'Bearer finder-token')
      .send({
        itemName: 'Black Folding Umbrella',
        category: 'other',
        description: 'Black folding umbrella found near Student Center entrance.',
        foundAt: '2026-12-10T10:00:00Z',
        location: 'Student Center',
        colour: 'Black',
        characteristics: ['wooden handle']
      });

    expect(lostRes.status).toBe(201);
    const matchId = foundRes.body.data.matches[0].id;

    // Unrelated user cannot reject
    const outsiderRes = await request(app)
      .patch(`/api/matches/${matchId}/status`)
      .set('Authorization', 'Bearer other-token')
      .send({ status: 'dismissed' });
    expect(outsiderRes.status).toBe(403);

    // Owner rejects match
    const rejectRes = await request(app)
      .patch(`/api/matches/${matchId}/status`)
      .set('Authorization', 'Bearer owner-token')
      .send({ status: 'dismissed' });
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.data.status).toBe('dismissed');
    expect(rejectRes.body.data.verificationStatus).toBe('rejected');
  });
});
