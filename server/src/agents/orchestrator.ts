import { ImagePayload } from '../services/geminiService.js';
import { DataStore } from '../services/storeService.js';
import {
  FoundItemReport,
  LostItemReport,
  MatchRecord,
  PipelineTrace
} from '../types/domain.js';
import { DetectionAgent } from './detectionAgent.js';
import { MatchingAgent } from './matchingAgent.js';
import { NotificationAgent } from './notificationAgent.js';
import { VerificationAgent } from './verificationAgent.js';

export class AgentOrchestrator {
  private readonly inFlightPipelines = new Set<string>();

  constructor(
    private readonly store: DataStore,
    readonly detectionAgent: DetectionAgent,
    readonly matchingAgent: MatchingAgent,
    readonly verificationAgent: VerificationAgent,
    readonly notificationAgent: NotificationAgent
  ) {}

  /**
   * Coordinates the full pipeline:
   * NEW REPORT -> DETECTION AGENT -> MATCHING AGENT -> VERIFICATION AGENT -> NOTIFICATION AGENT
   */
  async processLostReport(
    report: LostItemReport,
    image?: ImagePayload
  ): Promise<{
    report: LostItemReport;
    matches: MatchRecord[];
    trace: PipelineTrace;
  }> {
    const trace: PipelineTrace = {
      reportId: report.id,
      reportType: 'lost',
      detection: { status: 'skipped', usedGemini: false },
      matching: { status: 'skipped', candidatesEvaluated: 0, matchesCreated: 0 },
      verification: { status: 'skipped', verificationsPrepared: 0 },
      notifications: { status: 'skipped', notificationsSent: 0 }
    };

    const lockKey = `lost:${report.id}`;
    if (this.inFlightPipelines.has(lockKey)) {
      return { report, matches: [], trace };
    }
    this.inFlightPipelines.add(lockKey);

    try {
      // STEP 1: DETECTION AGENT (skip redundant re-analysis if already analyzed without new image)
      let enrichedReport = report;
      if (!report.imageAnalysis || image) {
        try {
          const analysis = await this.detectionAgent.analyze({
            itemName: report.itemName,
            category: report.category,
            description: report.description,
            colour: report.colour,
            brand: report.brand,
            characteristics: report.characteristics,
            image
          });
          enrichedReport =
            (await this.store.updateLostItem(report.id, {
              imageAnalysis: analysis,
              colour: report.colour || analysis.detectedColour,
              brand: report.brand || analysis.detectedBrand
            })) ?? { ...report, imageAnalysis: analysis };

          trace.detection = {
            status: analysis.usedGemini ? 'completed' : 'fallback',
            usedGemini: analysis.usedGemini
          };
        } catch (err) {
          trace.detection = {
            status: 'fallback',
            usedGemini: false,
            error: err instanceof Error ? err.message : 'Detection error'
          };
        }
      } else {
        trace.detection = {
          status: report.imageAnalysis.usedGemini ? 'completed' : 'fallback',
          usedGemini: report.imageAnalysis.usedGemini
        };
      }

      // STEP 2: MATCHING AGENT + STEP 3: VERIFICATION + STEP 4: NOTIFICATION
      const allFound = await this.store.listFoundItems({ limit: 150 });
      const candidates = this.matchingAgent.filterCandidates(
        enrichedReport.category,
        enrichedReport.userId,
        allFound
      );
      trace.matching.candidatesEvaluated = candidates.length;

      const createdMatches: MatchRecord[] = [];
      let partialFailure = false;

      for (const found of candidates) {
        try {
          const existing = await this.store.findMatchByPair(enrichedReport.id, found.id);
          if (existing) continue;

          const evaluation = await this.matchingAgent.evaluatePair(enrichedReport, found);
          if (!evaluation.isCandidateMatch) continue;

          const now = new Date().toISOString();
          const match = await this.store.createMatch({
            lostItemId: enrichedReport.id,
            foundItemId: found.id,
            lostUserId: enrichedReport.userId,
            foundUserId: found.userId,
            similarityScore: evaluation.similarityScore,
            scoreBreakdown: evaluation.scoreBreakdown,
            explanation: evaluation.explanation,
            matchingReasons: evaluation.matchingReasons,
            potentialDifferences: evaluation.potentialDifferences,
            recommendedNextAction: evaluation.recommendedNextAction,
            locationCompatibility: evaluation.locationCompatibility,
            timeCompatibility: evaluation.timeCompatibility,
            verificationStatus: 'awaiting_owner',
            status: 'potential',
            isEstimatedScore: true,
            createdAt: now,
            updatedAt: now
          });

          createdMatches.push(match);
          trace.matching.matchesCreated += 1;

          await this.store.updateLostItem(enrichedReport.id, { status: 'matched' });
          await this.store.updateFoundItem(found.id, { status: 'matched' });

          // Prepare Verification Questions
          const questions = await this.verificationAgent.generateQuestions(
            enrichedReport,
            found
          );
          await this.store.createVerification({
            matchId: match.id,
            lostItemId: enrichedReport.id,
            foundItemId: found.id,
            ownerUserId: enrichedReport.userId,
            finderUserId: found.userId,
            questions,
            attempts: [],
            status: 'awaiting_owner',
            createdAt: now,
            updatedAt: now
          });
          trace.verification.verificationsPrepared += 1;

          // Notify both parties
          const sent = await this.notificationAgent.notifyMatchFound({
            lostUserId: enrichedReport.userId,
            foundUserId: found.userId,
            lostItemId: enrichedReport.id,
            foundItemId: found.id,
            matchId: match.id,
            itemName: enrichedReport.itemName,
            similarityScore: match.similarityScore
          });
          trace.notifications.notificationsSent += sent;
        } catch {
          partialFailure = true;
        }
      }

      trace.matching.status = partialFailure ? 'partial' : 'completed';
      trace.verification.status = 'completed';
      trace.notifications.status = 'completed';

      await this.store.logActivity({
        userId: report.userId,
        action: 'pipeline_processed_lost_report',
        relatedEntity: 'lost_item',
        entityId: report.id,
        metadata: {
          matchesCreated: trace.matching.matchesCreated,
          usedGeminiDetection: trace.detection.usedGemini
        },
        timestamp: new Date().toISOString()
      });

      return { report: enrichedReport, matches: createdMatches, trace };
    } finally {
      this.inFlightPipelines.delete(lockKey);
    }
  }

  async processFoundReport(
    report: FoundItemReport,
    image?: ImagePayload
  ): Promise<{
    report: FoundItemReport;
    matches: MatchRecord[];
    trace: PipelineTrace;
  }> {
    const trace: PipelineTrace = {
      reportId: report.id,
      reportType: 'found',
      detection: { status: 'skipped', usedGemini: false },
      matching: { status: 'skipped', candidatesEvaluated: 0, matchesCreated: 0 },
      verification: { status: 'skipped', verificationsPrepared: 0 },
      notifications: { status: 'skipped', notificationsSent: 0 }
    };

    const lockKey = `found:${report.id}`;
    if (this.inFlightPipelines.has(lockKey)) {
      return { report, matches: [], trace };
    }
    this.inFlightPipelines.add(lockKey);

    try {
      let enrichedReport = report;
      if (!report.imageAnalysis || image) {
        try {
          const analysis = await this.detectionAgent.analyze({
            itemName: report.itemName,
            category: report.category,
            description: report.description,
            colour: report.colour,
            brand: report.brand,
            characteristics: report.characteristics,
            image
          });
          enrichedReport =
            (await this.store.updateFoundItem(report.id, {
              imageAnalysis: analysis,
              colour: report.colour || analysis.detectedColour,
              brand: report.brand || analysis.detectedBrand
            })) ?? { ...report, imageAnalysis: analysis };

          trace.detection = {
            status: analysis.usedGemini ? 'completed' : 'fallback',
            usedGemini: analysis.usedGemini
          };
        } catch (err) {
          trace.detection = {
            status: 'fallback',
            usedGemini: false,
            error: err instanceof Error ? err.message : 'Detection error'
          };
        }
      } else {
        trace.detection = {
          status: report.imageAnalysis.usedGemini ? 'completed' : 'fallback',
          usedGemini: report.imageAnalysis.usedGemini
        };
      }

      const allLost = await this.store.listLostItems({ limit: 150 });
      const candidates = this.matchingAgent.filterCandidates(
        enrichedReport.category,
        enrichedReport.userId,
        allLost
      );
      trace.matching.candidatesEvaluated = candidates.length;

      const createdMatches: MatchRecord[] = [];
      let partialFailure = false;

      for (const lost of candidates) {
        try {
          const existing = await this.store.findMatchByPair(lost.id, enrichedReport.id);
          if (existing) continue;

          const evaluation = await this.matchingAgent.evaluatePair(lost, enrichedReport);
          if (!evaluation.isCandidateMatch) continue;

          const now = new Date().toISOString();
          const match = await this.store.createMatch({
            lostItemId: lost.id,
            foundItemId: enrichedReport.id,
            lostUserId: lost.userId,
            foundUserId: enrichedReport.userId,
            similarityScore: evaluation.similarityScore,
            scoreBreakdown: evaluation.scoreBreakdown,
            explanation: evaluation.explanation,
            matchingReasons: evaluation.matchingReasons,
            potentialDifferences: evaluation.potentialDifferences,
            recommendedNextAction: evaluation.recommendedNextAction,
            locationCompatibility: evaluation.locationCompatibility,
            timeCompatibility: evaluation.timeCompatibility,
            verificationStatus: 'awaiting_owner',
            status: 'potential',
            isEstimatedScore: true,
            createdAt: now,
            updatedAt: now
          });

          createdMatches.push(match);
          trace.matching.matchesCreated += 1;

          await this.store.updateLostItem(lost.id, { status: 'matched' });
          await this.store.updateFoundItem(enrichedReport.id, { status: 'matched' });

          const questions = await this.verificationAgent.generateQuestions(
            lost,
            enrichedReport
          );
          await this.store.createVerification({
            matchId: match.id,
            lostItemId: lost.id,
            foundItemId: enrichedReport.id,
            ownerUserId: lost.userId,
            finderUserId: enrichedReport.userId,
            questions,
            attempts: [],
            status: 'awaiting_owner',
            createdAt: now,
            updatedAt: now
          });
          trace.verification.verificationsPrepared += 1;

          const sent = await this.notificationAgent.notifyMatchFound({
            lostUserId: lost.userId,
            foundUserId: enrichedReport.userId,
            lostItemId: lost.id,
            foundItemId: enrichedReport.id,
            matchId: match.id,
            itemName: lost.itemName,
            similarityScore: match.similarityScore
          });
          trace.notifications.notificationsSent += sent;
        } catch {
          partialFailure = true;
        }
      }

      trace.matching.status = partialFailure ? 'partial' : 'completed';
      trace.verification.status = 'completed';
      trace.notifications.status = 'completed';

      await this.store.logActivity({
        userId: report.userId,
        action: 'pipeline_processed_found_report',
        relatedEntity: 'found_item',
        entityId: report.id,
        metadata: {
          matchesCreated: trace.matching.matchesCreated,
          usedGeminiDetection: trace.detection.usedGemini
        },
        timestamp: new Date().toISOString()
      });

      return { report: enrichedReport, matches: createdMatches, trace };
    } finally {
      this.inFlightPipelines.delete(lockKey);
    }
  }
}
