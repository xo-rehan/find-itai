import { Router } from 'express';
import { DataStore } from '../services/storeService.js';

export function createStatsRouter(store: DataStore, isStoreAvailable: () => boolean) {
  const router = Router();

  router.get('/', async (_req, res, next) => {
    try {
      if (!isStoreAvailable()) {
        return res.json({
          success: true,
          data: {
            databaseConnected: false,
            totalLostReports: 0,
            totalFoundReports: 0,
            totalMatches: 0,
            totalRecovered: 0
          }
        });
      }

      const stats = await store.getPlatformStats();
      return res.json({
        success: true,
        data: {
          databaseConnected: true,
          ...stats
        }
      });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
