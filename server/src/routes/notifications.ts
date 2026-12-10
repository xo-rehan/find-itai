import { Router } from 'express';
import { ApiError } from '../middleware/errorHandler.js';
import { DataStore } from '../services/storeService.js';

export function createNotificationsRouter(store: DataStore) {
  const router = Router();

  router.get('/', async (req, res, next) => {
    try {
      const user = req.user!;
      const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 50)));
      const notifications = await store.listNotificationsForUser(user.uid, limit);
      return res.json({ success: true, data: notifications });
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/read-all', async (req, res, next) => {
    try {
      const count = await store.markAllNotificationsRead(req.user!.uid);
      return res.json({ success: true, data: { updated: count } });
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/:id/read', async (req, res, next) => {
    try {
      const updated = await store.markNotificationRead(req.params.id, req.user!.uid);
      if (!updated) {
        throw new ApiError(404, 'Notification not found.', 'NOT_FOUND');
      }
      return res.json({ success: true, data: updated });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
