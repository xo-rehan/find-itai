import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { GeminiService } from '../services/geminiService.js';
import {
  FoundItemReport,
  LostItemReport,
  VerificationAnswer,
  VerificationAssessment,
  VerificationQuestion
} from '../types/domain.js';

const GeneratedQuestionsSchema = z.object({
  questions: z
    .array(
      z.object({
        prompt: z.string().min(8).max(240),
        hint: z.string().max(120).optional(),
        focusAttribute: z.string().min(2).max(60)
      })
    )
    .min(2)
    .max(5)
});

const AssessmentSchema = z.object({
  score: z.number().min(0).max(100),
  confidence: z.enum(['high', 'medium', 'low']),
  summary: z.string().min(10).max(500),
  inconsistencies: z.array(z.string().max(200)).max(6),
  recommendation: z.enum(['likely_owner', 'needs_human_review', 'mismatch_suspected'])
});

export class VerificationAgent {
  constructor(private readonly gemini: GeminiService) {}

  async generateQuestions(
    lost: LostItemReport,
    found: FoundItemReport
  ): Promise<VerificationQuestion[]> {
    if (this.gemini.isConfigured()) {
      const result = await this.gemini.generateStructuredJson({
        prompt: [
          'You are the FINDIT AI Verification Agent.',
          'Generate 3 specific ownership verification questions to ask the person claiming the lost item.',
          'CRITICAL PRIVACY RULE: Do NOT leak the finder\'s hidden notes or safe handover details inside the questions. Ask open-ended questions whose answers only the true owner would know (e.g., lockscreen/engraving/contents/case wear/specific sticker/purchase marks).',
          'Return valid JSON: { "questions": [{ "prompt": string, "hint": string, "focusAttribute": string }] }',
          '',
          `Item: ${found.itemName} (${found.category})`,
          `Finder description: ${found.description}`,
          `Finder characteristics: ${found.characteristics.join(', ')}`,
          `Finder additional notes: ${found.additionalNotes ?? 'None'}`,
          `Lost report context: ${lost.description}`
        ].join('\n'),
        schema: GeneratedQuestionsSchema,
        temperature: 0.2
      });

      if (result.ok) {
        return result.data.questions.map((q) => ({
          id: randomUUID(),
          prompt: q.prompt,
          hint: q.hint,
          focusAttribute: q.focusAttribute
        }));
      }
    }

    // Deterministic, item-specific fallback questions
    return [
      {
        id: randomUUID(),
        prompt: `Describe any unique marks, scratches, stickers, engravings, or custom accessories on your ${lost.itemName} that would not be obvious at a glance.`,
        hint: 'Be as specific as possible (placement, wording, or wear).',
        focusAttribute: 'distinctive_marks'
      },
      {
        id: randomUUID(),
        prompt: `What exact details (contents, case/cover, model identifier, or key attachments) were with this ${lost.category.replace('_', ' ')} when it was lost?`,
        hint: 'Mention items inside pockets, wallpaper, or attached accessories.',
        focusAttribute: 'associated_contents'
      },
      {
        id: randomUUID(),
        prompt: `Confirm the approximate time window and specific landmark near "${lost.location}" where you last remember having the item.`,
        hint: 'Include floor, room, gate, or nearby landmark.',
        focusAttribute: 'loss_context'
      }
    ];
  }

  async assessAnswers(params: {
    lost: LostItemReport;
    found: FoundItemReport;
    questions: VerificationQuestion[];
    answers: VerificationAnswer[];
  }): Promise<VerificationAssessment> {
    const now = new Date().toISOString();
    const disclaimer =
      'AI assessment is an advisory estimate only and never independently proves ownership or authorizes item transfer. Human confirmation is mandatory before handover.';

    if (this.gemini.isConfigured()) {
      const qaPairs = params.questions.map((q) => {
        const ans = params.answers.find((a) => a.questionId === q.id);
        return `Q (${q.focusAttribute}): ${q.prompt}\nOwner Private Answer: ${ans?.answer ?? '(no answer)'}`;
      });

      const result = await this.gemini.generateStructuredJson({
        prompt: [
          'You are the FINDIT AI Verification Agent assessing a claimant\'s private answers against the finder\'s item record.',
          'Identify consistencies and inconsistencies honestly. When details are ambiguous or insufficient, recommend "needs_human_review".',
          'Return valid JSON: { "score": 0-100, "confidence": "high"|"medium"|"low", "summary": string, "inconsistencies": string[], "recommendation": "likely_owner"|"needs_human_review"|"mismatch_suspected" }',
          '',
          `Finder Record: name="${params.found.itemName}", brand="${params.found.brand ?? 'N/A'}", colour="${params.found.colour ?? 'N/A'}", description="${params.found.description}", characteristics="${params.found.characteristics.join(', ')}", finderNotes="${params.found.additionalNotes ?? 'None'}"`,
          `Lost Record: name="${params.lost.itemName}", brand="${params.lost.brand ?? 'N/A'}", colour="${params.lost.colour ?? 'N/A'}", description="${params.lost.description}", characteristics="${params.lost.characteristics.join(', ')}"`,
          '',
          qaPairs.join('\n\n')
        ].join('\n'),
        schema: AssessmentSchema,
        temperature: 0.1
      });

      if (result.ok) {
        // AI must NEVER independently authorize transfer — human review is always required if score < 80 or recommendation !== 'likely_owner'
        const requiresHumanReview =
          result.data.recommendation !== 'likely_owner' || result.data.score < 80;
        return {
          ...result.data,
          requiresHumanReview,
          usedGemini: true,
          disclaimer,
          assessedAt: now
        };
      }
    }

    // Deterministic lexical fallback verification assessment
    const combinedAnswers = params.answers.map((a) => a.answer.toLowerCase()).join(' ');
    const finderRefTokens = new Set(
      [
        params.found.brand ?? '',
        params.found.colour ?? '',
        ...params.found.characteristics,
        params.found.description,
        params.found.additionalNotes ?? ''
      ]
        .join(' ')
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((t) => t.length > 2)
    );

    let hits = 0;
    for (const token of finderRefTokens) {
      if (combinedAnswers.includes(token)) hits += 1;
    }

    const detailLengthOk = params.answers.every((a) => a.answer.trim().length >= 8);
    const baseScore = detailLengthOk ? Math.min(82, 42 + hits * 8) : 30;
    const inconsistencies: string[] = [];
    if (!detailLengthOk) {
      inconsistencies.push('One or more verification responses were very brief.');
    }
    if (hits === 0) {
      inconsistencies.push('Few keywords overlapped directly with finder-supplied details; manual review recommended.');
    }

    return {
      confidence: baseScore >= 70 ? 'medium' : 'low',
      score: baseScore,
      summary:
        'Deterministic verification check completed (Gemini unavailable). Human/admin review is required before final handover.',
      inconsistencies,
      recommendation: 'needs_human_review',
      requiresHumanReview: true,
      usedGemini: false,
      disclaimer,
      assessedAt: now
    };
  }
}
