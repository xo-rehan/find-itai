import { Router } from 'express';
import { initializeFirebaseAdmin } from '../config/firebase.js';
import { env } from '../config/env.js';
import { GeminiService } from '../services/geminiService.js';

export function createHealthRouter(gemini: GeminiService) {
  const router = Router();

  router.get('/', async (_req, res) => {
    const firebaseStatus = initializeFirebaseAdmin();
    const checkGemini = _req.query.checkGemini === 'true';
    const geminiStatus = checkGemini
      ? await gemini.verifyAvailability()
      : {
          configured: gemini.isConfigured(),
          available: gemini.isConfigured(),
          model: gemini.model,
          message: gemini.isConfigured()
            ? 'Gemini API key configured.'
            : 'GEMINI_API_KEY not set; deterministic fallback active.'
        };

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
        gemini: geminiStatus,
        matchingWeights: env.matchingWeights
      }
    });
  });

  return router;
}
