import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  generateWithRouter,
  testGeminiConnection,
  testOllamaConnection,
  validateOllamaEndpoint
} from './ai/aiRouter';
import type { RevisionPlanResult } from './ai/studyAssistant';
import { computeStudyAnalytics, selectQuestionsForTopicPractice } from './engine/analyticsEngine';
import { buildAdaptiveLearningPlan, type AdaptiveAction } from './engine/adaptiveLearning';
import { buildKnowledgeGapRadar } from './engine/knowledgeGapRadar';
import { createAiFindingNote, createFlashcardsFromQuestions } from './engine/learningBridge';
import { createClassroomReflectionNote, generateInteractiveClassroom, prepareSourceQuestionsForBank } from './engine/classroomEngine';
import type { ExportDocType } from './engine/pdfExporter';
import { extractPdfTextFromArrayBuffer } from './engine/pdfExtractor';

const loadAiAssistantPanel = () => import('./components/AiAssistantPanel');
const loadAnalyticsSection = () => import('./components/AnalyticsSection');
const loadOwnerDashboard = () => import('./components/OwnerDashboard');
const loadExportPreviewModal = () => import('./components/ExportPreviewModal');
const loadKnowledgeUniverse = () => import('./components/KnowledgeUniverse');
const loadInteractiveClassroom = () => import('./components/InteractiveClassroom');

const AiAssistantPanel = lazy(() => loadAiAssistantPanel().then((m) => ({ default: m.AiAssistantPanel })));
const AnalyticsSection = lazy(() => loadAnalyticsSection().then((m) => ({ default: m.AnalyticsSection })));
const OwnerDashboard = lazy(() => loadOwnerDashboard().then((m) => ({ default: m.OwnerDashboard })));
const ExportPreviewModal = lazy(() => loadExportPreviewModal().then((m) => ({ default: m.ExportPreviewModal })));
const KnowledgeUniverse = lazy(() => loadKnowledgeUniverse().then((m) => ({ default: m.KnowledgeUniverse })));
const InteractiveClassroom = lazy(() => loadInteractiveClassroom().then((m) => ({ default: m.InteractiveClassroom })));
import { createStudyArtifact, generateAiStudyArtifact, type AiStudyArtifactKind, type StudyArtifact, type StudyArtifactKind } from './engine/studyStudio';
import {
  evaluateAnswerOffline,
  getFlashcardsForReview,
  nextSm2Schedule,
  parseUploadedTextBook,
  recordQuestionOutcome,
  recordQuestionResponse
} from './engine/textbookEngine';
import { retrievePassagesHybrid } from './engine/semanticRetrieval';
import { applyDocumentDirection, t } from './i18n/translations';
import {
  ConflictResolver,
  OfflineWorkspaceStore,
  WebSessionSecretStore,
  flushSyncQueueWithRetry
} from './storage/offlineStore';
import {
  FirebaseSyncError,
  deleteAllCloudUserData,
  deleteFirebaseAccount,
  ensureFreshSession,
  ensureUserProfile,
  isFirebaseSyncConfigured,
  pullWorkspaceFromFirestore,
  pushSyncOperationToFirestore,
  readFirebaseWebEnv,
  signInWithEmail,
  signUpWithEmail
} from './sync/firebaseBridge';
import type {
  AiStrategy,
  AnswerEvaluation,
  AppLanguage,
  AuthSession,
  Book,
  BookPage,
  ExamRecord,
  Flashcard,
  FocusSession,
  PlannerTask,
  QuestionItem,
  RetrievedPassage,
  SavedStudyArtifact,
  SoraWorkspaceState,
  SyncOperation
} from './types/sora';

type NavTab =
  | 'dashboard'
  | 'analytics'
  | 'library'
  | 'reader'
  | 'exams'
  | 'flashcards'
  | 'notes'
  | 'universe'
  | 'classroom'
  | 'toolbox'
  | 'security'
  | 'owner';

const store = new OfflineWorkspaceStore();
const secretStore = new WebSessionSecretStore();
const FIRESTORE_PAGE_CHUNK_SIZE = 200;

const STUDIO_KIND_LABEL: Record<SavedStudyArtifact['kind'], [string, string]> = {
  STUDY_GUIDE: ['Study guide', 'دليل دراسة'],
  QUESTION_BANK: ['Question bank', 'بنك أسئلة'],
  FLASHCARD_SHEET: ['Flashcard sheet', 'ورقة بطاقات'],
  PRACTICE_QUIZ: ['Practice quiz', 'اختبار تدريبي'],
  GLOSSARY: ['Glossary', 'مسرد مصطلحات'],
  LESSON_PLAN: ['Lesson plan', 'خطة درس'],
  COMPARISON_TABLE: ['Comparison table', 'جدول مقارنة']
};

function hasOwnerClaim(idToken?: string): boolean {
  if (!idToken) return false;
  try {
    const part = idToken.split('.')[1];
    if (!part) return false;
    const normalized = part.replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=')));
    return payload.owner === true;
  } catch {
    return false;
  }
}

/**
 * Deterministic recursive-descent arithmetic evaluator (+ - * / ^ and parentheses).
 * Never uses eval() or Function().
 */
export function evaluateMathExpression(expr: string): string {
  const input = expr.replace(/\s+/g, '');
  if (!input || /[^0-9+\-*/^().]/.test(input)) return 'Invalid expression';

  let pos = 0;

  function parseExpression(): number {
    let val = parseTerm();
    while (pos < input.length && (input[pos] === '+' || input[pos] === '-')) {
      const op = input[pos++];
      const rhs = parseTerm();
      val = op === '+' ? val + rhs : val - rhs;
    }
    return val;
  }

  function parseTerm(): number {
    let val = parsePower();
    while (pos < input.length && (input[pos] === '*' || input[pos] === '/')) {
      const op = input[pos++];
      const rhs = parsePower();
      if (op === '/') {
        if (rhs === 0) throw new Error('Division by zero');
        val /= rhs;
      } else {
        val *= rhs;
      }
    }
    return val;
  }

  function parsePower(): number {
    const base = parseUnary();
    if (pos < input.length && input[pos] === '^') {
      pos++;
      const exp = parsePower();
      return Math.pow(base, exp);
    }
    return base;
  }

  function parseUnary(): number {
    if (input[pos] === '+') {
      pos++;
      return parseUnary();
    }
    if (input[pos] === '-') {
      pos++;
      return -parseUnary();
    }
    return parsePrimary();
  }

  function parsePrimary(): number {
    if (input[pos] === '(') {
      pos++;
      const inner = parseExpression();
      if (input[pos] !== ')') throw new Error('Unbalanced parentheses');
      pos++;
      return inner;
    }
    const start = pos;
    let seenDot = false;
    while (pos < input.length && ((input[pos] >= '0' && input[pos] <= '9') || input[pos] === '.')) {
      if (input[pos] === '.') {
        if (seenDot) throw new Error('Multiple decimals');
        seenDot = true;
      }
      pos++;
    }
    if (start === pos) throw new Error('Expected number');
    const num = Number(input.slice(start, pos));
    if (!Number.isFinite(num)) throw new Error('Invalid number');
    return num;
  }

  try {
    const result = parseExpression();
    if (pos !== input.length || !Number.isFinite(result)) return 'Invalid expression';
    return String(Math.round(result * 100000) / 100000);
  } catch {
    return 'Invalid expression';
  }
}

export default function WorkspaceApp({ onExitToHome, onSignOut }: { onExitToHome?: () => void; onSignOut?: () => void }) {
  const [authSession, setAuthSession] = useState<AuthSession | null>(() => store.loadAuthSession());
  const [workspace, setWorkspace] = useState<SoraWorkspaceState>(() =>
    store.loadWorkspace(store.loadAuthSession()?.uid)
  );
  const [syncState, setSyncState] = useState(() => store.loadSyncMeta(store.loadAuthSession()?.uid));
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [selectedBookId, setSelectedBookId] = useState<string>(
    () => store.loadWorkspace(store.loadAuthSession()?.uid).books[0]?.id ?? ''
  );
  const workspaceScopeRef = useRef<string | null>(null);
  const [banner, setBanner] = useState<string>('');
  const [pendingDeleteBookId, setPendingDeleteBookId] = useState<string | null>(null);

  // Ephemeral runtime Gemini API key (memory / optional WebCrypto sessionStorage, NEVER localStorage)
  const [geminiKeyInput, setGeminiKeyInput] = useState<string>(() => secretStore.getMemorySecret('gemini_api_key'));
  const [aiStatusMsg, setAiStatusMsg] = useState<string>('');

  // Auth form state
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authDisplayName, setAuthDisplayName] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  // Library upload form
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadSubject, setUploadSubject] = useState('Physics');
  const [uploadRawText, setUploadRawText] = useState('');
  const [extractedPdfPages, setExtractedPdfPages] = useState<BookPage[] | undefined>(undefined);
  const [pdfProgress, setPdfProgress] = useState<{ processed: number; total: number } | null>(null);

  // Reader & Full-Book Q&A / Analysis
  const [highlightInput, setHighlightInput] = useState('');
  const [qaQuery, setQaQuery] = useState('');
  const [qaReply, setQaReply] = useState('');
  const [qaPassages, setQaPassages] = useState<RetrievedPassage[]>([]);
  const [qaBusy, setQaBusy] = useState(false);
  const [fullAnalysisBusy, setFullAnalysisBusy] = useState(false);
  const fullAnalysisCancelledRef = useRef(false);

  // Exam engine UI
  const [examChapters, setExamChapters] = useState<number[]>([]);
  const [examTypes, setExamTypes] = useState<string[]>([]);
  const [activeExamId, setActiveExamId] = useState<string | null>(null);
  const [examAnswers, setExamAnswers] = useState<Record<string, string>>({});

  // Flashcard UI
  const [cardIdx, setCardIdx] = useState(0);
  const [dueCardsOnly, setDueCardsOnly] = useState(true);
  const [cardFlipped, setCardFlipped] = useState(false);
  const [newCardFront, setNewCardFront] = useState('');
  const [newCardBack, setNewCardBack] = useState('');

  // Notes UI
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [focusedNoteId, setFocusedNoteId] = useState<string | null>(null);

  // Toolbox & Expansion Modals UI
  const [calcExpr, setCalcExpr] = useState('(12 + 8) * 3.5');
  const [calcOutput, setCalcOutput] = useState('70');
  const [studioKind, setStudioKind] = useState<StudyArtifactKind | AiStudyArtifactKind>('STUDY_GUIDE');
  const [studioArtifact, setStudioArtifact] = useState<StudyArtifact | null>(null);
  const [studioArtifactId, setStudioArtifactId] = useState<string | null>(null);
  const [studioBusy, setStudioBusy] = useState(false);
  const [studioError, setStudioError] = useState('');
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportInitialDocType, setExportInitialDocType] = useState<ExportDocType>('STUDY_PROGRESS_REPORT');
  const [aiPanelOpen, setAiPanelOpen] = useState(false);
  const [classroomTutorPrompt, setClassroomTutorPrompt] = useState('');
  const [researchSeedPrompt, setResearchSeedPrompt] = useState('');
  const [latestRevisionPlan, setLatestRevisionPlan] = useState<RevisionPlanResult | null>(null);

  const lang = workspace.settings.language;
  const ar = lang === 'ar';
  const currentUid = authSession?.uid;
  const firebaseEnv = useMemo(() => readFirebaseWebEnv(), []);
  const aiGatewayBaseUrl = (import.meta.env.VITE_SORA_AI_GATEWAY_URL ?? '').trim();
  const firebaseConfigured = isFirebaseSyncConfigured(firebaseEnv);
  const analyticsReport = useMemo(() => computeStudyAnalytics(workspace), [workspace]);
  const adaptivePlan = useMemo(
    () => buildAdaptiveLearningPlan({
      books: workspace.books,
      questions: workspace.questions,
      flashcards: workspace.flashcards
    }),
    [workspace.books, workspace.questions, workspace.flashcards]
  );
  const gapRadar = useMemo(
    () => buildKnowledgeGapRadar({ plan: adaptivePlan, books: workspace.books }),
    [adaptivePlan, workspace.books]
  );

  useEffect(() => {
    document.documentElement.dataset.theme = workspace.settings.themeMode.toLowerCase();
  }, [workspace.settings.themeMode]);

  useEffect(() => {
    const prefetch = () => {
      void loadAnalyticsSection();
      void loadAiAssistantPanel();
      void loadExportPreviewModal();
      void loadKnowledgeUniverse();
      void loadInteractiveClassroom();
    };
    const w = window as unknown as {
      requestIdleCallback?: (cb: () => void) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(prefetch);
      return () => w.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(prefetch, 1800);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const scope = currentUid ?? 'guest';
    if (workspaceScopeRef.current === scope) return;
    let cancelled = false;
    void store.loadWorkspacePersistent(currentUid).then((loaded) => {
      if (cancelled) return;
      workspaceScopeRef.current = scope;
      setWorkspace(loaded);
      setSelectedBookId(loaded.books[0]?.id ?? '');
    }).catch((error: unknown) => {
      if (cancelled) return;
      workspaceScopeRef.current = scope;
      setBanner(`Offline workspace load failed: ${error instanceof Error ? error.message : 'storage unavailable'}`);
    });
    return () => { cancelled = true; };
  }, [currentUid]);

  useEffect(() => {
    applyDocumentDirection(lang);
    if (workspaceScopeRef.current !== (currentUid ?? 'guest')) return;
    void store.saveWorkspacePersistent(workspace, currentUid).catch((error: unknown) => {
      setBanner(`Local save failed: ${error instanceof Error ? error.message : 'storage unavailable'}`);
    });
  }, [lang, workspace, currentUid]);

  useEffect(() => {
    setSyncState(store.loadSyncMeta(currentUid));
  }, [currentUid]);

  useEffect(() => {
    if (activeTab !== 'notes') setFocusedNoteId(null);
  }, [activeTab]);

  useEffect(() => {
    if (activeTab !== 'notes' || !focusedNoteId) return;
    const target = document.getElementById(`note-card-${focusedNoteId}`);
    target?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [activeTab, focusedNoteId, workspace.notes]);

  const selectedBook: Book | undefined = useMemo(
    () => workspace.books.find((b) => b.id === selectedBookId) ?? workspace.books[0],
    [workspace.books, selectedBookId]
  );

  const openExportDialog = (docType: ExportDocType) => {
    setExportInitialDocType(docType);
    setExportModalOpen(true);
  };

  const enqueueSync = (opType: SyncOperation['opType'], entityId: string, payload: unknown) => {
    const queue = store.enqueueOperation(
      {
        id: `op_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        opType,
        entityId,
        payloadJson: JSON.stringify(payload),
        createdAtMillis: Date.now(),
        attempts: 0,
        lastError: ''
      },
      currentUid
    );
    const deadCount = store.loadDeadLetterQueue(currentUid).length;
    const nextMeta = {
      ...store.loadSyncMeta(currentUid),
      status: deadCount > 0 ? ('ERROR' as const) : ('OFFLINE_QUEUED' as const),
      pendingCount: queue.length + deadCount,
      deadLetterCount: deadCount,
      localOnlyMode: workspace.settings.localOnlyPrivacyMode
    };
    store.saveSyncMeta(nextMeta, currentUid);
    setSyncState(nextMeta);
  };

  const mergeWorkspaceStates = (
    base: SoraWorkspaceState,
    remote: Awaited<ReturnType<typeof pullWorkspaceFromFirestore>>
  ): { merged: SoraWorkspaceState; conflicts: number } => {
    let conflicts = 0;
    const bookMap = new Map(base.books.map((b) => [b.id, b]));
    for (const rb of remote.books) {
      const lb = bookMap.get(rb.id);
      if (!lb) {
        bookMap.set(rb.id, rb);
      } else {
        const merged = ConflictResolver.mergeBook(lb, rb);
        if (merged.hadConflict) conflicts++;
        bookMap.set(rb.id, merged.book);
      }
    }

    const noteMap = new Map(base.notes.map((n) => [n.id, n]));
    for (const rn of remote.notes) {
      const ln = noteMap.get(rn.id);
      if (!ln || rn.updatedAtMillis > ln.updatedAtMillis) {
        if (ln && rn.contentMarkdown !== ln.contentMarkdown) conflicts++;
        noteMap.set(rn.id, rn);
      }
    }

    const examMap = new Map(base.exams.map((e) => [e.id, e]));
    for (const re of remote.exams) {
      if (!examMap.has(re.id)) examMap.set(re.id, re);
    }

    const flashcardMap = new Map(base.flashcards.map((card) => [card.id, card]));
    for (const remoteCard of remote.flashcards) {
      const localCard = flashcardMap.get(remoteCard.id);
      if (!localCard) {
        flashcardMap.set(remoteCard.id, remoteCard);
      } else if ((remoteCard.lastReviewedAtMillis ?? 0) > (localCard.lastReviewedAtMillis ?? 0)) {
        if (remoteCard.lastRating !== localCard.lastRating) conflicts++;
        flashcardMap.set(remoteCard.id, remoteCard);
      }
    }

    let nextSettings = base.settings;
    const remotePref = remote.preferences;
    const remotePrefTs = remotePref?.clientUpdatedAtMillis ?? 0;
    if (remotePref && remotePrefTs > base.settings.updatedAtMillis) {
      nextSettings = {
        ...base.settings,
        language: remotePref.language ?? base.settings.language,
        themeMode: remotePref.themeMode ?? base.settings.themeMode,
        updatedAtMillis: remotePrefTs,
        aiConfig: {
          ...base.settings.aiConfig,
          strategy: remotePref.aiConfig?.strategy ?? base.settings.aiConfig.strategy,
          ollamaModel: remotePref.aiConfig?.ollamaModel ?? base.settings.aiConfig.ollamaModel,
          geminiModel: remotePref.aiConfig?.geminiModel ?? base.settings.aiConfig.geminiModel,
          timeoutMs: remotePref.aiConfig?.timeoutMs ?? base.settings.aiConfig.timeoutMs,
          geminiApiKey: ''
        }
      };
    }

    return {
      conflicts,
      merged: {
        ...base,
        books: Array.from(bookMap.values()),
        flashcards: Array.from(flashcardMap.values()),
        notes: Array.from(noteMap.values()),
        exams: Array.from(examMap.values()),
        settings: nextSettings
      }
    };
  };

  const handleSyncNow = async () => {
    if (workspace.settings.localOnlyPrivacyMode) {
      setBanner('Local-Only Privacy Mode is active; cloud sync is disabled.');
      return;
    }
    if (!firebaseConfigured) {
      const errState = {
        ...store.loadSyncMeta(currentUid),
        status: 'ERROR' as const,
        lastError: 'Firebase web env vars are not configured; queued changes remain saved locally.'
      };
      store.saveSyncMeta(errState, currentUid);
      setSyncState(errState);
      setBanner(errState.lastError);
      return;
    }
    if (!authSession) {
      const errState = {
        ...store.loadSyncMeta(currentUid),
        status: 'ERROR' as const,
        lastError: 'Sign in first to sync queued changes with SŌRA Cloud.'
      };
      store.saveSyncMeta(errState, currentUid);
      setSyncState(errState);
      setBanner(errState.lastError);
      return;
    }

    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    try {
      const freshSession = await ensureFreshSession(authSession, firebaseEnv);
      if (freshSession.idToken !== authSession.idToken) {
        store.saveAuthSession(freshSession);
        setAuthSession(freshSession);
      }
      await ensureUserProfile(freshSession, firebaseEnv);

      const pushResult = await flushSyncQueueWithRetry(
        store,
        async (op) => pushSyncOperationToFirestore(
          op,
          freshSession,
          firebaseEnv,
          fetch,
          (bookId, start, end) => workspace.books.find((book) => book.id === bookId)?.pages.slice(start, end)
        ),
        isOnline,
        workspace.settings.localOnlyPrivacyMode,
        4,
        freshSession.uid
      );

      let conflicts = pushResult.conflictsResolved;
      if (isOnline) {
        const remote = await pullWorkspaceFromFirestore(freshSession, firebaseEnv);
        const { merged, conflicts: mergeConflicts } = mergeWorkspaceStates(workspace, remote);
        conflicts += mergeConflicts;
        setWorkspace(merged);
        if (!selectedBookId && merged.books[0]) {
          setSelectedBookId(merged.books[0].id);
        }
      }

      const finalState = {
        ...pushResult,
        status:
          pushResult.status === 'SYNCED' && conflicts > 0
            ? ('CONFLICT_RESOLVED' as const)
            : pushResult.status,
        conflictsResolved: conflicts
      };
      store.saveSyncMeta(finalState, freshSession.uid);
      setSyncState(finalState);
      setBanner(
        finalState.pendingCount === 0
          ? `Cloud sync complete (${conflicts} conflict(s) reconciled).`
          : `Sync paused/failed: ${finalState.lastError || finalState.status}`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Cloud sync failed';
      const errState = {
        ...store.loadSyncMeta(currentUid),
        status: 'ERROR' as const,
        lastError: msg
      };
      store.saveSyncMeta(errState, currentUid);
      setSyncState(errState);
      setBanner(msg);
    }
  };

  const handleAuthAction = async (mode: 'signin' | 'signup') => {
    if (!firebaseConfigured) {
      setBanner(t(lang, 'authNotConfigured'));
      return;
    }
    if (!authEmail.trim() || !authPassword) {
      setBanner('Email and password are required.');
      return;
    }
    setAuthBusy(true);
    try {
      const session =
        mode === 'signup'
          ? await signUpWithEmail(authEmail, authPassword, authDisplayName, firebaseEnv)
          : await signInWithEmail(authEmail, authPassword, firebaseEnv);
      const scopedLocal = await store.loadWorkspacePersistent(session.uid);
      setWorkspace(scopedLocal);
      setSelectedBookId(scopedLocal.books[0]?.id ?? '');
      workspaceScopeRef.current = session.uid;
      store.saveAuthSession(session);
      setAuthSession(session);
      setAuthPassword('');
      setPendingDeleteBookId(null);
      setSyncState(store.loadSyncMeta(session.uid));
      const remote = await pullWorkspaceFromFirestore(session, firebaseEnv);
      const { merged } = mergeWorkspaceStates(scopedLocal, remote);
      await store.saveWorkspacePersistent(merged, session.uid);
      setWorkspace(merged);
      setSelectedBookId(merged.books[0]?.id ?? '');
      setBanner(`Signed in as ${session.email}`);
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    let guestState: SoraWorkspaceState;
    let storageError = '';
    try {
      guestState = await store.loadWorkspacePersistent('guest');
    } catch (error) {
      guestState = store.loadWorkspace('guest');
      storageError = error instanceof Error ? error.message : 'storage unavailable';
    }
    setWorkspace(guestState);
    setSelectedBookId(guestState.books[0]?.id ?? '');
    workspaceScopeRef.current = 'guest';
    store.saveAuthSession(null);
    secretStore.clearAll();
    setGeminiKeyInput('');
    setAuthSession(null);
    setDeleteConfirmText('');
    setPendingDeleteBookId(null);
    setSyncState(store.loadSyncMeta('guest'));
    setBanner(storageError
      ? `Signed out, but guest workspace storage could not be opened: ${storageError}`
      : 'Signed out. Ephemeral session secrets cleared.');
  };

  const handleDeleteAccount = async () => {
    if (!authSession || deleteConfirmText.trim() !== 'DELETE') return;
    setAuthBusy(true);
    try {
      const fresh = await ensureFreshSession(authSession, firebaseEnv);
      const wipe = await deleteAllCloudUserData(fresh, firebaseEnv);
      if (!wipe.ok) {
        setBanner(`Account deletion aborted; cloud cleanup incomplete: ${wipe.errors[0] ?? 'unknown error'}`);
        return;
      }
      await deleteFirebaseAccount(fresh, firebaseEnv);
      store.clearAll(fresh.uid);
      let storageWarning = '';
      try {
        await store.clearWorkspacePersistent(fresh.uid);
      } catch (error) {
        storageWarning = error instanceof Error ? error.message : 'local workspace cleanup failed';
      }
      let guestState: SoraWorkspaceState;
      try {
        guestState = await store.loadWorkspacePersistent('guest');
      } catch (error) {
        guestState = store.loadWorkspace('guest');
        storageWarning ||= error instanceof Error ? error.message : 'guest workspace storage unavailable';
      }
      setWorkspace(guestState);
      setSelectedBookId(guestState.books[0]?.id ?? '');
      workspaceScopeRef.current = 'guest';
      secretStore.clearAll();
      setGeminiKeyInput('');
      setAuthSession(null);
      setDeleteConfirmText('');
      setPendingDeleteBookId(null);
      setSyncState(store.loadSyncMeta('guest'));
      setBanner(storageWarning
        ? `Cloud account deleted, but local workspace cleanup needs attention: ${storageWarning}`
        : 'Account and all cloud & local data permanently deleted.');
    } catch (err) {
      if (err instanceof FirebaseSyncError && err.code === 'REAUTH_REQUIRED') {
        setBanner(err.message);
      } else {
        setBanner(err instanceof Error ? err.message : 'Failed to delete account');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!uploadTitle) setUploadTitle(file.name.replace(/\.[^.]+$/, ''));

    if (file.name.toLowerCase().endsWith('.pdf')) {
      setPdfProgress({ processed: 0, total: 1 });
      try {
        const buf = await file.arrayBuffer();
        const res = await extractPdfTextFromArrayBuffer(buf, (processed, total) => {
          setPdfProgress({ processed, total });
        });
        if (!res.ok) {
          setExtractedPdfPages(undefined);
          const msg =
            res.errorCode === 'ENCRYPTED_PDF'
              ? t(lang, 'pdfErrorEncrypted')
              : res.errorCode === 'EMPTY_TEXT_LAYER'
                ? t(lang, 'pdfErrorEmptyText')
                : res.errorCode === 'FILE_TOO_LARGE'
                  ? t(lang, 'pdfErrorTooLarge')
                  : t(lang, 'pdfErrorCorrupt');
          setBanner(msg);
          return;
        }
        setExtractedPdfPages(res.pages);
        setUploadRawText(res.fullText.slice(0, 300_000));
        setBanner(`Extracted ${res.pageCount} PDF page(s) cleanly.`);
      } finally {
        setPdfProgress(null);
      }
    } else {
      const rawText = await file.text();
      setExtractedPdfPages(undefined);
      setUploadRawText(rawText.slice(0, 300_000));
    }
  };

  const handleImportBook = () => {
    if (!uploadRawText.trim()) return;
    const { book, starterQuestions, starterCards } = parseUploadedTextBook(
      uploadTitle.trim() || 'Study Textbook',
      uploadSubject.trim() || 'General',
      uploadRawText,
      extractedPdfPages
    );
    setWorkspace((prev) => ({
      ...prev,
      books: [book, ...prev.books],
      questions: [...starterQuestions, ...prev.questions],
      flashcards: [...starterCards, ...prev.flashcards]
    }));
    setSelectedBookId(book.id);
    enqueueSync('UPSERT_BOOK', book.id, {
      title: book.title,
      subjectName: book.subjectName,
      totalPages: book.totalPages,
      processedPages: book.totalPages,
      currentPage: book.currentPage,
      overview: book.overview
    });
    const pageSyncAtMillis = Date.now();
    for (let pageStart = 0; pageStart < book.pages.length; pageStart += FIRESTORE_PAGE_CHUNK_SIZE) {
      enqueueSync('SYNC_BOOK_PAGES', book.id, {
        pageStart,
        pageEnd: Math.min(book.pages.length, pageStart + FIRESTORE_PAGE_CHUNK_SIZE),
        extractionMethod: extractedPdfPages ? 'PDFJS_TEXT' : 'PLAIN_TEXT',
        clientUpdatedAtMillis: pageSyncAtMillis
      });
    }
    for (const card of starterCards) enqueueSync('UPSERT_FLASHCARD', card.id, card);
    setUploadTitle('');
    setUploadRawText('');
    setExtractedPdfPages(undefined);
    setActiveTab('reader');
  };

  const handleDeleteBook = (bookId: string) => {
    setWorkspace((prev) => {
      const remainingBooks = prev.books.filter((b) => b.id !== bookId);
      if (selectedBookId === bookId) {
        setSelectedBookId(remainingBooks[0]?.id ?? '');
      }
      return {
        ...prev,
        books: remainingBooks,
        questions: prev.questions.filter((q) => q.bookId !== bookId),
        flashcards: prev.flashcards.filter((c) => c.bookId !== bookId),
        notes: prev.notes.filter((n) => n.bookId !== bookId)
      };
    });
    enqueueSync('DELETE_BOOK', bookId, { deletedAtMillis: Date.now() });
    setBanner('Textbook deleted locally and queued for cloud deletion.');
  };

  const updateCurrentBook = (mutator: (b: Book) => Book) => {
    if (!selectedBook) return;
    const updated = mutator(selectedBook);
    setWorkspace((prev) => ({
      ...prev,
      books: prev.books.map((b) => (b.id === updated.id ? ConflictResolver.mergeBook(b, updated).book : b))
    }));
    enqueueSync('UPSERT_BOOK', updated.id, {
      title: updated.title,
      subjectName: updated.subjectName,
      totalPages: updated.totalPages,
      processedPages: updated.totalPages,
      currentPage: updated.currentPage,
      bookmarkedPages: updated.bookmarkedPages,
      highlightsJson: JSON.stringify(updated.highlightsByPage),
      overview: updated.overview
    });
  };

  const handleAskBook = async () => {
    if (!selectedBook || !qaQuery.trim()) return;
    setQaBusy(true);
    const hits = retrievePassagesHybrid(qaQuery, selectedBook.pages, selectedBook.chapters, 5, 6000);
    setQaPassages(hits);
    const groundedContext = hits
      .map((p) => `[Ch.${p.chapterNumber || 1}, p.${p.pageNumber}] ${p.excerpt}`)
      .join('\n\n');
    try {
      const reply = await generateWithRouter(
        `Textbook: ${selectedBook.title}\nQuestion: ${qaQuery}\n\nRetrieved Passages:\n${groundedContext || selectedBook.pages[selectedBook.currentPage - 1]?.text || ''}`,
        `You are SŌRA AI Tutor. Answer accurately using the cited passages in ${lang === 'ar' ? 'Arabic' : 'English'} and cite [p.X].`,
        workspace.settings.aiConfig,
        fetch,
        {
          localOnlyPrivacyMode: workspace.settings.localOnlyPrivacyMode,
          runtimeGeminiApiKey: geminiKeyInput
        }
      );
      setQaReply(`${reply.text}\n\n(${reply.provider} • ${reply.model})`);
    } catch (err) {
      const reason = err instanceof Error ? err.message : '';
      setQaReply(
        hits.length > 0
          ? `${reason ? `[${reason}]\n\n` : ''}${hits.map((h) => `• [Ch.${h.chapterNumber || 1}, p.${h.pageNumber}] ${h.excerpt.slice(0, 220)}…`).join('\n\n')}`
          : reason || 'Configure local Ollama or a session Gemini key in Sync & Security.'
      );
    } finally {
      setQaBusy(false);
    }
  };

  const handleAnalyzeAllChapters = async () => {
    if (!selectedBook || fullAnalysisBusy) return;
    fullAnalysisCancelledRef.current = false;
    setFullAnalysisBusy(true);
    try {
      const updatedChapters = [...selectedBook.chapters];
      for (let i = 0; i < updatedChapters.length; i++) {
        if (fullAnalysisCancelledRef.current) break;
        const ch = updatedChapters[i];
        const chText = selectedBook.pages
          .filter((p) => p.pageNumber >= ch.startPage && p.pageNumber <= ch.endPage)
          .map((p) => `[p.${p.pageNumber}] ${p.text}`)
          .join('\n')
          .slice(0, 6000);
        try {
          const res = await generateWithRouter(
            `Summarize Chapter ${ch.chapterNumber} (${ch.title}) concisely with key concepts and formulas:\n\n${chText}`,
            `Respond in ${lang === 'ar' ? 'Arabic' : 'English'} with bullet takeaways.`,
            workspace.settings.aiConfig,
            fetch,
            {
              localOnlyPrivacyMode: workspace.settings.localOnlyPrivacyMode,
              runtimeGeminiApiKey: geminiKeyInput
            }
          );
          updatedChapters[i] = { ...ch, summary: res.text.slice(0, 1200) };
        } catch (err) {
          setBanner(err instanceof Error ? err.message : 'Chapter analysis failed');
          break;
        }
      }
      const nextOverview = updatedChapters
        .map((c) => `Ch.${c.chapterNumber} (${c.title}): ${c.summary.slice(0, 180)}`)
        .join('\n');
      updateCurrentBook((b) => ({
        ...b,
        chapters: updatedChapters,
        overview: nextOverview || b.overview,
        lastUpdatedMillis: Date.now()
      }));
    } finally {
      setFullAnalysisBusy(false);
    }
  };

  const bookQuestions = useMemo(
    () => workspace.questions.filter((q) => !selectedBook || q.bookId === selectedBook.id),
    [workspace.questions, selectedBook]
  );

  const filteredExamPool = useMemo(
    () =>
      bookQuestions.filter(
        (q) =>
          (examChapters.length === 0 || examChapters.includes(q.chapterNumber)) &&
          (examTypes.length === 0 || examTypes.includes(q.questionType))
      ),
    [bookQuestions, examChapters, examTypes]
  );

  const startExamFromPool = (pool: QuestionItem[], title: string, bookId = selectedBook?.id ?? 'all') => {
    if (pool.length === 0) return;
    const exam: ExamRecord = {
      id: `exam_${Date.now()}`,
      title,
      bookId,
      questionIds: pool.map((q) => q.id),
      answersByQuestionId: {},
      flaggedQuestionIds: [],
      evaluationsByQuestionId: {},
      score: 0,
      totalMarks: pool.reduce((acc, q) => acc + Math.max(1, q.marks), 0),
      percentage: 0,
      createdAtMillis: Date.now(),
      status: 'IN_PROGRESS'
    };
    setExamAnswers({});
    setWorkspace((prev) => ({ ...prev, exams: [exam, ...prev.exams] }));
    setActiveExamId(exam.id);
  };

  const activeExam = workspace.exams.find((e) => e.id === activeExamId) ?? null;

  const submitActiveExam = () => {
    if (!activeExam) return;
    const items = activeExam.questionIds
      .map((id) => workspace.questions.find((q) => q.id === id))
      .filter((q): q is QuestionItem => Boolean(q));
    const evals: Record<string, AnswerEvaluation> = {};
    let score = 0;
    let totalMarks = 0;
    let correctCount = 0;
    let incorrectCount = 0;
    let unansweredCount = 0;

    items.forEach((q) => {
      const m = Math.max(1, q.marks);
      totalMarks += m;
      const ans = examAnswers[q.id] ?? '';
      if (!ans.trim()) unansweredCount++;
      const ev = evaluateAnswerOffline(q, ans);
      evals[q.id] = ev;
      score += ev.awardedMarks;
      if (ev.isCorrect) correctCount++;
      else if (ans.trim()) incorrectCount++;
    });
    const pct = totalMarks > 0 ? Math.round((score / totalMarks) * 100) : 0;
    const nowMillis = Date.now();
    const updated: ExamRecord = {
      ...activeExam,
      answersByQuestionId: examAnswers,
      evaluationsByQuestionId: evals,
      score,
      totalMarks,
      percentage: pct,
      submittedAtMillis: nowMillis,
      timeSpentSeconds: Math.max(30, Math.round((nowMillis - activeExam.createdAtMillis) / 1000)),
      status: 'SUBMITTED'
    };
    setWorkspace((prev) => ({
      ...prev,
      exams: prev.exams.map((ex) => (ex.id === updated.id ? updated : ex)),
      questions: prev.questions.map((q) => {
        const ev = evals[q.id];
        if (!ev) return q;
        return recordQuestionResponse(q, examAnswers[q.id] ?? '', ev.isCorrect, nowMillis);
      })
    }));
    enqueueSync('SUBMIT_EXAM', updated.id, {
      title: updated.title,
      bookId: updated.bookId,
      questionIds: updated.questionIds,
      answersJson: JSON.stringify(examAnswers),
      score,
      totalMarks,
      percentage: pct,
      correctCount,
      incorrectCount,
      unansweredCount
    });
  };

  const setLanguage = (nextLang: AppLanguage) => {
    setWorkspace((prev) => ({
      ...prev,
      settings: { ...prev.settings, language: nextLang, updatedAtMillis: Date.now() }
    }));
    enqueueSync('SYNC_PREFS', 'app', {
      languageCode: nextLang,
      themeMode: workspace.settings.themeMode,
      aiStrategy: workspace.settings.aiConfig.strategy,
      ollamaModel: workspace.settings.aiConfig.ollamaModel,
      geminiModel: workspace.settings.aiConfig.geminiModel,
      aiTimeoutMs: workspace.settings.aiConfig.timeoutMs,
      clientUpdatedAtMillis: Date.now()
    });
  };

  const persistStudioArtifact = (artifact: StudyArtifact) => {
    const now = Date.now();
    const existing = studioArtifactId
      ? (workspace.studyArtifacts ?? []).find((item) => item.id === studioArtifactId)
      : undefined;
    const sourceBook = workspace.books.find((book) => book.id === selectedBookId);
    const record: SavedStudyArtifact = {
      id: existing?.id ?? `artifact_${now}_${Math.random().toString(36).slice(2, 8)}`,
      bookId: selectedBookId,
      bookTitle: sourceBook?.title ?? '',
      kind: studioKind,
      title: artifact.title.trim().slice(0, 160) || (ar ? 'مادة دراسية' : 'Study material'),
      contentMarkdown: artifact.contentMarkdown.slice(0, 24_000),
      sourcePages: artifact.sourcePages.filter((page) => Number.isInteger(page) && page > 0).slice(0, 40),
      generationMode: artifact.generationMode === 'AI' ? 'AI' : 'SOURCE',
      createdAtMillis: existing?.createdAtMillis ?? now,
      updatedAtMillis: now,
      ...(artifact.generatedQuestions ? { generatedQuestionCount: artifact.generatedQuestions.length } : {})
    };
    setWorkspace((previous) => {
      const list = previous.studyArtifacts ?? [];
      const next = existing ? list.map((item) => item.id === record.id ? record : item) : [record, ...list];
      return { ...previous, studyArtifacts: next.slice(0, 40) };
    });
    setStudioArtifactId(record.id);
    setBanner(ar ? 'حُفظت المادة في استوديو الدراسة على هذا الجهاز.' : 'Material saved to Study Studio on this device.');
  };

  const openSavedStudioArtifact = (record: SavedStudyArtifact) => {
    setStudioKind(record.kind);
    setSelectedBookId(record.bookId);
    setStudioArtifact({
      title: record.title,
      contentMarkdown: record.contentMarkdown,
      sourcePages: record.sourcePages,
      generationMode: record.generationMode
    });
    setStudioArtifactId(record.id);
    setStudioError('');
  };

  const deleteSavedStudioArtifact = (record: SavedStudyArtifact) => {
    setWorkspace((previous) => ({
      ...previous,
      studyArtifacts: (previous.studyArtifacts ?? []).filter((item) => item.id !== record.id)
    }));
    if (studioArtifactId === record.id) {
      setStudioArtifactId(null);
      setStudioArtifact(null);
    }
    setBanner(ar ? 'حُذفت المادة المحفوظة من هذا الجهاز.' : 'Saved material deleted from this device.');
  };

  const generateStudioMaterial = async () => {
    if (!['PRACTICE_QUIZ', 'GLOSSARY', 'LESSON_PLAN', 'COMPARISON_TABLE'].includes(studioKind) || studioBusy) return;
    const sourceBook = workspace.books.find((book) => book.id === selectedBookId);
    if (!sourceBook) return;
    setStudioBusy(true);
    setStudioError('');
    try {
      const artifact = await generateAiStudyArtifact(sourceBook, studioKind as AiStudyArtifactKind, workspace.settings.aiConfig, {
        language: lang,
        runtimeGeminiApiKey: geminiKeyInput,
        localOnlyPrivacyMode: workspace.settings.localOnlyPrivacyMode,
        gatewayBaseUrl: aiGatewayBaseUrl,
        firebaseIdToken: authSession?.idToken
      });
      setStudioArtifact(artifact);
      setStudioArtifactId(null);
    } catch {
      setStudioError(ar ? 'تعذر إنشاء المادة أو التحقق من مراجعها. تحقق من إعدادات مزود الذكاء الاصطناعي وحاول مجدداً؛ بقيت المواد المحفوظة كما هي.' : 'Could not generate a material with verifiable page citations. Check your AI provider settings and try again; saved materials were not changed.');
    } finally {
      setStudioBusy(false);
    }
  };

  const updateStudioQuestion = (questionId: string, changes: Partial<QuestionItem>) => {
    setStudioArtifact((current) => current ? {
      ...current,
      generatedQuestions: current.generatedQuestions?.map((question) => question.id === questionId ? { ...question, ...changes } : question)
    } : current);
  };

  const studioQuestions = studioArtifact?.generatedQuestions ?? [];
  const studioQuestionIsValid = (question: QuestionItem): boolean => Boolean(
    question.questionText.trim()
    && question.correctAnswer.trim()
    && workspace.books.find((candidate) => candidate.id === question.bookId)?.pages.some((page) => page.pageNumber === question.sourcePage)
    && (question.questionType !== 'MCQ'
      || question.options.some((option) => option.toLocaleLowerCase() === question.correctAnswer.toLocaleLowerCase()))
  );
  const studioQuestionsValid = studioQuestions.length > 0 && studioQuestions.every(studioQuestionIsValid);
  const studioQuestionsAllSaved = studioQuestions.length > 0
    && studioQuestions.every((question) => workspace.questions.some((saved) => saved.id === question.id));
  const missedExamQuestions = activeExam
    ? activeExam.questionIds
      .filter((id) => activeExam.evaluationsByQuestionId[id]?.isCorrect === false)
      .map((id) => workspace.questions.find((question) => question.id === id))
      .filter((question): question is QuestionItem => Boolean(question))
    : [];

  /**
   * Single execution path for adaptive priorities. Analytics, the dashboard,
   * and any future surface must route through this so an action's meaning
   * cannot drift between screens.
   */
  const runAdaptiveAction = (action: AdaptiveAction) => {
    const sourceBook = action.bookId ? workspace.books.find((book) => book.id === action.bookId) : undefined;

    if (action.kind === 'REVIEW_FLASHCARDS') {
      setDueCardsOnly(true);
      setActiveTab('flashcards');
      return;
    }
    if (action.kind === 'ASK_TUTOR') {
      setClassroomTutorPrompt(ar
        ? `اشرح «${action.topic ?? 'هذا الموضوع'}» مستعيناً بمصادري، وبيّن بوضوح ما لا تدعمه المصادر.`
        : `Explain "${action.topic ?? 'this topic'}" using my sources and state clearly what they do not support.`);
      setResearchSeedPrompt('');
      setAiPanelOpen(true);
      return;
    }
    if (action.kind === 'READ_SOURCE' && sourceBook) {
      const page = action.sourcePage
        ?? sourceBook.chapters.find((chapter) => chapter.chapterNumber === (action.chapterNumber ?? 1))?.startPage
        ?? sourceBook.currentPage;
      setSelectedBookId(sourceBook.id);
      setWorkspace((previous) => ({
        ...previous,
        books: previous.books.map((book) => book.id === sourceBook.id
          ? { ...book, currentPage: page, lastUpdatedMillis: Date.now() }
          : book)
      }));
      setActiveTab('reader');
      return;
    }
    if (action.kind === 'COLLECT_EVIDENCE') {
      setActiveTab('analytics');
      return;
    }
    if (!action.bookId) return;

    const pool = selectQuestionsForTopicPractice(
      workspace.questions,
      workspace.books,
      { bookId: action.bookId, chapterNumber: action.chapterNumber ?? 1, topic: action.topic ?? '' },
      12,
      action.recommendedDifficulty
    );
    setSelectedBookId(action.bookId);
    setExamChapters([action.chapterNumber ?? 1]);
    setExamTypes([]);
    if (pool.length) {
      startExamFromPool(pool, `${action.topic ?? (ar ? 'تدريب تكيفي' : 'Adaptive practice')} — ${ar ? 'تدريب موجّه' : 'Targeted practice'}`, action.bookId);
      setActiveTab('exams');
    } else if (sourceBook) {
      const page = action.sourcePage
        ?? sourceBook.chapters.find((chapter) => chapter.chapterNumber === (action.chapterNumber ?? 1))?.startPage
        ?? sourceBook.currentPage;
      setWorkspace((previous) => ({
        ...previous,
        books: previous.books.map((book) => book.id === sourceBook.id ? { ...book, currentPage: page } : book)
      }));
      setActiveTab('reader');
    }
  };

  const bookCards = getFlashcardsForReview(workspace.flashcards, { bookId: selectedBook?.id });
  const dueCards = getFlashcardsForReview(workspace.flashcards, { bookId: selectedBook?.id, dueOnly: true });
  // In due-only mode, always select the most overdue card. Rating schedules it
  // into the future, so the next card naturally becomes the queue head.
  const currentCard = dueCardsOnly ? dueCards[0] : bookCards[cardIdx % Math.max(1, bookCards.length)];

  if (workspaceScopeRef.current !== (currentUid ?? 'guest')) {
    return (
      <main className="app-shell" aria-busy="true" aria-live="polite">
        <p className="muted">Loading your offline workspace…</p>
      </main>
    );
  }

  return (
    <div className="app-shell" data-theme={workspace.settings.themeMode.toLowerCase()}>
      <header className="topbar">
        <div className="workspace-brand">
          <button type="button" className="workspace-home-btn" onClick={onExitToHome} aria-label={ar ? 'العودة للموقع' : 'Back to site'}>◈</button>
          <div>
            <h1 className="brand-title">{t(lang, 'appName')}</h1>
            <p className="brand-sub">{t(lang, 'tagline')}</p>
          </div>
        </div>
        <div className="row-wrap">
          {authSession && <span className="badge ok">{authSession.email}</span>}
          {authSession && onSignOut && (
            <button className="tab-btn" type="button" onClick={onSignOut}>{ar ? 'خروج' : 'Sign out'}</button>
          )}
          <span className={`badge ${syncState.status === 'SYNCED' ? 'ok' : 'warn'}`}>
            {syncState.status} ({syncState.pendingCount})
          </span>
          <button
            className={`tab-btn ${lang === 'en' ? 'active' : ''}`}
            onClick={() => setLanguage('en')}
            type="button"
          >
            EN
          </button>
          <button
            className={`tab-btn ${lang === 'ar' ? 'active' : ''}`}
            onClick={() => setLanguage('ar')}
            type="button"
          >
            عربي
          </button>
          <button
            className="tab-btn"
            type="button"
            aria-pressed={workspace.settings.themeMode === 'LIGHT'}
            aria-label={ar ? 'تبديل المظهر الفاتح والداكن' : 'Toggle light and dark theme'}
            onClick={() => {
              const nextTheme = workspace.settings.themeMode === 'DARK' ? 'LIGHT' : 'DARK';
              setWorkspace((prev) => ({ ...prev, settings: { ...prev.settings, themeMode: nextTheme, updatedAtMillis: Date.now() } }));
              enqueueSync('SYNC_PREFS', 'app', {
                languageCode: lang,
                themeMode: nextTheme,
                aiStrategy: workspace.settings.aiConfig.strategy,
                ollamaModel: workspace.settings.aiConfig.ollamaModel,
                geminiModel: workspace.settings.aiConfig.geminiModel,
                aiTimeoutMs: workspace.settings.aiConfig.timeoutMs,
                clientUpdatedAtMillis: Date.now()
              });
            }}
          >
            {workspace.settings.themeMode === 'DARK' ? (ar ? 'فاتح' : 'Light') : (ar ? 'داكن' : 'Dark')}
          </button>
        </div>
      </header>

      <nav className="nav-row" aria-label="Primary navigation">
        {(
          [
            ['dashboard', 'navDashboard'],
            ['analytics', 'navAnalytics'],
            ['library', 'navLibrary'],
            ['reader', 'navReader'],
            ['exams', 'navExams'],
            ['flashcards', 'navFlashcards'],
            ['notes', 'navNotes'],
            ['universe', 'navUniverse'],
            ['classroom', 'navClassroom'],
            ['toolbox', 'navToolbox'],
            ['security', 'navSecurity']
          ] as Array<[NavTab, keyof typeof import('./i18n/translations').TRANSLATIONS.en]>
        ).map(([tabId, labelKey]) => (
          <button
            key={tabId}
            type="button"
            className={`tab-btn ${activeTab === tabId ? 'active' : ''}`}
            onClick={() => setActiveTab(tabId)}
          >
            {t(lang, labelKey)}
          </button>
        ))}
        {hasOwnerClaim(authSession?.idToken) && (
          <button type="button" className={`tab-btn ${activeTab === 'owner' ? 'active' : ''}`} onClick={() => setActiveTab('owner')}>
            Owner
          </button>
        )}
      </nav>

      <main className="app-main">
        {banner && (
          <div className="card">
            <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
              <span>{banner}</span>
              <button type="button" className="tab-btn" onClick={() => setBanner('')}>
                ×
              </button>
            </div>
          </div>
        )}
  
        {activeTab === 'owner' && authSession && (
          <Suspense fallback={<div className="card muted">{ar ? 'جاري التحميل...' : 'Loading...'}</div>}><OwnerDashboard session={authSession} config={firebaseEnv} lang={lang} gatewayBaseUrl={aiGatewayBaseUrl} /></Suspense>
        )}
  
                {activeTab === 'dashboard' && (
          <section className="dashboard-page">
            <div className="dashboard-hero card">
              <div className="dashboard-hero-copy">
                <p className="eyebrow">{ar ? 'SORA WORKSPACE' : 'SORA WORKSPACE'}</p>
                <h2 className="dashboard-title">{ar ? 'لوحة التحكم' : 'Dashboard'}</h2>
                <p className="muted">{ar ? 'تتبع تقدمك واتخذ الخطوة التالية بثقة من مصادر دراستك.' : 'Track your progress and take the next confident step from your own study sources.'}</p>
                <div className="row-wrap">
                  <button type="button" className="btn" onClick={() => { setClassroomTutorPrompt(''); setResearchSeedPrompt(''); setAiPanelOpen(true); }}>{t(lang, 'aiAssistantTitle')}</button>
                  <button type="button" className="btn secondary" onClick={() => openExportDialog('STUDY_PROGRESS_REPORT')}>{t(lang, 'exportPdfBtn')}</button>
                </div>
              </div>
              <div className="dashboard-stat-grid">
                <div className="stat-tile"><span className="stat-label">{ar ? 'الكتب' : 'Books'}</span><strong className="stat-value">{workspace.books.length}</strong></div>
                <div className="stat-tile"><span className="stat-label">{ar ? 'الأسئلة' : 'Questions'}</span><strong className="stat-value">{workspace.questions.length}</strong></div>
                <div className="stat-tile"><span className="stat-label">{ar ? 'البطاقات' : 'Flashcards'}</span><strong className="stat-value">{workspace.flashcards.length}</strong></div>
                <div className="stat-tile"><span className="stat-label">{ar ? 'الملاحظات' : 'Notes'}</span><strong className="stat-value">{workspace.notes.length}</strong></div>
                <div className="stat-tile"><span className="stat-label">{ar ? 'التقدم' : 'Progress'}</span><strong className="stat-value">{analyticsReport.overallProgressPercent}%</strong></div>
                <div className="stat-tile"><span className="stat-label">{ar ? 'التركيز' : 'Focus'}</span><strong className="stat-value">{analyticsReport.totalRecordedFocusMinutes}<small>m</small></strong></div>
              </div>
            </div>

            <div className="grid-2">
              <div className="card">
                <div className="row-wrap" style={{ justifyContent: 'space-between' }}><h3 style={{ margin: 0 }}>{t(lang, 'navLibrary')}</h3><span className="badge">{workspace.books.length}</span></div>
                <p className="muted">{workspace.books.length} books · {workspace.questions.length} questions · {workspace.flashcards.length} flashcards · {workspace.notes.length} notes</p>
                {workspace.books.length === 0 ? (
                  <p className="muted">{t(lang, 'noBooksEmpty')}</p>
                ) : (
                  <div className="dashboard-book-list">
                    {workspace.books.slice(0, 6).map((b) => (
                      <button key={b.id} type="button" className="dashboard-book-item" onClick={() => { setSelectedBookId(b.id); setActiveTab('reader'); }}>
                        <span className="dashboard-book-title">{b.title}</span>
                        <span className="badge">p.{b.currentPage}/{b.totalPages}</span>
                      </button>
                    ))}
                  </div>
                )}
                <div className="row-wrap"><button type="button" className="btn secondary" onClick={() => setActiveTab('library')}>{ar ? 'فتح المكتبة' : 'Open Library'}</button></div>
              </div>

              <div className="card">
                <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                  <h3 style={{ margin: 0 }}>{t(lang, 'analyticsTitle')}</h3>
                  <span className="badge ok">{analyticsReport.overallProgressPercent}%</span>
                </div>
                <p className="muted">{analyticsReport.submittedExamsCount} exams · {analyticsReport.totalRecordedFocusMinutes}m focus</p>
                <div className="kpi-grid" style={{ marginTop: '.25rem' }}>
                  <div className="kpi-box"><span className="muted">{ar ? 'الاختبارات' : 'Exams'}</span><strong>{analyticsReport.submittedExamsCount}</strong></div>
                  <div className="kpi-box"><span className="muted">{ar ? 'الأسئلة' : 'Questions'}</span><strong>{workspace.questions.length}</strong></div>
                </div>
                <div className="row-wrap">
                  <button type="button" className="btn" onClick={() => setActiveTab('analytics')}>{t(lang, 'navAnalytics')}</button>
                  <button type="button" className="btn secondary" onClick={() => setActiveTab('exams')}>{t(lang, 'navExams')}</button>
                </div>
              </div>

              <div className="card">
                <h3>{ar ? 'الخطوة التالية المقترحة' : 'Recommended next step'}</h3>
                {(() => {
                  const priority = adaptivePlan.priorities[0];
                  if (!priority) {
                    return (
                      <p className="muted">
                        {ar
                          ? 'لا توجد خطوة محددة الآن. حل اختباراً أو استورد كتاباً لتكوين أدلة تعلّم.'
                          : 'No specific next step yet. Add questions or import a book to build learning evidence.'}
                      </p>
                    );
                  }
                  const labels: Record<AdaptiveAction['kind'], [string, string]> = {
                    PRACTICE_QUESTIONS: ['Start recommended practice', 'ابدأ التمرين المقترح الآن'],
                    REVIEW_FLASHCARDS: ['Review due cards', 'راجع البطاقات المستحقة'],
                    READ_SOURCE: ['Open recommended source', 'افتح المصدر المقترح الآن'],
                    ASK_TUTOR: ['Ask the Tutor', 'اسأل المعلّم'],
                    COLLECT_EVIDENCE: ['Record more evidence', 'اجمع أدلة إضافية']
                  };
                  return (
                    <>
                      <p className="muted" style={{ marginTop: 0 }}>
                        {priority.topic ?? (ar ? 'عام' : 'General')}
                        {priority.bookTitle ? ` · ${priority.bookTitle}` : ''}
                      </p>
                      <p style={{ marginTop: 0 }}>
                        {ar ? 'الأدلة' : 'Evidence'}: {priority.evidence.attempts} {ar ? 'محاولة' : 'attempt(s)'} ·{' '}
                        {priority.evidence.accuracyPercent === null
                          ? (ar ? 'الدقة غير مقاسة بعد' : 'accuracy not measured yet')
                          : `${priority.evidence.accuracyPercent}% ${ar ? 'دقة' : 'accuracy'}`}
                      </p>
                      <div className="row-wrap">
                        <button type="button" className="btn" onClick={() => runAdaptiveAction(priority)}>
                          {ar ? labels[priority.kind][1] : labels[priority.kind][0]}
                        </button>
                        <button type="button" className="btn secondary" onClick={() => setActiveTab('analytics')}>
                          {t(lang, 'navAnalytics')}
                        </button>
                      </div>
                    </>
                  );
                })()}
              </div>
            </div>
          </section>
        )}

        {activeTab === 'analytics' && (
          <Suspense fallback={<div className="card muted">{ar ? 'جاري التحميل...' : 'Loading...'}</div>}>
            <AnalyticsSection
              report={analyticsReport}
              adaptivePlan={adaptivePlan}
              gapRadar={gapRadar}
              books={workspace.books}
              tasks={workspace.tasks ?? []}
              lang={lang}
              onLogFocusSession={(minutes, goal, bookId) => {
                const bookObj = workspace.books.find((b) => b.id === bookId);
                const session: FocusSession = { id: `fs_${Date.now()}`, subjectName: bookObj?.subjectName ?? 'General', bookId, durationMinutes: minutes, goalText: goal, completedAtMillis: Date.now() };
                setWorkspace((prev) => ({ ...prev, focusSessions: [session, ...(prev.focusSessions ?? [])] }));
                setBanner(`${minutes}m study session recorded.`);
              }}
              onToggleTask={(taskId) => {
                setWorkspace((prev) => ({ ...prev, tasks: (prev.tasks ?? []).map((tk) => tk.id === taskId ? { ...tk, completed: !tk.completed, completedAtMillis: !tk.completed ? Date.now() : undefined } : tk) }));
              }}
              onOpenExportModal={() => openExportDialog('LEARNING_ANALYTICS')}
              onOpenAiAssistant={() => { setClassroomTutorPrompt(''); setResearchSeedPrompt(''); setAiPanelOpen(true); }}
              onOpenFlashcards={() => { setDueCardsOnly(true); setActiveTab('flashcards'); }}
              onPracticeWeakTopic={(topic) => {
                const pool = selectQuestionsForTopicPractice(workspace.questions, workspace.books, topic);
                const sourceBook = workspace.books.find((book) => book.id === topic.bookId);
                setSelectedBookId(topic.bookId); setExamChapters([topic.chapterNumber]); setExamTypes([]);
                if (pool.length) { startExamFromPool(pool, `${topic.topic} - ${ar ? 'تمرين موجه' : 'Targeted practice'}`, topic.bookId); setActiveTab('exams'); }
                else if (sourceBook) { setWorkspace((previous) => ({ ...previous, books: previous.books.map((book) => book.id === sourceBook.id ? { ...book, currentPage: book.chapters.find((chapter) => chapter.chapterNumber === topic.chapterNumber)?.startPage ?? book.currentPage } : book) })); setActiveTab('reader'); }
              }}
              onPracticeAdaptiveTopic={runAdaptiveAction}
              onOpenSource={(bookId, pageNumber) => { setSelectedBookId(bookId); setWorkspace((previous) => ({ ...previous, books: previous.books.map((book) => book.id === bookId ? { ...book, currentPage: pageNumber, lastUpdatedMillis: Date.now() } : book) })); setActiveTab('reader'); }}
              onAskTutor={(prompt) => { setClassroomTutorPrompt(prompt); setResearchSeedPrompt(''); setActiveTab('reader'); setAiPanelOpen(true); }}
              onResearchGap={(gap) => { setClassroomTutorPrompt(''); setResearchSeedPrompt(ar ? `ابحث في مصادر الدراسة عن فجوة "${gap.topic}"${gap.bookTitle ? ` في "${gap.bookTitle}"` : ''}. لخّص أقوى الأدلة، واذكر بوضوح ما لا تثبته المصادر، واستشهد بالمقاطع.` : `Research "${gap.topic}"${gap.bookTitle ? ` in "${gap.bookTitle}"` : ''} across my library. Summarize the strongest evidence, state clearly what the sources do not establish, and cite the source passages.`); setActiveTab('analytics'); setAiPanelOpen(true); }}
            />
          </Suspense>
        )}

        {activeTab === 'universe' && (
          <Suspense fallback={<div className="card muted">{ar ? 'جاري التحميل...' : 'Loading...'}</div>}>
            <KnowledgeUniverse
              books={workspace.books}
              notes={workspace.notes}
              lang={lang}
              onOpenEvidence={(bookId, pageNumber) => { setSelectedBookId(bookId); setWorkspace((prev) => ({ ...prev, books: prev.books.map((candidate) => candidate.id === bookId ? { ...candidate, currentPage: pageNumber, lastUpdatedMillis: Date.now() } : candidate) })); setActiveTab('reader'); }}
              onOpenNote={(noteId) => { setFocusedNoteId(noteId); setActiveTab('notes'); }}
            />
          </Suspense>
        )}

        {activeTab === 'classroom' && (
          <Suspense fallback={<div className="card muted">{ar ? 'جاري التحميل...' : 'Loading...'}</div>}>
            <InteractiveClassroom
              books={workspace.books}
              questions={workspace.questions}
              classrooms={workspace.classrooms ?? []}
              lang={lang}
              onGenerate={(book) => generateInteractiveClassroom(book, { language: lang, aiConfig: workspace.settings.aiConfig, runtimeGeminiApiKey: geminiKeyInput, localOnlyPrivacyMode: workspace.settings.localOnlyPrivacyMode })}
              onSave={(classroom) => setWorkspace((prev) => ({ ...prev, classrooms: [classroom, ...(prev.classrooms ?? []).filter((item) => item.id !== classroom.id)].slice(0, 30) }))}
              onOpenSource={(bookId, pageNumber) => {
                setSelectedBookId(bookId);
                const target = workspace.books.find((item) => item.id === bookId);
                if (target) {
                  const updated = { ...target, currentPage: pageNumber, lastUpdatedMillis: Date.now() };
                  setWorkspace((prev) => ({ ...prev, books: prev.books.map((item) => item.id === bookId ? updated : item) }));
                  enqueueSync('UPSERT_BOOK', updated.id, { title: updated.title, subjectName: updated.subjectName, totalPages: updated.totalPages, processedPages: updated.totalPages, currentPage: updated.currentPage, bookmarkedPages: updated.bookmarkedPages, highlightsJson: JSON.stringify(updated.highlightsByPage), overview: updated.overview });
                }
                setActiveTab('reader');
              }}
              onAskTutor={(question) => { setClassroomTutorPrompt(question); setResearchSeedPrompt(''); setActiveTab('reader'); setAiPanelOpen(true); }}
              onSaveReflection={(bookId, lessonTitle, question, answer, sourcePage) => { const sourceBook = workspace.books.find((item) => item.id === bookId); const note = createClassroomReflectionNote(bookId, sourceBook?.title ?? 'Classroom', lessonTitle, question, answer, sourcePage); if (!note) return; setWorkspace((prev) => ({ ...prev, notes: [note, ...prev.notes] })); enqueueSync('UPSERT_NOTE', note.id, note); setBanner(ar ? 'تم حفظ التأمل في الملاحظات.' : 'Reflection saved to Notes.'); }}
              onRecordQuestionAnswer={(questionId, correct) => setWorkspace((prev) => ({ ...prev, questions: prev.questions.map((question) => question.id === questionId ? recordQuestionOutcome(question, correct, Date.now()) : question) }))}
              onPromoteQuestions={(candidates) => { const sourceBook = workspace.books.find((item) => item.id === candidates[0]?.bookId); if (!sourceBook) return 0; const additions = prepareSourceQuestionsForBank(candidates, sourceBook, workspace.questions); if (additions.length === 0) return 0; setWorkspace((prev) => ({ ...prev, questions: [...additions, ...prev.questions] })); return additions.length; }}
            />
          </Suspense>
        )}

        {activeTab === 'library' && (
          <section className="grid-2">
            <div className="card">
              <h2>{t(lang, 'uploadTitle')}</h2>
              <p className="muted">{t(lang, 'uploadSub')}</p>
              <div className="grid-2">
                <div>
                  <label htmlFor="upload-book-title">{t(lang, 'uploadBookTitle')}</label>
                  <input id="upload-book-title" value={uploadTitle} onChange={(e) => setUploadTitle(e.target.value)} placeholder="e.g. Thermodynamics" />
                </div>
                <div>
                  <label htmlFor="upload-subject">{t(lang, 'uploadSubject')}</label>
                  <input id="upload-subject" value={uploadSubject} onChange={(e) => setUploadSubject(e.target.value)} />
                </div>
              </div>
              <div>
                <label htmlFor="upload-file">{t(lang, 'uploadButton')}</label>
                <input id="upload-file" type="file" accept=".txt,.md,.pdf" onChange={handleFileUpload} />
                {pdfProgress && (
                  <p className="muted">
                    {t(lang, 'pdfExtracting')} ({pdfProgress.processed}/{pdfProgress.total})
                  </p>
                )}
              </div>
              <div>
                <label htmlFor="upload-paste">{t(lang, 'uploadPasteLabel')}</label>
                <textarea id="upload-paste" rows={7} value={uploadRawText} onChange={(e) => setUploadRawText(e.target.value)} />
              </div>
              <button type="button" className="btn" disabled={Boolean(pdfProgress)} onClick={handleImportBook}>
                {t(lang, 'importSubmit')}
              </button>
            </div>
  
            <div className="card">
              <h3>{t(lang, 'libraryBooksTitle')}</h3>
              {workspace.books.length === 0 ? (
                <p className="muted">{t(lang, 'noBooksEmpty')}</p>
              ) : (
                workspace.books.map((b) => (
                  <div key={b.id} className="passage-card">
                    <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                      <button
                        type="button"
                        className="tab-btn"
                        onClick={() => {
                          setSelectedBookId(b.id);
                          setActiveTab('reader');
                        }}
                      >
                        {b.title} ({b.totalPages}p)
                      </button>
                      {pendingDeleteBookId === b.id ? (
                        <div className="row-wrap">
                          <button
                            type="button"
                            className="btn danger"
                            onClick={() => {
                              setPendingDeleteBookId(null);
                              handleDeleteBook(b.id);
                            }}
                          >
                            {t(lang, 'confirmDeleteBook')}
                          </button>
                          <button
                            type="button"
                            className="tab-btn"
                            onClick={() => setPendingDeleteBookId(null)}
                          >
                            {t(lang, 'cancelAction')}
                          </button>
                        </div>
                      ) : (
                        <button type="button" className="btn danger" onClick={() => setPendingDeleteBookId(b.id)}>
                          {t(lang, 'deleteBook')}
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        )}
  
        {activeTab === 'reader' && (
          <section className="grid-2">
            <h2 className="sr-only">{t(lang, 'navReader')}</h2>
            <div className="card">
              {!selectedBook ? (
                <p className="muted">{t(lang, 'noBooksEmpty')}</p>
              ) : (
                <>
                  <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                    <strong>
                      {selectedBook.title} — p.{selectedBook.currentPage}/{selectedBook.totalPages}
                    </strong>
                    <button
                      type="button"
                      className="tab-btn"
                      onClick={() => {
                        const exists = selectedBook.bookmarkedPages.includes(selectedBook.currentPage);
                        updateCurrentBook((b) => ({
                          ...b,
                          lastUpdatedMillis: Date.now(),
                          bookmarkedPages: exists
                            ? b.bookmarkedPages.filter((n) => n !== b.currentPage)
                            : [...b.bookmarkedPages, b.currentPage].sort((a, c) => a - c)
                        }));
                      }}
                    >
                      {selectedBook.bookmarkedPages.includes(selectedBook.currentPage)
                        ? t(lang, 'bookmarked')
                        : t(lang, 'bookmarkPage')}
                    </button>
                  </div>
                  <p style={{ whiteSpace: 'pre-wrap', lineHeight: 1.65 }}>
                    {selectedBook.pages[selectedBook.currentPage - 1]?.text ?? ''}
                  </p>
                  <div className="row-wrap">
                    <button
                      type="button"
                      className="tab-btn"
                      disabled={selectedBook.currentPage <= 1}
                      onClick={() => updateCurrentBook((b) => ({ ...b, currentPage: Math.max(1, b.currentPage - 1), lastUpdatedMillis: Date.now() }))}
                    >
                      ‹ Prev
                    </button>
                    <button
                      type="button"
                      className="tab-btn"
                      disabled={selectedBook.currentPage >= selectedBook.totalPages}
                      onClick={() => updateCurrentBook((b) => ({ ...b, currentPage: Math.min(b.totalPages, b.currentPage + 1), lastUpdatedMillis: Date.now() }))}
                    >
                      Next ›
                    </button>
                    <button
                      type="button"
                      className="btn secondary"
                      disabled={fullAnalysisBusy}
                      onClick={handleAnalyzeAllChapters}
                    >
                      {fullAnalysisBusy ? t(lang, 'fullBookAnalyzing') : t(lang, 'fullBookAnalyze')}
                    </button>
                  </div>
                  <div className="row-wrap">
                    <input
                      aria-label={t(lang, 'highlightPlaceholder')}
                      value={highlightInput}
                      onChange={(e) => setHighlightInput(e.target.value)}
                      placeholder={t(lang, 'highlightPlaceholder')}
                    />
                    <button
                      type="button"
                      className="btn secondary"
                      onClick={() => {
                        if (!highlightInput.trim()) return;
                        const txt = highlightInput.trim();
                        setHighlightInput('');
                        updateCurrentBook((b) => ({
                          ...b,
                          lastUpdatedMillis: Date.now(),
                          highlightsByPage: {
                            ...b.highlightsByPage,
                            [b.currentPage]: [...(b.highlightsByPage[b.currentPage] ?? []), txt]
                          }
                        }));
                      }}
                    >
                      {t(lang, 'addHighlight')}
                    </button>
                  </div>
                  {(selectedBook.highlightsByPage[selectedBook.currentPage] ?? []).map((h, i) => (
                    <div key={i} className="passage-card">
                      {h}
                    </div>
                  ))}
                  <div>
                    <h3>{t(lang, 'chapterSummariesTitle')}</h3>
                    {selectedBook.chapters.map((ch) => (
                      <div key={ch.id} className="passage-card" style={{ marginBottom: 6 }}>
                        <strong>
                          Ch.{ch.chapterNumber}: {ch.title}
                        </strong>
                        <p className="muted" style={{ margin: '0.25rem 0 0', whiteSpace: 'pre-wrap' }}>
                          {ch.summary}
                        </p>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
  
            <div className="card">
              <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                <h3 style={{ margin: 0 }}>{t(lang, 'navReader')}</h3>
                <div className="row-wrap">
                  <button type="button" className="tab-btn" onClick={() => {
                    setClassroomTutorPrompt('');
                    setResearchSeedPrompt('');
                    setAiPanelOpen(true);
                  }}>
                    {t(lang, 'aiAssistantTitle')}
                  </button>
                  <button type="button" className="tab-btn" onClick={() => openExportDialog('TEXTBOOK_SUMMARY')}>
                    {t(lang, 'exportPdfBtn')}
                  </button>
                </div>
              </div>
              <textarea
                rows={3}
                aria-label={t(lang, 'askBookPlaceholder')}
                value={qaQuery}
                onChange={(e) => setQaQuery(e.target.value)}
                placeholder={t(lang, 'askBookPlaceholder')}
              />
              <button type="button" className="btn" disabled={qaBusy || !selectedBook} onClick={handleAskBook}>
                {qaBusy ? '...' : t(lang, 'askBookBtn')}
              </button>
              {qaPassages.length > 0 && (
                <div>
                  <p className="muted">
                    {t(lang, 'citedPassages')} ({qaPassages.length})
                  </p>
                  <div className="row-wrap">
                    {qaPassages.map((p, idx) => (
                      <button
                        key={idx}
                        type="button"
                        className="tab-btn"
                        onClick={() => updateCurrentBook((b) => ({ ...b, currentPage: p.pageNumber, lastUpdatedMillis: Date.now() }))}
                      >
                        Ch.{p.chapterNumber || 1} • p.{p.pageNumber}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {qaReply && <pre style={{ whiteSpace: 'pre-wrap', margin: 0, fontFamily: 'inherit' }}>{qaReply}</pre>}
            </div>
          </section>
        )}
  
        {activeTab === 'exams' && (
          <section className="card">
            {!activeExam ? (
              <>
                <h2>{t(lang, 'navExams')}</h2>
                <p className="muted">{t(lang, 'examChapterFilter')}</p>
                <div className="row-wrap">
                  {Array.from(new Set(bookQuestions.map((q) => q.chapterNumber))).map((ch) => (
                    <button
                      key={ch}
                      type="button"
                      className={`tab-btn ${examChapters.includes(ch) ? 'active' : ''}`}
                      onClick={() =>
                        setExamChapters((prev) => (prev.includes(ch) ? prev.filter((x) => x !== ch) : [...prev, ch]))
                      }
                    >
                      Ch.{ch}
                    </button>
                  ))}
                </div>
                <p className="muted">{t(lang, 'examTypeFilter')}</p>
                <div className="row-wrap">
                  {Array.from(new Set(bookQuestions.map((q) => q.questionType))).map((qt) => (
                    <button
                      key={qt}
                      type="button"
                      className={`tab-btn ${examTypes.includes(qt) ? 'active' : ''}`}
                      onClick={() =>
                        setExamTypes((prev) => (prev.includes(qt) ? prev.filter((x) => x !== qt) : [...prev, qt]))
                      }
                    >
                      {qt}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="btn"
                  disabled={filteredExamPool.length === 0}
                  onClick={() => startExamFromPool(filteredExamPool, `${selectedBook?.title ?? 'Study'} Exam`)}
                >
                  {t(lang, 'startExam')} ({filteredExamPool.length})
                </button>
                {workspace.exams.length > 0 && (
                  <div>
                    <h3>{t(lang, 'examHistoryTitle')}</h3>
                    {workspace.exams.slice(0, 5).map((ex) => (
                      <div key={ex.id} className="passage-card" style={{ marginBottom: 6 }}>
                        <strong>{ex.title}</strong> — {ex.status === 'SUBMITTED' ? `${ex.percentage}% (${ex.score}/${ex.totalMarks})` : ex.status}
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                  <strong>
                    {activeExam.title} {activeExam.status === 'SUBMITTED' ? `— ${activeExam.percentage}%` : ''}
                  </strong>
                  <button type="button" className="tab-btn" onClick={() => setActiveExamId(null)}>
                    ×
                  </button>
                </div>
                {activeExam.questionIds
                  .map((id) => workspace.questions.find((q) => q.id === id))
                  .filter((q): q is QuestionItem => Boolean(q))
                  .map((q, idx) => {
                    const ev = activeExam.evaluationsByQuestionId[q.id];
                    return (
                      <div key={q.id} className="passage-card">
                        <div>
                          <strong>
                            {idx + 1}. [{q.questionType}] {q.questionText}
                          </strong>
                        </div>
                        {q.questionType === 'MATCHING' && <p className="muted">{t(lang, 'matchingHint')}</p>}
                        {q.questionType === 'ORDERING' && <p className="muted">{t(lang, 'orderingHint')}</p>}
                        {q.options.length > 0 ? (
                          <div className="row-wrap" style={{ marginTop: 6 }}>
                            {q.options.map((opt) => (
                              <button
                                key={opt}
                                type="button"
                                disabled={activeExam.status === 'SUBMITTED'}
                                className={`tab-btn ${examAnswers[q.id] === opt ? 'active' : ''}`}
                                onClick={() => setExamAnswers((p) => ({ ...p, [q.id]: opt }))}
                              >
                                {opt}
                              </button>
                            ))}
                          </div>
                        ) : (
                          <input
                            style={{ marginTop: 6 }}
                            disabled={activeExam.status === 'SUBMITTED'}
                            value={examAnswers[q.id] ?? ''}
                            onChange={(e) => setExamAnswers((p) => ({ ...p, [q.id]: e.target.value }))}
                          />
                        )}
                        {activeExam.status === 'SUBMITTED' && ev && (
                          <div className="muted" style={{ marginTop: 6 }}>
                            {t(lang, 'aiFeedbackPrefix')}: {ev.isCorrect ? '✓' : '✗'} ({ev.awardedMarks}/{q.marks}) — {ev.feedback} (Key: {q.correctAnswer})
                          </div>
                        )}
                      </div>
                    );
                  })}
                {activeExam.status === 'IN_PROGRESS' ? (
                  <button type="button" className="btn" onClick={submitActiveExam}>
                    {t(lang, 'submitExam')}
                  </button>
                ) : (
                  <div className="row-wrap">
                    <button
                      type="button"
                      className="btn secondary"
                      disabled={missedExamQuestions.length === 0}
                      onClick={() => {
                        if (missedExamQuestions.length > 0) startExamFromPool(missedExamQuestions, 'Retake Missed');
                      }}
                    >
                      {t(lang, 'retakeMissed')}
                    </button>
                    <button
                      type="button"
                      className="btn secondary"
                      disabled={missedExamQuestions.length === 0}
                      onClick={() => {
                        if (missedExamQuestions.length === 0) return;
                        const list = missedExamQuestions.slice(0, 6)
                          .map((question) => `- ${question.questionText} (key: ${question.correctAnswer})`)
                          .join('\n');
                        setClassroomTutorPrompt(ar
                          ? `ساعدني في فهم الأخطاء في هذه الأسئلة، واشرح المفاهيم الخاطئة خطوة بخطوة، ثم اقترح خطة تدريب قصيرة من مصادري، مع بيان ما لا تدعمه المصادر:\n${list}`
                          : `Help me understand my mistakes in these questions. Explain each misconception step by step, then propose a short practice plan from my sources, stating clearly what the sources do not support:\n${list}`);
                        setResearchSeedPrompt('');
                        setAiPanelOpen(true);
                      }}
                    >
                      {ar ? 'اسأل المدرّس عن الأخطاء' : 'Ask Tutor about mistakes'}
                    </button>
                    <button
                      type="button"
                      className="btn secondary"
                      disabled={missedExamQuestions.length === 0}
                      onClick={() => {
                        const cards = createFlashcardsFromQuestions(missedExamQuestions, workspace.flashcards);
                        if (!cards.length) {
                          setBanner(ar ? 'كل الأسئلة الخاطئة لها بطاقات مراجعة مطابقة بالفعل.' : 'Every missed question already has a matching review card.');
                          return;
                        }
                        setWorkspace((previous) => {
                          const fresh = cards.filter((card) => !previous.flashcards.some((existing) => existing.id === card.id));
                          return fresh.length ? { ...previous, flashcards: [...fresh, ...previous.flashcards] } : previous;
                        });
                        cards.forEach((card) => enqueueSync('UPSERT_FLASHCARD', card.id, card));
                        setBanner(ar ? `أُضيفت ${cards.length} بطاقات مراجعة من الأخطاء.` : `Added ${cards.length} review card(s) from missed questions.`);
                      }}
                    >
                      {ar ? 'أنشئ بطاقات من الأخطاء' : 'Create cards from mistakes'}
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        )}
  
        {activeTab === 'flashcards' && (
          <section className="grid-2">
            <div className="card">
              <h2>{t(lang, 'navFlashcards')}</h2>
              <div className="row-wrap" style={{ marginBottom: '0.75rem' }}>
                <span className="badge">{dueCards.length} {t(lang, 'flashcardsDueCount')}</span>
                <button
                  type="button"
                  className="btn secondary"
                  aria-pressed={dueCardsOnly}
                  onClick={() => {
                    setDueCardsOnly((current) => !current);
                    setCardIdx(0);
                    setCardFlipped(false);
                  }}
                >
                  {t(lang, dueCardsOnly ? 'flashcardsReviewAll' : 'flashcardsDueOnly')}
                </button>
              </div>
              {!currentCard ? (
                <p className="muted">{bookCards.length === 0 ? t(lang, 'flashcardsEmpty') : t(lang, 'flashcardsNothingDue')}</p>
              ) : (
                <>
                  <div className="passage-card" style={{ padding: '1.25rem' }}>
                    <div className="muted">Ch.{currentCard.chapterNumber} • {currentCard.intervalDays}d interval</div>
                    <h3>{cardFlipped ? currentCard.back : currentCard.front}</h3>
                  </div>
                  <div className="row-wrap">
                    <button type="button" className="btn secondary" onClick={() => setCardFlipped((f) => !f)}>
                      {t(lang, 'flashcardFlip')}
                    </button>
                    {(['HARD', 'MEDIUM', 'EASY'] as const).map((rating) => (
                      <button
                        key={rating}
                        type="button"
                        className="btn"
                        onClick={() => {
                          const rated = nextSm2Schedule(currentCard, rating);
                          const nextCard: Flashcard = {
                            ...rated,
                            lastReviewedAtMillis: Date.now(),
                            lastRating: rating
                          };
                          setWorkspace((prev) => ({
                            ...prev,
                            flashcards: prev.flashcards.map((c) => (c.id === nextCard.id ? nextCard : c))
                          }));
                          enqueueSync('UPSERT_FLASHCARD', nextCard.id, nextCard);
                          setCardFlipped(false);
                          if (!dueCardsOnly) setCardIdx((i) => i + 1);
                        }}
                      >
                        {rating === 'HARD' ? t(lang, 'rateHard') : rating === 'MEDIUM' ? t(lang, 'rateMedium') : t(lang, 'rateEasy')}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
            <div className="card">
              <h3>{t(lang, 'addCardBtn')}</h3>
              <input maxLength={1500} aria-label={t(lang, 'newCardFront')} value={newCardFront} onChange={(e) => setNewCardFront(e.target.value)} placeholder={t(lang, 'newCardFront')} />
              <input maxLength={2500} aria-label={t(lang, 'newCardBack')} value={newCardBack} onChange={(e) => setNewCardBack(e.target.value)} placeholder={t(lang, 'newCardBack')} />
              <button
                type="button"
                className="btn"
                onClick={() => {
                  if (!newCardFront.trim() || !newCardBack.trim()) return;
                  const card: Flashcard = {
                    id: `fc_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
                    bookId: selectedBook?.id ?? 'general',
                    chapterNumber: 1,
                    front: newCardFront.trim(),
                    back: newCardBack.trim(),
                    easeFactor: 2.5,
                    intervalDays: 1,
                    repetitions: 0,
                    nextReviewAtMillis: Date.now()
                  };
                  setWorkspace((prev) => ({ ...prev, flashcards: [card, ...prev.flashcards] }));
                  enqueueSync('UPSERT_FLASHCARD', card.id, card);
                  setNewCardFront('');
                  setNewCardBack('');
                }}
              >
                {t(lang, 'addCardBtn')}
              </button>
            </div>
          </section>
        )}
  
        {activeTab === 'notes' && (
          <section className="card">
            <h2>{t(lang, 'navNotes')}</h2>
            <input aria-label={t(lang, 'newNoteTitle')} value={noteTitle} onChange={(e) => setNoteTitle(e.target.value)} placeholder={t(lang, 'newNoteTitle')} />
            <textarea rows={4} aria-label={t(lang, 'newNoteBody')} value={noteBody} onChange={(e) => setNoteBody(e.target.value)} placeholder={t(lang, 'newNoteBody')} />
            <button
              type="button"
              className="btn"
              onClick={() => {
                if (!noteTitle.trim()) return;
                const note = {
                  id: `note_${Date.now()}`,
                  bookId: selectedBook?.id ?? 'general',
                  chapterNumber: 1,
                  linkedPage: selectedBook?.currentPage ?? 1,
                  title: noteTitle.trim(),
                  contentMarkdown: noteBody,
                  updatedAtMillis: Date.now()
                };
                setWorkspace((prev) => ({ ...prev, notes: [note, ...prev.notes] }));
                enqueueSync('UPSERT_NOTE', note.id, note);
                setNoteTitle('');
                setNoteBody('');
              }}
            >
              {t(lang, 'saveNote')}
            </button>
            {workspace.notes.map((n) => (
              <div key={n.id} id={`note-card-${n.id}`} className={`passage-card note-card ${focusedNoteId === n.id ? 'focused' : ''}`}>
                <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                  <div>
                    <strong>{n.title}</strong> <span className="muted">(p.{n.linkedPage})</span>
                  </div>
                  <button
                    type="button"
                    className="btn danger"
                    onClick={() => {
                      setWorkspace((prev) => ({ ...prev, notes: prev.notes.filter((x) => x.id !== n.id) }));
                      enqueueSync('DELETE_NOTE', n.id, { deletedAtMillis: Date.now() });
                    }}
                  >
                    {t(lang, 'deleteNote')}
                  </button>
                </div>
                <p style={{ margin: '0.35rem 0 0', whiteSpace: 'pre-wrap' }}>{n.contentMarkdown}</p>
              </div>
            ))}
          </section>
        )}
  
        {activeTab === 'toolbox' && (
          <section className="grid-2">
            <div className="card">
              <h2>{ar ? 'استوديو الدراسة' : 'Study Studio'}</h2>
              <p className="muted">{ar ? 'أنشئ مواد قابلة للتحرير من محتوى مكتبتك وأسئلتك وبطاقاتك المحفوظة.' : 'Create editable materials from your library text, saved questions, and flashcards.'}</p>
              {workspace.books.length === 0 ? (
                <p className="passage-card">{ar ? 'أضف كتاباً أولاً لإنشاء مواد دراسية مرتبطة بمصادرك.' : 'Add a book first to create materials linked to your sources.'}</p>
              ) : (
                <>
                  <label htmlFor="studio-book">{ar ? 'المصدر' : 'Source book'}</label>
                  <select id="studio-book" value={selectedBookId} onChange={(event) => { setSelectedBookId(event.target.value); setStudioArtifact(null); setStudioArtifactId(null); }}>
                    {workspace.books.map((book) => <option key={book.id} value={book.id}>{book.title}</option>)}
                  </select>
                  <label htmlFor="studio-kind" style={{ marginTop: 10 }}>{ar ? 'نوع المادة' : 'Material'}</label>
                  <select id="studio-kind" value={studioKind} onChange={(event) => { setStudioKind(event.target.value as StudyArtifactKind | AiStudyArtifactKind); setStudioArtifact(null); setStudioArtifactId(null); setStudioError(''); }}>
                    <option value="STUDY_GUIDE">{ar ? 'دليل دراسة من الفصول' : 'Chapter study guide'}</option>
                    <option value="QUESTION_BANK">{ar ? 'بنك الأسئلة المحفوظة' : 'Saved question bank'}</option>
                    <option value="FLASHCARD_SHEET">{ar ? 'ورقة البطاقات المحفوظة' : 'Saved flashcard sheet'}</option>
                    <option value="PRACTICE_QUIZ">{ar ? 'اختبار تدريبي مولّد' : 'AI practice quiz'}</option>
                    <option value="GLOSSARY">{ar ? 'مسرد مصطلحات' : 'AI glossary'}</option>
                    <option value="LESSON_PLAN">{ar ? 'خطة درس' : 'AI lesson plan'}</option>
                    <option value="COMPARISON_TABLE">{ar ? 'جدول مقارنة' : 'AI comparison table'}</option>
                  </select>
                  {['STUDY_GUIDE', 'QUESTION_BANK', 'FLASHCARD_SHEET'].includes(studioKind) ? (
                    <button type="button" className="btn" style={{ marginTop: 12 }} onClick={() => {
                      const sourceBook = workspace.books.find((book) => book.id === selectedBookId);
                      if (sourceBook) {
                        setStudioArtifact(createStudyArtifact(sourceBook, studioKind as StudyArtifactKind, workspace.questions, workspace.flashcards));
                        setStudioArtifactId(null);
                      }
                      setStudioError('');
                    }}>{ar ? 'إنشاء مادة من المصدر' : 'Create from source'}</button>
                  ) : (
                    <button type="button" className="btn" style={{ marginTop: 12 }} onClick={() => void generateStudioMaterial()} disabled={studioBusy || workspace.settings.aiConfig.strategy === 'GEMINI_ONLY' && workspace.settings.localOnlyPrivacyMode}>
                      {studioBusy ? (ar ? 'جارٍ الإنشاء…' : 'Generating…') : (studioArtifact?.generationMode === 'AI' ? (ar ? 'إعادة الإنشاء' : 'Regenerate with AI') : (ar ? 'إنشاء باستخدام الذكاء الاصطناعي' : 'Generate with AI'))}
                    </button>
                  )}
                  {workspace.settings.localOnlyPrivacyMode && workspace.settings.aiConfig.strategy === 'GEMINI_ONLY' && ['PRACTICE_QUIZ', 'GLOSSARY', 'LESSON_PLAN', 'COMPARISON_TABLE'].includes(studioKind) && (
                    <p className="muted" role="status">{ar ? 'وضع الخصوصية المحلي يمنع Gemini. اختر Ollama في إعدادات الذكاء الاصطناعي.' : 'Local-only privacy blocks Gemini. Select Ollama in AI settings to continue.'}</p>
                  )}
                  {studioBusy && <p className="muted" role="status">{ar ? 'يتم تحليل نص المصدر وإعداد مسودة قابلة للتحرير…' : 'Reviewing source text and preparing an editable draft…'}</p>}
                  {studioError && <p className="passage-card" role="alert">{studioError}</p>}
                  {studioArtifact && (
                    <div style={{ marginTop: 14 }}>
                      {studioArtifact.generationMode === 'AI' && <p className="passage-card" role="note">{ar ? 'مسودة مولّدة آلياً. راجع كل ادعاء مع الصفحات المشار إليها قبل الاعتماد عليها.' : 'AI-generated draft. Check each claim against its cited pages before relying on it.'}</p>}
                      <label htmlFor="studio-preview-title">{ar ? 'العنوان' : 'Title'}</label>
                      <input id="studio-preview-title" value={studioArtifact.title} onChange={(event) => setStudioArtifact({ ...studioArtifact, title: event.target.value })} />
                      <label htmlFor="studio-preview-content" style={{ marginTop: 10 }}>{ar ? 'المحتوى — يمكنك تعديله قبل الحفظ' : 'Content — edit before saving'}</label>
                      <textarea id="studio-preview-content" rows={14} value={studioArtifact.contentMarkdown} onChange={(event) => setStudioArtifact({ ...studioArtifact, contentMarkdown: event.target.value })} />
                      <p className="muted">{studioArtifact.sourcePages.length ? (ar ? `صفحات المصدر: ${studioArtifact.sourcePages.join('، ')}` : `Source pages: ${studioArtifact.sourcePages.join(', ')}`) : (ar ? 'المادة مبنية على العناصر المحفوظة لهذا الكتاب.' : 'Material uses saved items linked to this book.')}</p>
                      <div className="row-wrap">
                        <button type="button" className="btn" onClick={() => persistStudioArtifact(studioArtifact)}>
                          {studioArtifactId ? (ar ? 'تحديث المادة المحفوظة' : 'Update saved material') : (ar ? 'حفظ في استوديو الدراسة' : 'Save to Study Studio')}
                        </button>
                        <button type="button" className="btn secondary" onClick={() => {
                          const note = { id: `note_${Date.now()}`, bookId: selectedBookId, chapterNumber: 1, linkedPage: studioArtifact.sourcePages[0] ?? 1, title: studioArtifact.title.trim() || 'Study material', contentMarkdown: studioArtifact.contentMarkdown, updatedAtMillis: Date.now() };
                          setWorkspace((prev) => ({ ...prev, notes: [note, ...prev.notes] }));
                          enqueueSync('UPSERT_NOTE', note.id, note);
                          setBanner(ar ? 'تم حفظ المادة في الملاحظات ومزامنتها عند الاتصال.' : 'Material saved to Notes and queued for sync.');
                        }}>{ar ? 'حفظ في الملاحظات' : 'Save to Notes'}</button>
                        <button type="button" className="btn secondary" onClick={() => {
                          const blobUrl = URL.createObjectURL(new Blob([studioArtifact.contentMarkdown], { type: 'text/markdown;charset=utf-8' }));
                          const link = document.createElement('a');
                          link.href = blobUrl;
                          link.download = `${studioArtifact.title.replace(/[^\p{L}\p{N}-]+/gu, '-').replace(/^-|-$/g, '') || 'study-material'}.md`;
                          link.click();
                          URL.revokeObjectURL(blobUrl);
                        }}>{ar ? 'تنزيل Markdown' : 'Download Markdown'}</button>
                      </div>
                      {studioArtifact.generatedQuestions && studioArtifact.generatedQuestions.length > 0 && (
                        <section className="studio-question-review" aria-labelledby="studio-question-review-title">
                          <h3 id="studio-question-review-title">{ar ? 'راجع الأسئلة قبل إضافتها إلى بنك الأسئلة' : 'Review questions before adding them to your question bank'}</h3>
                          <p className="muted">{ar ? 'تحقق من نص السؤال والإجابة والخيارات مع صفحات المصدر. تعديلات هذه القائمة تخص بنك الأسئلة؛ عدّل Markdown أعلاه بشكل منفصل إذا أردت أن تعكس الملاحظة التغييرات نفسها. الأسئلة المحفوظة محلية لهذا الحساب.' : 'Check each question, answer, and option against its source page. These edits apply to the question bank; edit the Markdown above separately if the saved note should reflect them. Saved questions stay in this account’s local workspace.'}</p>
                          {studioArtifact.generatedQuestions.map((question, index) => (
                            <fieldset className="studio-question-card" key={question.id}>
                              <legend>{ar ? `السؤال ${index + 1} · الصفحة ${question.sourcePage}` : `Question ${index + 1} · page ${question.sourcePage}`}</legend>
                              <label>{ar ? 'السؤال' : 'Question'}
                                <textarea rows={2} maxLength={700} value={question.questionText} onChange={(event) => updateStudioQuestion(question.id, { questionText: event.target.value })} />
                              </label>
                              <label>{ar ? 'الإجابة الصحيحة' : 'Correct answer'}
                                <input maxLength={500} value={question.correctAnswer} onChange={(event) => updateStudioQuestion(question.id, { correctAnswer: event.target.value })} />
                              </label>
                              {question.questionType === 'MCQ' && <div className="studio-question-options">
                                {question.options.map((option, optionIndex) => <label key={optionIndex}>{ar ? `الخيار ${optionIndex + 1}` : `Option ${optionIndex + 1}`}
                                  <input maxLength={240} value={option} onChange={(event) => updateStudioQuestion(question.id, { options: question.options.map((item, idx) => idx === optionIndex ? event.target.value : item) })} />
                                </label>)}
                              </div>}
                              <label>{ar ? 'التفسير' : 'Explanation'}
                                <textarea rows={2} maxLength={1200} value={question.explanation} onChange={(event) => updateStudioQuestion(question.id, { explanation: event.target.value })} />
                              </label>
                            </fieldset>
                          ))}
                          <button type="button" className="btn" disabled={!studioQuestionsValid || studioQuestionsAllSaved} onClick={() => {
                            const questionsToAdd = studioArtifact.generatedQuestions?.filter((question) => !workspace.questions.some((saved) => saved.id === question.id)) ?? [];
                            if (!questionsToAdd.length) return;
                            setWorkspace((previous) => ({ ...previous, questions: [...questionsToAdd, ...previous.questions] }));
                            setBanner(ar ? `أُضيفت ${questionsToAdd.length} أسئلة إلى بنك الأسئلة المحلي.` : `Added ${questionsToAdd.length} questions to the local question bank.`);
                          }}>{studioQuestionsAllSaved ? (ar ? 'أُضيفت إلى بنك الأسئلة' : 'Added to question bank') : (ar ? 'أضف الأسئلة التي راجعتها إلى البنك' : 'Add reviewed questions to bank')}</button>
                          <button type="button" className="btn secondary" disabled={!studioQuestionsValid} onClick={() => {
                            const cards = createFlashcardsFromQuestions(studioQuestions, workspace.flashcards);
                            if (!cards.length) {
                              setBanner(ar ? 'كل الأسئلة الصالحة لها بطاقات مراجعة مطابقة بالفعل.' : 'Every valid question already has a matching review card.');
                              return;
                            }
                            setWorkspace((previous) => {
                              const fresh = cards.filter((card) => !previous.flashcards.some((existing) => existing.id === card.id));
                              return fresh.length ? { ...previous, flashcards: [...fresh, ...previous.flashcards] } : previous;
                            });
                            cards.forEach((card) => enqueueSync('UPSERT_FLASHCARD', card.id, card));
                            setBanner(ar ? `أُضيفت ${cards.length} بطاقات مراجعة من الأسئلة المراجعة.` : `Added ${cards.length} review card(s) from the reviewed questions.`);
                          }}>{ar ? 'أنشئ بطاقات مراجعة' : 'Create review cards'}</button>
                        </section>
                      )}
                    </div>
                  )}
                </>
              )}
              <section className="studio-library" aria-labelledby="studio-library-title">
                <h3 id="studio-library-title">{ar ? 'موادك المحفوظة' : 'Your saved materials'}</h3>
                <p className="muted">{ar ? 'تُحفظ على هذا الجهاز فقط. تنزيل Markdown يعمل دون اتصال.' : 'Saved on this device only. Markdown download works offline.'}</p>
                {(workspace.studyArtifacts ?? []).length === 0 ? (
                  <p className="passage-card">{ar ? 'ستظهر المواد التي تحفظها هنا للعودة إليها لاحقاً.' : 'Materials you save will appear here for later revision.'}</p>
                ) : (
                  <div className="studio-library-list">
                    {(workspace.studyArtifacts ?? []).map((record) => (
                      <article className={`studio-library-item ${record.id === studioArtifactId ? 'active' : ''}`} key={record.id}>
                        <div className="studio-library-main">
                          <div>
                            <strong>{record.title}</strong>
                            <p className="muted">
                              {STUDIO_KIND_LABEL[record.kind][ar ? 1 : 0]} · {record.bookTitle || (ar ? 'مصدر محذوف' : 'Source unavailable')}
                              {' · '}{record.generationMode === 'AI' ? (ar ? 'مولّد آلياً' : 'AI draft') : (ar ? 'من المصدر' : 'Source-only')}
                              {' · '}{new Date(record.updatedAtMillis).toLocaleDateString(ar ? 'ar' : 'en')}
                            </p>
                          </div>
                          <div className="row-wrap">
                            <button type="button" className="btn secondary" onClick={() => openSavedStudioArtifact(record)}>
                              {ar ? 'فتح' : 'Open'}
                            </button>
                            <button type="button" className="btn secondary" onClick={() => {
                              const blobUrl = URL.createObjectURL(new Blob([record.contentMarkdown], { type: 'text/markdown;charset=utf-8' }));
                              const link = document.createElement('a');
                              link.href = blobUrl;
                              link.download = `${record.title.replace(/[^\p{L}\p{N}-]+/gu, '-').replace(/^-|-$/g, '') || 'study-material'}.md`;
                              link.click();
                              URL.revokeObjectURL(blobUrl);
                            }}>{ar ? 'تنزيل' : 'Download'}</button>
                            <button type="button" className="btn danger" onClick={() => deleteSavedStudioArtifact(record)}>
                              {ar ? 'حذف' : 'Delete'}
                            </button>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
  
            </div>
  
            <div className="card">
              <h3>{ar ? 'حاسبة علمية' : 'Scientific Calculator'}</h3>
              <input aria-label={t(lang, 'calcExpression')} value={calcExpr} onChange={(e) => setCalcExpr(e.target.value)} placeholder={t(lang, 'calcExpression')} />
              <div className="row-wrap">
                <button type="button" className="btn" onClick={() => setCalcOutput(evaluateMathExpression(calcExpr))}>
                  {t(lang, 'calcEval')}
                </button>
                <output className="badge ok" aria-live="polite">{calcOutput}</output>
              </div>
            </div>
          </section>
        )}
  
        {activeTab === 'security' && (
          <section className="grid-2">
            <h2 className="sr-only">{t(lang, 'navSecurity')}</h2>
            <div className="card">
              <h3>{t(lang, 'authSectionTitle')}</h3>
              {!firebaseConfigured ? (
                <p className="muted">{t(lang, 'authNotConfigured')}</p>
              ) : !authSession ? (
                <>
                  <input value={authEmail} onChange={(e) => setAuthEmail(e.target.value)} placeholder={t(lang, 'authEmail')} type="email" />
                  <input value={authPassword} onChange={(e) => setAuthPassword(e.target.value)} placeholder={t(lang, 'authPassword')} type="password" />
                  <input value={authDisplayName} onChange={(e) => setAuthDisplayName(e.target.value)} placeholder={t(lang, 'authDisplayName')} />
                  <div className="row-wrap">
                    <button type="button" className="btn" disabled={authBusy} onClick={() => handleAuthAction('signin')}>
                      {t(lang, 'authSignIn')}
                    </button>
                    <button type="button" className="btn secondary" disabled={authBusy} onClick={() => handleAuthAction('signup')}>
                      {t(lang, 'authSignUp')}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p>
                    {t(lang, 'authSignedInAs')} <strong>{authSession.displayName || authSession.email}</strong> ({authSession.email})
                  </p>
                  <p className="muted">Firebase UID: <code>{authSession.uid}</code></p>
                  <button type="button" className="btn secondary" onClick={handleSignOut}>
                    {t(lang, 'authSignOut')}
                  </button>
                  <div className="passage-card" style={{ borderColor: 'var(--danger)' }}>
                    <strong>{t(lang, 'deleteAccountTitle')}</strong>
                    <p className="muted">{t(lang, 'deleteAccountHint')}</p>
                    <input
                      value={deleteConfirmText}
                      onChange={(e) => setDeleteConfirmText(e.target.value)}
                      placeholder={t(lang, 'deleteAccountConfirmPlaceholder')}
                    />
                    <button
                      type="button"
                      className="btn danger"
                      disabled={authBusy || deleteConfirmText.trim() !== 'DELETE'}
                      onClick={handleDeleteAccount}
                      style={{ marginTop: 8 }}
                    >
                      {t(lang, 'deleteAccountBtn')}
                    </button>
                  </div>
                </>
              )}
  
              <h3 style={{ marginTop: 12 }}>{t(lang, 'syncCenterTitle')}</h3>
              <label className="row-wrap">
                <input
                  type="checkbox"
                  style={{ width: 'auto' }}
                  checked={workspace.settings.localOnlyPrivacyMode}
                  onChange={(e) => {
                    const privacy = e.target.checked;
                    setWorkspace((prev) => ({
                      ...prev,
                      settings: { ...prev.settings, localOnlyPrivacyMode: privacy, updatedAtMillis: Date.now() }
                    }));
                    setSyncState((s) => ({ ...s, localOnlyMode: privacy }));
                  }}
                />
                <span>{t(lang, 'privacyMode')}</span>
              </label>
              <p className="muted">{t(lang, 'privacyModeDesc')}</p>
              {(syncState.deadLetterCount ?? 0) > 0 && (
                <div className="row-wrap">
                  <span className="badge warn">
                    {t(lang, 'deadLetterNotice')}: {syncState.deadLetterCount}
                  </span>
                  <button
                    type="button"
                    className="btn secondary"
                    onClick={() => {
                      const count = store.requeueDeadLetters(currentUid);
                      setSyncState(store.loadSyncMeta(currentUid));
                      setBanner(`Requeued ${count} failed sync item(s).`);
                    }}
                  >
                    {t(lang, 'retryDeadLetters')}
                  </button>
                </div>
              )}
              <div className="row-wrap">
                <button
                  type="button"
                  className="btn"
                  disabled={workspace.settings.localOnlyPrivacyMode}
                  onClick={handleSyncNow}
                >
                  {t(lang, 'syncNow')}
                </button>
                <button
                  type="button"
                  className="btn secondary"
                  onClick={() => {
                    const json = store.exportNonSecretJson(workspace);
                    const blob = new Blob([json], { type: 'application/json' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = 'sora_workspace_export.json';
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                >
                  {t(lang, 'exportJson')}
                </button>
                <button
                  type="button"
                  className="btn danger"
                  onClick={async () => {
                    store.clearAll(currentUid);
                    let storageWarning = '';
                    try {
                      await store.clearWorkspacePersistent(currentUid);
                    } catch (error) {
                      storageWarning = error instanceof Error ? error.message : 'workspace cleanup failed';
                    }
                    let nextState: SoraWorkspaceState;
                    try {
                      nextState = await store.loadWorkspacePersistent('guest');
                    } catch (error) {
                      nextState = store.loadWorkspace('guest');
                      storageWarning ||= error instanceof Error ? error.message : 'guest workspace storage unavailable';
                    }
                    workspaceScopeRef.current = 'guest';
                    setWorkspace(nextState);
                    setSelectedBookId(nextState.books[0]?.id ?? '');
                    secretStore.clearAll();
                    setGeminiKeyInput('');
                    setAuthSession(null);
                    setPendingDeleteBookId(null);
                    setSyncState(store.loadSyncMeta('guest'));
                    setBanner(storageWarning
                      ? `Signed out, but local workspace cleanup needs attention: ${storageWarning}`
                      : 'Local workspace cleared.');
                  }}
                >
                  {t(lang, 'clearData')}
                </button>
              </div>
            </div>
  
            <div className="card">
              <h3>{t(lang, 'aiStrategy')}</h3>
              <select
                aria-label={t(lang, 'aiStrategy')}
                value={workspace.settings.aiConfig.strategy}
                onChange={(e) =>
                  setWorkspace((p) => ({
                    ...p,
                    settings: {
                      ...p.settings,
                      aiConfig: { ...p.settings.aiConfig, strategy: e.target.value as AiStrategy }
                    }
                  }))
                }
              >
                <option value="AUTO">AUTO</option>
                <option value="OLLAMA_FIRST">OLLAMA_FIRST</option>
                <option value="GEMINI_FIRST">GEMINI_FIRST</option>
                <option value="OLLAMA_ONLY">OLLAMA_ONLY</option>
                <option value="GEMINI_ONLY">GEMINI_ONLY</option>
              </select>
              <label htmlFor="ollama-endpoint">{t(lang, 'ollamaEndpoint')}</label>
              <input
                id="ollama-endpoint"
                value={workspace.settings.aiConfig.ollamaEndpoint}
                onChange={(e) =>
                  setWorkspace((p) => ({
                    ...p,
                    settings: {
                      ...p.settings,
                      aiConfig: { ...p.settings.aiConfig, ollamaEndpoint: e.target.value }
                    }
                  }))
                }
                onBlur={() => {
                  const check = validateOllamaEndpoint(workspace.settings.aiConfig.ollamaEndpoint);
                  if (!check.valid) setBanner(check.error ?? 'Invalid Ollama URL');
                }}
              />
              <label htmlFor="ollama-model">{t(lang, 'ollamaModel')}</label>
              <input
                id="ollama-model"
                value={workspace.settings.aiConfig.ollamaModel}
                onChange={(e) =>
                  setWorkspace((p) => ({
                    ...p,
                    settings: { ...p.settings, aiConfig: { ...p.settings.aiConfig, ollamaModel: e.target.value } }
                  }))
                }
              />
              <label htmlFor="gemini-model">{t(lang, 'geminiModel')}</label>
              <input
                id="gemini-model"
                value={workspace.settings.aiConfig.geminiModel}
                onChange={(e) =>
                  setWorkspace((p) => ({
                    ...p,
                    settings: { ...p.settings, aiConfig: { ...p.settings.aiConfig, geminiModel: e.target.value } }
                  }))
                }
              />
              <label htmlFor="gemini-api-key">{t(lang, 'geminiApiKey')}</label>
              <div className="row-wrap">
                <input
                  id="gemini-api-key"
                  style={{ flex: 1 }}
                  type="password"
                  value={geminiKeyInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    setGeminiKeyInput(val);
                    void secretStore.setEphemeralSessionSecret('gemini_api_key', val);
                  }}
                />
                <button
                  type="button"
                  className="btn secondary"
                  onClick={() => {
                    setGeminiKeyInput('');
                    void secretStore.setEphemeralSessionSecret('gemini_api_key', '');
                  }}
                >
                  {t(lang, 'clearGeminiKey')}
                </button>
              </div>
              <p className="muted">{t(lang, 'geminiKeySessionNotice')}</p>
              <div className="row-wrap">
                <button
                  type="button"
                  className="btn secondary"
                  onClick={async () => {
                    const res = await testOllamaConnection(workspace.settings.aiConfig);
                    setAiStatusMsg(res.message);
                  }}
                >
                  {t(lang, 'testOllamaBtn')}
                </button>
                <button
                  type="button"
                  className="btn secondary"
                  disabled={workspace.settings.localOnlyPrivacyMode}
                  onClick={async () => {
                    const res = await testGeminiConnection(
                      workspace.settings.aiConfig.geminiModel,
                      geminiKeyInput,
                      workspace.settings.aiConfig.timeoutMs,
                      workspace.settings.localOnlyPrivacyMode
                    );
                    setAiStatusMsg(res.message);
                  }}
                >
                  {t(lang, 'testGeminiBtn')}
                </button>
              </div>
              {aiStatusMsg && <p className="badge ok">{aiStatusMsg}</p>}
            </div>
          </section>
        )}
      </main>

      <Suspense fallback={null}>{exportModalOpen && <ExportPreviewModal
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        workspace={workspace}
        analyticsReport={analyticsReport}
        selectedBook={selectedBook}
        studentName={authSession?.displayName || authSession?.email || 'SŌRA Student'}
        secretsToRedact={[geminiKeyInput, authSession?.idToken ?? '', authSession?.refreshToken ?? '']}
        latestRevisionPlan={latestRevisionPlan}
        initialDocType={exportInitialDocType}
      />}

      {aiPanelOpen && <AiAssistantPanel
        open={aiPanelOpen}
        onClose={() => {
          setAiPanelOpen(false);
          setClassroomTutorPrompt('');
          setResearchSeedPrompt('');
        }}
        initialTutorPrompt={classroomTutorPrompt}
        initialResearchPrompt={researchSeedPrompt}
        tutorApproach={workspace.settings.tutorApproach}
        onTutorApproachChange={(tutorApproach) => setWorkspace((previous) => ({ ...previous, settings: { ...previous.settings, tutorApproach } }))}
        lang={lang}
        book={selectedBook}
        books={workspace.books}
        aiConfig={workspace.settings.aiConfig}
        runtimeGeminiKey={geminiKeyInput}
        localOnlyPrivacyMode={workspace.settings.localOnlyPrivacyMode}
        gatewayBaseUrl={aiGatewayBaseUrl}
        firebaseIdToken={authSession?.idToken}
        analytics={analyticsReport}
        questions={workspace.questions}
        onApplyRevisionPlan={(plan) => {
          setLatestRevisionPlan(plan);
          const created: PlannerTask[] = plan.steps.map((st, idx) => ({
            id: `plan_${Date.now()}_${idx}`,
            title: `${st.dayLabel}: ${st.topic}`,
            taskType: st.taskType,
            subjectName: selectedBook?.subjectName ?? 'General',
            bookId: selectedBook?.id,
            chapterNumber: st.chapterNumber,
            dueDateMillis: Date.now() + (idx + 1) * 86_400_000,
            estimatedMinutes: st.durationMinutes,
            priority: st.priority,
            completed: false
          }));
          setWorkspace((prev) => ({
            ...prev,
            tasks: [...created, ...(prev.tasks ?? [])]
          }));
          setBanner(`Applied ${created.length} revision task(s).`);
        }}
        onAddGeneratedQuestions={(qs) => {
          setWorkspace((prev) => ({
            ...prev,
            questions: [...qs, ...prev.questions]
          }));
          setBanner(`Added ${qs.length} targeted question(s) to exam bank.`);
        }}
        onAddQuestionsAsFlashcards={(qs) => {
          const cards = createFlashcardsFromQuestions(qs, workspace.flashcards);
          if (cards.length === 0) return 0;
          setWorkspace((prev) => {
            const fresh = cards.filter((card) => !prev.flashcards.some((existing) => existing.id === card.id));
            return fresh.length ? { ...prev, flashcards: [...fresh, ...prev.flashcards] } : prev;
          });
          cards.forEach((card) => enqueueSync('UPSERT_FLASHCARD', card.id, card));
          setBanner(`Added ${cards.length} review card(s) linked to generated questions.`);
          return cards.length;
        }}
        onSaveFindingAsNote={(finding) => {
          const note = createAiFindingNote(finding);
          if (!note) return false;
          setWorkspace((prev) => ({ ...prev, notes: [note, ...prev.notes] }));
          enqueueSync('UPSERT_NOTE', note.id, note);
          setBanner(ar ? 'تم حفظ نتيجة المساعد في الملاحظات مع صفحات المصدر.' : 'AI finding saved to Notes with its source pages.');
          return true;
        }}
        onExportRevisionPlanPdf={(plan) => {
          setLatestRevisionPlan(plan);
          setAiPanelOpen(false);
          openExportDialog('REVISION_PLAN');
        }}
        onOpenEvidence={(bookId, pageNumber) => {
          setSelectedBookId(bookId);
          setWorkspace((prev) => ({
            ...prev,
            books: prev.books.map((candidate) => candidate.id === bookId
              ? { ...candidate, currentPage: pageNumber, lastUpdatedMillis: Date.now() }
              : candidate)
          }));
          setAiPanelOpen(false);
          setClassroomTutorPrompt('');
          setResearchSeedPrompt('');
          setActiveTab('reader');
        }}
        tutorConversationId={selectedBook?.id ?? 'workspace'}
        savedTutorTurns={(workspace.tutorConversations ?? []).find(
          (conversation) => conversation.id === (selectedBook?.id ?? 'workspace')
        )?.turns ?? []}
        onTutorTurnsChange={(turns) => {
          const conversationId = selectedBook?.id ?? 'workspace';
          setWorkspace((prev) => {
            const existing = prev.tutorConversations ?? [];
            const others = existing.filter((conversation) => conversation.id !== conversationId);
            if (turns.length === 0) return { ...prev, tutorConversations: others };
            const previousTitle = existing.find((conversation) => conversation.id === conversationId)?.title;
            return {
              ...prev,
              tutorConversations: [{
                id: conversationId,
                ...(selectedBook ? { bookId: selectedBook.id } : {}),
                title: previousTitle ?? (selectedBook?.title ?? 'General tutoring'),
                updatedAtMillis: Date.now(),
                turns
              }, ...others].slice(0, 12)
            };
          });
        }}
      />}</Suspense>
    </div>
  );
}
