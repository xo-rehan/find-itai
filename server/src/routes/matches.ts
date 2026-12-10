import { Router } from 'express';
import { z } from 'zod';
import { AgentOrchestrator } from '../agents/orchestrator.js';
import { ApiError } from '../middleware/errorHandler.js';
import { aiAnalysisLimiter } from '../middleware/rateLimit.js';
import { validateBody } from '../middleware/validate.js';
import { DataStore } from '../services/storeService.js';

const AnalyzeSchema = z.object({
  reportId: z.string().trim().min(1),
  reportType: z.enum(['lost', 'found'])
});

export function createMatchesRouter(
  store: DataStore,
  orchestrator: AgentOrchestrator
) {
  const router = Router();

  async function enrichMatch(match: Awaited<ReturnType<DataStore['getMatch']>>) {
    if (!match) return null;
    const [lostItem, foundItem, verification] = await Promise.all([
      store.getLostItem(match.lostItemId),
      store.getFoundItem(match.foundItemId),
      store.getVerificationByMatchId(match.id)
    ]);

    return {
      ...match,
      lostItem: lostItem
        ? {
            id: lostItem.id,
            itemName: lostItem.itemName,
            category: lostItem.category,
            description: lostItem.description,
            imageURL: lostItem.imageURL,
            colour: lostItem.colour,
            brand: lostItem.brand,
            characteristics: lostItem.characteristics,
            lostAt: lostItem.lostAt,
            location: lostItem.location,
            status: lostItem.status
          }
        : null,
      foundItem: foundItem
        ? {
            id: foundItem.id,
            itemName: foundItem.itemName,
            category: foundItem.category,
            description: foundItem.description,
            imageURL: foundItem.imageURL,
            colour: foundItem.colour,
            brand: foundItem.brand,
            characteristics: foundItem.characteristics,
            foundAt: foundItem.foundAt,
            location: foundItem.location,
            safeHandoverLocation: foundItem.safeHandoverLocation,
            status: foundItem.status
          }
        : null,
      verificationId: verification?.id ?? null
    };
  }

  // GET /api/matches
  router.get('/', async (req, res, next) => {
    try {
      const user = req.user!;
      const rawMatches =
        user.role === 'admin' && req.query.all === 'true'
          ? await store.listAllMatches()
          : await store.listMatchesForUser(user.uid);

      const enriched = (await Promise.all(rawMatches.map(enrichMatch))).filter(
        (m): m is NonNullable<typeof m> => m !== null
      );

      const category = typeof req.query.category === 'string' ? req.query.category : '';
      const location = typeof req.query.location === 'string' ? req.query.location.toLowerCase() : '';
      const verificationStatus =
        typeof req.query.verificationStatus === 'string' ? req.query.verificationStatus : '';
      const sort = req.query.sort === 'similarity' ? 'similarity' : 'newest';

      let filtered = enriched;
      if (category) {
        filtered = filtered.filter(
          (m) => m.lostItem?.category === category || m.foundItem?.category === category
        );
      }
      if (location) {
        filtered = filtered.filter(
          (m) =>
            m.lostItem?.location.toLowerCase().includes(location) ||
            m.foundItem?.location.toLowerCase().includes(location)
        );
      }
      if (verificationStatus) {
        filtered = filtered.filter((m) => m.verificationStatus === verificationStatus);
      }

      if (sort === 'similarity') {
        filtered.sort((a, b) => b.similarityScore - a.similarityScore);
      } else {
        filtered.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      }

      return res.json({ success: true, data: filtered });
    } catch (err) {
      return next(err);
    }
  });

  // POST /api/matches/analyze
  router.post(
    '/analyze',
    aiAnalysisLimiter,
    validateBody(AnalyzeSchema),
    async (req, res, next) => {
      try {
        const user = req.user!;
        const { reportId, reportType } = req.body as z.infer<typeof AnalyzeSchema>;

        if (reportType === 'lost') {
          const item = await store.getLostItem(reportId);
          if (!item) throw new ApiError(404, 'Lost item not found.', 'NOT_FOUND');
          if (item.userId !== user.uid && user.role !== 'admin') {
            throw new ApiError(403, 'Unauthorized to trigger matching for this report.', 'FORBIDDEN');
          }
          const result = await orchestrator.processLostReport(item);
          return res.json({ success: true, data: result });
        }

        const item = await store.getFoundItem(reportId);
        if (!item) throw new ApiError(404, 'Found item not found.', 'NOT_FOUND');
        if (item.userId !== user.uid && user.role !== 'admin') {
          throw new ApiError(403, 'Unauthorized to trigger matching for this report.', 'FORBIDDEN');
        }
        const result = await orchestrator.processFoundReport(item);
        return res.json({ success: true, data: result });
      } catch (err) {
        return next(err);
      }
    }
  );

  // GET /api/matches/:id
  router.get('/:id', async (req, res, next) => {
    try {
      const user = req.user!;
      const match = await store.getMatch(req.params.id);
      if (!match) throw new ApiError(404, 'Match not found.', 'NOT_FOUND');
      if (
        match.lostUserId !== user.uid &&
        match.foundUserId !== user.uid &&
        user.role !== 'admin'
      ) {
        throw new ApiError(403, 'You do not have permission to view this match.', 'FORBIDDEN');
      }
      const enriched = await enrichMatch(match);
      return res.json({ success: true, data: enriched });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
