import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { DetectionAgent } from './agents/detectionAgent.js';
import { MatchingAgent } from './agents/matchingAgent.js';
import { NotificationAgent } from './agents/notificationAgent.js';
import { AgentOrchestrator } from './agents/orchestrator.js';
import { VerificationAgent } from './agents/verificationAgent.js';
import { env } from './config/env.js';
import { isFirebaseReady } from './config/firebase.js';
import { createAuthMiddleware, TokenVerifier } from './middleware/auth.js';
import { ApiError, errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { apiLimiter } from './middleware/rateLimit.js';
import { createAdminRouter } from './routes/admin.js';
import { createHealthRouter } from './routes/health.js';
import { createItemsRouter } from './routes/items.js';
import { createMatchesRouter } from './routes/matches.js';
import { createNotificationsRouter } from './routes/notifications.js';
import { createStatsRouter } from './routes/stats.js';
import { createUsersRouter } from './routes/users.js';
import { createVerificationsRouter } from './routes/verifications.js';
import { GeminiService } from './services/geminiService.js';
import { StorageService } from './services/storageService.js';
import { DataStore, FirestoreDataStore } from './services/storeService.js';

export interface AppDependencies {
  store?: DataStore;
  geminiService?: GeminiService;
  storageService?: StorageService;
  tokenVerifier?: TokenVerifier;
  isStoreAvailable?: () => boolean;
}

export function createApp(deps: AppDependencies = {}) {
  const app = express();
  app.set('trust proxy', 1);

  const store = deps.store ?? new FirestoreDataStore();
  const isStoreAvailable = deps.isStoreAvailable ?? isFirebaseReady;
  const gemini = deps.geminiService ?? new GeminiService();
  const storage = deps.storageService ?? new StorageService();

  const detectionAgent = new DetectionAgent(gemini);
  const matchingAgent = new MatchingAgent(gemini);
  const verificationAgent = new VerificationAgent(gemini);
  const notificationAgent = new NotificationAgent(store);
  const orchestrator = new AgentOrchestrator(
    store,
    detectionAgent,
    matchingAgent,
    verificationAgent,
    notificationAgent
  );

  const { requireAuth, requireAdmin } = createAuthMiddleware(
    store,
    deps.tokenVerifier
  );

  app.use(
    helmet({
      contentSecurityPolicy: false // Vite SPA + Firebase Auth / Storage assets
    })
  );

  const allowedOrigins = env.clientOrigin
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      credentials: true
    })
  );

  app.use(express.json({ limit: '1mb' }));
  app.use('/api', apiLimiter);

  // Public health & aggregate database count endpoints
  app.use('/api/health', createHealthRouter(gemini, storage));
  app.use('/api/stats', createStatsRouter(store, isStoreAvailable));

  // Guard database-backed API routes when Firebase Admin is unconfigured
  app.use('/api', (req, _res, next) => {
    if (req.path.startsWith('/health') || req.path.startsWith('/stats')) {
      return next();
    }
    if (!isStoreAvailable()) {
      return next(
        new ApiError(
          503,
          'Firebase backend is not configured yet. Configure Firebase credentials on the server to enable database operations.',
          'BACKEND_NOT_CONFIGURED'
        )
      );
    }
    return next();
  });

  // Protected API routes
  app.use('/api/items', requireAuth, createItemsRouter(store, storage, orchestrator));
  app.use('/api/matches', requireAuth, createMatchesRouter(store, orchestrator));
  app.use(
    '/api/verifications',
    requireAuth,
    createVerificationsRouter(store, verificationAgent, notificationAgent)
  );
  app.use('/api/notifications', requireAuth, createNotificationsRouter(store));
  app.use('/api/users', requireAuth, createUsersRouter(store));
  app.use(
    '/api/admin',
    requireAuth,
    requireAdmin,
    createAdminRouter(store, notificationAgent)
  );

  // Serve built React frontend in production / Cloud Run
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const candidateDistPaths = [
    path.resolve(__dirname, '../../client/dist'),
    path.resolve(process.cwd(), 'client/dist')
  ];
  const clientDistPath = candidateDistPaths.find((p) => fs.existsSync(p));
  if (clientDistPath) {
    app.use(express.static(clientDistPath));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) return next();
      return res.sendFile(path.join(clientDistPath, 'index.html'));
    });
  }

  app.use('/api/*', notFoundHandler);
  app.use(errorHandler);

  return app;
}
