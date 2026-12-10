import dotenv from 'dotenv';
import { MatchingWeights } from '../types/domain.js';

dotenv.config({ path: '.env' });
dotenv.config({ path: '../.env' });

function parseWeight(val: string | undefined, fallback: number): number {
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0 || num > 1) return fallback;
  return num;
}

function buildWeights(): MatchingWeights {
  const raw: MatchingWeights = {
    characteristics: parseWeight(process.env.MATCH_WEIGHT_CHARACTERISTICS, 0.30),
    description: parseWeight(process.env.MATCH_WEIGHT_DESCRIPTION, 0.25),
    imageSimilarity: parseWeight(process.env.MATCH_WEIGHT_IMAGE, 0.20),
    location: parseWeight(process.env.MATCH_WEIGHT_LOCATION, 0.15),
    time: parseWeight(process.env.MATCH_WEIGHT_TIME, 0.10)
  };
  const total =
    raw.characteristics +
    raw.description +
    raw.imageSimilarity +
    raw.location +
    raw.time;

  if (total <= 0) {
    return {
      characteristics: 0.30,
      description: 0.25,
      imageSimilarity: 0.20,
      location: 0.15,
      time: 0.10
    };
  }

  return {
    characteristics: raw.characteristics / total,
    description: raw.description / total,
    imageSimilarity: raw.imageSimilarity / total,
    location: raw.location / total,
    time: raw.time / total
  };
}

const DEPRECATED_GEMINI_MODELS = new Set([
  'gemini-2.5-flash',
  'gemini-2.5-pro',
  'gemini-2.0-flash',
  'gemini-1.5-flash',
  'gemini-1.5-pro'
]);

function resolveGeminiModel(): string {
  const requested = (process.env.GEMINI_MODEL ?? '').trim();
  if (!requested || DEPRECATED_GEMINI_MODELS.has(requested)) {
    return 'gemini-3.5-flash-lite';
  }
  return requested;
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT ?? 8080),
  clientOrigin: process.env.CLIENT_ORIGIN ?? 'http://localhost:5173',
  geminiApiKey: process.env.GEMINI_API_KEY ?? '',
  geminiModel: resolveGeminiModel(),
  firebaseProjectId:
    (
      process.env.FIREBASE_PROJECT_ID ??
      process.env.GOOGLE_CLOUD_PROJECT ??
      process.env.GCLOUD_PROJECT ??
      ''
    ).trim() || 'find-it-ai-8d510',
  firebaseDatabaseId: (process.env.FIREBASE_DATABASE_ID ?? '').trim() || 'find-itai',
  firebaseClientEmail: process.env.FIREBASE_CLIENT_EMAIL ?? '',
  firebasePrivateKey: (process.env.FIREBASE_PRIVATE_KEY ?? '').replace(/\\n/g, '\n'),
  firebaseStorageBucket:
    (process.env.FIREBASE_STORAGE_BUCKET ?? '').trim() ||
    'find-it-ai-8d510.firebasestorage.app',
  googleApplicationCredentials: process.env.GOOGLE_APPLICATION_CREDENTIALS ?? '',
  matchingWeights: buildWeights()
};
