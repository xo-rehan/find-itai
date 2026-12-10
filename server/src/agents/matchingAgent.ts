import { z } from 'zod';
import { env } from '../config/env.js';
import { GeminiService } from '../services/geminiService.js';
import {
  FoundItemReport,
  ItemCategory,
  LostItemReport,
  MatchingWeights,
  ScoreBreakdown
} from '../types/domain.js';

export interface MatchEvaluationResult {
  similarityScore: number;
  scoreBreakdown: ScoreBreakdown;
  matchingReasons: string[];
  locationCompatibility: string;
  timeCompatibility: string;
  isCandidateMatch: boolean;
}

const RELATED_CATEGORIES: Record<ItemCategory, ItemCategory[]> = {
  electronics: ['electronics', 'other'],
  bags_luggage: ['bags_luggage', 'other'],
  wallets_cards: ['wallets_cards', 'documents_ids', 'bags_luggage'],
  keys_accessories: ['keys_accessories', 'other'],
  documents_ids: ['documents_ids', 'wallets_cards'],
  clothing_wearables: ['clothing_wearables', 'jewelry_watches'],
  books_stationery: ['books_stationery', 'bags_luggage'],
  sports_gear: ['sports_gear', 'clothing_wearables'],
  jewelry_watches: ['jewelry_watches', 'clothing_wearables'],
  other: ['other', 'electronics', 'bags_luggage', 'keys_accessories']
};

const GeminiMatchSchema = z.object({
  semanticDescriptionSimilarity: z.number().min(0).max(100),
  characteristicAlignment: z.number().min(0).max(100),
  visualFeatureOverlap: z.number().min(0).max(100),
  reasons: z.array(z.string().max(180)).min(1).max(6)
});

function tokenize(text: string): Set<string> {
  const stopWords = new Set([
    'the', 'a', 'an', 'and', 'or', 'of', 'in', 'on', 'at', 'to', 'for', 'with',
    'is', 'was', 'it', 'my', 'near', 'around', 'item', 'lost', 'found'
  ]);
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 1 && !stopWords.has(w))
  );
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : Math.round((intersection / union) * 100);
}

export class MatchingAgent {
  constructor(
    private readonly gemini: GeminiService,
    private readonly weights: MatchingWeights = env.matchingWeights
  ) {}

  getWeights(): MatchingWeights {
    return { ...this.weights };
  }

  /**
   * Filters candidate items to avoid brute-force O(N*M) comparison across unrelated categories.
   */
  filterCandidates<T extends { category: ItemCategory; status: string; userId: string }>(
    sourceCategory: ItemCategory,
    sourceUserId: string,
    candidates: T[]
  ): T[] {
    const allowedCategories = new Set(RELATED_CATEGORIES[sourceCategory] ?? [sourceCategory]);
    return candidates
      .filter(
        (c) =>
          (c.status === 'open' || c.status === 'matched') &&
          c.userId !== sourceUserId &&
          allowedCategories.has(c.category)
      )
      .slice(0, 25);
  }

  async evaluatePair(
    lost: LostItemReport,
    found: FoundItemReport
  ): Promise<MatchEvaluationResult> {
    const reasons: string[] = [];

    // 1. Deterministic attribute & text scoring
    const lostChars = new Set(
      [
        ...lost.characteristics,
        ...(lost.imageAnalysis?.visibleCharacteristics ?? []),
        lost.colour ?? '',
        lost.brand ?? ''
      ]
        .join(' ')
        .toLowerCase()
        .split(/[\s,]+/)
        .filter((s) => s.length > 1)
    );
    const foundChars = new Set(
      [
        ...found.characteristics,
        ...(found.imageAnalysis?.visibleCharacteristics ?? []),
        found.colour ?? '',
        found.brand ?? ''
      ]
        .join(' ')
        .toLowerCase()
        .split(/[\s,]+/)
        .filter((s) => s.length > 1)
    );

    let charScore = jaccardSimilarity(lostChars, foundChars);
    if (lost.category === found.category) {
      charScore = Math.min(100, charScore + 25);
      reasons.push(`Matching item category: ${lost.category.replace('_', ' ')}`);
    }
    if (
      lost.brand &&
      found.brand &&
      lost.brand.trim().toLowerCase() === found.brand.trim().toLowerCase()
    ) {
      charScore = Math.min(100, charScore + 25);
      reasons.push(`Matching brand: ${lost.brand}`);
    }
    if (
      lost.colour &&
      found.colour &&
      lost.colour.trim().toLowerCase() === found.colour.trim().toLowerCase()
    ) {
      charScore = Math.min(100, charScore + 20);
      reasons.push(`Matching colour: ${lost.colour}`);
    }

    const lostDescTokens = tokenize(`${lost.itemName} ${lost.description}`);
    const foundDescTokens = tokenize(`${found.itemName} ${found.description}`);
    let descScore = jaccardSimilarity(lostDescTokens, foundDescTokens);

    // 2. Location compatibility (15%)
    const { score: locScore, summary: locationCompatibility } = this.scoreLocation(
      lost.location,
      found.location
    );
    if (locScore >= 60) {
      reasons.push(locationCompatibility);
    }

    // 3. Time compatibility (10%)
    const { score: timeScore, summary: timeCompatibility } = this.scoreTime(
      lost.lostAt,
      found.foundAt
    );
    if (timeScore >= 60) {
      reasons.push(timeCompatibility);
    }

    // 4. Visual/image-analysis overlap (20%) — explicit about Gemini vs attribute fallback
    const lostVisualTokens = tokenize(
      [
        lost.imageAnalysis?.summary ?? '',
        ...(lost.imageAnalysis?.visibleCharacteristics ?? []),
        lost.imageAnalysis?.detectedBrand ?? '',
        lost.imageAnalysis?.detectedColour ?? ''
      ].join(' ')
    );
    const foundVisualTokens = tokenize(
      [
        found.imageAnalysis?.summary ?? '',
        ...(found.imageAnalysis?.visibleCharacteristics ?? []),
        found.imageAnalysis?.detectedBrand ?? '',
        found.imageAnalysis?.detectedColour ?? ''
      ].join(' ')
    );

    let imageScore =
      lostVisualTokens.size > 0 && foundVisualTokens.size > 0
        ? jaccardSimilarity(lostVisualTokens, foundVisualTokens)
        : Math.round(charScore * 0.6);

    let usedGeminiVisualComparison = false;
    let imageMethodNote =
      'Estimated from extracted visual attributes & colour/brand overlap (no direct image embeddings; AI estimate only).';

    // Use Gemini semantic + visual-attribute comparison when configured and candidate has basic relevance
    const preScore =
      charScore * this.weights.characteristics +
      descScore * this.weights.description +
      imageScore * this.weights.imageSimilarity +
      locScore * this.weights.location +
      timeScore * this.weights.time;

    if (this.gemini.isConfigured() && (preScore >= 20 || lost.category === found.category)) {
      const geminiResult = await this.gemini.generateStructuredJson({
        prompt: [
          'You are the FINDIT AI Matching Agent comparing a Lost item report and a Found item report.',
          'Evaluate alignment conservatively. Do NOT fabricate similarities.',
          'Return valid JSON: { "semanticDescriptionSimilarity": 0-100, "characteristicAlignment": 0-100, "visualFeatureOverlap": 0-100, "reasons": string[] }',
          '',
          `LOST ITEM: name="${lost.itemName}", category="${lost.category}", brand="${lost.brand ?? 'N/A'}", colour="${lost.colour ?? 'N/A'}", description="${lost.description}", characteristics="${lost.characteristics.join(', ')}", imageSummary="${lost.imageAnalysis?.summary ?? 'No photo analysis'}"`,
          `FOUND ITEM: name="${found.itemName}", category="${found.category}", brand="${found.brand ?? 'N/A'}", colour="${found.colour ?? 'N/A'}", description="${found.description}", characteristics="${found.characteristics.join(', ')}", imageSummary="${found.imageAnalysis?.summary ?? 'No photo analysis'}"`
        ].join('\n'),
        schema: GeminiMatchSchema,
        temperature: 0.1
      });

      if (geminiResult.ok) {
        charScore = Math.round((charScore + geminiResult.data.characteristicAlignment) / 2);
        descScore = Math.round((descScore + geminiResult.data.semanticDescriptionSimilarity) / 2);
        if (lost.imageAnalysis?.usedGemini && found.imageAnalysis?.usedGemini) {
          imageScore = geminiResult.data.visualFeatureOverlap;
          usedGeminiVisualComparison = true;
          imageMethodNote =
            'Estimated via Gemini multimodal feature comparison between analyzed item descriptions & visible cues (not pixel-perfect proof).';
        } else {
          imageScore = Math.round((imageScore + geminiResult.data.visualFeatureOverlap) / 2);
          imageMethodNote =
            'Estimated from Gemini structured attribute comparison (one or both reports lack Gemini photo analysis).';
        }
        for (const r of geminiResult.data.reasons) {
          if (!reasons.includes(r)) reasons.push(r);
        }
      }
    }

    const weightedScore = Math.round(
      charScore * this.weights.characteristics +
        descScore * this.weights.description +
        imageScore * this.weights.imageSimilarity +
        locScore * this.weights.location +
        timeScore * this.weights.time
    );

    if (reasons.length === 0) {
      reasons.push('Same or related item category with partial metadata overlap.');
    }

    return {
      similarityScore: Math.max(0, Math.min(100, weightedScore)),
      scoreBreakdown: {
        characteristics: charScore,
        description: descScore,
        imageSimilarity: imageScore,
        location: locScore,
        time: timeScore,
        usedGeminiVisualComparison,
        imageMethodNote
      },
      matchingReasons: reasons.slice(0, 6),
      locationCompatibility,
      timeCompatibility,
      isCandidateMatch: weightedScore >= 35
    };
  }

  private scoreLocation(lostLoc: string, foundLoc: string): { score: number; summary: string } {
    const a = lostLoc.trim().toLowerCase();
    const b = foundLoc.trim().toLowerCase();
    if (!a || !b) return { score: 30, summary: 'Location details partially missing.' };
    if (a === b) return { score: 100, summary: `Exact location match: ${foundLoc}` };
    if (a.includes(b) || b.includes(a)) {
      return { score: 85, summary: `Close campus/venue proximity (${lostLoc} / ${foundLoc})` };
    }
    const overlap = jaccardSimilarity(tokenize(a), tokenize(b));
    if (overlap >= 40) {
      return { score: Math.max(65, overlap), summary: `Overlapping area keywords (${lostLoc} vs ${foundLoc})` };
    }
    return { score: Math.max(15, overlap), summary: `Different reported locations (${lostLoc} vs ${foundLoc})` };
  }

  private scoreTime(lostAt: string, foundAt: string): { score: number; summary: string } {
    const lostMs = Date.parse(lostAt);
    const foundMs = Date.parse(foundAt);
    if (Number.isNaN(lostMs) || Number.isNaN(foundMs)) {
      return { score: 40, summary: 'Timestamp comparison unavailable.' };
    }
    const diffHours = (foundMs - lostMs) / (1000 * 60 * 60);
    // Found before lost (by more than 6 hours tolerance for approximate reporting) is unlikely
    if (diffHours < -6) {
      return {
        score: 10,
        summary: 'Found timestamp precedes reported lost time by more than 6 hours.'
      };
    }
    const absHours = Math.abs(diffHours);
    if (absHours <= 6) {
      return { score: 95, summary: 'Found within 6 hours of reported loss.' };
    }
    if (absHours <= 48) {
      return { score: 80, summary: 'Found within 48 hours of reported loss.' };
    }
    if (absHours <= 168) {
      return { score: 60, summary: 'Found within 7 days of reported loss.' };
    }
    return { score: 30, summary: 'More than 7 days between lost and found timestamps.' };
  }
}
