import { describe, expect, it } from 'vitest';
import {
  OfflineWorkspaceStore,
  defaultWorkspaceState,
  type AsyncKeyValueBackend
} from '../src/storage/offlineStore';
import type { SoraWorkspaceState } from '../src/types/sora';

const LEGACY_KEY = 'sora_web_workspace_v1';

function createLocalBackend() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => { map.set(key, value); },
    removeItem: (key: string) => { map.delete(key); },
    map
  };
}

function createAsyncBackend(options: { failGet?: boolean; failSet?: boolean; delaySetMs?: number } = {}) {
  const map = new Map<string, string>();
  const setCalls: string[] = [];
  const backend: AsyncKeyValueBackend = {
    async get(key) {
      if (options.failGet) throw new Error('idb read boom');
      return map.get(key) ?? null;
    },
    async set(key, value) {
      setCalls.push(value);
      if (options.delaySetMs) await new Promise((resolve) => setTimeout(resolve, options.delaySetMs));
      if (options.failSet) throw new Error('idb write boom');
      map.set(key, value);
    },
    async remove(key) {
      map.delete(key);
    }
  };
  return { backend, map, setCalls };
}

function makeStore(async: AsyncKeyValueBackend | null) {
  const local = createLocalBackend();
  const store = new OfflineWorkspaceStore(local, createLocalBackend(), async);
  return { store, local };
}

function richState(): SoraWorkspaceState {
  const state = defaultWorkspaceState();
  state.settings.themeMode = 'LIGHT';
  state.settings.tutorApproach = 'EXAM_PREP';
  state.settings.aiConfig.geminiApiKey = 'AIzaMustNeverPersist';
  state.studyArtifacts = [{
    id: 'sa1', bookId: 'b1', bookTitle: 'Book', kind: 'STUDY_GUIDE', title: 'Guide', contentMarkdown: '# Guide',
    sourcePages: [1], generationMode: 'SOURCE', createdAtMillis: 1, updatedAtMillis: 1
  }];
  state.classrooms = [{
    id: 'cl1', bookId: 'b1', title: 'Class', description: '', createdAtMillis: 1, generationMode: 'SOURCE_GUIDED', lessons: [], completedLessonIds: []
  }];
  state.tutorConversations = [{ id: 'tc1', title: 'Tutor', updatedAtMillis: 1, turns: [{ role: 'student', text: 'hi', atMillis: 1 }] }];
  return state;
}

describe('persistent (IndexedDB-style) workspace storage', () => {
  it('round-trips the full workspace, including optional collections, and never persists the Gemini key', async () => {
    const { backend, map } = createAsyncBackend();
    const { store, local } = makeStore(backend);

    await store.saveWorkspacePersistent(richState());
    expect(map.get(LEGACY_KEY)).not.toContain('AIzaMustNeverPersist');
    expect(local.map.size).toBe(0);

    const loaded = await store.loadWorkspacePersistent();
    expect(loaded.settings).toMatchObject({ themeMode: 'LIGHT', tutorApproach: 'EXAM_PREP' });
    expect(loaded.settings.aiConfig.geminiApiKey).toBe('');
    expect(loaded.studyArtifacts?.map((a) => a.id)).toEqual(['sa1']);
    expect(loaded.classrooms?.map((c) => c.id)).toEqual(['cl1']);
    expect(loaded.tutorConversations?.[0].turns).toHaveLength(1);
  });

  it('migrates a legacy localStorage workspace, fills new settings, and removes the legacy copy only after success', async () => {
    const { backend, map } = createAsyncBackend();
    const { store, local } = makeStore(backend);
    const legacy = {
      books: [], questions: [], flashcards: [], exams: [], notes: [],
      settings: { language: 'ar', localOnlyPrivacyMode: true, updatedAtMillis: 7, aiConfig: { geminiApiKey: 'AIzaLegacy' } }
    };
    local.map.set(LEGACY_KEY, JSON.stringify(legacy));

    const loaded = await store.loadWorkspacePersistent();
    expect(loaded.settings).toMatchObject({ language: 'ar', localOnlyPrivacyMode: true, themeMode: 'DARK', tutorApproach: 'SOCRATIC' });
    expect(loaded.settings.aiConfig.geminiApiKey).toBe('');
    expect(map.has(LEGACY_KEY)).toBe(true);
    expect(map.get(LEGACY_KEY)).not.toContain('AIzaLegacy');
    expect(local.map.has(LEGACY_KEY)).toBe(false);
  });

  it('keeps the legacy copy when the migration write fails', async () => {
    const { backend } = createAsyncBackend({ failSet: true });
    const { store, local } = makeStore(backend);
    local.map.set(LEGACY_KEY, JSON.stringify({ books: [], settings: { language: 'ar' } }));
    const loaded = await store.loadWorkspacePersistent();
    expect(loaded.settings.language).toBe('ar');
    expect(local.map.has(LEGACY_KEY)).toBe(true);
  });

  it('replaces invalid persisted theme/tutor values with defaults', async () => {
    const { backend, map } = createAsyncBackend();
    const { store } = makeStore(backend);
    map.set(LEGACY_KEY, JSON.stringify({ settings: { themeMode: 'PURPLE', tutorApproach: 'YELLING' } }));
    const loaded = await store.loadWorkspacePersistent();
    expect(loaded.settings).toMatchObject({ themeMode: 'DARK', tutorApproach: 'SOCRATIC' });
  });

  it('preserves Studio, Classroom and Tutor data through the synchronous localStorage path too', () => {
    const { store, local } = makeStore(null);
    store.saveWorkspace(richState());
    const loaded = store.loadWorkspace();
    expect(loaded.studyArtifacts).toHaveLength(1);
    expect(loaded.classrooms).toHaveLength(1);
    expect(loaded.tutorConversations).toHaveLength(1);
    expect(local.map.get(LEGACY_KEY)).not.toContain('AIzaMustNeverPersist');
  });

  it('rejects on real storage failures so callers can fall back', async () => {
    const readFail = makeStore(createAsyncBackend({ failGet: true }).backend).store;
    await expect(readFail.loadWorkspacePersistent()).rejects.toThrow('idb read boom');

    const writeFail = makeStore(createAsyncBackend({ failSet: true }).backend).store;
    await expect(writeFail.saveWorkspacePersistent(defaultWorkspaceState())).rejects.toThrow('idb write boom');
  });

  it('quarantines an unreadable record instead of silently overwriting it', async () => {
    const { backend, map } = createAsyncBackend();
    const { store } = makeStore(backend);
    map.set(LEGACY_KEY, '{not json');
    const loaded = await store.loadWorkspacePersistent();
    expect(loaded.books).toEqual([]);
    expect(Array.from(map.keys()).some((key) => key.startsWith(`${LEGACY_KEY}__corrupt_`))).toBe(true);
    expect(map.has(LEGACY_KEY)).toBe(false);
  });

  it('orders and coalesces rapid saves so the newest state always wins', async () => {
    const { backend, map, setCalls } = createAsyncBackend({ delaySetMs: 5 });
    const { store } = makeStore(backend);
    const saves: Array<Promise<void>> = [];
    for (let index = 1; index <= 6; index++) {
      const state = defaultWorkspaceState();
      state.settings.updatedAtMillis = index;
      saves.push(store.saveWorkspacePersistent(state));
    }
    await Promise.all(saves);
    expect(JSON.parse(map.get(LEGACY_KEY) ?? '{}').settings.updatedAtMillis).toBe(6);
    expect(setCalls.length).toBeLessThan(6);
  });

  it('clear removes both stores and a write still in flight cannot resurrect the data', async () => {
    const { backend, map } = createAsyncBackend({ delaySetMs: 5 });
    const { store, local } = makeStore(backend);
    local.map.set(LEGACY_KEY, '{}');
    const pending = store.saveWorkspacePersistent(richState());
    await store.clearWorkspacePersistent();
    await pending;
    expect(map.has(LEGACY_KEY)).toBe(false);
    expect(local.map.has(LEGACY_KEY)).toBe(false);
    expect((await store.loadWorkspacePersistent()).books).toEqual([]);
  });

  it('isolates saved workspaces per signed-in user', async () => {
    const { backend } = createAsyncBackend();
    const { store } = makeStore(backend);
    const a = defaultWorkspaceState();
    a.settings.language = 'ar';
    await store.saveWorkspacePersistent(a, 'uid_A');
    expect((await store.loadWorkspacePersistent('uid_A')).settings.language).toBe('ar');
    expect((await store.loadWorkspacePersistent('uid_B')).settings.language).toBe('en');
    expect((await store.loadWorkspacePersistent()).settings.language).toBe('en');
  });

  it('falls back to localStorage when IndexedDB is unavailable', async () => {
    const { store, local } = makeStore(null);
    await store.saveWorkspacePersistent(richState());
    expect(local.map.has(LEGACY_KEY)).toBe(true);
    expect((await store.loadWorkspacePersistent()).settings.themeMode).toBe('LIGHT');
    await store.clearWorkspacePersistent();
    expect(local.map.has(LEGACY_KEY)).toBe(false);
  });
});
