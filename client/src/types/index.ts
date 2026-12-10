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

export const ITEM_CATEGORIES: { value: ItemCategory; label: string }[] = [
  { value: 'electronics', label: 'Electronics & Gadgets' },
  { value: 'bags_luggage', label: 'Bags & Luggage' },
  { value: 'wallets_cards', label: 'Wallets & Cards' },
  { value: 'keys_accessories', label: 'Keys & Accessories' },
  { value: 'documents_ids', label: 'Documents & IDs' },
  { value: 'clothing_wearables', label: 'Clothing & Wearables' },
  { value: 'books_stationery', label: 'Books & Stationery' },
  { value: 'sports_gear', label: 'Sports Gear' },
  { value: 'jewelry_watches', label: 'Jewelry & Watches' },
  { value: 'other', label: 'Other' }
];

export type ItemStatus =
  | 'open'
  | 'matched'
  | 'verifying'
  | 'recovered'
  | 'withdrawn'
  | 'flagged';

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

export interface ItemReport {
  id: string;
  userId: string;
  reporterName?: string;
  itemName: string;
  category: ItemCategory;
  description: string;
  imageURL?: string;
  imageAnalysis?: ImageAnalysis;
  colour?: string;
  brand?: string;
  characteristics: string[];
  lostAt?: string;
  foundAt?: string;
  location: string;
  safeHandoverLocation?: string;
  additionalNotes?: string;
  contactPreferences?: ContactPreferences;
  status: ItemStatus;
  flagReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ScoreBreakdown {
  characteristics: number;
  description: number;
  imageSimilarity: number;
  location: number;
  time: number;
  usedGeminiVisualComparison: boolean;
  imageMethodNote: string;
}

export interface MatchItemView {
  id: string;
  lostItemId: string;
  foundItemId: string;
  lostUserId: string;
  foundUserId: string;
  similarityScore: number;
  scoreBreakdown: ScoreBreakdown;
  explanation?: string;
  matchingReasons: string[];
  potentialDifferences?: string[];
  recommendedNextAction?: string;
  locationCompatibility: string;
  timeCompatibility: string;
  verificationStatus: string;
  status: string;
  isEstimatedScore: true;
  humanConfirmedBy?: string;
  createdAt: string;
  updatedAt: string;
  lostItem: ItemReport | null;
  foundItem: ItemReport | null;
  verificationId: string | null;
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
  score: number;
  summary: string;
  inconsistencies: string[];
  recommendation: 'likely_owner' | 'needs_human_review' | 'mismatch_suspected';
  requiresHumanReview: boolean;
  usedGemini: boolean;
  disclaimer: string;
  assessedAt: string;
}

export interface VerificationRecord {
  id: string;
  matchId: string;
  lostItemId: string;
  foundItemId: string;
  ownerUserId: string;
  finderUserId: string;
  questions: VerificationQuestion[];
  privateAnswers?: VerificationAnswer[];
  privateAnswersRedacted?: boolean;
  assessment?: VerificationAssessment;
  attempts: Array<{
    attemptedAt: string;
    submittedBy: string;
    assessmentScore: number;
    recommendation: string;
  }>;
  status: string;
  reviewedBy?: string;
  reviewNotes?: string;
  reviewedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationRecord {
  id: string;
  userId: string;
  type: string;
  title: string;
  message: string;
  relatedItemId?: string;
  relatedMatchId?: string;
  isRead: boolean;
  createdAt: string;
}

export interface PlatformStats {
  databaseConnected: boolean;
  totalLostReports: number;
  totalFoundReports: number;
  totalMatches: number;
  totalRecovered: number;
}
