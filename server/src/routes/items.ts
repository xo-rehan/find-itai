import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { AgentOrchestrator } from '../agents/orchestrator.js';
import { ApiError } from '../middleware/errorHandler.js';
import { aiAnalysisLimiter } from '../middleware/rateLimit.js';
import { validateBody } from '../middleware/validate.js';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_IMAGE_BYTES,
  StorageService
} from '../services/storageService.js';
import { DataStore } from '../services/storeService.js';
import { ItemCategory, ItemStatus } from '../types/domain.js';

const CATEGORY_VALUES = [
  'electronics',
  'bags_luggage',
  'wallets_cards',
  'keys_accessories',
  'documents_ids',
  'clothing_wearables',
  'books_stationery',
  'sports_gear',
  'jewelry_watches',
  'other'
] as const;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_BYTES },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_IMAGE_MIME_TYPES.has(file.mimetype)) {
      cb(new ApiError(400, 'Only JPEG, PNG, and WebP images are permitted.', 'INVALID_FILE_TYPE'));
      return;
    }
    cb(null, true);
  }
});

function parseCharacteristics(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((s) => String(s).trim()).filter(Boolean).slice(0, 15);
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed.map((s) => String(s).trim()).filter(Boolean).slice(0, 15);
        }
      } catch {
        // fall through to comma split
      }
    }
    return trimmed
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 15);
  }
  return [];
}

function parseContactPreferences(raw: unknown) {
  if (!raw) return { inApp: true, email: true };
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw);
    } catch {
      return { inApp: true, email: true };
    }
  }
  return raw;
}

const LostItemSchema = z.object({
  itemName: z.string().trim().min(2).max(120),
  category: z.enum(CATEGORY_VALUES),
  description: z.string().trim().min(10).max(1500),
  lostAt: z.string().trim().min(4).max(60),
  location: z.string().trim().min(2).max(180),
  brand: z.string().trim().max(80).optional().default(''),
  colour: z.string().trim().max(60).optional().default(''),
  characteristics: z.preprocess(parseCharacteristics, z.array(z.string().max(100)).max(15)),
  additionalNotes: z.string().trim().max(800).optional().default(''),
  contactPreferences: z.preprocess(
    parseContactPreferences,
    z
      .object({
        inApp: z.boolean().default(true),
        email: z.boolean().default(true),
        phone: z.string().max(30).optional()
      })
      .optional()
  ),
  imageURL: z.string().url().optional()
});

const FoundItemSchema = z.object({
  itemName: z.string().trim().min(2).max(120),
  category: z.enum(CATEGORY_VALUES),
  description: z.string().trim().min(10).max(1500),
  foundAt: z.string().trim().min(4).max(60),
  location: z.string().trim().min(2).max(180),
  safeHandoverLocation: z.string().trim().max(180).optional().default('Campus Security / Help Desk'),
  brand: z.string().trim().max(80).optional().default(''),
  colour: z.string().trim().max(60).optional().default(''),
  characteristics: z.preprocess(parseCharacteristics, z.array(z.string().max(100)).max(15)),
  additionalNotes: z.string().trim().max(800).optional().default(''),
  imageURL: z.string().url().optional()
});

const UpdateItemSchema = z.object({
  itemName: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().min(10).max(1500).optional(),
  location: z.string().trim().min(2).max(180).optional(),
  safeHandoverLocation: z.string().trim().max(180).optional(),
  brand: z.string().trim().max(80).optional(),
  colour: z.string().trim().max(60).optional(),
  characteristics: z.preprocess(parseCharacteristics, z.array(z.string().max(100)).max(15)).optional(),
  additionalNotes: z.string().trim().max(800).optional(),
  status: z.enum(['open', 'matched', 'verifying', 'recovered', 'withdrawn']).optional()
});

export function createItemsRouter(
  store: DataStore,
  storage: StorageService,
  orchestrator: AgentOrchestrator
) {
  const router = Router();

  // POST /api/items/lost
  router.post(
    '/lost',
    aiAnalysisLimiter,
    upload.single('image'),
    validateBody(LostItemSchema),
    async (req, res, next) => {
      try {
        const user = req.user!;
        const body = req.body as z.infer<typeof LostItemSchema>;
        let imageURL = body.imageURL;
        let storagePath: string | undefined;
        let storageWarning: string | undefined;
        let imagePayload: { base64: string; mimeType: string } | undefined;

        if (req.file) {
          imagePayload = {
            base64: req.file.buffer.toString('base64'),
            mimeType: req.file.mimetype
          };
          const outcome = await storage.uploadItemImage({
            userId: user.uid,
            folder: 'lost',
            buffer: req.file.buffer,
            mimetype: req.file.mimetype
          });
          if (outcome.uploaded) {
            imageURL = outcome.uploaded.imageURL;
            storagePath = outcome.uploaded.storagePath;
          }
          if (outcome.warning) {
            storageWarning = outcome.warning;
          }
        }

        const now = new Date().toISOString();
        const created = await store.createLostItem({
          userId: user.uid,
          reporterName: user.name || 'Campus Member',
          itemName: body.itemName,
          category: body.category as ItemCategory,
          description: body.description,
          imageURL,
          storagePath,
          colour: body.colour || undefined,
          brand: body.brand || undefined,
          characteristics: body.characteristics,
          lostAt: body.lostAt,
          location: body.location,
          additionalNotes: body.additionalNotes || undefined,
          contactPreferences: body.contactPreferences ?? { inApp: true, email: true },
          status: 'open',
          createdAt: now,
          updatedAt: now
        });

        const pipeline = await orchestrator.processLostReport(created, imagePayload);

        return res.status(201).json({
          success: true,
          data: {
            item: pipeline.report,
            matches: pipeline.matches,
            pipelineTrace: pipeline.trace,
            ...(storageWarning ? { storageWarning } : {})
          }
        });
      } catch (err) {
        return next(err);
      }
    }
  );

  // POST /api/items/found
  router.post(
    '/found',
    aiAnalysisLimiter,
    upload.single('image'),
    validateBody(FoundItemSchema),
    async (req, res, next) => {
      try {
        const user = req.user!;
        const body = req.body as z.infer<typeof FoundItemSchema>;
        let imageURL = body.imageURL;
        let storagePath: string | undefined;
        let storageWarning: string | undefined;
        let imagePayload: { base64: string; mimeType: string } | undefined;

        if (req.file) {
          imagePayload = {
            base64: req.file.buffer.toString('base64'),
            mimeType: req.file.mimetype
          };
          const outcome = await storage.uploadItemImage({
            userId: user.uid,
            folder: 'found',
            buffer: req.file.buffer,
            mimetype: req.file.mimetype
          });
          if (outcome.uploaded) {
            imageURL = outcome.uploaded.imageURL;
            storagePath = outcome.uploaded.storagePath;
          }
          if (outcome.warning) {
            storageWarning = outcome.warning;
          }
        }

        const now = new Date().toISOString();
        const created = await store.createFoundItem({
          userId: user.uid,
          reporterName: user.name || 'Campus Finder',
          itemName: body.itemName,
          category: body.category as ItemCategory,
          description: body.description,
          imageURL,
          storagePath,
          colour: body.colour || undefined,
          brand: body.brand || undefined,
          characteristics: body.characteristics,
          foundAt: body.foundAt,
          location: body.location,
          safeHandoverLocation: body.safeHandoverLocation,
          additionalNotes: body.additionalNotes || undefined,
          status: 'open',
          createdAt: now,
          updatedAt: now
        });

        const pipeline = await orchestrator.processFoundReport(created, imagePayload);

        return res.status(201).json({
          success: true,
          data: {
            item: pipeline.report,
            matches: pipeline.matches,
            pipelineTrace: pipeline.trace,
            ...(storageWarning ? { storageWarning } : {})
          }
        });
      } catch (err) {
        return next(err);
      }
    }
  );

  // GET /api/items/lost (owners see their own reports; admins may pass ?mine=false for all)
  router.get('/lost', async (req, res, next) => {
    try {
      const user = req.user!;
      const wantsAll = req.query.mine === 'false';
      if (wantsAll && user.role !== 'admin') {
        throw new ApiError(
          403,
          'Only administrators can list reports belonging to other users.',
          'FORBIDDEN'
        );
      }

      const category = typeof req.query.category === 'string' ? req.query.category : undefined;
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 50)));

      const items = await store.listLostItems({
        userId: user.role === 'admin' && wantsAll ? undefined : user.uid,
        category,
        status,
        limit
      });

      return res.json({ success: true, data: items });
    } catch (err) {
      return next(err);
    }
  });

  // GET /api/items/lost/:id
  router.get('/lost/:id', async (req, res, next) => {
    try {
      const user = req.user!;
      const item = await store.getLostItem(String(req.params.id));
      if (!item) throw new ApiError(404, 'Lost item report not found.', 'NOT_FOUND');
      if (item.userId !== user.uid && user.role !== 'admin') {
        throw new ApiError(
          403,
          'You do not have permission to view another user\'s private report.',
          'FORBIDDEN'
        );
      }
      return res.json({ success: true, data: item });
    } catch (err) {
      return next(err);
    }
  });

  // GET /api/items/found (owners see their own reports; admins may pass ?mine=false for all)
  router.get('/found', async (req, res, next) => {
    try {
      const user = req.user!;
      const wantsAll = req.query.mine === 'false';
      if (wantsAll && user.role !== 'admin') {
        throw new ApiError(
          403,
          'Only administrators can list reports belonging to other users.',
          'FORBIDDEN'
        );
      }

      const category = typeof req.query.category === 'string' ? req.query.category : undefined;
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 50)));

      const items = await store.listFoundItems({
        userId: user.role === 'admin' && wantsAll ? undefined : user.uid,
        category,
        status,
        limit
      });

      return res.json({ success: true, data: items });
    } catch (err) {
      return next(err);
    }
  });

  // GET /api/items/found/:id
  router.get('/found/:id', async (req, res, next) => {
    try {
      const user = req.user!;
      const item = await store.getFoundItem(String(req.params.id));
      if (!item) throw new ApiError(404, 'Found item report not found.', 'NOT_FOUND');
      if (item.userId !== user.uid && user.role !== 'admin') {
        throw new ApiError(
          403,
          'You do not have permission to view another user\'s private report.',
          'FORBIDDEN'
        );
      }
      return res.json({ success: true, data: item });
    } catch (err) {
      return next(err);
    }
  });

  // PATCH /api/items/lost/:id
  router.patch('/lost/:id', validateBody(UpdateItemSchema), async (req, res, next) => {
    try {
      const user = req.user!;
      const existing = await store.getLostItem(String(req.params.id));
      if (!existing) throw new ApiError(404, 'Lost item report not found.', 'NOT_FOUND');
      if (existing.userId !== user.uid && user.role !== 'admin') {
        throw new ApiError(403, 'You can only edit your own reports.', 'FORBIDDEN');
      }

      const patch = req.body as Partial<{
        itemName: string;
        description: string;
        location: string;
        brand: string;
        colour: string;
        characteristics: string[];
        additionalNotes: string;
        status: ItemStatus;
      }>;
      const updated = await store.updateLostItem(existing.id, patch);
      return res.json({ success: true, data: updated });
    } catch (err) {
      return next(err);
    }
  });

  // PATCH /api/items/found/:id
  router.patch('/found/:id', validateBody(UpdateItemSchema), async (req, res, next) => {
    try {
      const user = req.user!;
      const existing = await store.getFoundItem(String(req.params.id));
      if (!existing) throw new ApiError(404, 'Found item report not found.', 'NOT_FOUND');
      if (existing.userId !== user.uid && user.role !== 'admin') {
        throw new ApiError(403, 'You can only edit your own reports.', 'FORBIDDEN');
      }

      const updated = await store.updateFoundItem(existing.id, req.body);
      return res.json({ success: true, data: updated });
    } catch (err) {
      return next(err);
    }
  });

  // DELETE /api/items/lost/:id
  router.delete('/lost/:id', async (req, res, next) => {
    try {
      const user = req.user!;
      const existing = await store.getLostItem(String(req.params.id));
      if (!existing) throw new ApiError(404, 'Lost item report not found.', 'NOT_FOUND');
      if (existing.userId !== user.uid && user.role !== 'admin') {
        throw new ApiError(403, 'You can only delete your own reports.', 'FORBIDDEN');
      }
      await storage.deleteImage(existing.storagePath);
      await store.deleteLostItem(existing.id);
      return res.json({ success: true, data: { deleted: true, id: existing.id } });
    } catch (err) {
      return next(err);
    }
  });

  // DELETE /api/items/found/:id
  router.delete('/found/:id', async (req, res, next) => {
    try {
      const user = req.user!;
      const existing = await store.getFoundItem(String(req.params.id));
      if (!existing) throw new ApiError(404, 'Found item report not found.', 'NOT_FOUND');
      if (existing.userId !== user.uid && user.role !== 'admin') {
        throw new ApiError(403, 'You can only delete your own reports.', 'FORBIDDEN');
      }
      await storage.deleteImage(existing.storagePath);
      await store.deleteFoundItem(existing.id);
      return res.json({ success: true, data: { deleted: true, id: existing.id } });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
