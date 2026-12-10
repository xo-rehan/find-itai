import { describe, expect, it } from 'vitest';
import { DetectionAgent } from '../agents/detectionAgent.js';
import { MatchingAgent } from '../agents/matchingAgent.js';
import { NotificationAgent } from '../agents/notificationAgent.js';
import { AgentOrchestrator } from '../agents/orchestrator.js';
import { VerificationAgent } from '../agents/verificationAgent.js';
import { GeminiService } from '../services/geminiService.js';
import { StorageService } from '../services/storageService.js';
import { InMemoryDataStore } from '../services/storeService.js';

describe('AI Agents, Storage Fallback & Weighted Matching Engine', () => {
  it('uses deterministic fallback cleanly when Gemini API key is absent', async () => {
    const gemini = new GeminiService('', 'gemini-3.5-flash-lite');
    const detector = new DetectionAgent(gemini);

    const analysis = await detector.analyze({
      itemName: 'Sony Headphones',
      category: 'electronics',
      description: 'Matte black over-ear wireless headphones in soft pouch.',
      brand: 'Sony',
      colour: 'Black',
      characteristics: ['scratched hinge', 'USB-C cable']
    });

    expect(analysis.usedGemini).toBe(false);
    expect(analysis.fallbackReason).toBeTruthy();
    expect(analysis.visibleCharacteristics).toContain('scratched hinge');
    expect(analysis.detectedBrand).toBe('Sony');
  });

  it('computes structured matching result with similarities, differences, explanation, and next action', async () => {
    const gemini = new GeminiService('', 'gemini-3.5-flash-lite');
    const matcher = new MatchingAgent(gemini, {
      characteristics: 0.30,
      description: 0.25,
      imageSimilarity: 0.20,
      location: 0.15,
      time: 0.10
    });

    const now = new Date('2026-12-10T10:00:00Z').toISOString();
    const foundTime = new Date('2026-12-10T12:00:00Z').toISOString();

    const lost = {
      id: 'lost-1',
      userId: 'user-owner',
      itemName: 'Apple MacBook Pro 14',
      category: 'electronics' as const,
      description: 'Space grey MacBook Pro with NASA sticker on lid inside dark sleeve',
      colour: 'Grey',
      brand: 'Apple',
      characteristics: ['NASA sticker', 'dark sleeve'],
      lostAt: now,
      location: 'Engineering Library 2nd Floor',
      status: 'open' as const,
      createdAt: now,
      updatedAt: now
    };

    const found = {
      id: 'found-1',
      userId: 'user-finder',
      itemName: 'MacBook Pro Laptop',
      category: 'electronics' as const,
      description: 'Space grey Apple MacBook Pro in a dark sleeve with sticker on top lid',
      colour: 'Grey',
      brand: 'Apple',
      characteristics: ['NASA sticker', 'sleeve'],
      foundAt: foundTime,
      location: 'Engineering Library',
      status: 'open' as const,
      createdAt: foundTime,
      updatedAt: foundTime
    };

    const result = await matcher.evaluatePair(lost, found);
    expect(result.isCandidateMatch).toBe(true);
    expect(result.similarityScore).toBeGreaterThanOrEqual(65);
    expect(result.scoreBreakdown.usedGeminiVisualComparison).toBe(false);
    expect(result.scoreBreakdown.imageMethodNote.toLowerCase()).toContain('estimate');
    expect(result.matchingReasons.some((r) => r.includes('Apple'))).toBe(true);
    expect(result.explanation).toContain('AI estimate');
    expect(result.potentialDifferences.length).toBeGreaterThan(0);
    expect(result.recommendedNextAction).toBeTruthy();
  });

  it('pre-filters candidates by compatible category and excludes same-user items', () => {
    const gemini = new GeminiService('', 'gemini-3.5-flash-lite');
    const matcher = new MatchingAgent(gemini);

    const candidates = [
      { category: 'electronics' as const, status: 'open', userId: 'u1' },
      { category: 'electronics' as const, status: 'open', userId: 'u2' },
      { category: 'clothing_wearables' as const, status: 'open', userId: 'u3' },
      { category: 'electronics' as const, status: 'recovered', userId: 'u4' }
    ];

    const filtered = matcher.filterCandidates('electronics', 'u1', candidates);
    expect(filtered).toHaveLength(1);
    expect(filtered[0].userId).toBe('u2');
  });

  it('deduplicates notifications via NotificationAgent', async () => {
    const store = new InMemoryDataStore();
    const notifier = new NotificationAgent(store);

    const first = await notifier.notify({
      userId: 'u1',
      type: 'potential_match',
      title: 'Match Found',
      message: 'Check match',
      dedupeKey: 'match:m1:owner'
    });
    const duplicate = await notifier.notify({
      userId: 'u1',
      type: 'potential_match',
      title: 'Match Found',
      message: 'Check match',
      dedupeKey: 'match:m1:owner'
    });

    expect(first).not.toBeNull();
    expect(duplicate).toBeNull();
    const list = await store.listNotificationsForUser('u1');
    expect(list).toHaveLength(1);
  });

  it('prevents duplicate concurrent orchestrator processing for the same report', async () => {
    const store = new InMemoryDataStore();
    const gemini = new GeminiService('', 'gemini-3.5-flash-lite');
    const orchestrator = new AgentOrchestrator(
      store,
      new DetectionAgent(gemini),
      new MatchingAgent(gemini),
      new VerificationAgent(gemini),
      new NotificationAgent(store)
    );

    const now = new Date().toISOString();
    await store.createLostItem({
      id: 'l-100',
      userId: 'owner-uid',
      itemName: 'Blue Hydro Flask',
      category: 'sports_gear',
      description: 'Blue insulated water bottle with mountain sticker near gym',
      colour: 'Blue',
      brand: 'Hydro Flask',
      characteristics: ['mountain sticker', 'dented base'],
      lostAt: now,
      location: 'Campus Gym',
      status: 'open',
      createdAt: now,
      updatedAt: now
    });

    const found = await store.createFoundItem({
      id: 'f-100',
      userId: 'finder-uid',
      itemName: 'Hydro Flask Water Bottle',
      category: 'sports_gear',
      description: 'Blue Hydro Flask bottle with mountain sticker found at Campus Gym',
      colour: 'Blue',
      brand: 'Hydro Flask',
      characteristics: ['mountain sticker', 'dent'],
      foundAt: now,
      location: 'Campus Gym',
      safeHandoverLocation: 'Gym Front Desk',
      status: 'open',
      createdAt: now,
      updatedAt: now
    });

    const [firstRun, concurrentRun] = await Promise.all([
      orchestrator.processFoundReport(found),
      orchestrator.processFoundReport(found)
    ]);

    expect(firstRun.matches).toHaveLength(1);
    expect(concurrentRun.matches).toHaveLength(0);
    expect(concurrentRun.trace.matching.status).toBe('skipped');

    const ownerNotes = await store.listNotificationsForUser('owner-uid');
    const finderNotes = await store.listNotificationsForUser('finder-uid');
    expect(ownerNotes).toHaveLength(1);
    expect(finderNotes).toHaveLength(1);
  });

  it('handles unprovisioned Firebase Storage gracefully without crashing upload flow', async () => {
    const storage = new StorageService();
    const avail = await storage.checkAvailability();
    expect(avail.ready).toBe(false);

    const outcome = await storage.uploadItemImage({
      userId: 'u1',
      folder: 'lost',
      buffer: Buffer.from([137, 80, 78, 71]),
      mimetype: 'image/png'
    });
    expect(outcome.uploaded).toBeNull();
    expect(outcome.warning).toBeTruthy();
  });
});
