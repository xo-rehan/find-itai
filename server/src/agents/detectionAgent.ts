import { z } from 'zod';
import { GeminiService, ImagePayload } from '../services/geminiService.js';
import { ImageAnalysis, ItemCategory } from '../types/domain.js';

const CATEGORY_VALUES = [
  'electronics',
  'bags_luggage',
  'wallets_cards',
  'keys_accessories',
  'documents_ids',
  'clothing_wearables',
  'books_stationery',
  'sports_gear',
  'jewelry_watches',
  'other'
] as const;

const DetectionResponseSchema = z.object({
  summary: z.string().min(1).max(400),
  detectedCategory: z.enum(CATEGORY_VALUES).optional(),
  detectedBrand: z.string().max(80).optional(),
  detectedColour: z.string().max(60).optional(),
  visibleCharacteristics: z.array(z.string().max(120)).max(12),
  improvedDescription: z.string().min(1).max(900),
  confidence: z.enum(['high', 'medium', 'low'])
});

export interface DetectionInput {
  itemName: string;
  category: ItemCategory;
  description: string;
  colour?: string;
  brand?: string;
  characteristics?: string[];
  image?: ImagePayload;
}

export class DetectionAgent {
  constructor(private readonly gemini: GeminiService) {}

  async analyze(input: DetectionInput): Promise<ImageAnalysis> {
    const now = new Date().toISOString();

    if (input.image && this.gemini.isConfigured()) {
      const prompt = [
        'You are the FINDIT AI Detection Agent analyzing a Lost & Found item photograph.',
        'CRITICAL RULES:',
        '1. Only report characteristics, colours, brands, wear marks, stickers, or accessories that are ACTUALLY visible in the image or explicitly stated in the reporter notes.',
        '2. NEVER invent serial numbers, hidden contents, or brand names that are not clearly observable.',
        '3. Return strictly valid JSON matching:',
        '{ "summary": string, "detectedCategory": "electronics"|"bags_luggage"|"wallets_cards"|"keys_accessories"|"documents_ids"|"clothing_wearables"|"books_stationery"|"sports_gear"|"jewelry_watches"|"other", "detectedBrand": string (optional), "detectedColour": string (optional), "visibleCharacteristics": string[], "improvedDescription": string, "confidence": "high"|"medium"|"low" }',
        '',
        `Reporter item name: ${input.itemName}`,
        `Reporter category: ${input.category}`,
        `Reporter colour: ${input.colour || 'unspecified'}`,
        `Reporter brand: ${input.brand || 'unspecified'}`,
        `Reporter description: ${input.description}`,
        `Reporter characteristics: ${(input.characteristics ?? []).join(', ') || 'none'}`
      ].join('\n');

      const result = await this.gemini.generateStructuredJson({
        prompt,
        images: [input.image],
        schema: DetectionResponseSchema,
        temperature: 0.1
      });

      if (result.ok) {
        return {
          ...result.data,
          usedGemini: true,
          analyzedAt: now
        };
      }

      return this.buildFallback(input, now, `Gemini analysis unavailable: ${result.reason}`);
    }

    const reason = !input.image
      ? 'No photograph was supplied for multimodal vision inspection.'
      : 'Gemini API key is not configured on the backend.';
    return this.buildFallback(input, now, reason);
  }

  private buildFallback(
    input: DetectionInput,
    analyzedAt: string,
    fallbackReason: string
  ): ImageAnalysis {
    const visibleCharacteristics = Array.from(
      new Set(
        [
          ...(input.characteristics ?? []),
          input.colour ? `Colour: ${input.colour}` : '',
          input.brand ? `Brand: ${input.brand}` : ''
        ]
          .map((s) => s.trim())
          .filter(Boolean)
      )
    ).slice(0, 10);

    return {
      summary: `Structured item summary generated from reporter fields for ${input.itemName}.`,
      detectedCategory: input.category,
      detectedBrand: input.brand || undefined,
      detectedColour: input.colour || undefined,
      visibleCharacteristics,
      improvedDescription: input.description.trim(),
      confidence: visibleCharacteristics.length >= 2 ? 'medium' : 'low',
      usedGemini: false,
      fallbackReason,
      analyzedAt
    };
  }
}
