import { Router } from 'express';
import { z } from 'zod';
import { NotificationAgent } from '../agents/notificationAgent.js';
import { VerificationAgent } from '../agents/verificationAgent.js';
import { ApiError } from '../middleware/errorHandler.js';
import { aiAnalysisLimiter } from '../middleware/rateLimit.js';
import { validateBody } from '../middleware/validate.js';
import { DataStore } from '../services/storeService.js';
import { VerificationRecord } from '../types/domain.js';

const SubmitVerificationSchema = z.object({
  matchId: z.string().trim().min(1),
  answers: z
    .array(
      z.object({
        questionId: z.string().trim().min(1),
        answer: z.string().trim().min(2).max(600)
      })
    )
    .min(1)
    .max(6)
});

function sanitizeVerificationForCaller(
  verification: VerificationRecord,
  callerUid: string,
  callerRole: 'user' | 'admin'
) {
  const isOwner = verification.ownerUserId === callerUid;
  const isAdmin = callerRole === 'admin';
  if (isOwner || isAdmin) {
    return verification;
  }
  // CRITICAL PRIVACY RULE: NEVER reveal the owner's private answers to the finder
  const { privateAnswers: _redacted, ...safeView } = verification;
  return {
    ...safeView,
    privateAnswersRedacted: true
  };
}

export function createVerificationsRouter(
  store: DataStore,
  verificationAgent: VerificationAgent,
  notificationAgent: NotificationAgent
) {
  const router = Router();

  // POST /api/verifications — Owner submits private answers
  router.post(
    '/',
    aiAnalysisLimiter,
    validateBody(SubmitVerificationSchema),
    async (req, res, next) => {
      try {
        const user = req.user!;
        const { matchId, answers } = req.body as z.infer<typeof SubmitVerificationSchema>;

        const match = await store.getMatch(matchId);
        if (!match) throw new ApiError(404, 'Match not found.', 'NOT_FOUND');
        if (match.lostUserId !== user.uid && user.role !== 'admin') {
          throw new ApiError(
            403,
            'Only the original lost-item reporter may submit private ownership answers.',
            'FORBIDDEN'
          );
        }

        const [lost, found] = await Promise.all([
          store.getLostItem(match.lostItemId),
          store.getFoundItem(match.foundItemId)
        ]);
        if (!lost || !found) {
          throw new ApiError(404, 'Associated lost or found item is missing.', 'NOT_FOUND');
        }

        let verification = await store.getVerificationByMatchId(match.id);
        const now = new Date().toISOString();

        if (!verification) {
          const questions = await verificationAgent.generateQuestions(lost, found);
          verification = await store.createVerification({
            matchId: match.id,
            lostItemId: lost.id,
            foundItemId: found.id,
            ownerUserId: match.lostUserId,
            finderUserId: match.foundUserId,
            questions,
            attempts: [],
            status: 'awaiting_owner',
            createdAt: now,
            updatedAt: now
          });
        }

        const assessment = await verificationAgent.assessAnswers({
          lost,
          found,
          questions: verification.questions,
          answers
        });

        const nextStatus =
          assessment.requiresHumanReview || assessment.recommendation !== 'likely_owner'
            ? 'needs_human_review'
            : 'submitted';

        const updatedVerification = await store.updateVerification(verification.id, {
          privateAnswers: answers,
          assessment,
          attempts: [
            ...verification.attempts,
            {
              attemptedAt: now,
              submittedBy: user.uid,
              assessmentScore: assessment.score,
              recommendation: assessment.recommendation
            }
          ],
          status: nextStatus
        });

        await store.updateMatch(match.id, {
          verificationStatus: nextStatus,
          status: 'verifying'
        });

        // Notify finder (without leaking answers) & owner
        await notificationAgent.notify({
          userId: match.foundUserId,
          type: 'verification_result',
          title: 'Ownership Verification Submitted',
          message: `The claimant answered verification questions for "${found.itemName}". Human review / confirmation is required before handover.`,
          relatedItemId: found.id,
          relatedMatchId: match.id,
          dedupeKey: `verify_submit:${verification.id}:${verification.attempts.length + 1}:finder`
        });

        await notificationAgent.notify({
          userId: match.lostUserId,
          type: 'verification_result',
          title: 'Verification Answers Recorded',
          message: `Your private answers were evaluated (AI estimate: ${assessment.score}%). Final human confirmation is required before handover.`,
          relatedItemId: lost.id,
          relatedMatchId: match.id,
          dedupeKey: `verify_submit:${verification.id}:${verification.attempts.length + 1}:owner`
        });

        await store.logActivity({
          userId: user.uid,
          action: 'verification_answers_submitted',
          relatedEntity: 'verification',
          entityId: verification.id,
          metadata: { matchId: match.id, status: nextStatus },
          timestamp: now
        });

        return res.status(201).json({
          success: true,
          data: updatedVerification
        });
      } catch (err) {
        return next(err);
      }
    }
  );

  // GET /api/verifications/:id (accepts verification ID or match ID)
  router.get('/:id', async (req, res, next) => {
    try {
      const user = req.user!;
      let verification = await store.getVerification(req.params.id);
      if (!verification) {
        verification = await store.getVerificationByMatchId(req.params.id);
      }
      if (!verification) {
        throw new ApiError(404, 'Verification record not found.', 'NOT_FOUND');
      }

      if (
        verification.ownerUserId !== user.uid &&
        verification.finderUserId !== user.uid &&
        user.role !== 'admin'
      ) {
        throw new ApiError(
          403,
          'You are not authorized to access this verification record.',
          'FORBIDDEN'
        );
      }

      return res.json({
        success: true,
        data: sanitizeVerificationForCaller(verification, user.uid, user.role)
      });
    } catch (err) {
      return next(err);
    }
  });

  // POST /api/verifications/:id/confirm-handover — Mandatory human confirmation before transfer
  router.post('/:id/confirm-handover', async (req, res, next) => {
    try {
      const user = req.user!;
      let verification = await store.getVerification(req.params.id);
      if (!verification) {
        verification = await store.getVerificationByMatchId(req.params.id);
      }
      if (!verification) {
        throw new ApiError(404, 'Verification record not found.', 'NOT_FOUND');
      }

      // Only the finder or an admin can confirm physical handover (owner cannot unilaterally mark recovered without finder/admin)
      if (verification.finderUserId !== user.uid && user.role !== 'admin') {
        throw new ApiError(
          403,
          'Human confirmation from the finder or an administrator is required before handover.',
          'FORBIDDEN'
        );
      }

      const now = new Date().toISOString();
      const updated = await store.updateVerification(verification.id, {
        status: 'handover_confirmed',
        reviewedBy: user.uid,
        reviewedAt: now
      });

      await Promise.all([
        store.updateMatch(verification.matchId, {
          status: 'handed_over',
          verificationStatus: 'handover_confirmed',
          humanConfirmedBy: user.uid
        }),
        store.updateLostItem(verification.lostItemId, { status: 'recovered' }),
        store.updateFoundItem(verification.foundItemId, { status: 'recovered' }),
        notificationAgent.notify({
          userId: verification.ownerUserId,
          type: 'recovery_update',
          title: 'Item Handover Confirmed',
          message: 'Your item recovery has been confirmed by the finder/staff and marked as recovered.',
          relatedItemId: verification.lostItemId,
          relatedMatchId: verification.matchId,
          dedupeKey: `handover:${verification.id}:owner`
        }),
        notificationAgent.notify({
          userId: verification.finderUserId,
          type: 'recovery_update',
          title: 'Recovery Completed',
          message: 'Thank you for safely returning the found item. The case is now marked as recovered.',
          relatedItemId: verification.foundItemId,
          relatedMatchId: verification.matchId,
          dedupeKey: `handover:${verification.id}:finder`
        }),
        store.logActivity({
          userId: user.uid,
          action: 'handover_confirmed',
          relatedEntity: 'verification',
          entityId: verification.id,
          metadata: { matchId: verification.matchId },
          timestamp: now
        })
      ]);

      return res.json({
        success: true,
        data: sanitizeVerificationForCaller(updated!, user.uid, user.role)
      });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
