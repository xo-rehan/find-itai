import { Router } from 'express';
import { initializeFirebaseAdmin } from '../config/firebase.js';
import { env } from '../config/env.js';
import { GeminiService } from '../services/geminiService.js';
import { StorageService } from '../services/storageService.js';

export function createHealthRouter(
  gemini: GeminiService,
  storage: StorageService = new StorageService()
) {
  const router = Router();

  router.get('/', async (_req, res) => {
    const firebaseStatus = initializeFirebaseAdmin();
    const checkGemini = _req.query.checkGemini === 'true';
    const checkStorage = _req.query.checkStorage === 'true';

    const [geminiStatus, storageStatus] = await Promise.all([
      checkGemini
        ? gemini.verifyAvailability()
        : Promise.resolve({
            configured: gemini.isConfigured(),
            available: gemini.isConfigured(),
            model: gemini.model,
            message: gemini.isConfigured()
              ? 'Gemini API key configured.'
              : 'GEMINI_API_KEY not set; deterministic fallback active.'
          }),
      checkStorage
        ? storage.checkAvailability()
        : Promise.resolve({
            configured: Boolean(env.firebaseStorageBucket),
            ready: firebaseStatus.ready && Boolean(env.firebaseStorageBucket),
            bucket: env.firebaseStorageBucket,
            message: firebaseStatus.ready
              ? 'Pass ?checkStorage=true to verify live bucket provisioning.'
              : 'Firebase Admin not initialized; Storage availability unverified.'
          })
    ]);

    res.json({
      success: true,
      data: {
        status: 'ok',
        service: 'findit-ai-api',
        timestamp: new Date().toISOString(),
        firebase: {
          ...firebaseStatus,
          projectId: env.firebaseProjectId,
          databaseId: env.firebaseDatabaseId,
          storageBucket: env.firebaseStorageBucket
        },
        storage: storageStatus,
        gemini: geminiStatus,
        matchingWeights: env.matchingWeights
      }
    });
  });

  return router;
}
