import { DataStore } from '../services/storeService.js';
import { NotificationRecord, NotificationType } from '../types/domain.js';

export interface NotificationDispatchInput {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  relatedItemId?: string;
  relatedMatchId?: string;
  dedupeKey: string;
}

export class NotificationAgent {
  constructor(private readonly store: DataStore) {}

  async notify(input: NotificationDispatchInput): Promise<NotificationRecord | null> {
    // Prevent duplicate notifications for the same event/user
    const existing = await this.store.findNotificationByDedupeKey(
      input.userId,
      input.dedupeKey
    );
    if (existing) {
      return null;
    }

    return this.store.createNotification({
      userId: input.userId,
      type: input.type,
      title: input.title,
      message: input.message,
      relatedItemId: input.relatedItemId,
      relatedMatchId: input.relatedMatchId,
      dedupeKey: input.dedupeKey,
      isRead: false,
      createdAt: new Date().toISOString()
    });
  }

  async notifyMatchFound(params: {
    lostUserId: string;
    foundUserId: string;
    lostItemId: string;
    foundItemId: string;
    matchId: string;
    itemName: string;
    similarityScore: number;
  }): Promise<number> {
    let sent = 0;
    const ownerNote = await this.notify({
      userId: params.lostUserId,
      type: 'potential_match',
      title: 'Potential AI Match Found',
      message: `A found report may match your lost "${params.itemName}" (estimated similarity: ${params.similarityScore}%). Complete ownership verification to proceed.`,
      relatedItemId: params.lostItemId,
      relatedMatchId: params.matchId,
      dedupeKey: `match:${params.matchId}:owner`
    });
    if (ownerNote) sent += 1;

    const finderNote = await this.notify({
      userId: params.foundUserId,
      type: 'potential_match',
      title: 'Possible Owner Match Detected',
      message: `A lost report may match the "${params.itemName}" you found (estimated similarity: ${params.similarityScore}%). Verification is pending.`,
      relatedItemId: params.foundItemId,
      relatedMatchId: params.matchId,
      dedupeKey: `match:${params.matchId}:finder`
    });
    if (finderNote) sent += 1;

    return sent;
  }
}
