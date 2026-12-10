import { Router } from 'express';
import { z } from 'zod';
import { validateBody } from '../middleware/validate.js';
import { DataStore } from '../services/storeService.js';

// Strict schema: role and isSuspended are intentionally omitted so users cannot self-elevate
const ProfileUpdateSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  institution: z.string().trim().max(120).optional(),
  photoURL: z.string().url().or(z.literal('')).optional(),
  contactPreferences: z
    .object({
      inApp: z.boolean(),
      email: z.boolean(),
      phone: z.string().max(30).optional()
    })
    .optional()
});

export function createUsersRouter(store: DataStore) {
  const router = Router();

  router.get('/profile', async (req, res, next) => {
    try {
      const profile = await store.getUser(req.user!.uid);
      return res.json({
        success: true,
        data: profile ?? {
          uid: req.user!.uid,
          email: req.user!.email,
          name: req.user!.name ?? 'Campus User',
          role: req.user!.role,
          createdAt: new Date().toISOString()
        }
      });
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/profile', validateBody(ProfileUpdateSchema), async (req, res, next) => {
    try {
      const uid = req.user!.uid;
      const body = req.body as z.infer<typeof ProfileUpdateSchema>;
      const existing = await store.getUser(uid);
      const updated = existing
        ? await store.updateUser(uid, body)
        : await store.upsertUser({
            uid,
            name: body.name ?? req.user!.name ?? 'Campus User',
            email: req.user!.email,
            institution: body.institution,
            photoURL: body.photoURL || undefined,
            contactPreferences: body.contactPreferences ?? { inApp: true, email: true },
            role: req.user!.role,
            createdAt: new Date().toISOString()
          });

      return res.json({ success: true, data: updated });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
