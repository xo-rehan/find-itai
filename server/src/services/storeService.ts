import { randomUUID } from 'node:crypto';
import { getFirestore } from '../config/firebase.js';
import {
  ActivityLogRecord,
  FoundItemReport,
  LostItemReport,
  MatchRecord,
  NotificationRecord,
  UserProfile,
  VerificationRecord
} from '../types/domain.js';

export interface DataStore {
  // Users
  getUser(uid: string): Promise<UserProfile | null>;
  upsertUser(user: UserProfile): Promise<UserProfile>;
  updateUser(uid: string, patch: Partial<UserProfile>): Promise<UserProfile | null>;
  listUsers(limit?: number): Promise<UserProfile[]>;

  // Lost Items
  createLostItem(item: Omit<LostItemReport, 'id'> & { id?: string }): Promise<LostItemReport>;
  getLostItem(id: string): Promise<LostItemReport | null>;
  listLostItems(filters?: { userId?: string; category?: string; status?: string; limit?: number }): Promise<LostItemReport[]>;
  updateLostItem(id: string, patch: Partial<LostItemReport>): Promise<LostItemReport | null>;
  deleteLostItem(id: string): Promise<boolean>;

  // Found Items
  createFoundItem(item: Omit<FoundItemReport, 'id'> & { id?: string }): Promise<FoundItemReport>;
  getFoundItem(id: string): Promise<FoundItemReport | null>;
  listFoundItems(filters?: { userId?: string; category?: string; status?: string; limit?: number }): Promise<FoundItemReport[]>;
  updateFoundItem(id: string, patch: Partial<FoundItemReport>): Promise<FoundItemReport | null>;
  deleteFoundItem(id: string): Promise<boolean>;

  // Matches
  createMatch(match: Omit<MatchRecord, 'id'> & { id?: string }): Promise<MatchRecord>;
  getMatch(id: string): Promise<MatchRecord | null>;
  findMatchByPair(lostItemId: string, foundItemId: string): Promise<MatchRecord | null>;
  listMatchesForUser(userId: string): Promise<MatchRecord[]>;
  listAllMatches(limit?: number): Promise<MatchRecord[]>;
  updateMatch(id: string, patch: Partial<MatchRecord>): Promise<MatchRecord | null>;

  // Verifications
  createVerification(v: Omit<VerificationRecord, 'id'> & { id?: string }): Promise<VerificationRecord>;
  getVerification(id: string): Promise<VerificationRecord | null>;
  getVerificationByMatchId(matchId: string): Promise<VerificationRecord | null>;
  listVerificationsForUser(userId: string): Promise<VerificationRecord[]>;
  updateVerification(id: string, patch: Partial<VerificationRecord>): Promise<VerificationRecord | null>;

  // Notifications
  createNotification(n: Omit<NotificationRecord, 'id'> & { id?: string }): Promise<NotificationRecord>;
  findNotificationByDedupeKey(userId: string, dedupeKey: string): Promise<NotificationRecord | null>;
  listNotificationsForUser(userId: string, limit?: number): Promise<NotificationRecord[]>;
  markNotificationRead(id: string, userId: string): Promise<NotificationRecord | null>;
  markAllNotificationsRead(userId: string): Promise<number>;

  // Activity Logs
  logActivity(entry: Omit<ActivityLogRecord, 'id'>): Promise<ActivityLogRecord>;
  listActivityLogs(limit?: number): Promise<ActivityLogRecord[]>;

  // Aggregate Stats (real counts from DB)
  getPlatformStats(): Promise<{
    totalLostReports: number;
    totalFoundReports: number;
    totalMatches: number;
    totalRecovered: number;
  }>;
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out as T;
}

export class FirestoreDataStore implements DataStore {
  private get db() {
    return getFirestore();
  }

  async getUser(uid: string): Promise<UserProfile | null> {
    const snap = await this.db.collection('users').doc(uid).get();
    return snap.exists ? (snap.data() as UserProfile) : null;
  }

  async upsertUser(user: UserProfile): Promise<UserProfile> {
    const clean = stripUndefined(user as unknown as Record<string, unknown>) as unknown as UserProfile;
    await this.db.collection('users').doc(user.uid).set(clean, { merge: true });
    return clean;
  }

  async updateUser(uid: string, patch: Partial<UserProfile>): Promise<UserProfile | null> {
    const ref = this.db.collection('users').doc(uid);
    const snap = await ref.get();
    if (!snap.exists) return null;
    const updated = stripUndefined({ ...snap.data(), ...patch, updatedAt: new Date().toISOString() });
    await ref.set(updated, { merge: true });
    return updated as UserProfile;
  }

  async listUsers(limit = 100): Promise<UserProfile[]> {
    const snap = await this.db.collection('users').orderBy('createdAt', 'desc').limit(limit).get();
    return snap.docs.map((d) => d.data() as UserProfile);
  }

  async createLostItem(item: Omit<LostItemReport, 'id'> & { id?: string }): Promise<LostItemReport> {
    const ref = item.id ? this.db.collection('lost_items').doc(item.id) : this.db.collection('lost_items').doc();
    const record: LostItemReport = stripUndefined({ ...item, id: ref.id } as Record<string, unknown>) as unknown as LostItemReport;
    await ref.set(record);
    return record;
  }

  async getLostItem(id: string): Promise<LostItemReport | null> {
    const snap = await this.db.collection('lost_items').doc(id).get();
    return snap.exists ? (snap.data() as LostItemReport) : null;
  }

  async listLostItems(filters?: { userId?: string; category?: string; status?: string; limit?: number }): Promise<LostItemReport[]> {
    let q: FirebaseFirestore.Query = this.db.collection('lost_items');
    if (filters?.userId) q = q.where('userId', '==', filters.userId);
    if (filters?.category) q = q.where('category', '==', filters.category);
    if (filters?.status) q = q.where('status', '==', filters.status);
    q = q.orderBy('createdAt', 'desc').limit(filters?.limit ?? 100);
    const snap = await q.get();
    return snap.docs.map((d) => d.data() as LostItemReport);
  }

  async updateLostItem(id: string, patch: Partial<LostItemReport>): Promise<LostItemReport | null> {
    const ref = this.db.collection('lost_items').doc(id);
    const snap = await ref.get();
    if (!snap.exists) return null;
    const updated = stripUndefined({ ...snap.data(), ...patch, updatedAt: new Date().toISOString() });
    await ref.set(updated, { merge: true });
    return updated as LostItemReport;
  }

  async deleteLostItem(id: string): Promise<boolean> {
    const ref = this.db.collection('lost_items').doc(id);
    const snap = await ref.get();
    if (!snap.exists) return false;
    await ref.delete();
    return true;
  }

  async createFoundItem(item: Omit<FoundItemReport, 'id'> & { id?: string }): Promise<FoundItemReport> {
    const ref = item.id ? this.db.collection('found_items').doc(item.id) : this.db.collection('found_items').doc();
    const record: FoundItemReport = stripUndefined({ ...item, id: ref.id } as Record<string, unknown>) as unknown as FoundItemReport;
    await ref.set(record);
    return record;
  }

  async getFoundItem(id: string): Promise<FoundItemReport | null> {
    const snap = await this.db.collection('found_items').doc(id).get();
    return snap.exists ? (snap.data() as FoundItemReport) : null;
  }

  async listFoundItems(filters?: { userId?: string; category?: string; status?: string; limit?: number }): Promise<FoundItemReport[]> {
    let q: FirebaseFirestore.Query = this.db.collection('found_items');
    if (filters?.userId) q = q.where('userId', '==', filters.userId);
    if (filters?.category) q = q.where('category', '==', filters.category);
    if (filters?.status) q = q.where('status', '==', filters.status);
    q = q.orderBy('createdAt', 'desc').limit(filters?.limit ?? 100);
    const snap = await q.get();
    return snap.docs.map((d) => d.data() as FoundItemReport);
  }

  async updateFoundItem(id: string, patch: Partial<FoundItemReport>): Promise<FoundItemReport | null> {
    const ref = this.db.collection('found_items').doc(id);
    const snap = await ref.get();
    if (!snap.exists) return null;
    const updated = stripUndefined({ ...snap.data(), ...patch, updatedAt: new Date().toISOString() });
    await ref.set(updated, { merge: true });
    return updated as FoundItemReport;
  }

  async deleteFoundItem(id: string): Promise<boolean> {
    const ref = this.db.collection('found_items').doc(id);
    const snap = await ref.get();
    if (!snap.exists) return false;
    await ref.delete();
    return true;
  }

  async createMatch(match: Omit<MatchRecord, 'id'> & { id?: string }): Promise<MatchRecord> {
    const ref = match.id ? this.db.collection('matches').doc(match.id) : this.db.collection('matches').doc();
    const record: MatchRecord = stripUndefined({ ...match, id: ref.id } as Record<string, unknown>) as unknown as MatchRecord;
    await ref.set(record);
    return record;
  }

  async getMatch(id: string): Promise<MatchRecord | null> {
    const snap = await this.db.collection('matches').doc(id).get();
    return snap.exists ? (snap.data() as MatchRecord) : null;
  }

  async findMatchByPair(lostItemId: string, foundItemId: string): Promise<MatchRecord | null> {
    const snap = await this.db
      .collection('matches')
      .where('lostItemId', '==', lostItemId)
      .where('foundItemId', '==', foundItemId)
      .limit(1)
      .get();
    return snap.empty ? null : (snap.docs[0].data() as MatchRecord);
  }

  async listMatchesForUser(userId: string): Promise<MatchRecord[]> {
    const [lostSnap, foundSnap] = await Promise.all([
      this.db.collection('matches').where('lostUserId', '==', userId).orderBy('createdAt', 'desc').limit(100).get(),
      this.db.collection('matches').where('foundUserId', '==', userId).orderBy('createdAt', 'desc').limit(100).get()
    ]);
    const map = new Map<string, MatchRecord>();
    for (const d of [...lostSnap.docs, ...foundSnap.docs]) {
      const m = d.data() as MatchRecord;
      map.set(m.id, m);
    }
    return Array.from(map.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async listAllMatches(limit = 150): Promise<MatchRecord[]> {
    const snap = await this.db.collection('matches').orderBy('createdAt', 'desc').limit(limit).get();
    return snap.docs.map((d) => d.data() as MatchRecord);
  }

  async updateMatch(id: string, patch: Partial<MatchRecord>): Promise<MatchRecord | null> {
    const ref = this.db.collection('matches').doc(id);
    const snap = await ref.get();
    if (!snap.exists) return null;
    const updated = stripUndefined({ ...snap.data(), ...patch, updatedAt: new Date().toISOString() });
    await ref.set(updated, { merge: true });
    return updated as MatchRecord;
  }

  async createVerification(v: Omit<VerificationRecord, 'id'> & { id?: string }): Promise<VerificationRecord> {
    const ref = v.id ? this.db.collection('verifications').doc(v.id) : this.db.collection('verifications').doc();
    const record: VerificationRecord = stripUndefined({ ...v, id: ref.id } as Record<string, unknown>) as unknown as VerificationRecord;
    await ref.set(record);
    return record;
  }

  async getVerification(id: string): Promise<VerificationRecord | null> {
    const snap = await this.db.collection('verifications').doc(id).get();
    return snap.exists ? (snap.data() as VerificationRecord) : null;
  }

  async getVerificationByMatchId(matchId: string): Promise<VerificationRecord | null> {
    const snap = await this.db.collection('verifications').where('matchId', '==', matchId).limit(1).get();
    return snap.empty ? null : (snap.docs[0].data() as VerificationRecord);
  }

  async listVerificationsForUser(userId: string): Promise<VerificationRecord[]> {
    const [ownerSnap, finderSnap] = await Promise.all([
      this.db.collection('verifications').where('ownerUserId', '==', userId).limit(100).get(),
      this.db.collection('verifications').where('finderUserId', '==', userId).limit(100).get()
    ]);
    const map = new Map<string, VerificationRecord>();
    for (const d of [...ownerSnap.docs, ...finderSnap.docs]) {
      const rec = d.data() as VerificationRecord;
      map.set(rec.id, rec);
    }
    return Array.from(map.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async updateVerification(id: string, patch: Partial<VerificationRecord>): Promise<VerificationRecord | null> {
    const ref = this.db.collection('verifications').doc(id);
    const snap = await ref.get();
    if (!snap.exists) return null;
    const updated = stripUndefined({ ...snap.data(), ...patch, updatedAt: new Date().toISOString() });
    await ref.set(updated, { merge: true });
    return updated as VerificationRecord;
  }

  async createNotification(n: Omit<NotificationRecord, 'id'> & { id?: string }): Promise<NotificationRecord> {
    const ref = n.id ? this.db.collection('notifications').doc(n.id) : this.db.collection('notifications').doc();
    const record: NotificationRecord = stripUndefined({ ...n, id: ref.id } as Record<string, unknown>) as unknown as NotificationRecord;
    await ref.set(record);
    return record;
  }

  async findNotificationByDedupeKey(userId: string, dedupeKey: string): Promise<NotificationRecord | null> {
    const snap = await this.db
      .collection('notifications')
      .where('userId', '==', userId)
      .where('dedupeKey', '==', dedupeKey)
      .limit(1)
      .get();
    return snap.empty ? null : (snap.docs[0].data() as NotificationRecord);
  }

  async listNotificationsForUser(userId: string, limit = 50): Promise<NotificationRecord[]> {
    const snap = await this.db
      .collection('notifications')
      .where('userId', '==', userId)
      .orderBy('createdAt', 'desc')
      .limit(limit)
      .get();
    return snap.docs.map((d) => d.data() as NotificationRecord);
  }

  async markNotificationRead(id: string, userId: string): Promise<NotificationRecord | null> {
    const ref = this.db.collection('notifications').doc(id);
    const snap = await ref.get();
    if (!snap.exists) return null;
    const data = snap.data() as NotificationRecord;
    if (data.userId !== userId) return null;
    await ref.update({ isRead: true });
    return { ...data, isRead: true };
  }

  async markAllNotificationsRead(userId: string): Promise<number> {
    const snap = await this.db
      .collection('notifications')
      .where('userId', '==', userId)
      .where('isRead', '==', false)
      .get();
    if (snap.empty) return 0;
    const batch = this.db.batch();
    for (const doc of snap.docs) {
      batch.update(doc.ref, { isRead: true });
    }
    await batch.commit();
    return snap.size;
  }

  async logActivity(entry: Omit<ActivityLogRecord, 'id'>): Promise<ActivityLogRecord> {
    const ref = this.db.collection('activity_logs').doc();
    const record: ActivityLogRecord = stripUndefined({ ...entry, id: ref.id } as Record<string, unknown>) as unknown as ActivityLogRecord;
    await ref.set(record);
    return record;
  }

  async listActivityLogs(limit = 100): Promise<ActivityLogRecord[]> {
    const snap = await this.db.collection('activity_logs').orderBy('timestamp', 'desc').limit(limit).get();
    return snap.docs.map((d) => d.data() as ActivityLogRecord);
  }

  async getPlatformStats() {
    const [lostAgg, foundAgg, matchAgg, recoveredLostAgg] = await Promise.all([
      this.db.collection('lost_items').count().get(),
      this.db.collection('found_items').count().get(),
      this.db.collection('matches').count().get(),
      this.db.collection('lost_items').where('status', '==', 'recovered').count().get()
    ]);
    return {
      totalLostReports: lostAgg.data().count,
      totalFoundReports: foundAgg.data().count,
      totalMatches: matchAgg.data().count,
      totalRecovered: recoveredLostAgg.data().count
    };
  }
}

/**
 * In-memory DataStore strictly for automated Vitest tests.
 */
export class InMemoryDataStore implements DataStore {
  users = new Map<string, UserProfile>();
  lostItems = new Map<string, LostItemReport>();
  foundItems = new Map<string, FoundItemReport>();
  matches = new Map<string, MatchRecord>();
  verifications = new Map<string, VerificationRecord>();
  notifications = new Map<string, NotificationRecord>();
  activityLogs: ActivityLogRecord[] = [];

  async getUser(uid: string) {
    return this.users.get(uid) ?? null;
  }

  async upsertUser(user: UserProfile) {
    this.users.set(user.uid, user);
    return user;
  }

  async updateUser(uid: string, patch: Partial<UserProfile>) {
    const existing = this.users.get(uid);
    if (!existing) return null;
    const updated = { ...existing, ...patch, updatedAt: new Date().toISOString() };
    this.users.set(uid, updated);
    return updated;
  }

  async listUsers(limit = 100) {
    return Array.from(this.users.values()).slice(0, limit);
  }

  async createLostItem(item: Omit<LostItemReport, 'id'> & { id?: string }) {
    const record: LostItemReport = { ...item, id: item.id ?? randomUUID() };
    this.lostItems.set(record.id, record);
    return record;
  }

  async getLostItem(id: string) {
    return this.lostItems.get(id) ?? null;
  }

  async listLostItems(filters?: { userId?: string; category?: string; status?: string; limit?: number }) {
    let items = Array.from(this.lostItems.values());
    if (filters?.userId) items = items.filter((i) => i.userId === filters.userId);
    if (filters?.category) items = items.filter((i) => i.category === filters.category);
    if (filters?.status) items = items.filter((i) => i.status === filters.status);
    return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, filters?.limit ?? 100);
  }

  async updateLostItem(id: string, patch: Partial<LostItemReport>) {
    const existing = this.lostItems.get(id);
    if (!existing) return null;
    const updated = { ...existing, ...patch, updatedAt: new Date().toISOString() };
    this.lostItems.set(id, updated);
    return updated;
  }

  async deleteLostItem(id: string) {
    return this.lostItems.delete(id);
  }

  async createFoundItem(item: Omit<FoundItemReport, 'id'> & { id?: string }) {
    const record: FoundItemReport = { ...item, id: item.id ?? randomUUID() };
    this.foundItems.set(record.id, record);
    return record;
  }

  async getFoundItem(id: string) {
    return this.foundItems.get(id) ?? null;
  }

  async listFoundItems(filters?: { userId?: string; category?: string; status?: string; limit?: number }) {
    let items = Array.from(this.foundItems.values());
    if (filters?.userId) items = items.filter((i) => i.userId === filters.userId);
    if (filters?.category) items = items.filter((i) => i.category === filters.category);
    if (filters?.status) items = items.filter((i) => i.status === filters.status);
    return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, filters?.limit ?? 100);
  }

  async updateFoundItem(id: string, patch: Partial<FoundItemReport>) {
    const existing = this.foundItems.get(id);
    if (!existing) return null;
    const updated = { ...existing, ...patch, updatedAt: new Date().toISOString() };
    this.foundItems.set(id, updated);
    return updated;
  }

  async deleteFoundItem(id: string) {
    return this.foundItems.delete(id);
  }

  async createMatch(match: Omit<MatchRecord, 'id'> & { id?: string }) {
    const record: MatchRecord = { ...match, id: match.id ?? randomUUID() };
    this.matches.set(record.id, record);
    return record;
  }

  async getMatch(id: string) {
    return this.matches.get(id) ?? null;
  }

  async findMatchByPair(lostItemId: string, foundItemId: string) {
    for (const m of this.matches.values()) {
      if (m.lostItemId === lostItemId && m.foundItemId === foundItemId) return m;
    }
    return null;
  }

  async listMatchesForUser(userId: string) {
    return Array.from(this.matches.values())
      .filter((m) => m.lostUserId === userId || m.foundUserId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async listAllMatches(limit = 150) {
    return Array.from(this.matches.values())
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);
  }

  async updateMatch(id: string, patch: Partial<MatchRecord>) {
    const existing = this.matches.get(id);
    if (!existing) return null;
    const updated = { ...existing, ...patch, updatedAt: new Date().toISOString() };
    this.matches.set(id, updated);
    return updated;
  }

  async createVerification(v: Omit<VerificationRecord, 'id'> & { id?: string }) {
    const record: VerificationRecord = { ...v, id: v.id ?? randomUUID() };
    this.verifications.set(record.id, record);
    return record;
  }

  async getVerification(id: string) {
    return this.verifications.get(id) ?? null;
  }

  async getVerificationByMatchId(matchId: string) {
    for (const v of this.verifications.values()) {
      if (v.matchId === matchId) return v;
    }
    return null;
  }

  async listVerificationsForUser(userId: string) {
    return Array.from(this.verifications.values())
      .filter((v) => v.ownerUserId === userId || v.finderUserId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async updateVerification(id: string, patch: Partial<VerificationRecord>) {
    const existing = this.verifications.get(id);
    if (!existing) return null;
    const updated = { ...existing, ...patch, updatedAt: new Date().toISOString() };
    this.verifications.set(id, updated);
    return updated;
  }

  async createNotification(n: Omit<NotificationRecord, 'id'> & { id?: string }) {
    const record: NotificationRecord = { ...n, id: n.id ?? randomUUID() };
    this.notifications.set(record.id, record);
    return record;
  }

  async findNotificationByDedupeKey(userId: string, dedupeKey: string) {
    for (const n of this.notifications.values()) {
      if (n.userId === userId && n.dedupeKey === dedupeKey) return n;
    }
    return null;
  }

  async listNotificationsForUser(userId: string, limit = 50) {
    return Array.from(this.notifications.values())
      .filter((n) => n.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);
  }

  async markNotificationRead(id: string, userId: string) {
    const existing = this.notifications.get(id);
    if (!existing || existing.userId !== userId) return null;
    const updated = { ...existing, isRead: true };
    this.notifications.set(id, updated);
    return updated;
  }

  async markAllNotificationsRead(userId: string) {
    let count = 0;
    for (const [id, n] of this.notifications.entries()) {
      if (n.userId === userId && !n.isRead) {
        this.notifications.set(id, { ...n, isRead: true });
        count += 1;
      }
    }
    return count;
  }

  async logActivity(entry: Omit<ActivityLogRecord, 'id'>) {
    const record: ActivityLogRecord = { ...entry, id: randomUUID() };
    this.activityLogs.unshift(record);
    return record;
  }

  async listActivityLogs(limit = 100) {
    return this.activityLogs.slice(0, limit);
  }

  async getPlatformStats() {
    const totalRecovered = Array.from(this.lostItems.values()).filter(
      (i) => i.status === 'recovered'
    ).length;
    return {
      totalLostReports: this.lostItems.size,
      totalFoundReports: this.foundItems.size,
      totalMatches: this.matches.size,
      totalRecovered
    };
  }
}
