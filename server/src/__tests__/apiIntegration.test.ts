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

  it('returns public health and real database stats without authentication', async () => {
    const health = await request(app).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.body.data.status).toBe('ok');

    const stats = await request(app).get('/api/stats');
    expect(stats.status).toBe(200);
    expect(stats.body.data.totalLostReports).toBe(0);
  });

  it('validates image upload MIME type and rejects non-image payloads', async () => {
    const res = await request(app)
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

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it('enforces admin RBAC and prevents self-role escalation on profile update', async () => {
    // Non-admin blocked from /api/admin/dashboard
    const forbiddenRes = await request(app)
      .get('/api/admin/dashboard')
      .set('Authorization', 'Bearer owner-token');
    expect(forbiddenRes.status).toBe(403);

    // Attempt to self-assign role='admin' via PATCH /api/users/profile
    await request(app)
      .patch('/api/users/profile')
      .set('Authorization', 'Bearer owner-token')
      .send({ name: 'Owner Updated', role: 'admin' });

    const profile = await store.getUser('owner-1');
    expect(profile?.role).toBe('user');

    // Authorized admin succeeds
    const adminRes = await request(app)
      .get('/api/admin/dashboard')
      .set('Authorization', 'Bearer admin-token');
    expect(adminRes.status).toBe(200);
    expect(adminRes.body.data.metrics).toBeDefined();
  });

  it('executes full Lost -> Found -> Match -> Private Verification -> Human Handover workflow without leaking private answers', async () => {
    // 1. Owner submits lost report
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

    // 2. Finder submits found report -> triggers Match + Verification + Notifications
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

    // 3. Unrelated user cannot view match, private reports, or verification
    const unauthMatch = await request(app)
      .get(`/api/matches/${matchId}`)
      .set('Authorization', 'Bearer other-token');
    expect(unauthMatch.status).toBe(403);

    const otherListLost = await request(app)
      .get('/api/items/lost')
      .set('Authorization', 'Bearer other-token');
    expect(otherListLost.status).toBe(200);
    expect(otherListLost.body.data).toHaveLength(0);

    const otherLostAll = await request(app)
      .get('/api/items/lost?mine=false')
      .set('Authorization', 'Bearer other-token');
    expect(otherLostAll.status).toBe(403);

    const otherLostById = await request(app)
      .get(`/api/items/lost/${lostId}`)
      .set('Authorization', 'Bearer other-token');
    expect(otherLostById.status).toBe(403);

    const otherFoundById = await request(app)
      .get(`/api/items/found/${foundId}`)
      .set('Authorization', 'Bearer other-token');
    expect(otherFoundById.status).toBe(403);

    const otherVerifById = await request(app)
      .get(`/api/verifications/${matchId}`)
      .set('Authorization', 'Bearer other-token');
    expect(otherVerifById.status).toBe(403);

    // 4. Owner fetches verification questions and submits private answers
    const ownerVerifGet = await request(app)
      .get(`/api/verifications/${matchId}`)
      .set('Authorization', 'Bearer owner-token');
    expect(ownerVerifGet.status).toBe(200);
    const questions = ownerVerifGet.body.data.questions;

    const answers = questions.map((q: { id: string }) => ({
      questionId: q.id,
      answer: 'Casio silver watch with clasp scratch and alarm set to 06:45 AM'
    }));

    // Finder cannot submit owner answers
    const finderSubmit = await request(app)
      .post('/api/verifications')
      .set('Authorization', 'Bearer finder-token')
      .send({ matchId, answers });
    expect(finderSubmit.status).toBe(403);

    // Owner submits private answers
    const ownerSubmit = await request(app)
      .post('/api/verifications')
      .set('Authorization', 'Bearer owner-token')
      .send({ matchId, answers });
    expect(ownerSubmit.status).toBe(201);
    expect(ownerSubmit.body.data.assessment).toBeDefined();

    // 5. CRITICAL PRIVACY CHECK: Finder views verification -> privateAnswers MUST be stripped!
    const finderVerifGet = await request(app)
      .get(`/api/verifications/${matchId}`)
      .set('Authorization', 'Bearer finder-token');
    expect(finderVerifGet.status).toBe(200);
    expect(finderVerifGet.body.data.privateAnswers).toBeUndefined();
    expect(finderVerifGet.body.data.privateAnswersRedacted).toBe(true);

    // 6. Owner cannot unilaterally confirm handover without finder/admin human confirmation
    const verifId = ownerVerifGet.body.data.id;
    const ownerConfirm = await request(app)
      .post(`/api/verifications/${verifId}/confirm-handover`)
      .set('Authorization', 'Bearer owner-token');
    expect(ownerConfirm.status).toBe(403);

    // 7. Finder confirms physical handover -> items become recovered
    const finderConfirm = await request(app)
      .post(`/api/verifications/${verifId}/confirm-handover`)
      .set('Authorization', 'Bearer finder-token');
    expect(finderConfirm.status).toBe(200);
    expect(finderConfirm.body.data.status).toBe('handover_confirmed');

    // 8. Notifications exist and can be marked read
    const notesRes = await request(app)
      .get('/api/notifications')
      .set('Authorization', 'Bearer owner-token');
    expect(notesRes.status).toBe(200);
    expect(notesRes.body.data.length).toBeGreaterThanOrEqual(1);
    const noteId = notesRes.body.data[0].id;

    const markReadRes = await request(app)
      .patch(`/api/notifications/${noteId}/read`)
      .set('Authorization', 'Bearer owner-token');
    expect(markReadRes.status).toBe(200);
    expect(markReadRes.body.data.isRead).toBe(true);
  });
});
