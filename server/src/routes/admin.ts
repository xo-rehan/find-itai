import { Router } from 'express';
import { z } from 'zod';
import { NotificationAgent } from '../agents/notificationAgent.js';
import { ApiError } from '../middleware/errorHandler.js';
import { validateBody } from '../middleware/validate.js';
import { DataStore } from '../services/storeService.js';

const ModerateReportSchema = z.object({
  status: z.enum(['open', 'matched', 'verifying', 'recovered', 'withdrawn', 'flagged']),
  flagReason: z.string().trim().max(300).optional()
});

const AdminUserPatchSchema = z.object({
  isSuspended: z.boolean().optional(),
  role: z.enum(['user', 'admin']).optional()
});

const AdminReviewVerificationSchema = z.object({
  decision: z.enum(['owner_verified', 'rejected']),
  reviewNotes: z.string().trim().max(400).optional()
});

export function createAdminRouter(
  store: DataStore,
  notificationAgent: NotificationAgent
) {
  const router = Router();

  router.get('/dashboard', async (_req, res, next) => {
    try {
      const [lostItems, foundItems, matches, users, activityLogs] = await Promise.all([
        store.listLostItems({ limit: 150 }),
        store.listFoundItems({ limit: 150 }),
        store.listAllMatches(150),
        store.listUsers(150),
        store.listActivityLogs(80)
      ]);

      const pendingReports = [...lostItems, ...foundItems].filter(
        (i) => i.status === 'open' || i.status === 'verifying'
      ).length;
      const suspiciousReports = [...lostItems, ...foundItems].filter(
        (i) => i.status === 'flagged'
      );
      const recoveredItems = lostItems.filter((i) => i.status === 'recovered').length;

      return res.json({
        success: true,
        data: {
          metrics: {
            totalReports: lostItems.length + foundItems.length,
            totalLost: lostItems.length,
            totalFound: foundItems.length,
            pendingReports,
            potentialMatches: matches.length,
            recoveredItems,
            suspiciousCount: suspiciousReports.length,
            totalUsers: users.length
          },
          lostItems,
          foundItems,
          matches,
          suspiciousReports,
          users,
          activityLogs
        }
      });
    } catch (err) {
      return next(err);
    }
  });

  router.patch(
    '/reports/:type/:id',
    validateBody(ModerateReportSchema),
    async (req, res, next) => {
      try {
        const type = String(req.params.type);
        const id = String(req.params.id);
        const body = req.body as z.infer<typeof ModerateReportSchema>;

        if (type !== 'lost' && type !== 'found') {
          throw new ApiError(400, 'Report type must be lost or found.', 'INVALID_TYPE');
        }

        const updated =
          type === 'lost'
            ? await store.updateLostItem(id, body)
            : await store.updateFoundItem(id, body);

        if (!updated) throw new ApiError(404, 'Report not found.', 'NOT_FOUND');

        await store.logActivity({
          userId: req.user!.uid,
          action: `admin_moderated_${type}_report`,
          relatedEntity: type === 'lost' ? 'lost_item' : 'found_item',
          entityId: id,
          metadata: { status: body.status, flagReason: body.flagReason },
          timestamp: new Date().toISOString()
        });

        await notificationAgent.notify({
          userId: updated.userId,
          type: 'report_status',
          title: 'Report Status Updated by Moderator',
          message: `Your ${type} report "${updated.itemName}" status is now "${body.status}".`,
          relatedItemId: updated.id,
          dedupeKey: `mod:${updated.id}:${body.status}:${Date.now()}`
        });

        return res.json({ success: true, data: updated });
      } catch (err) {
        return next(err);
      }
    }
  );

  router.patch(
    '/users/:uid',
    validateBody(AdminUserPatchSchema),
    async (req, res, next) => {
      try {
        const body = req.body as z.infer<typeof AdminUserPatchSchema>;
        const uid = String(req.params.uid);
        if (uid === req.user!.uid && body.isSuspended) {
          throw new ApiError(400, 'Administrators cannot suspend themselves.', 'INVALID_ACTION');
        }
        const updated = await store.updateUser(uid, body);
        if (!updated) throw new ApiError(404, 'User not found.', 'NOT_FOUND');

        await store.logActivity({
          userId: req.user!.uid,
          action: 'admin_updated_user',
          relatedEntity: 'user',
          entityId: uid,
          metadata: body,
          timestamp: new Date().toISOString()
        });

        return res.json({ success: true, data: updated });
      } catch (err) {
        return next(err);
      }
    }
  );

  router.patch(
    '/verifications/:id/review',
    validateBody(AdminReviewVerificationSchema),
    async (req, res, next) => {
      try {
        const body = req.body as z.infer<typeof AdminReviewVerificationSchema>;
        const verification = await store.getVerification(String(req.params.id));
        if (!verification) {
          throw new ApiError(404, 'Verification record not found.', 'NOT_FOUND');
        }
        const now = new Date().toISOString();
        const updated = await store.updateVerification(verification.id, {
          status: body.decision,
          reviewedBy: req.user!.uid,
          reviewNotes: body.reviewNotes,
          reviewedAt: now
        });

        await store.updateMatch(verification.matchId, {
          verificationStatus: body.decision,
          status: body.decision === 'owner_verified' ? 'confirmed' : 'dismissed'
        });

        await notificationAgent.notify({
          userId: verification.ownerUserId,
          type: 'verification_result',
          title: 'Admin Verification Review Complete',
          message:
            body.decision === 'owner_verified'
              ? 'An administrator approved your verification. Please coordinate safe handover.'
              : 'Your verification claim was declined after manual review.',
          relatedMatchId: verification.matchId,
          dedupeKey: `admin_review:${verification.id}:${body.decision}`
        });

        await store.logActivity({
          userId: req.user!.uid,
          action: 'admin_reviewed_verification',
          relatedEntity: 'verification',
          entityId: verification.id,
          metadata: body,
          timestamp: now
        });

        return res.json({ success: true, data: updated });
      } catch (err) {
        return next(err);
      }
    }
  );

  return router;
}
