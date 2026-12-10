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

function sanitizeErrorMessage(raw: string, apiKey: string): string {
  let msg = raw;
  if (apiKey) msg = msg.split(apiKey).join('[REDACTED]');
  return msg.replace(/AQ\.[A-Za-z0-9._-]+/g, '[REDACTED]');
}

export class GeminiService {
  private client: GoogleGenAI | null;
  private readonly apiKey: string;
  readonly model: string;

  constructor(apiKey = env.geminiApiKey, model = env.geminiModel) {
    this.apiKey = apiKey;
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
      const interaction = await this.withTimeout(
        this.client.interactions.create({
          model: this.model,
          input: 'Reply with OK.',
          store: false,
          generation_config: { max_output_tokens: 16 }
        }),
        10_000
      );
      const ok = Boolean(interaction.output_text);
      return {
        configured: true,
        available: ok,
        model: this.model,
        message: ok
          ? `Model ${this.model} responded successfully via Interactions API.`
          : 'Empty response from Gemini Interactions API.'
      };
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Gemini availability check failed.';
      return {
        configured: true,
        available: false,
        model: this.model,
        message: sanitizeErrorMessage(raw, this.apiKey)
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

    const inputParts: Array<
      | { type: 'text'; text: string }
      | { type: 'image'; data: string; mime_type: string }
    > = [{ type: 'text', text: params.prompt }];

    if (params.images) {
      for (const img of params.images) {
        if (img.base64 && img.mimeType) {
          inputParts.push({
            type: 'image',
            data: img.base64,
            mime_type: img.mimeType
          });
        }
      }
    }

    let lastError = 'Unknown Gemini failure';
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
      try {
        const interaction = await this.withTimeout(
          this.client.interactions.create({
            model: this.model,
            input: inputParts,
            store: false,
            response_format: {
              type: 'text',
              mime_type: 'application/json'
            },
            generation_config: {
              temperature: params.temperature ?? 0.2
            }
          }),
          REQUEST_TIMEOUT_MS
        );

        const text = interaction.output_text;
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
        const raw = err instanceof Error ? err.message : 'Gemini request error';
        lastError = sanitizeErrorMessage(raw, this.apiKey);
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
