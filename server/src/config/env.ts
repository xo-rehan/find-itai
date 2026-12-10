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

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT ?? 8080),
  clientOrigin: process.env.CLIENT_ORIGIN ?? 'http://localhost:5173',
  geminiApiKey: process.env.GEMINI_API_KEY ?? '',
  geminiModel: process.env.GEMINI_MODEL ?? 'gemini-2.5-flash',
  firebaseProjectId: process.env.FIREBASE_PROJECT_ID ?? '',
  firebaseClientEmail: process.env.FIREBASE_CLIENT_EMAIL ?? '',
  firebasePrivateKey: (process.env.FIREBASE_PRIVATE_KEY ?? '').replace(/\\n/g, '\n'),
  firebaseStorageBucket: process.env.FIREBASE_STORAGE_BUCKET ?? '',
  googleApplicationCredentials: process.env.GOOGLE_APPLICATION_CREDENTIALS ?? '',
  matchingWeights: buildWeights()
};
