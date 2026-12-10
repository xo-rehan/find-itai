import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { env } from '../config/env.js';

export interface ImagePayload {
  base64: string;
  mimeType: string;
}

const REQUEST_TIMEOUT_MS = 18_000;
const MAX_RETRIES = 2;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extractJsonBlock(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) return fenced[1].trim();
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

export class GeminiService {
  private client: GoogleGenAI | null;
  readonly model: string;

  constructor(apiKey = env.geminiApiKey, model = env.geminiModel) {
    this.model = model;
    this.client = apiKey ? new GoogleGenAI({ apiKey }) : null;
  }

  isConfigured(): boolean {
    return this.client !== null;
  }

  async verifyAvailability(): Promise<{
    configured: boolean;
    available: boolean;
    model: string;
    message: string;
  }> {
    if (!this.client) {
      return {
        configured: false,
        available: false,
        model: this.model,
        message: 'GEMINI_API_KEY is not configured; deterministic fallback active.'
      };
    }

    try {
      const res = await this.withTimeout(
        this.client.models.generateContent({
          model: this.model,
          contents: 'Reply with OK.',
          config: { maxOutputTokens: 8, temperature: 0 }
        }),
        8_000
      );
      const ok = Boolean(res.text);
      return {
        configured: true,
        available: ok,
        model: this.model,
        message: ok ? `Model ${this.model} responded successfully.` : 'Empty response.'
      };
    } catch (err) {
      return {
        configured: true,
        available: false,
        model: this.model,
        message: err instanceof Error ? err.message : 'Gemini availability check failed.'
      };
    }
  }

  async generateStructuredJson<T>(params: {
    prompt: string;
    images?: ImagePayload[];
    schema: z.ZodSchema<T>;
    temperature?: number;
  }): Promise<{ ok: true; data: T } | { ok: false; reason: string }> {
    if (!this.client) {
      return { ok: false, reason: 'GEMINI_API_KEY is not set on the server.' };
    }

    const parts: Array<string | { inlineData: { data: string; mimeType: string } }> = [
      params.prompt
    ];
    if (params.images) {
      for (const img of params.images) {
        if (img.base64 && img.mimeType) {
          parts.push({
            inlineData: {
              data: img.base64,
              mimeType: img.mimeType
            }
          });
        }
      }
    }

    let lastError = 'Unknown Gemini failure';
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
      try {
        const response = await this.withTimeout(
          this.client.models.generateContent({
            model: this.model,
            contents: parts,
            config: {
              responseMimeType: 'application/json',
              temperature: params.temperature ?? 0.2
            }
          }),
          REQUEST_TIMEOUT_MS
        );

        const text = response.text;
        if (!text) {
          lastError = 'Gemini returned an empty response.';
          continue;
        }

        const jsonStr = extractJsonBlock(text);
        const parsedJson = JSON.parse(jsonStr);
        const validated = params.schema.safeParse(parsedJson);
        if (!validated.success) {
          lastError = 'Gemini response did not match required JSON schema.';
          continue;
        }

        return { ok: true, data: validated.data };
      } catch (err) {
        lastError = err instanceof Error ? err.message : 'Gemini request error';
        const isTransient =
          lastError.includes('429') ||
          lastError.includes('503') ||
          lastError.includes('timeout') ||
          lastError.includes('ETIMEDOUT') ||
          lastError.includes('RESOURCE_EXHAUSTED');
        if (attempt < MAX_RETRIES && isTransient) {
          await sleep(400 * (attempt + 1));
          continue;
        }
        break;
      }
    }

    return { ok: false, reason: lastError };
  }

  private withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error(`Gemini request timeout after ${timeoutMs}ms`)),
        timeoutMs
      );
      promise
        .then((val) => {
          clearTimeout(timer);
          resolve(val);
        })
        .catch((err) => {
          clearTimeout(timer);
          reject(err);
        });
    });
  }
}
