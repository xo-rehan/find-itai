export type UserRole = 'user' | 'admin';

export type ItemCategory =
  | 'electronics'
  | 'bags_luggage'
  | 'wallets_cards'
  | 'keys_accessories'
  | 'documents_ids'
  | 'clothing_wearables'
  | 'books_stationery'
  | 'sports_gear'
  | 'jewelry_watches'
  | 'other';

export type ItemStatus =
  | 'open'
  | 'matched'
  | 'verifying'
  | 'recovered'
  | 'withdrawn'
  | 'flagged';

export type MatchStatus =
  | 'potential'
  | 'verifying'
  | 'confirmed'
  | 'handed_over'
  | 'dismissed';

export type VerificationStatus =
  | 'awaiting_owner'
  | 'submitted'
  | 'needs_human_review'
  | 'owner_verified'
  | 'rejected'
  | 'handover_confirmed';

export interface ContactPreferences {
  inApp: boolean;
  email: boolean;
  phone?: string;
}

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  photoURL?: string;
  institution?: string;
  contactPreferences?: ContactPreferences;
  role: UserRole;
  isSuspended?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface ImageAnalysis {
  summary: string;
  detectedCategory?: ItemCategory;
  detectedBrand?: string;
  detectedColour?: string;
  visibleCharacteristics: string[];
  improvedDescription: string;
  confidence: 'high' | 'medium' | 'low';
  usedGemini: boolean;
  fallbackReason?: string;
  analyzedAt: string;
}

export interface LostItemReport {
  id: string;
  userId: string;
  reporterName?: string;
  itemName: string;
  category: ItemCategory;
  description: string;
  imageURL?: string;
  storagePath?: string;
  imageAnalysis?: ImageAnalysis;
  colour?: string;
  brand?: string;
  characteristics: string[];
  lostAt: string; // ISO date-time string
  location: string;
  additionalNotes?: string;
  contactPreferences?: ContactPreferences;
  status: ItemStatus;
  flagReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FoundItemReport {
  id: string;
  userId: string;
  reporterName?: string;
  itemName: string;
  category: ItemCategory;
  description: string;
  imageURL?: string;
  storagePath?: string;
  imageAnalysis?: ImageAnalysis;
  colour?: string;
  brand?: string;
  characteristics: string[];
  foundAt: string; // ISO date-time string
  location: string;
  safeHandoverLocation?: string;
  additionalNotes?: string;
  status: ItemStatus;
  flagReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MatchingWeights {
  characteristics: number; // default 0.30
  description: number;     // default 0.25
  imageSimilarity: number; // default 0.20
  location: number;        // default 0.15
  time: number;            // default 0.10
}

export interface ScoreBreakdown {
  characteristics: number; // 0-100
  description: number;     // 0-100
  imageSimilarity: number; // 0-100
  location: number;        // 0-100
  time: number;            // 0-100
  usedGeminiVisualComparison: boolean;
  imageMethodNote: string;
}

export interface MatchRecord {
  id: string;
  lostItemId: string;
  foundItemId: string;
  lostUserId: string;
  foundUserId: string;
  similarityScore: number; // 0-100 AI estimate, never proof of ownership
  scoreBreakdown: ScoreBreakdown;
  explanation?: string;
  matchingReasons: string[];
  potentialDifferences?: string[];
  recommendedNextAction?: string;
  locationCompatibility: string;
  timeCompatibility: string;
  verificationStatus: VerificationStatus | 'pending';
  status: MatchStatus;
  isEstimatedScore: true;
  humanConfirmedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface VerificationQuestion {
  id: string;
  prompt: string;
  hint?: string;
  focusAttribute: string;
}

export interface VerificationAnswer {
  questionId: string;
  answer: string;
}

export interface VerificationAssessment {
  confidence: 'high' | 'medium' | 'low';
  score: number; // 0-100 AI estimate
  summary: string;
  inconsistencies: string[];
  recommendation: 'likely_owner' | 'needs_human_review' | 'mismatch_suspected';
  requiresHumanReview: boolean;
  usedGemini: boolean;
  disclaimer: string;
  assessedAt: string;
}

export interface VerificationAttempt {
  attemptedAt: string;
  submittedBy: string;
  assessmentScore: number;
  recommendation: string;
}

export interface VerificationRecord {
  id: string;
  matchId: string;
  lostItemId: string;
  foundItemId: string;
  ownerUserId: string;
  finderUserId: string;
  questions: VerificationQuestion[];
  privateAnswers?: VerificationAnswer[]; // NEVER exposed to finder
  assessment?: VerificationAssessment;
  attempts: VerificationAttempt[];
  status: VerificationStatus;
  reviewedBy?: string;
  reviewNotes?: string;
  reviewedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type NotificationType =
  | 'potential_match'
  | 'verification_request'
  | 'verification_result'
  | 'recovery_update'
  | 'report_status';

export interface NotificationRecord {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  relatedItemId?: string;
  relatedMatchId?: string;
  dedupeKey: string;
  isRead: boolean;
  createdAt: string;
}

export interface ActivityLogRecord {
  id: string;
  userId: string;
  action: string;
  relatedEntity: 'lost_item' | 'found_item' | 'match' | 'verification' | 'user' | 'system';
  entityId?: string;
  metadata?: Record<string, unknown>;
  timestamp: string;
}

export interface PipelineTrace {
  reportId: string;
  reportType: 'lost' | 'found';
  detection: {
    status: 'completed' | 'fallback' | 'skipped';
    usedGemini: boolean;
    error?: string;
  };
  matching: {
    status: 'completed' | 'partial' | 'skipped';
    candidatesEvaluated: number;
    matchesCreated: number;
    error?: string;
  };
  verification: {
    status: 'completed' | 'skipped';
    verificationsPrepared: number;
  };
  notifications: {
    status: 'completed' | 'skipped';
    notificationsSent: number;
  };
}
