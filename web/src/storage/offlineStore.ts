import type {
  AuthSession,
  Book,
  SoraWorkspaceState,
  SyncOperation,
  SyncState,
  SyncStatus,
  UserSettings
} from '../types/sora';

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

const STATE_KEY = 'sora_web_workspace_v1';
const QUEUE_KEY_PREFIX = 'sora_web_sync_queue_v2_';
const DEAD_KEY_PREFIX = 'sora_web_sync_dead_v2_';
const META_KEY_PREFIX = 'sora_web_sync_meta_v2_';
const SESSION_AUTH_KEY = 'sora_web_auth_session_v1';
const SECRET_MEM_PLACEHOLDER = '__mem__';

export interface StorageBackend {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

class MemoryStorage implements StorageBackend {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

function normalizeScopeUid(uid?: string): string {
  const clean = (uid ?? '').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  return clean || 'guest';
}

export function defaultSettings(): UserSettings {
  return {
    language: 'en',
    localOnlyPrivacyMode: false,
    updatedAtMillis: 0,
    aiConfig: {
      strategy: 'AUTO',
      fallbackEnabled: true,
      ollamaEndpoint: 'http://localhost:11434',
      ollamaModel: 'llama3.2:3b',
      geminiModel: 'gemini-3-flash-preview',
      geminiApiKey: '',
      timeoutMs: 30_000
    }
  };
}

export function defaultWorkspaceState(): SoraWorkspaceState {
  return {
    books: [],
    questions: [],
    flashcards: [],
    exams: [],
    notes: [],
    focusSessions: [],
    tasks: [],
    settings: defaultSettings()
  };
}

export const ConflictResolver = {
  mergeReadingPage(localPage: number, remotePage: number, localUpdated: number, remoteUpdated: number): { page: number; hadConflict: boolean } {
    const l = Math.max(1, localPage);
    const r = Math.max(1, remotePage);
    if (l === r) return { page: l, hadConflict: false };
    if (Math.abs(localUpdated - remoteUpdated) <= 1500) {
      return { page: Math.max(l, r), hadConflict: true };
    }
    return { page: remoteUpdated > localUpdated ? r : l, hadConflict: true };
  },

  mergeBookmarks(local: number[], remote: number[]): { merged: number[]; hadConflict: boolean } {
    const merged = Array.from(new Set([...local, ...remote].filter((n) => n >= 1))).sort((a, b) => a - b).slice(0, 500);
    const hadConflict = JSON.stringify(local.slice().sort()) !== JSON.stringify(remote.slice().sort());
    return { merged, hadConflict };
  },

  mergeBook(local: Book, remote: Book): { book: Book; hadConflict: boolean } {
    const p = this.mergeReadingPage(local.currentPage, remote.currentPage, local.lastUpdatedMillis, remote.lastUpdatedMillis);
    const bm = this.mergeBookmarks(local.bookmarkedPages, remote.bookmarkedPages);
    const hlMerged: Record<number, string[]> = { ...local.highlightsByPage };
    let hlConflict = false;
    for (const [k, vals] of Object.entries(remote.highlightsByPage)) {
      const pageNum = Number(k);
      const prev = hlMerged[pageNum] ?? [];
      const union = Array.from(new Set([...prev, ...vals]));
      if (union.length !== prev.length && prev.length > 0) hlConflict = true;
      hlMerged[pageNum] = union;
    }
    return {
      book: {
        ...local,
        currentPage: p.page,
        lastUpdatedMillis: Math.max(local.lastUpdatedMillis, remote.lastUpdatedMillis),
        bookmarkedPages: bm.merged,
        highlightsByPage: hlMerged
      },
      hadConflict: p.hadConflict || bm.hadConflict || hlConflict
    };
  }
};

export function createBrowserStorage(): StorageBackend {
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return new MemoryStorage();
}

export function createSessionStorage(): StorageBackend {
  if (typeof window !== 'undefined' && window.sessionStorage) {
    return window.sessionStorage;
  }
  return new MemoryStorage();
}

/**
 * Holds optional runtime Gemini API keys in JS memory ONLY (never localStorage, never workspace JSON, never synced).
 * Users who explicitly enter a key may optionally mirror it to ephemeral sessionStorage wrapped with a per-tab
 * non-extractable WebCrypto AES-GCM key (subject to standard browser XSS threat model; cleared on sign-out/tab close).
 */
export class WebSessionSecretStore {
  private readonly mem = new Map<string, string>();
  private wrapKey: CryptoKey | null = null;

  constructor(private readonly sessionStore: StorageBackend = createSessionStorage()) {}

  setMemorySecret(name: string, value: string): void {
    const clean = value.trim();
    if (!clean) this.mem.delete(name);
    else this.mem.set(name, clean);
  }

  getMemorySecret(name: string): string {
    return this.mem.get(name) ?? '';
  }

  async setEphemeralSessionSecret(name: string, value: string): Promise<void> {
    this.setMemorySecret(name, value);
    const clean = value.trim();
    if (!clean) {
      this.sessionStore.removeItem(`sora_ephemeral_${name}`);
      return;
    }
    if (typeof globalThis.crypto?.subtle === 'undefined') {
      return;
    }
    try {
      if (!this.wrapKey) {
        this.wrapKey = await globalThis.crypto.subtle.generateKey(
          { name: 'AES-GCM', length: 256 },
          false,
          ['encrypt', 'decrypt']
        );
      }
      const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
      const encoded = new TextEncoder().encode(clean);
      const cipher = new Uint8Array(
        await globalThis.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, this.wrapKey, encoded)
      );
      const combined = new Uint8Array(iv.length + cipher.length);
      combined.set(iv, 0);
      combined.set(cipher, iv.length);
      const b64 = btoa(String.fromCharCode(...combined));
      this.sessionStore.setItem(`sora_ephemeral_${name}`, `${SECRET_MEM_PLACEHOLDER}:${b64}`);
    } catch {
      // Memory-only remains active cleanly
    }
  }

  clearAll(): void {
    this.mem.clear();
    this.wrapKey = null;
    this.sessionStore.removeItem('sora_ephemeral_gemini_api_key');
  }
}

export class OfflineWorkspaceStore {
  private flushLocked = false;
  /** Failures recorded during this page/app session; stale disk errors are cleared on reload. */
  private readonly sessionSyncErrors = new Map<string, string>();

  constructor(
    private readonly storage: StorageBackend = createBrowserStorage(),
    private readonly sessionStorage: StorageBackend = createSessionStorage()
  ) {}

  private queueCountFor(uid?: string): number {
    const raw = this.storage.getItem(this.queueKey(uid));
    if (!raw) return 0;
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.length : 0;
    } catch {
      return 0;
    }
  }

  private workspaceKey(uid?: string): string {
    const clean = normalizeScopeUid(uid);
    return clean === 'guest' ? STATE_KEY : `${STATE_KEY}_${clean}`;
  }

  private queueKey(uid?: string): string {
    return `${QUEUE_KEY_PREFIX}${normalizeScopeUid(uid)}`;
  }

  private deadKey(uid?: string): string {
    return `${DEAD_KEY_PREFIX}${normalizeScopeUid(uid)}`;
  }

  private metaKey(uid?: string): string {
    return `${META_KEY_PREFIX}${normalizeScopeUid(uid)}`;
  }

  loadWorkspace(uid?: string): SoraWorkspaceState {
    try {
      const raw = this.storage.getItem(this.workspaceKey(uid));
      if (!raw) return defaultWorkspaceState();
      const parsed = JSON.parse(raw) as Partial<SoraWorkspaceState>;
      const def = defaultWorkspaceState();
      // Always strip any legacy plaintext geminiApiKey from localStorage
      const hadLegacyKey = Boolean(parsed.settings?.aiConfig?.geminiApiKey);
      const loaded: SoraWorkspaceState = {
        books: Array.isArray(parsed.books) ? parsed.books : [],
        questions: Array.isArray(parsed.questions) ? parsed.questions : [],
        flashcards: Array.isArray(parsed.flashcards) ? parsed.flashcards : [],
        exams: Array.isArray(parsed.exams) ? parsed.exams : [],
        notes: Array.isArray(parsed.notes) ? parsed.notes : [],
        focusSessions: Array.isArray(parsed.focusSessions) ? parsed.focusSessions : [],
        tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
        settings: {
          ...def.settings,
          ...(parsed.settings ?? {}),
          aiConfig: {
            ...def.settings.aiConfig,
            ...(parsed.settings?.aiConfig ?? {}),
            geminiApiKey: ''
          }
        }
      };
      if (hadLegacyKey) {
        this.saveWorkspace(loaded, uid);
      }
      return loaded;
    } catch {
      return defaultWorkspaceState();
    }
  }

  saveWorkspace(state: SoraWorkspaceState, uid?: string): void {
    // Strip runtime secrets before persisting to localStorage
    const sanitized: SoraWorkspaceState = {
      ...state,
      settings: {
        ...state.settings,
        aiConfig: {
          ...state.settings.aiConfig,
          geminiApiKey: ''
        }
      }
    };
    this.storage.setItem(this.workspaceKey(uid), JSON.stringify(sanitized));
  }

  loadAuthSession(): AuthSession | null {
    try {
      const raw = this.sessionStorage.getItem(SESSION_AUTH_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<AuthSession>;
      if (!parsed.uid || !parsed.idToken) return null;
      return {
        uid: parsed.uid,
        email: parsed.email ?? '',
        displayName: parsed.displayName ?? '',
        idToken: parsed.idToken,
        refreshToken: parsed.refreshToken ?? '',
        expiresAtMillis: parsed.expiresAtMillis ?? 0
      };
    } catch {
      return null;
    }
  }

  saveAuthSession(session: AuthSession | null): void {
    if (!session) {
      this.sessionStorage.removeItem(SESSION_AUTH_KEY);
      return;
    }
    this.sessionStorage.setItem(SESSION_AUTH_KEY, JSON.stringify(session));
  }

  loadQueue(uid?: string): SyncOperation[] {
    const key = this.queueKey(uid);
    const raw = this.storage.getItem(key);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) throw new Error('Queue is not an array');
      return parsed as SyncOperation[];
    } catch {
      // Preserve corrupt queue payload for diagnostics rather than silently dropping user edits
      const corruptKey = `sora_web_sync_corrupt_${normalizeScopeUid(uid)}_${Date.now()}`;
      this.storage.setItem(corruptKey, raw);
      this.storage.removeItem(key);
      this.recordSyncFailure(
        `Sync queue JSON was corrupted and quarantined (${corruptKey}).`,
        uid,
        { sticky: true }
      );
      return [];
    }
  }

  saveQueue(queue: SyncOperation[], uid?: string): void {
    this.storage.setItem(this.queueKey(uid), JSON.stringify(queue));
  }

  enqueueOperation(op: SyncOperation, uid?: string): SyncOperation[] {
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
    return queue;
  }

  loadDeadLetterQueue(uid?: string): SyncOperation[] {
    const raw = this.storage.getItem(this.deadKey(uid));
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as SyncOperation[]) : [];
    } catch {
      return [];
    }
  }

  saveDeadLetterQueue(ops: SyncOperation[], uid?: string): void {
    if (ops.length === 0) this.storage.removeItem(this.deadKey(uid));
    else this.storage.setItem(this.deadKey(uid), JSON.stringify(ops));
  }

  requeueDeadLetters(uid?: string): number {
    const dead = this.loadDeadLetterQueue(uid);
    if (dead.length === 0) return 0;
    const current = this.loadQueue(uid);
    const reset = dead.map((op) => ({ ...op, attempts: 0 }));
    this.saveQueue([...current, ...reset], uid);
    this.saveDeadLetterQueue([], uid);
    this.sessionSyncErrors.delete(normalizeScopeUid(uid));
    // Refresh cached metadata immediately so the UI does not keep showing stale ERROR after retry is queued.
    this.saveSyncMeta(this.loadSyncMeta(uid), uid);
    return reset.length;
  }

  loadSyncMeta(uid?: string): SyncState {
    const scope = normalizeScopeUid(uid);
    const queueCount = this.queueCountFor(uid);
    const dead = this.loadDeadLetterQueue(uid);
    const deadCount = dead.length;
    let previous: SyncState;
    try {
      const raw = this.storage.getItem(this.metaKey(uid));
      const parsed = raw ? (JSON.parse(raw) as Partial<SyncState>) : {};
      previous = {
        status: normalizePersistedStatus(parsed.status),
        pendingCount: typeof parsed.pendingCount === 'number' ? parsed.pendingCount : 0,
        deadLetterCount: typeof parsed.deadLetterCount === 'number' ? parsed.deadLetterCount : 0,
        conflictsResolved: typeof parsed.conflictsResolved === 'number' ? parsed.conflictsResolved : 0,
        lastSyncedAtMillis: typeof parsed.lastSyncedAtMillis === 'number' ? parsed.lastSyncedAtMillis : 0,
        lastError: typeof parsed.lastError === 'string' ? parsed.lastError : '',
        localOnlyMode: Boolean(parsed.localOnlyMode),
        stickyError: parsed.stickyError === true
      };
    } catch {
      previous = {
        status: 'IDLE',
        pendingCount: 0,
        deadLetterCount: 0,
        conflictsResolved: 0,
        lastSyncedAtMillis: 0,
        lastError: '',
        localOnlyMode: false,
        stickyError: false
      };
    }
    const sessionError = this.sessionSyncErrors.get(scope);
    if (sessionError && !previous.lastError) previous.lastError = sessionError;
    if (deadCount > 0 && !previous.lastError) {
      previous.lastError = dead[0]?.lastError || 'Failed sync operations need retry';
    }
    return reconcileSyncMeta(previous, queueCount, deadCount, {
      sessionError: sessionError !== undefined
    });
  }

  saveSyncMeta(meta: SyncState, uid?: string): void {
    const queueCount = this.queueCountFor(uid);
    const dead = this.loadDeadLetterQueue(uid);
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
      stickyError: status === 'ERROR' && sticky
    };
    this.storage.setItem(this.metaKey(uid), JSON.stringify(stored));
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
    const failed: SyncState = {
      ...previous,
      status: 'ERROR',
      lastError: msg,
      stickyError: options.sticky === true || previous.stickyError === true
    };
    this.saveSyncMeta(failed, uid);
    return this.loadSyncMeta(uid);
  }

  recordSyncSuccess(uid: string | undefined, conflictsResolved = 0, localOnlyMode = false): SyncState {
    this.sessionSyncErrors.delete(normalizeScopeUid(uid));
    const queue = this.loadQueue(uid);
    const dead = this.loadDeadLetterQueue(uid);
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
      this.loadDeadLetterQueue(uid).length,
      { clearErrorFlags: true }
    );
    this.saveSyncMeta(next, uid);
    return this.loadSyncMeta(uid);
  }

  exportNonSecretJson(state: SoraWorkspaceState): string {
    const sanitized = {
      exportedAtMillis: Date.now(),
      language: state.settings.language,
      localOnlyPrivacyMode: state.settings.localOnlyPrivacyMode,
      books: state.books.map((b) => ({
        id: b.id,
        title: b.title,
        subjectName: b.subjectName,
        totalPages: b.totalPages,
        currentPage: b.currentPage,
        bookmarkedPages: b.bookmarkedPages,
        highlightsByPage: b.highlightsByPage
      })),
      notes: state.notes,
      flashcards: state.flashcards,
      exams: state.exams
    };
    return JSON.stringify(sanitized, null, 2);
  }

  clearAccountQueues(uid?: string): void {
    this.storage.removeItem(this.queueKey(uid));
    this.storage.removeItem(this.deadKey(uid));
    this.storage.removeItem(this.metaKey(uid));
    this.sessionSyncErrors.delete(normalizeScopeUid(uid));
  }

  clearAll(uid?: string): void {
    this.storage.removeItem(this.workspaceKey(uid));
    this.clearAccountQueues(uid);
    if (!uid || uid === 'guest') {
      this.storage.removeItem(STATE_KEY);
      this.clearAccountQueues('guest');
    }
    this.saveAuthSession(null);
  }

  tryAcquireFlushLock(): boolean {
    if (this.flushLocked) return false;
    this.flushLocked = true;
    return true;
  }

  releaseFlushLock(): void {
    this.flushLocked = false;
  }
}

export async function flushSyncQueueWithRetry(
  store: OfflineWorkspaceStore,
  executor: (op: SyncOperation) => Promise<void>,
  isOnline: boolean,
  localOnlyPrivacyMode: boolean,
  maxAttempts = 4,
  uid?: string
): Promise<SyncState> {
  if (!store.tryAcquireFlushLock()) {
    return store.loadSyncMeta(uid);
  }
  try {
    const queue = store.loadQueue(uid);
    const prevDead = store.loadDeadLetterQueue(uid);

    if (localOnlyPrivacyMode || !isOnline) {
      // Pausing offline/local-only is not a fresh error: clear session errors and stale badges,
      // while keeping dead-letter failures and sticky corruption warnings visible.
      const cleaned = store.clearTransientSyncError(uid);
      const paused: SyncState = {
        ...cleaned,
        pendingCount: queue.length + prevDead.length,
        deadLetterCount: prevDead.length,
        localOnlyMode: localOnlyPrivacyMode
      };
      store.saveSyncMeta(paused, uid);
      return store.loadSyncMeta(uid);
    }

    const activeRemaining: SyncOperation[] = [];
    const newlyDead: SyncOperation[] = [...prevDead];

    for (const op of queue) {
      let sent = false;
      let attempt = op.attempts;
      let errMsg = '';
      while (attempt < maxAttempts && !sent) {
        try {
          await executor(op);
          sent = true;
        } catch (err) {
          attempt++;
          errMsg = err instanceof Error ? err.message : 'Sync retry failed';
        }
      }
      if (!sent) {
        const failedOp: SyncOperation = { ...op, attempts: attempt, lastError: errMsg };
        if (attempt >= maxAttempts) {
          newlyDead.push(failedOp);
        } else {
          activeRemaining.push(failedOp);
        }
      }
    }

    store.saveQueue(activeRemaining, uid);
    store.saveDeadLetterQueue(newlyDead, uid);

    // Reconciliation derives ERROR from dead letters, OFFLINE_QUEUED from pending work,
    // and SYNCED only when the queue is truly empty, clearing any previous cached error.
    return store.recordSyncSuccess(uid, 0, false);
  } finally {
    store.releaseFlushLock();
  }
}
