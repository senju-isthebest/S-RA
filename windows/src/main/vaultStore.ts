import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import type { AuthSession, DesktopWorkspaceState, SyncOperation, SyncState } from '../shared/models.js';

type SyncStatus = SyncState['status'];

export interface SafeStorageLike {
  isEncryptionAvailable(): boolean;
  encryptString(plainText: string): Buffer;
  decryptString(encrypted: Buffer): string;
}

export function assertSafeChildPath(baseDir: string, relativeTarget: string): string {
  const cleanName = relativeTarget.replace(/[<>:"|?*\x00-\x1F]/g, '_');
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, cleanName);
  const prefix = resolvedBase.endsWith(path.sep) ? resolvedBase : resolvedBase + path.sep;
  if (resolvedTarget !== resolvedBase && !resolvedTarget.startsWith(prefix)) {
    throw new Error(`Path traversal rejected: ${relativeTarget}`);
  }
  return resolvedTarget;
}

function normalizeScopeUid(uid?: string): string {
  const clean = (uid ?? '').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  return clean || 'guest';
}

const VALID_SYNC_STATUSES: ReadonlySet<string> = new Set<SyncStatus>([
  'IDLE',
  'SYNCING',
  'SYNCED',
  'OFFLINE_QUEUED',
  'CONFLICT_RESOLVED',
  'ERROR'
]);

function normalizePersistedStatus(value: unknown): SyncStatus {
  return typeof value === 'string' && VALID_SYNC_STATUSES.has(value) ? (value as SyncStatus) : 'IDLE';
}

export interface ReconcileSyncOptions {
  /** A failure was recorded during this app session (a genuine current failure). */
  sessionError?: boolean;
  /** Recovery succeeded; clear session error state (dead letters still win). */
  clearErrorFlags?: boolean;
  /** Recovery succeeded; clear sticky persisted errors such as quarantined corrupt queues. */
  clearStickyError?: boolean;
}

/**
 * Merge persisted sync metadata with the real pending/dead-letter state.
 * Priority: dead-lettered failures > sticky/session failures > pending queue > cached success.
 * A cached ERROR/OFFLINE_QUEUED from a previous run with no pending work is treated as stale
 * and cleared to IDLE, while genuine current failures stay visible.
 */
export function reconcileSyncMeta(
  previous: SyncState,
  queueCount: number,
  deadLetterCount: number,
  options: ReconcileSyncOptions = {}
): SyncState {
  const safeQueue = Math.max(0, queueCount);
  const safeDead = Math.max(0, deadLetterCount);
  const persistedStatus = normalizePersistedStatus(previous.status);
  const stickyError =
    previous.stickyError === true && persistedStatus === 'ERROR' && !options.clearStickyError;
  const sessionError = options.sessionError === true && !options.clearErrorFlags;
  let status: SyncStatus;
  if (safeDead > 0) status = 'ERROR';
  else if (stickyError) status = 'ERROR';
  else if (sessionError) status = 'ERROR';
  else if (safeQueue > 0) status = 'OFFLINE_QUEUED';
  else if (persistedStatus === 'ERROR' || persistedStatus === 'OFFLINE_QUEUED' || persistedStatus === 'SYNCING') {
    status = 'IDLE';
  } else {
    status = persistedStatus;
  }

  let lastError = '';
  if (status === 'ERROR') {
    lastError =
      previous.lastError ||
      (safeDead > 0
        ? 'Failed sync operations need retry'
        : sessionError
          ? 'Cloud sync failed'
          : stickyError
            ? 'Sync error requires attention'
            : '');
  }

  return {
    ...previous,
    status,
    pendingCount: safeQueue + safeDead,
    deadLetterCount: safeDead,
    lastError,
    stickyError: status === 'ERROR' && stickyError
  };
}

export function buildCloudSyncSuccessMeta(
  previous: SyncState,
  queueCount: number,
  deadLetterCount: number,
  conflictsResolved: number,
  nowMillis: number,
  localOnlyMode = false
): SyncState {
  const safeQueue = Math.max(0, queueCount);
  const safeDead = Math.max(0, deadLetterCount);
  const pendingCount = safeQueue + safeDead;
  const stickyError = previous.stickyError === true && previous.status === 'ERROR';
  if (stickyError) {
    return {
      ...previous,
      status: 'ERROR',
      pendingCount,
      deadLetterCount: safeDead,
      conflictsResolved,
      lastError: previous.lastError || 'Sync error requires attention',
      stickyError: true,
      localOnlyMode
    };
  }
  const base = reconcileSyncMeta(
    { ...previous, conflictsResolved, stickyError: false },
    safeQueue,
    safeDead,
    { clearErrorFlags: true, clearStickyError: true }
  );
  if (pendingCount > 0) {
    return {
      ...base,
      status: safeDead > 0 ? 'ERROR' : 'OFFLINE_QUEUED',
      lastSyncedAtMillis: previous.lastSyncedAtMillis,
      lastError: safeDead > 0 ? (previous.lastError || 'Failed sync operations need retry') : '',
      stickyError: false,
      localOnlyMode
    };
  }
  if (localOnlyMode) {
    return {
      ...base,
      status: 'IDLE',
      pendingCount: 0,
      deadLetterCount: 0,
      lastSyncedAtMillis: previous.lastSyncedAtMillis,
      lastError: '',
      stickyError: false,
      localOnlyMode: true
    };
  }
  return {
    ...base,
    status: conflictsResolved > 0 ? 'CONFLICT_RESOLVED' : 'SYNCED',
    pendingCount: 0,
    deadLetterCount: 0,
    conflictsResolved,
    lastSyncedAtMillis: nowMillis,
    lastError: '',
    stickyError: false,
    localOnlyMode: false
  };
}

function atomicWriteFile(targetPath: string, data: string, mode?: number): void {
  const tmpPath = `${targetPath}.tmp.${process.pid}.${Date.now()}`;
  fs.writeFileSync(tmpPath, data, mode !== undefined ? { encoding: 'utf8', mode } : 'utf8');
  fs.renameSync(tmpPath, targetPath);
}

export function defaultDesktopWorkspace(): DesktopWorkspaceState {
  return {
    language: 'en',
    localOnlyPrivacyMode: false,
    aiConfig: {
      strategy: 'AUTO',
      fallbackEnabled: true,
      ollamaEndpoint: 'http://127.0.0.1:11434',
      ollamaModel: 'llama3.2:3b',
      geminiModel: 'gemini-3-flash-preview',
      timeoutMs: 30_000
    },
    books: [],
    questions: [],
    flashcards: [],
    notes: []
  };
}

export interface StoredAuthProfile {
  uid: string;
  email: string;
  displayName: string;
  expiresAtMillis: number;
}

export class DesktopVaultStore {
  private readonly authProfileFile: string;
  private readonly secretsFile: string;
  private readonly fallbackKeyFile: string;
  /** Failures recorded during this app process; stale persisted errors clear on restart. */
  private readonly sessionSyncErrors = new Map<string, string>();

  constructor(
    private readonly baseDir: string,
    private readonly safeStorage?: SafeStorageLike
  ) {
    fs.mkdirSync(baseDir, { recursive: true });
    this.authProfileFile = assertSafeChildPath(baseDir, 'auth_profile.json');
    this.secretsFile = assertSafeChildPath(baseDir, 'vault.enc.json');
    this.fallbackKeyFile = assertSafeChildPath(baseDir, 'vault.key');
  }

  private workspaceFileFor(uid?: string): string {
    const clean = normalizeScopeUid(uid);
    return assertSafeChildPath(this.baseDir, clean === 'guest' ? 'workspace.json' : `workspace_${clean}.json`);
  }

  private queueFileFor(uid?: string): string {
    return assertSafeChildPath(this.baseDir, `sync_queue_${normalizeScopeUid(uid)}.json`);
  }

  private deadFileFor(uid?: string): string {
    return assertSafeChildPath(this.baseDir, `sync_dead_${normalizeScopeUid(uid)}.json`);
  }

  private metaFileFor(uid?: string): string {
    return assertSafeChildPath(this.baseDir, `sync_meta_${normalizeScopeUid(uid)}.json`);
  }

  loadWorkspace(uid?: string): DesktopWorkspaceState {
    const wsPath = this.workspaceFileFor(uid);
    if (!fs.existsSync(wsPath)) return defaultDesktopWorkspace();
    try {
      const parsed = JSON.parse(fs.readFileSync(wsPath, 'utf8')) as Partial<DesktopWorkspaceState>;
      const def = defaultDesktopWorkspace();
      return {
        ...def,
        ...parsed,
        aiConfig: { ...def.aiConfig, ...(parsed.aiConfig ?? {}) }
      };
    } catch {
      return defaultDesktopWorkspace();
    }
  }

  saveWorkspace(state: DesktopWorkspaceState, uid?: string): void {
    atomicWriteFile(this.workspaceFileFor(uid), JSON.stringify(state, null, 2));
  }

  loadAuthSession(): AuthSession | null {
    if (!fs.existsSync(this.authProfileFile)) return null;
    try {
      const profile = JSON.parse(fs.readFileSync(this.authProfileFile, 'utf8')) as Partial<StoredAuthProfile>;
      if (!profile.uid) return null;
      const idToken = this.getSecret('firebase_id_token');
      const refreshToken = this.getSecret('firebase_refresh_token');
      if (!idToken && !refreshToken) return null;
      return {
        uid: profile.uid,
        email: profile.email ?? '',
        displayName: profile.displayName ?? '',
        idToken,
        refreshToken,
        expiresAtMillis: profile.expiresAtMillis ?? 0
      };
    } catch {
      return null;
    }
  }

  saveAuthSession(session: AuthSession | null): void {
    if (!session) {
      if (fs.existsSync(this.authProfileFile)) fs.unlinkSync(this.authProfileFile);
      this.setSecret('firebase_id_token', '');
      this.setSecret('firebase_refresh_token', '');
      return;
    }
    const profile: StoredAuthProfile = {
      uid: session.uid,
      email: session.email,
      displayName: session.displayName,
      expiresAtMillis: session.expiresAtMillis
    };
    atomicWriteFile(this.authProfileFile, JSON.stringify(profile, null, 2));
    this.setSecret('firebase_id_token', session.idToken);
    this.setSecret('firebase_refresh_token', session.refreshToken);
  }

  loadQueue(uid?: string): SyncOperation[] {
    const qPath = this.queueFileFor(uid);
    if (!fs.existsSync(qPath)) return [];
    const raw = fs.readFileSync(qPath, 'utf8');
    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) throw new Error('Queue is not an array');
      return parsed as SyncOperation[];
    } catch {
      // Quarantine corrupted queue rather than silently losing pending edits
      const corruptPath = assertSafeChildPath(
        this.baseDir,
        `sync_queue_${normalizeScopeUid(uid)}.corrupt.${Date.now()}.json`
      );
      atomicWriteFile(corruptPath, raw);
      if (fs.existsSync(qPath)) fs.unlinkSync(qPath);
      this.recordSyncFailure(
        `Sync queue JSON was corrupted and quarantined to ${path.basename(corruptPath)}.`,
        uid,
        { sticky: true }
      );
      return [];
    }
  }

  saveQueue(ops: SyncOperation[], uid?: string): void {
    atomicWriteFile(this.queueFileFor(uid), JSON.stringify(ops, null, 2));
  }

  loadDeadLetters(uid?: string): SyncOperation[] {
    const dPath = this.deadFileFor(uid);
    if (!fs.existsSync(dPath)) return [];
    try {
      const parsed = JSON.parse(fs.readFileSync(dPath, 'utf8'));
      return Array.isArray(parsed) ? (parsed as SyncOperation[]) : [];
    } catch {
      return [];
    }
  }

  saveDeadLetters(ops: SyncOperation[], uid?: string): void {
    const dPath = this.deadFileFor(uid);
    if (ops.length === 0) {
      if (fs.existsSync(dPath)) fs.unlinkSync(dPath);
    } else {
      atomicWriteFile(dPath, JSON.stringify(ops, null, 2));
    }
  }

  requeueDeadLetters(uid?: string): number {
    const dead = this.loadDeadLetters(uid);
    if (dead.length === 0) return 0;
    const queue = this.loadQueue(uid);
    const reset = dead.map((op) => ({ ...op, attempts: 0 }));
    this.saveQueue([...queue, ...reset], uid);
    this.saveDeadLetters([], uid);
    this.sessionSyncErrors.delete(normalizeScopeUid(uid));
    // Persist the reconciled queued state immediately so callers never keep a stale ERROR badge.
    this.saveSyncMeta(this.loadSyncMeta(uid), uid);
    return reset.length;
  }

  private queueCountFor(uid?: string): number {
    const qPath = this.queueFileFor(uid);
    if (!fs.existsSync(qPath)) return 0;
    try {
      const arr = JSON.parse(fs.readFileSync(qPath, 'utf8'));
      return Array.isArray(arr) ? arr.length : 0;
    } catch {
      return 0;
    }
  }

  loadSyncMeta(uid?: string): SyncState {
    const scope = normalizeScopeUid(uid);
    const qCount = this.queueCountFor(uid);
    const dead = this.loadDeadLetters(uid);
    const deadCount = dead.length;
    const mPath = this.metaFileFor(uid);
    const ws = this.loadWorkspace(uid);
    let parsed: Partial<SyncState> = {};
    if (fs.existsSync(mPath)) {
      try {
        parsed = JSON.parse(fs.readFileSync(mPath, 'utf8')) as Partial<SyncState>;
      } catch {
        parsed = {};
      }
    }
    const previous: SyncState = {
      status: normalizePersistedStatus(parsed.status),
      pendingCount: typeof parsed.pendingCount === 'number' ? parsed.pendingCount : 0,
      deadLetterCount: typeof parsed.deadLetterCount === 'number' ? parsed.deadLetterCount : 0,
      conflictsResolved: typeof parsed.conflictsResolved === 'number' ? parsed.conflictsResolved : 0,
      lastSyncedAtMillis: typeof parsed.lastSyncedAtMillis === 'number' ? parsed.lastSyncedAtMillis : 0,
      lastError: typeof parsed.lastError === 'string' ? parsed.lastError : '',
      localOnlyMode: ws.localOnlyPrivacyMode,
      stickyError: parsed.stickyError === true
    };
    const sessionError = this.sessionSyncErrors.get(scope);
    if (sessionError && !previous.lastError) previous.lastError = sessionError;
    if (deadCount > 0 && !previous.lastError) {
      previous.lastError = dead[0]?.lastError || 'Failed sync operations need retry';
    }
    return reconcileSyncMeta(previous, qCount, deadCount, {
      sessionError: sessionError !== undefined
    });
  }

  saveSyncMeta(meta: SyncState, uid?: string): void {
    const ws = this.loadWorkspace(uid);
    const queueCount = this.queueCountFor(uid);
    const dead = this.loadDeadLetters(uid);
    const deadCount = dead.length;
    const sticky = meta.stickyError === true;
    let status = normalizePersistedStatus(meta.status);
    let lastError = typeof meta.lastError === 'string' ? meta.lastError : '';
    if (deadCount > 0) {
      status = 'ERROR';
      lastError = lastError || dead[0]?.lastError || 'Failed sync operations need retry';
    } else if (sticky) {
      status = 'ERROR';
      lastError = lastError || 'Sync error requires attention';
    } else if (status === 'ERROR') {
      // Keep explicit session failure records; loadSyncMeta clears them once they are stale.
    } else if (queueCount > 0) {
      status = 'OFFLINE_QUEUED';
      lastError = '';
    } else if (status === 'OFFLINE_QUEUED' || status === 'SYNCING') {
      status = 'IDLE';
      lastError = '';
    } else {
      lastError = '';
    }
    const stored: SyncState = {
      ...meta,
      status,
      pendingCount: queueCount + deadCount,
      deadLetterCount: deadCount,
      lastError: status === 'ERROR' ? lastError : '',
      localOnlyMode: meta.localOnlyMode ?? ws.localOnlyPrivacyMode,
      stickyError: status === 'ERROR' && sticky
    };
    atomicWriteFile(this.metaFileFor(uid), JSON.stringify(stored, null, 2));
  }

  recordSyncFailure(
    message: string,
    uid?: string,
    options: { sticky?: boolean } = {}
  ): SyncState {
    const scope = normalizeScopeUid(uid);
    const msg = message || 'Cloud sync failed';
    this.sessionSyncErrors.set(scope, msg);
    const previous = this.loadSyncMeta(uid);
    this.saveSyncMeta(
      {
        ...previous,
        status: 'ERROR',
        lastError: msg,
        stickyError: options.sticky === true || previous.stickyError === true
      },
      uid
    );
    return this.loadSyncMeta(uid);
  }

  recordSyncSuccess(uid: string | undefined, conflictsResolved = 0, localOnlyMode = false): SyncState {
    this.sessionSyncErrors.delete(normalizeScopeUid(uid));
    const queue = this.loadQueue(uid);
    const dead = this.loadDeadLetters(uid);
    const previous = this.loadSyncMeta(uid);
    const next = buildCloudSyncSuccessMeta(
      {
        ...previous,
        lastError:
          dead.length > 0
            ? (dead[0]?.lastError || previous.lastError || 'Failed sync operations need retry')
            : previous.lastError
      },
      queue.length,
      dead.length,
      conflictsResolved,
      Date.now(),
      localOnlyMode
    );
    this.saveSyncMeta(next, uid);
    return this.loadSyncMeta(uid);
  }

  clearTransientSyncError(uid?: string): SyncState {
    this.sessionSyncErrors.delete(normalizeScopeUid(uid));
    const previous = this.loadSyncMeta(uid);
    const next = reconcileSyncMeta(
      previous,
      this.queueCountFor(uid),
      this.loadDeadLetters(uid).length,
      { clearErrorFlags: true }
    );
    this.saveSyncMeta(next, uid);
    return this.loadSyncMeta(uid);
  }

  enqueueOperation(op: SyncOperation, uid?: string): SyncState {
    const queue = this.loadQueue(uid).filter((existing) => {
      if (op.opType === 'SYNC_PREFS' && existing.opType === 'SYNC_PREFS') return false;
      if (op.opType === 'UPSERT_BOOK' && existing.opType === 'UPSERT_BOOK' && existing.entityId === op.entityId) return false;
      if (op.opType === 'SYNC_BOOK_PAGES' && existing.opType === 'SYNC_BOOK_PAGES' && existing.entityId === op.entityId) return false;
      if (op.opType === 'DELETE_BOOK' && existing.entityId === op.entityId && (existing.opType === 'UPSERT_BOOK' || existing.opType === 'SYNC_BOOK_PAGES')) {
        return false;
      }
      if (op.opType === 'DELETE_NOTE' && existing.entityId === op.entityId && existing.opType === 'UPSERT_NOTE') {
        return false;
      }
      return true;
    });
    queue.push(op);
    this.saveQueue(queue, uid);
    const deadCount = this.loadDeadLetters(uid).length;
    const ws = this.loadWorkspace(uid);
    const previous = this.loadSyncMeta(uid);
    const meta: SyncState = {
      ...previous,
      status: deadCount > 0 ? 'ERROR' : 'OFFLINE_QUEUED',
      pendingCount: queue.length + deadCount,
      deadLetterCount: deadCount,
      lastError: deadCount > 0 ? previous.lastError : '',
      localOnlyMode: ws.localOnlyPrivacyMode
    };
    this.saveSyncMeta(meta, uid);
    return this.loadSyncMeta(uid);
  }

  clearAccountData(uid?: string): void {
    for (const f of [
      this.workspaceFileFor(uid),
      this.queueFileFor(uid),
      this.deadFileFor(uid),
      this.metaFileFor(uid)
    ]) {
      if (fs.existsSync(f)) fs.unlinkSync(f);
    }
    this.sessionSyncErrors.delete(normalizeScopeUid(uid));
    this.saveAuthSession(null);
  }

  setSecret(keyName: string, plaintextValue: string): void {
    const cleanKey = keyName.replace(/[^a-zA-Z0-9_.-]/g, '_');
    const vault = this.readVaultMap();
    const val = plaintextValue.trim();
    if (!val) {
      delete vault[cleanKey];
    } else if (this.safeStorage?.isEncryptionAvailable()) {
      vault[cleanKey] = `dpapi:${this.safeStorage.encryptString(val).toString('base64')}`;
    } else {
      vault[cleanKey] = `gcm:${this.encryptGcm(val)}`;
    }
    atomicWriteFile(this.secretsFile, JSON.stringify(vault, null, 2), 0o600);
  }

  getSecret(keyName: string): string {
    const cleanKey = keyName.replace(/[^a-zA-Z0-9_.-]/g, '_');
    const raw = this.readVaultMap()[cleanKey];
    if (!raw) return '';
    try {
      if (raw.startsWith('dpapi:') && this.safeStorage?.isEncryptionAvailable()) {
        return this.safeStorage.decryptString(Buffer.from(raw.slice(6), 'base64'));
      }
      if (raw.startsWith('gcm:')) {
        return this.decryptGcm(raw.slice(4));
      }
      return '';
    } catch {
      return '';
    }
  }

  exportNonSecretJson(uid?: string): string {
    const ws = this.loadWorkspace(uid);
    return JSON.stringify(
      {
        exportedAtMillis: Date.now(),
        language: ws.language,
        localOnlyPrivacyMode: ws.localOnlyPrivacyMode,
        books: ws.books.map((b) => ({
          id: b.id,
          title: b.title,
          subjectName: b.subjectName,
          totalPages: b.totalPages,
          currentPage: b.currentPage,
          bookmarkedPages: b.bookmarkedPages,
          highlightsByPage: b.highlightsByPage
        })),
        notes: ws.notes,
        flashcards: ws.flashcards,
        questionsCount: ws.questions.length
      },
      null,
      2
    );
  }

  private readVaultMap(): Record<string, string> {
    if (!fs.existsSync(this.secretsFile)) return {};
    try {
      return JSON.parse(fs.readFileSync(this.secretsFile, 'utf8')) as Record<string, string>;
    } catch {
      return {};
    }
  }

  private getOrCreateFallbackKey(): Buffer {
    if (fs.existsSync(this.fallbackKeyFile)) {
      const b64 = fs.readFileSync(this.fallbackKeyFile, 'utf8').trim();
      const buf = Buffer.from(b64, 'base64');
      if (buf.length === 32) return buf;
    }
    const key = crypto.randomBytes(32);
    atomicWriteFile(this.fallbackKeyFile, key.toString('base64'), 0o600);
    return key;
  }

  private encryptGcm(plaintext: string): string {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.getOrCreateFallbackKey(), iv);
    const enc = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return Buffer.concat([iv, tag, enc]).toString('base64');
  }

  private decryptGcm(payloadB64: string): string {
    const buf = Buffer.from(payloadB64, 'base64');
    if (buf.length <= 28) return '';
    const iv = buf.subarray(0, 12);
    const tag = buf.subarray(12, 28);
    const enc = buf.subarray(28);
    const decipher = crypto.createDecipheriv('aes-256-gcm', this.getOrCreateFallbackKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(enc), decipher.final()]).toString('utf8');
  }
}
