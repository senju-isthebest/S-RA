type AppLanguage = 'en' | 'ar';
type DesktopTheme = 'dark' | 'light';
type TabId =
  | 'library'
  | 'reader'
  | 'exams'
  | 'flashcards'
  | 'analytics'
  | 'planner'
  | 'aiStudio'
  | 'security';

type StudyAssistantAction =
  | 'QA'
  | 'EXPLAIN_CHAPTER'
  | 'SIMPLIFY_CONCEPT'
  | 'CONFIGURABLE_SUMMARY'
  | 'COMPARE_CONCEPTS'
  | 'STEP_BY_STEP_PROBLEM'
  | 'MISTAKE_ANALYSIS'
  | 'REVISION_PLAN'
  | 'TARGETED_EXAM'
  | 'SESSION_COACHING'
  | 'SOCRATIC_TUTOR';

type TutorApproach =
  | 'SOCRATIC'
  | 'STEP_BY_STEP'
  | 'EXAMPLES'
  | 'EXPLAIN_SIMPLY'
  | 'EXAM_PREP'
  | 'MISCONCEPTION_CORRECTION'
  | 'COMPARE_CONCEPTS'
  | 'RESEARCH_ASSISTANCE';

type SummaryDetailLevel = 'BRIEF' | 'STANDARD' | 'DEEP' | 'EXAM_REVISION';

type ExportDocType =
  | 'STUDY_NOTES'
  | 'TEXTBOOK_SUMMARY'
  | 'GENERATED_EXAM'
  | 'EXAM_ANSWER_KEY'
  | 'FLASHCARDS'
  | 'STUDY_PROGRESS_REPORT'
  | 'CHAPTER_SUMMARY'
  | 'LEARNING_ANALYTICS'
  | 'REVISION_PLAN';

interface DesktopBook {
  id: string;
  title: string;
  subjectName: string;
  totalPages: number;
  currentPage: number;
  lastUpdatedMillis?: number;
  bookmarkedPages: number[];
  highlightsByPage?: Record<number, string[]>;
  chapters: Array<{ id?: string; chapterNumber: number; title: string; startPage?: number; endPage?: number; summary?: string }>;
  pages: Array<{ pageNumber: number; text: string }>;
}

interface DesktopQuestion {
  id: string;
  bookId: string;
  chapterNumber: number;
  sourcePage?: number;
  questionType: string;
  difficulty?: 'EASY' | 'MEDIUM' | 'HARD';
  marks: number;
  questionText: string;
  options?: string[];
  correctAnswer: string;
  explanation?: string;
  topic?: string;
  attempts?: number;
  correctCount?: number;
  incorrectCount?: number;
  mistakeResolved?: boolean;
  lastAttemptAtMillis?: number;
}

interface DesktopExamRecord {
  id: string;
  title: string;
  bookId: string;
  questionIds: string[];
  answersByQuestionId: Record<string, string>;
  score: number;
  totalMarks: number;
  percentage: number;
  createdAtMillis: number;
  submittedAtMillis?: number;
  timeSpentSeconds?: number;
  status: 'IN_PROGRESS' | 'SUBMITTED';
}

interface DesktopFlashcard {
  id: string;
  bookId: string;
  chapterNumber: number;
  front: string;
  back: string;
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  nextReviewAtMillis: number;
  lastRating?: 'EASY' | 'MEDIUM' | 'GOOD' | 'HARD' | 'UNSEEN';
  lastReviewedAtMillis?: number;
}

interface DesktopFocusSession {
  id: string;
  subjectName: string;
  bookId?: string;
  chapterNumber?: number;
  durationMinutes: number;
  goalText?: string;
  completedAtMillis: number;
}

interface DesktopPlannerTask {
  id: string;
  title: string;
  taskType: string;
  subjectName: string;
  bookId?: string;
  chapterNumber?: number;
  dueDateMillis: number;
  estimatedMinutes: number;
  priority: string;
  completed: boolean;
  completedAtMillis?: number;
}

interface DesktopStudyNote {
  id: string;
  bookId: string;
  linkedPage: number;
  title: string;
  contentMarkdown: string;
  updatedAtMillis: number;
}

interface DesktopAnalyticsReport {
  generatedAtMillis: number;
  hasAnyActivityData: boolean;
  hasReliableTimelineData: boolean;
  overallProgressPercent: number;
  readerPositionPageSum: number;
  totalPagesCount: number;
  chaptersTotalCount: number;
  chaptersSummarizedCount: number;
  questionAccuracyPercent: number;
  hasAttemptedQuestions: boolean;
  attemptedQuestionsCount: number;
  flashcardRetentionPercent: number;
  hasReviewedFlashcards: boolean;
  reviewedFlashcardsCount: number;
  dueFlashcardsCount: number;
  submittedExamsCount: number;
  avgExamScorePercent: number;
  totalRecordedFocusMinutes: number;
  focusSessionsCount: number;
  notesCount: number;
  reliableStreakDays: number;
  isStreakVerifiedFromHistory: boolean;
  dailyActivity: Array<{
    dateKey: string;
    label: string;
    studyMinutes: number;
    examsSubmitted: number;
    avgExamPercent: number | null;
    flashcardsReviewed: number;
    questionsPracticed: number;
    tasksCompleted: number;
    notesUpdated: number;
    totalEvents: number;
  }>;
  weeklyActivity: Array<{
    weekLabel: string;
    startDateKey: string;
    endDateKey: string;
    studyMinutes: number;
    examsSubmitted: number;
    questionsPracticed: number;
    avgExamPercent: number | null;
    totalEvents: number;
  }>;
  examHistory: Array<{
    examId: string;
    title: string;
    timestampMillis: number;
    percentage: number;
    score: number;
    totalMarks: number;
  }>;
  periodComparison: {
    recentStudyMinutes: number;
    priorStudyMinutes: number;
    studyMinutesDelta: number;
    recentExamAvgPercent: number | null;
    priorExamAvgPercent: number | null;
    examAvgDeltaPercent: number | null;
    recentEventsCount: number;
    priorEventsCount: number;
    hasComparableActivity: boolean;
    hasComparableExams: boolean;
  };
  subjectProgress: Array<{
    subjectName: string;
    bookCount: number;
    readerPositionPageSum: number;
    totalPagesCount: number;
    focusMinutes: number;
    questionAccuracyPercent: number | null;
  }>;
  weakTopics: Array<{
    topic: string;
    bookId: string;
    chapterNumber: number;
    attempts: number;
    correctCount: number;
    incorrectCount: number;
    unresolvedMistakes: number;
    accuracyPercent: number;
  }>;
  strongTopics: Array<{
    topic: string;
    bookId: string;
    chapterNumber: number;
    attempts: number;
    correctCount: number;
    incorrectCount: number;
    unresolvedMistakes: number;
    accuracyPercent: number;
  }>;
  recommendations: Array<{
    code: string;
    primaryArg?: string;
    secondaryCount?: number;
  }>;
}

interface DesktopAssistantRequest {
  action: StudyAssistantAction;
  bookId?: string;
  chapterNumber?: number;
  pageNumber?: number;
  userPrompt?: string;
  secondConcept?: string;
  summaryLevel?: SummaryDetailLevel;
  difficulty?: 'EASY' | 'MEDIUM' | 'HARD' | 'MIXED';
  questionCount?: number;
  tutorApproach?: TutorApproach;
  tutorHistory?: Array<{ role: 'student' | 'tutor'; text: string }>;
}

interface DesktopAssistantResponse {
  action: StudyAssistantAction;
  text: string;
  provider: 'OLLAMA' | 'GEMINI';
  model: string;
  revisionPlan?: {
    summary: string;
    focusAreas: string[];
    steps: Array<{
      dayLabel: string;
      topic: string;
      chapterNumber: number;
      taskType: string;
      durationMinutes: number;
      priority: string;
      goal: string;
    }>;
    studyCoachTip: string;
  };
  generatedQuestions?: DesktopQuestion[];
}

interface DesktopRendererState {
  language: AppLanguage;
  theme?: DesktopTheme;
  localOnlyPrivacyMode: boolean;
  settingsUpdatedAtMillis?: number;
  aiConfig: {
    strategy: string;
    ollamaEndpoint: string;
    ollamaModel: string;
    geminiModel: string;
    fallbackEnabled: boolean;
    timeoutMs: number;
  };
  books: DesktopBook[];
  questions: DesktopQuestion[];
  flashcards: DesktopFlashcard[];
  notes: DesktopStudyNote[];
  exams?: DesktopExamRecord[];
  focusSessions?: DesktopFocusSession[];
  tasks?: DesktopPlannerTask[];
}

interface SoraDesktopBridge {
  loadState(): Promise<DesktopRendererState>;
  saveState(state: DesktopRendererState): Promise<boolean>;
  getAnalytics(): Promise<DesktopAnalyticsReport>;
  openBookFile(): Promise<{ book: DesktopBook | null; error: string | null }>;
  deleteBook(bookId: string): Promise<boolean>;
  askBook(bookId: string, query: string): Promise<{ passages: Array<{ chapterNumber: number; pageNumber: number; excerpt: string }>; answer: string }>;
  analyzeChapters(bookId: string): Promise<DesktopBook>;
  runStudyAssistant(request: DesktopAssistantRequest): Promise<DesktopAssistantResponse>;
  exportPdf(spec: { docType: ExportDocType; bookId?: string; chapterNumber?: number; examId?: string; studentName?: string }): Promise<string | null>;
  testOllama(): Promise<{ ok: boolean; models: string[]; message: string }>;
  evaluateExamAnswer(
    question: DesktopQuestion,
    answer: string
  ): Promise<{ isCorrect: boolean; scoreRatio: number; awardedMarks: number; feedback: string; gradedByAi: boolean }>;
  setSecret(keyName: string, value: string): Promise<boolean>;
  getSecretStatus(keyName: string): Promise<boolean>;
  exportJson(): Promise<string | null>;
  authStatus(): Promise<{ configured: boolean; signedIn: boolean; uid: string; email: string; displayName: string }>;
  authSignIn(email: string, password: string): Promise<{ uid: string; email: string; displayName: string }>;
  authSignUp(email: string, password: string, displayName: string): Promise<{ uid: string; email: string; displayName: string }>;
  authSignOut(): Promise<boolean>;
  authDeleteAccount(confirmText: string): Promise<boolean>;
  retryDeadLetters(): Promise<number>;
  syncNow(): Promise<{ status: string; pendingCount: number; deadLetterCount?: number; lastError?: string }>;
  upsertNote(note: DesktopStudyNote): Promise<boolean>;
  deleteNote(noteId: string): Promise<boolean>;
}

interface Window {
  soraDesktop?: SoraDesktopBridge;
}

let activeTab: TabId = 'library';
let state: DesktopRendererState = {
  language: 'en',
  theme: 'dark',
  localOnlyPrivacyMode: false,
  settingsUpdatedAtMillis: 0,
  aiConfig: {
    strategy: 'AUTO',
    ollamaEndpoint: 'http://127.0.0.1:11434',
    ollamaModel: 'llama3.2:3b',
    geminiModel: 'gemini-3-flash-preview',
    fallbackEnabled: true,
    timeoutMs: 30000
  },
  books: [],
  questions: [],
  flashcards: [],
  notes: [],
  exams: [],
  focusSessions: [],
  tasks: []
};

let selectedBookId = '';
let librarySearch = '';
let librarySubjectFilter = '';
let pendingDeleteBookId = '';
let banner = '';
let askAnswer = '';
let askPassages: Array<{ chapterNumber: number; pageNumber: number; excerpt: string }> = [];
let hasGeminiKey = false;
let authInfo: { configured: boolean; signedIn: boolean; uid: string; email: string; displayName: string } = {
  configured: false,
  signedIn: false,
  uid: '',
  email: '',
  displayName: ''
};
let syncStatus: { status: string; pendingCount: number; deadLetterCount?: number; lastError?: string } = {
  status: 'IDLE',
  pendingCount: 0,
  deadLetterCount: 0,
  lastError: ''
};
let ollamaTestResult = '';

// Exams state
let mistakeOnlyFilter = false;
let examTopicFilter = '';
let examRunnerActive = false;
let examRunnerQuestionIds: string[] = [];
let examRunnerAnswers: Record<string, string> = {};
let examRunnerStartedAt = 0;
let lastSubmittedExamSummary = '';
const quickCheckFeedback: Record<string, { ok: boolean; text: string }> = {};

// Flashcards & Notes state
let cardDueOnly = true;
let activeCardIndex = 0;
let showCardBack = false;
let editingNoteId = '';

// Analytics state
let analyticsReport: DesktopAnalyticsReport | null = null;
let analyticsRangeMode: '7D' | '4W' = '7D';
let selectedChartDayIdx: number | null = null;
let selectedExamPointIdx: number | null = null;

// Focus & Planner state
let focusTimerPresetMinutes = 25;
let focusTimerRemainingSec = 25 * 60;
let focusTimerRunning = false;
let focusTimerIntervalId: number | null = null;
let focusTimerSubject = 'General';
let focusTimerGoal = '';

// AI Assistant Studio state
let assistantAction: StudyAssistantAction = 'QA';
let assistantChapter = 1;
let assistantPrompt = '';
let assistantSecondConcept = '';
let assistantSummaryLevel: SummaryDetailLevel = 'STANDARD';
let assistantDifficulty: 'EASY' | 'MEDIUM' | 'HARD' | 'MIXED' = 'MEDIUM';
let assistantQuestionCount = 4;
let assistantTutorApproach: TutorApproach = 'SOCRATIC';
let assistantTutorHistory: Array<{ role: 'student' | 'tutor'; text: string }> = [];
let assistantBusy = false;
let assistantOutput: DesktopAssistantResponse | null = null;

const api = (): SoraDesktopBridge => {
  if (!window.soraDesktop) throw new Error('Desktop preload API unavailable');
  return window.soraDesktop;
};

function isAr(): boolean {
  return state.language === 'ar';
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  children: Array<Node | string> = []
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'className') node.className = v;
    else node.setAttribute(k, v);
  }
  for (const ch of children) {
    node.append(typeof ch === 'string' ? document.createTextNode(ch) : ch);
  }
  return node;
}

function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  children: SVGElement[] = []
): SVGElementTagNameMap[K] {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) {
    node.setAttribute(k, v);
  }
  for (const ch of children) {
    node.appendChild(ch);
  }
  return node;
}

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

async function persist(): Promise<void> {
  state.settingsUpdatedAtMillis = Date.now();
  await api().saveState(state);
}

async function refreshAnalytics(): Promise<void> {
  analyticsReport = await api().getAnalytics();
}

async function triggerPdfExport(
  docType: ExportDocType,
  opts: { bookId?: string; chapterNumber?: number; examId?: string } = {}
): Promise<void> {
  try {
    const out = await api().exportPdf({
      docType,
      bookId: opts.bookId ?? (selectedBookId || state.books[0]?.id),
      chapterNumber: opts.chapterNumber,
      examId: opts.examId,
      studentName: authInfo.displayName || (isAr() ? 'طالب سُورا' : 'SŌRA Student')
    });
    banner = out
      ? isAr()
        ? `تم تصدير ملف PDF بنجاح: ${out}`
        : `Exported PDF: ${out}`
      : isAr()
        ? 'تم إلغاء تصدير PDF.'
        : 'PDF export canceled.';
  } catch (err) {
    banner = err instanceof Error ? err.message : 'PDF export failed';
  }
  render();
}

function activeBook(): DesktopBook | undefined {
  return state.books.find((b) => b.id === selectedBookId) ?? state.books[0];
}

function splitIntoBookPages(text: string): Array<{ pageNumber: number; text: string }> {
  const normalized = text.trim();
  const maxChars = 1600;
  const pages: Array<{ pageNumber: number; text: string }> = [];
  let i = 0;
  let num = 1;
  while (i < normalized.length) {
    pages.push({ pageNumber: num++, text: normalized.slice(i, i + maxChars) });
    i += maxChars;
  }
  return pages.length > 0 ? pages : [{ pageNumber: 1, text: normalized }];
}

function toggleFocusTimer(): void {
  if (focusTimerRunning) {
    if (focusTimerIntervalId !== null) {
      window.clearInterval(focusTimerIntervalId);
      focusTimerIntervalId = null;
    }
    focusTimerRunning = false;
    render();
    return;
  }
  focusTimerRunning = true;
  focusTimerIntervalId = window.setInterval(() => {
    focusTimerRemainingSec = Math.max(0, focusTimerRemainingSec - 1);
    const clockNode = document.getElementById('focus-clock-readout');
    if (clockNode) clockNode.textContent = formatClock(focusTimerRemainingSec);
    if (focusTimerRemainingSec === 0) {
      if (focusTimerIntervalId !== null) {
        window.clearInterval(focusTimerIntervalId);
        focusTimerIntervalId = null;
      }
      focusTimerRunning = false;
      void completeFocusTimerSession(focusTimerPresetMinutes);
    }
  }, 1000);
  render();
}

async function completeFocusTimerSession(minutesOverride?: number): Promise<void> {
  if (focusTimerIntervalId !== null) {
    window.clearInterval(focusTimerIntervalId);
    focusTimerIntervalId = null;
  }
  focusTimerRunning = false;
  const elapsedMinutes = minutesOverride ?? Math.max(1, Math.round((focusTimerPresetMinutes * 60 - focusTimerRemainingSec) / 60));
  const bk = activeBook();
  state.focusSessions = state.focusSessions ?? [];
  state.focusSessions.unshift({
    id: `fs_${Date.now()}`,
    subjectName: focusTimerSubject.trim() || bk?.subjectName || 'General',
    bookId: bk?.id,
    durationMinutes: elapsedMinutes,
    goalText: focusTimerGoal.trim() || (isAr() ? 'جلسة تركيز موثقة' : 'Focused study session'),
    completedAtMillis: Date.now()
  });
  focusTimerRemainingSec = focusTimerPresetMinutes * 60;
  focusTimerGoal = '';
  await persist();
  await refreshAnalytics();
  banner = isAr()
    ? `تم حفظ جلسة تركيز (${elapsedMinutes} دقيقة).`
    : `Recorded ${elapsedMinutes}-minute focus session.`;
  render();
}

async function bootstrap(): Promise<void> {
  state = await api().loadState();
  state.exams = state.exams ?? [];
  state.focusSessions = state.focusSessions ?? [];
  state.tasks = state.tasks ?? [];
  if (state.books.length > 0) selectedBookId = state.books[0].id;
  hasGeminiKey = await api().getSecretStatus('gemini_api_key');
  authInfo = await api().authStatus();
  analyticsReport = await api().getAnalytics();
  render();
}

function renderHeader(): HTMLElement {
  const ar = isAr();
  const theme: DesktopTheme = state.theme === 'light' ? 'light' : 'dark';

  const brand = el('div', { className: 'brand-block' }, [
    el('h1', {}, [ar ? 'سُورا لسطح المكتب' : 'SŌRA Desktop']),
    el('p', {}, [ar ? 'بيئة التعلم الذكية لنظام ويندوز بدون اتصال' : 'Windows Learning Workspace & Offline AI Study Engine'])
  ]);

  const controls = el('div', { className: 'row-wrap' });
  if (authInfo.signedIn) {
    controls.append(el('span', { className: 'badge ok' }, [authInfo.email]));
  }
  controls.append(
    el('span', { className: `badge ${syncStatus.status === 'ERROR' ? 'warn' : 'ok'}` }, [
      `${syncStatus.status} (${syncStatus.pendingCount})`
    ])
  );

  const enBtn = el('button', { className: state.language === 'en' ? 'primary' : '' }, ['EN']);
  enBtn.onclick = async () => {
    state.language = 'en';
    await persist();
    render();
  };

  const arBtn = el('button', { className: state.language === 'ar' ? 'primary' : '' }, ['عربي']);
  arBtn.onclick = async () => {
    state.language = 'ar';
    await persist();
    render();
  };

  const themeBtn = el('button', {}, [
    theme === 'dark' ? (ar ? 'فاتح' : 'Light') : ar ? 'داكن' : 'Dark'
  ]);
  themeBtn.onclick = async () => {
    state.theme = theme === 'dark' ? 'light' : 'dark';
    await persist();
    render();
  };

  controls.append(enBtn, arBtn, themeBtn);
  return el('header', { className: 'topbar' }, [brand, controls]);
}

function renderSidebar(): HTMLElement {
  const ar = isAr();
  const dueCards = state.flashcards.filter((c) => c.nextReviewAtMillis <= Date.now()).length;
  const openTasks = (state.tasks ?? []).filter((t) => !t.completed).length;

  const tabs: Array<[TabId, string, string]> = [
    ['library', ar ? 'المكتبة والرفع' : 'Library & Upload', String(state.books.length)],
    ['reader', ar ? 'القارئ والأسئلة' : 'Reader & Q&A', activeBook() ? `p.${activeBook()!.currentPage}` : '—'],
    ['exams', ar ? 'محرك الاختبارات' : 'Exam Engine', String(state.questions.length)],
    ['flashcards', ar ? 'البطاقات والملاحظات' : 'Flashcards & Notes', `${dueCards}/${state.notes.length}`],
    ['analytics', ar ? 'التحليلات والرسوم' : 'Analytics & Charts', analyticsReport ? `${analyticsReport.overallProgressPercent}%` : '—'],
    ['planner', ar ? 'المخطط والتركيز' : 'Planner & Focus', String(openTasks)],
    ['aiStudio', ar ? 'مساعد الدراسة الذكي' : 'AI Study Assistant', state.aiConfig.strategy],
    ['security', ar ? 'المزامنة والأمان' : 'Sync & Security', state.localOnlyPrivacyMode ? (ar ? 'محلي' : 'Local') : syncStatus.status]
  ];

  const nav = el('nav', { className: 'sidebar-nav', 'aria-label': ar ? 'التنقل الرئيسي' : 'Primary Navigation' });
  for (const [id, label, countText] of tabs) {
    const btn = el(
      'button',
      { className: `nav-item ${activeTab === id ? 'active' : ''}`, type: 'button' },
      [
        el('span', {}, [label]),
        el('small', { className: 'badge' }, [countText])
      ]
    );
    btn.onclick = async () => {
      activeTab = id;
      if (id === 'analytics') {
        await refreshAnalytics();
      }
      render();
    };
    nav.append(btn);
  }
  return nav;
}

function renderLibraryTab(container: HTMLElement): void {
  const ar = isAr();
  const importCard = el('div', { className: 'card' });
  importCard.append(el('h2', {}, [ar ? 'إدارة المكتبة الدراسية' : 'Study Library & Imports']));

  const fileRow = el('div', { className: 'row-wrap' });
  const fileBtn = el('button', { className: 'primary' }, [
    ar ? 'فتح ملف كتاب (.txt / .md / .pdf)' : 'Open Textbook File (.txt / .md / .pdf)'
  ]);
  fileBtn.onclick = async () => {
    const res = await api().openBookFile();
    if (res.error) {
      banner = res.error;
    } else if (res.book) {
      state = await api().loadState();
      selectedBookId = res.book.id;
      await refreshAnalytics();
      banner = ar ? `تم استيراد: ${res.book.title}` : `Imported: ${res.book.title}`;
    }
    render();
  };

  const pdfSummaryBtn = el('button', { ...(state.books.length === 0 ? { disabled: 'true' } : {}) }, [
    ar ? 'تصدير ملخص الكتاب PDF' : 'Export Textbook Summary PDF'
  ]);
  pdfSummaryBtn.onclick = () => void triggerPdfExport('TEXTBOOK_SUMMARY');

  fileRow.append(fileBtn, pdfSummaryBtn);
  importCard.append(fileRow);

  const titleInput = el('input', { placeholder: ar ? 'عنوان الكتاب أو الدرس' : 'Textbook title' });
  const subjInput = el('input', { placeholder: ar ? 'المادة (مثل: الفيزياء)' : 'Subject (e.g. Physics)', value: 'General' });
  const bodyInput = el('textarea', {
    rows: '4',
    placeholder: ar ? 'الصق نصاً دراسياً لإنشاء الصفحات والاختبارات والبطاقات...' : 'Paste study content to index pages, questions, and flashcards...'
  });
  const pasteBtn = el('button', {}, [ar ? 'استيراد النص الدراسي' : 'Import Study Text']);
  pasteBtn.onclick = async () => {
    const text = bodyInput.value.trim();
    if (!text) return;
    const bookId = `book_${Date.now()}`;
    const pages = splitIntoBookPages(text);
    const newBook: DesktopBook = {
      id: bookId,
      title: titleInput.value.trim() || (ar ? 'مادة دراسية' : 'Study Material'),
      subjectName: subjInput.value.trim() || 'General',
      totalPages: pages.length,
      currentPage: 1,
      lastUpdatedMillis: Date.now(),
      bookmarkedPages: [],
      highlightsByPage: {},
      chapters: [{ id: `${bookId}_ch1`, chapterNumber: 1, title: 'Chapter 1', startPage: 1, endPage: pages.length }],
      pages
    };
    state.books.unshift(newBook);
    selectedBookId = bookId;
    await persist();
    await refreshAnalytics();
    banner = ar ? `تمت إضافة: ${newBook.title}` : `Added: ${newBook.title}`;
    render();
  };
  importCard.append(titleInput, subjInput, bodyInput, pasteBtn);

  const booksCard = el('div', { className: 'card' });
  booksCard.append(el('h3', {}, [ar ? `الكتب (${state.books.length})` : `Books (${state.books.length})`]));

  const filterRow = el('div', { className: 'grid-2' });
  const searchInput = el('input', {
    placeholder: ar ? 'بحث في العناوين أو المواضيع...' : 'Search by title or subject...',
    value: librarySearch
  });
  searchInput.oninput = () => {
    librarySearch = searchInput.value;
    render();
  };

  const subjects = Array.from(new Set(state.books.map((b) => b.subjectName))).sort();
  const subjectSel = el('select', {});
  subjectSel.append(el('option', { value: '' }, [ar ? 'كل المواد' : 'All subjects']));
  for (const subj of subjects) {
    const opt = el('option', { value: subj }, [subj]);
    if (subj === librarySubjectFilter) opt.selected = true;
    subjectSel.append(opt);
  }
  subjectSel.onchange = () => {
    librarySubjectFilter = subjectSel.value;
    render();
  };
  filterRow.append(searchInput, subjectSel);
  booksCard.append(filterRow);

  const visibleBooks = state.books.filter((b) => {
    const q = librarySearch.trim().toLowerCase();
    const matchesSearch = !q || b.title.toLowerCase().includes(q) || b.subjectName.toLowerCase().includes(q);
    const matchesSubj = !librarySubjectFilter || b.subjectName === librarySubjectFilter;
    return matchesSearch && matchesSubj;
  });

  if (visibleBooks.length === 0) {
    booksCard.append(
      el('p', { className: 'muted' }, [
        ar ? 'لا توجد كتب مطابقة. افتح ملفاً أو الصق نصاً أعلاه للبدء.' : 'No matching textbooks yet. Open a file or paste study text above.'
      ])
    );
  } else {
    for (const b of visibleBooks) {
      const card = el('div', { className: 'passage' });
      const top = el('div', { className: 'row-wrap space-between' }, [
        el('div', {}, [
          el('strong', {}, [b.title]),
          el('div', { className: 'muted' }, [`${b.subjectName} • p.${b.currentPage}/${b.totalPages}`])
        ]),
        el('span', { className: 'badge' }, [`${Math.round((b.currentPage / Math.max(1, b.totalPages)) * 100)}%`])
      ]);
      const actions = el('div', { className: 'row-wrap' });
      const openBtn = el('button', { className: 'primary' }, [ar ? 'فتح في القارئ' : 'Open Reader']);
      openBtn.onclick = () => {
        selectedBookId = b.id;
        activeTab = 'reader';
        render();
      };
      const aiBtn = el('button', {}, [ar ? 'تحليل بالذكاء' : 'AI Studio']);
      aiBtn.onclick = () => {
        selectedBookId = b.id;
        activeTab = 'aiStudio';
        render();
      };
      const pdfBtn = el('button', {}, [ar ? 'ملخص PDF' : 'Summary PDF']);
      pdfBtn.onclick = () => void triggerPdfExport('TEXTBOOK_SUMMARY', { bookId: b.id });

      const delBtn = el('button', { className: 'danger' }, [
        pendingDeleteBookId === b.id ? (ar ? 'تأكيد الحذف؟' : 'Confirm Delete?') : ar ? 'حذف' : 'Delete'
      ]);
      delBtn.onclick = async () => {
        if (pendingDeleteBookId !== b.id) {
          pendingDeleteBookId = b.id;
          render();
          return;
        }
        await api().deleteBook(b.id);
        pendingDeleteBookId = '';
        state = await api().loadState();
        selectedBookId = state.books[0]?.id ?? '';
        await refreshAnalytics();
        banner = ar ? `تم حذف: ${b.title}` : `Deleted: ${b.title}`;
        render();
      };
      actions.append(openBtn, aiBtn, pdfBtn, delBtn);
      card.append(top, actions);
      booksCard.append(card);
    }
  }

  container.append(el('section', { className: 'grid-2' }, [importCard, booksCard]));
}

function renderReaderTab(container: HTMLElement): void {
  const ar = isAr();
  const book = activeBook();
  if (!book) {
    container.append(
      el('div', { className: 'card' }, [
        el('h2', {}, [ar ? 'القارئ التفاعلي' : 'Textbook Reader & Whole-Book Q&A']),
        el('p', { className: 'muted' }, [ar ? 'استورد كتاباً أولاً من المكتبة.' : 'Import or paste a textbook in Library first.'])
      ])
    );
    return;
  }

  const pageObj = book.pages.find((p) => p.pageNumber === book.currentPage) ?? book.pages[0];
  const isBookmarked = book.bookmarkedPages.includes(book.currentPage);
  const pageHighlights = book.highlightsByPage?.[book.currentPage] ?? [];

  const readerCard = el('div', { className: 'card' });
  const selectorRow = el('div', { className: 'row-wrap space-between' });
  const bookSel = el('select', {});
  for (const b of state.books) {
    const opt = el('option', { value: b.id }, [`${b.title} (${b.totalPages}p)`]);
    if (b.id === book.id) opt.selected = true;
    bookSel.append(opt);
  }
  bookSel.onchange = () => {
    selectedBookId = bookSel.value;
    render();
  };
  selectorRow.append(el('h2', {}, [`${book.title} — ${book.currentPage}/${book.totalPages}`]), bookSel);

  const navRow = el('div', { className: 'row-wrap' });
  const prevBtn = el('button', {}, [ar ? 'السابق' : 'Previous']);
  prevBtn.onclick = async () => {
    book.currentPage = Math.max(1, book.currentPage - 1);
    book.lastUpdatedMillis = Date.now();
    await persist();
    render();
  };
  const nextBtn = el('button', { className: 'primary' }, [ar ? 'التالي' : 'Next']);
  nextBtn.onclick = async () => {
    book.currentPage = Math.min(book.totalPages, book.currentPage + 1);
    book.lastUpdatedMillis = Date.now();
    await persist();
    render();
  };
  const jumpInput = el('input', {
    type: 'number',
    min: '1',
    max: String(book.totalPages),
    value: String(book.currentPage),
    style: 'width:92px;'
  });
  const jumpBtn = el('button', {}, [ar ? 'انتقال' : 'Jump']);
  jumpBtn.onclick = async () => {
    const num = Math.max(1, Math.min(book.totalPages, Math.floor(Number(jumpInput.value) || 1)));
    book.currentPage = num;
    book.lastUpdatedMillis = Date.now();
    await persist();
    render();
  };
  const bmBtn = el('button', {}, [
    isBookmarked ? (ar ? '★ محفوظة' : '★ Bookmarked') : ar ? '☆ إضافة علامة' : '☆ Bookmark'
  ]);
  bmBtn.onclick = async () => {
    if (isBookmarked) book.bookmarkedPages = book.bookmarkedPages.filter((p) => p !== book.currentPage);
    else book.bookmarkedPages.push(book.currentPage);
    book.lastUpdatedMillis = Date.now();
    await persist();
    render();
  };
  const analyzeBtn = el('button', {}, [ar ? 'تحليل الفصول بالذكاء' : 'Analyze Chapters (AI)']);
  analyzeBtn.onclick = async () => {
    banner = ar ? 'جاري تحليل الفصول...' : 'Analyzing chapters...';
    render();
    try {
      const updated = await api().analyzeChapters(book.id);
      state.books = state.books.map((b) => (b.id === updated.id ? updated : b));
      await refreshAnalytics();
      banner = ar ? 'تم حفظ ملخصات الفصول.' : 'Chapter summaries updated.';
    } catch (e) {
      banner = e instanceof Error ? e.message : 'Chapter analysis failed';
    }
    render();
  };
  const chPdfBtn = el('button', {}, [ar ? 'ملخص الفصل PDF' : 'Chapter PDF']);
  chPdfBtn.onclick = () => void triggerPdfExport('CHAPTER_SUMMARY', { bookId: book.id, chapterNumber: 1 });

  navRow.append(prevBtn, nextBtn, jumpInput, jumpBtn, bmBtn, analyzeBtn, chPdfBtn);

  readerCard.append(selectorRow, navRow, el('div', { className: 'reader-page' }, [pageObj?.text ?? '']));

  // Highlight saver
  const hlInput = el('input', {
    placeholder: ar ? 'أضف تظليلاً أو عبارة مهمة لهذه الصفحة...' : 'Add a highlight / key takeaway for this page...'
  });
  const hlBtn = el('button', {}, [ar ? 'حفظ التظليل' : 'Save Highlight']);
  hlBtn.onclick = async () => {
    const txt = hlInput.value.trim();
    if (!txt) return;
    book.highlightsByPage = book.highlightsByPage ?? {};
    const list = book.highlightsByPage[book.currentPage] ?? [];
    list.push(txt);
    book.highlightsByPage[book.currentPage] = list;
    book.lastUpdatedMillis = Date.now();
    await persist();
    render();
  };
  readerCard.append(el('div', { className: 'row-wrap' }, [hlInput, hlBtn]));
  for (const hl of pageHighlights) {
    readerCard.append(el('div', { className: 'passage' }, [el('span', {}, [`“${hl}”`])]));
  }

  // Whole-book Q&A + chapter list
  const sideCard = el('div', { className: 'card' });
  sideCard.append(el('h3', {}, [ar ? 'اسأل عبر كامل الكتاب (مع التوثيق)' : 'Ask Across Whole Textbook']));
  const qInput = el('input', { placeholder: ar ? 'اكتب سؤالك هنا...' : 'Ask a question grounded across all chapters...' });
  const qRow = el('div', { className: 'row-wrap' });
  const qBtn = el('button', { className: 'primary' }, [ar ? 'إرسال السؤال' : 'Ask Whole Book']);
  qBtn.onclick = async () => {
    if (!qInput.value.trim()) return;
    const res = await api().askBook(book.id, qInput.value.trim());
    askAnswer = res.answer;
    askPassages = res.passages;
    render();
  };
  qRow.append(qBtn);

  if (askAnswer) {
    const saveNoteBtn = el('button', {}, [ar ? 'حفظ في الملاحظات' : 'Save to Notes']);
    saveNoteBtn.onclick = async () => {
      const note: DesktopStudyNote = {
        id: `note_${Date.now()}`,
        bookId: book.id,
        linkedPage: book.currentPage,
        title: qInput.value.trim() || `Q&A p.${book.currentPage}`,
        contentMarkdown: askAnswer,
        updatedAtMillis: Date.now()
      };
      await api().upsertNote(note);
      state.notes.unshift(note);
      await refreshAnalytics();
      banner = ar ? 'تم حفظ الإجابة في الملاحظات.' : 'Saved answer to Notes.';
      render();
    };
    qRow.append(saveNoteBtn);
  }

  sideCard.append(qInput, qRow);
  if (askAnswer) {
    sideCard.append(el('div', { className: 'passage' }, [askAnswer]));
  }
  for (const p of askPassages) {
    const passageCard = el('div', { className: 'passage' });
    const jumpLink = el('button', {}, [
      `${ar ? 'الانتقال إلى' : 'Jump'} [Ch.${p.chapterNumber}, p.${p.pageNumber}]`
    ]);
    jumpLink.onclick = () => {
      book.currentPage = Math.max(1, Math.min(book.totalPages, p.pageNumber));
      render();
    };
    passageCard.append(jumpLink, el('p', { className: 'muted', style: 'margin:0;' }, [p.excerpt.slice(0, 220)]));
    sideCard.append(passageCard);
  }

  if (book.chapters.some((c) => c.summary)) {
    sideCard.append(el('h4', {}, [ar ? 'ملخصات الفصول المحفوظة' : 'Saved Chapter Summaries']));
    for (const ch of book.chapters.filter((c) => c.summary)) {
      sideCard.append(
        el('div', { className: 'passage' }, [
          el('strong', {}, [`Ch.${ch.chapterNumber}: ${ch.title}`]),
          el('p', { className: 'muted', style: 'margin:0;' }, [ch.summary ?? ''])
        ])
      );
    }
  }

  container.append(el('section', { className: 'grid-2' }, [readerCard, sideCard]));
}

function renderExamsTab(container: HTMLElement): void {
  const ar = isAr();
  const controlCard = el('div', { className: 'card' });
  const unresolvedCount = state.questions.filter((q) => (q.incorrectCount ?? 0) > 0 && !q.mistakeResolved).length;

  controlCard.append(
    el('div', { className: 'row-wrap space-between' }, [
      el('h2', {}, [ar ? 'محرك الاختبارات والتقييم' : 'Exam Engine & Mistake Notebook']),
      el('div', { className: 'row-wrap' }, [
        el('span', { className: 'badge' }, [`${state.questions.length} Qs`]),
        el('span', { className: `badge ${unresolvedCount > 0 ? 'warn' : 'ok'}` }, [
          ar ? `${unresolvedCount} أخطاء مفتوحة` : `${unresolvedCount} unresolved mistakes`
        ])
      ])
    ])
  );

  const bar = el('div', { className: 'row-wrap' });
  const mistakeToggle = el('button', { className: mistakeOnlyFilter ? 'primary' : '' }, [
    mistakeOnlyFilter ? (ar ? '✓ دفتر الأخطاء فقط' : '✓ Mistake Notebook Only') : ar ? 'دفتر الأخطاء' : 'Mistake Notebook'
  ]);
  mistakeToggle.onclick = () => {
    mistakeOnlyFilter = !mistakeOnlyFilter;
    render();
  };

  const filteredQuestions = state.questions.filter((q) => {
    if (mistakeOnlyFilter && !((q.incorrectCount ?? 0) > 0 && !q.mistakeResolved)) return false;
    if (examTopicFilter) {
      const tp = q.topic?.trim() || `Ch.${q.chapterNumber}`;
      if (tp !== examTopicFilter) return false;
    }
    return true;
  });

  const startRunnerBtn = el('button', {
    className: 'primary',
    ...(filteredQuestions.length === 0 ? { disabled: 'true' } : {})
  }, [
    examRunnerActive
      ? ar
        ? 'إلغاء الاختبار الحالي'
        : 'Cancel Timed Exam'
      : ar
        ? `بدء اختبار كامل (${Math.min(10, filteredQuestions.length)} أسئلة)`
        : `Start Full Timed Exam (${Math.min(10, filteredQuestions.length)} Qs)`
  ]);
  startRunnerBtn.onclick = () => {
    if (examRunnerActive) {
      examRunnerActive = false;
      render();
      return;
    }
    const subset = filteredQuestions.slice(0, 10);
    examRunnerQuestionIds = subset.map((q) => q.id);
    examRunnerAnswers = {};
    examRunnerStartedAt = Date.now();
    examRunnerActive = true;
    lastSubmittedExamSummary = '';
    render();
  };

  const exportExamBtn = el('button', {}, [ar ? 'تصدير اختبار PDF' : 'Export Exam PDF']);
  exportExamBtn.onclick = () => void triggerPdfExport('GENERATED_EXAM');
  const exportKeyBtn = el('button', {}, [ar ? 'نموذج الإجابة PDF' : 'Answer Key PDF']);
  exportKeyBtn.onclick = () => void triggerPdfExport('EXAM_ANSWER_KEY', { examId: state.exams?.[0]?.id });

  bar.append(mistakeToggle, startRunnerBtn, exportExamBtn, exportKeyBtn);
  if (examTopicFilter) {
    const clearTopicBtn = el('button', {}, [ar ? `مسح فلتر: ${examTopicFilter}` : `Clear Topic: ${examTopicFilter}`]);
    clearTopicBtn.onclick = () => {
      examTopicFilter = '';
      render();
    };
    bar.append(clearTopicBtn);
  }
  controlCard.append(bar);

  if (lastSubmittedExamSummary) {
    controlCard.append(el('div', { className: 'passage' }, [el('strong', {}, [lastSubmittedExamSummary])]));
  }
  container.append(controlCard);

  if (examRunnerActive) {
    const runnerCard = el('div', { className: 'card' });
    runnerCard.append(el('h3', {}, [ar ? 'اختبار مقيّم قيد التنفيذ' : 'Graded Timed Exam in Progress']));
    const runnerQs = examRunnerQuestionIds
      .map((id) => state.questions.find((q) => q.id === id))
      .filter((q): q is DesktopQuestion => Boolean(q));

    for (const [idx, q] of runnerQs.entries()) {
      const box = el('div', { className: 'passage' });
      box.append(el('strong', {}, [`Q${idx + 1} (${q.marks}m) • Ch.${q.chapterNumber}: ${q.questionText}`]));
      if (q.options && q.options.length > 0) {
        for (const opt of q.options) {
          const lbl = el('label', { className: 'row-wrap' });
          const radio = el('input', {
            type: 'radio',
            name: `runner_${q.id}`,
            className: 'checkbox-inline',
            value: opt
          });
          if (examRunnerAnswers[q.id] === opt) radio.checked = true;
          radio.onchange = () => {
            examRunnerAnswers[q.id] = opt;
          };
          lbl.append(radio, el('span', {}, [opt]));
          box.append(lbl);
        }
      } else {
        const ansBox = el('input', {
          placeholder: ar ? 'اكتب إجابتك...' : 'Enter answer...',
          value: examRunnerAnswers[q.id] ?? ''
        });
        ansBox.oninput = () => {
          examRunnerAnswers[q.id] = ansBox.value;
        };
        box.append(ansBox);
      }
      runnerCard.append(box);
    }

    const submitBtn = el('button', { className: 'primary' }, [ar ? 'تسليم ورقة الاختبار' : 'Submit & Grade Exam']);
    submitBtn.onclick = async () => {
      let totalScore = 0;
      let totalMarks = 0;
      const now = Date.now();
      for (const q of runnerQs) {
        const userAns = examRunnerAnswers[q.id] ?? '';
        const evalRes = await api().evaluateExamAnswer(q, userAns);
        totalScore += evalRes.awardedMarks;
        totalMarks += q.marks;
        q.attempts = (q.attempts ?? 0) + 1;
        q.lastAttemptAtMillis = now;
        if (evalRes.isCorrect) {
          q.correctCount = (q.correctCount ?? 0) + 1;
          q.mistakeResolved = true;
        } else {
          q.incorrectCount = (q.incorrectCount ?? 0) + 1;
          q.mistakeResolved = false;
        }
      }
      const pct = totalMarks > 0 ? Math.round((totalScore / totalMarks) * 100) : 0;
      const elapsedSec = Math.max(1, Math.round((now - examRunnerStartedAt) / 1000));
      const examRec: DesktopExamRecord = {
        id: `exam_${now}`,
        title: `${activeBook()?.title ?? 'Study'} Exam (${runnerQs.length} Qs)`,
        bookId: activeBook()?.id ?? 'general',
        questionIds: runnerQs.map((q) => q.id),
        answersByQuestionId: { ...examRunnerAnswers },
        score: Number(totalScore.toFixed(1)),
        totalMarks,
        percentage: pct,
        createdAtMillis: examRunnerStartedAt,
        submittedAtMillis: now,
        timeSpentSeconds: elapsedSec,
        status: 'SUBMITTED'
      };
      state.exams = state.exams ?? [];
      state.exams.unshift(examRec);
      examRunnerActive = false;
      await persist();
      await refreshAnalytics();
      lastSubmittedExamSummary = ar
        ? `النتيجة: ${examRec.score}/${examRec.totalMarks} (${pct}%) في ${elapsedSec} ثانية`
        : `Submitted Exam Score: ${examRec.score}/${examRec.totalMarks} (${pct}%) in ${elapsedSec}s`;
      render();
    };
    runnerCard.append(submitBtn);
    container.append(runnerCard);
    return;
  }

  if (filteredQuestions.length === 0) {
    container.append(
      el('div', { className: 'card' }, [
        el('p', { className: 'muted' }, [
          mistakeOnlyFilter
            ? ar
              ? 'لا توجد أخطاء غير محلولة حالياً.'
              : 'No unresolved mistakes in your notebook.'
            : ar
              ? 'لا توجد أسئلة بعد. استورد كتاباً أو أنشئ أسئلة من مساعد الدراسة.'
              : 'No questions yet. Import a book or generate targeted questions in AI Study Assistant.'
        ])
      ])
    );
  } else {
    for (const q of filteredQuestions.slice(0, 18)) {
      const card = el('div', { className: 'card' });
      card.append(
        el('div', { className: 'row-wrap space-between' }, [
          el('strong', {}, [q.questionText]),
          el('span', { className: 'badge' }, [`Ch.${q.chapterNumber} • ${q.difficulty ?? 'MEDIUM'} • ${q.attempts ?? 0} attempts`])
        ])
      );
      const ans = el('input', { placeholder: ar ? 'تحقق سريع من إجابتك...' : 'Quick check answer...' });
      const checkBtn = el('button', { className: 'primary' }, [ar ? 'تقييم فوري' : 'Check Answer']);
      checkBtn.onclick = async () => {
        const res = await api().evaluateExamAnswer(q, ans.value);
        const now = Date.now();
        q.attempts = (q.attempts ?? 0) + 1;
        q.lastAttemptAtMillis = now;
        if (res.isCorrect) {
          q.correctCount = (q.correctCount ?? 0) + 1;
          q.mistakeResolved = true;
        } else {
          q.incorrectCount = (q.incorrectCount ?? 0) + 1;
          q.mistakeResolved = false;
        }
        quickCheckFeedback[q.id] = {
          ok: res.isCorrect,
          text: `${res.isCorrect ? (ar ? '✓ صحيح' : '✓ Correct') : ar ? '✗ غير مطابق' : '✗ Review'}: ${res.feedback}`
        };
        await persist();
        await refreshAnalytics();
        render();
      };
      card.append(el('div', { className: 'row-wrap' }, [ans, checkBtn]));
      const fb = quickCheckFeedback[q.id];
      if (fb) {
        card.append(el('span', { className: `badge ${fb.ok ? 'ok' : 'warn'}` }, [fb.text]));
      }
      container.append(card);
    }
  }

  if ((state.exams ?? []).length > 0) {
    const histCard = el('div', { className: 'card' });
    histCard.append(el('h3', {}, [ar ? 'سجل الاختبارات السابقة' : 'Submitted Exam History']));
    for (const ex of (state.exams ?? []).slice(0, 8)) {
      histCard.append(
        el('div', { className: 'passage' }, [
          el('div', { className: 'row-wrap space-between' }, [
            el('strong', {}, [ex.title]),
            el('span', { className: `badge ${ex.percentage >= 70 ? 'ok' : 'warn'}` }, [
              `${ex.score}/${ex.totalMarks} (${ex.percentage}%)`
            ])
          ])
        ])
      );
    }
    container.append(histCard);
  }
}

function renderFlashcardsTab(container: HTMLElement): void {
  const ar = isAr();
  const fcCard = el('div', { className: 'card' });
  const now = Date.now();
  const deck = cardDueOnly
    ? state.flashcards.filter((c) => c.nextReviewAtMillis <= now)
    : state.flashcards;

  fcCard.append(
    el('div', { className: 'row-wrap space-between' }, [
      el('h2', {}, [ar ? 'المراجعة المتباعدة SM-2' : 'Spaced Repetition Deck (SM-2)']),
      el('div', { className: 'row-wrap' }, [
        el('button', { className: cardDueOnly ? 'primary' : '' }, [
          ar ? `المستحقة (${state.flashcards.filter((c) => c.nextReviewAtMillis <= now).length})` : `Due (${state.flashcards.filter((c) => c.nextReviewAtMillis <= now).length})`
        ]),
        el('button', { className: !cardDueOnly ? 'primary' : '' }, [
          ar ? `الكل (${state.flashcards.length})` : `All (${state.flashcards.length})`
        ]),
        el('button', {}, [ar ? 'تصدير PDF' : 'Export Cards PDF'])
      ])
    ])
  );
  const headerBtns = fcCard.querySelectorAll('button');
  headerBtns[0].onclick = () => {
    cardDueOnly = true;
    activeCardIndex = 0;
    showCardBack = false;
    render();
  };
  headerBtns[1].onclick = () => {
    cardDueOnly = false;
    activeCardIndex = 0;
    showCardBack = false;
    render();
  };
  headerBtns[2].onclick = () => void triggerPdfExport('FLASHCARDS');

  if (deck.length === 0) {
    fcCard.append(el('p', { className: 'muted' }, [ar ? 'لا توجد بطاقات مستحقة حالياً.' : 'No flashcards due right now.']));
  } else {
    const safeIdx = Math.min(activeCardIndex, deck.length - 1);
    const card = deck[safeIdx];
    const face = el('div', { className: 'flashcard-face' }, [
      el('span', { className: 'badge' }, [`${safeIdx + 1}/${deck.length} • Ch.${card.chapterNumber}`]),
      el('strong', {}, [card.front]),
      ...(showCardBack ? [el('div', { className: 'passage' }, [card.back])] : [])
    ]);
    fcCard.append(face);

    const actions = el('div', { className: 'row-wrap' });
    const flipBtn = el('button', {}, [showCardBack ? (ar ? 'إخفاء الإجابة' : 'Hide Answer') : ar ? 'كشف الإجابة' : 'Reveal Answer']);
    flipBtn.onclick = () => {
      showCardBack = !showCardBack;
      render();
    };
    actions.append(flipBtn);

    const ratings: Array<['HARD' | 'GOOD' | 'EASY', number, string]> = [
      ['HARD', 2, ar ? 'صعب (1د)' : 'Hard (1d)'],
      ['GOOD', 4, ar ? 'جيد (SM-2)' : 'Good (SM-2)'],
      ['EASY', 5, ar ? 'سهل (+)' : 'Easy (+)']
    ];
    for (const [ratingCode, qVal, label] of ratings) {
      const rBtn = el('button', { className: ratingCode === 'GOOD' ? 'primary' : '' }, [label]);
      rBtn.onclick = async () => {
        const reviewedAt = Date.now();
        card.repetitions = qVal < 3 ? 0 : card.repetitions + 1;
        card.intervalDays = qVal < 3 ? 1 : card.repetitions <= 1 ? 1 : card.repetitions === 2 ? 6 : Math.round(card.intervalDays * card.easeFactor);
        card.easeFactor = Math.max(1.3, card.easeFactor + (0.1 - (5 - qVal) * (0.08 + (5 - qVal) * 0.02)));
        card.nextReviewAtMillis = reviewedAt + card.intervalDays * 86_400_000;
        card.lastRating = ratingCode;
        card.lastReviewedAtMillis = reviewedAt;
        showCardBack = false;
        activeCardIndex = (safeIdx + 1) % Math.max(1, deck.length);
        await persist();
        await refreshAnalytics();
        render();
      };
      actions.append(rBtn);
    }
    fcCard.append(actions);
  }

  // Create custom flashcard
  const newFront = el('input', { placeholder: ar ? 'وجه البطاقة (السؤال)' : 'Card front (prompt)' });
  const newBack = el('input', { placeholder: ar ? 'ظهر البطاقة (الإجابة)' : 'Card back (answer)' });
  const addFcBtn = el('button', {}, [ar ? 'إضافة بطاقة' : 'Add Flashcard']);
  addFcBtn.onclick = async () => {
    if (!newFront.value.trim() || !newBack.value.trim()) return;
    state.flashcards.unshift({
      id: `fc_${Date.now()}`,
      bookId: activeBook()?.id ?? 'general',
      chapterNumber: 1,
      front: newFront.value.trim(),
      back: newBack.value.trim(),
      easeFactor: 2.5,
      intervalDays: 1,
      repetitions: 0,
      nextReviewAtMillis: Date.now()
    });
    await persist();
    render();
  };
  fcCard.append(el('h4', {}, [ar ? 'بطاقة جديدة' : 'Create Flashcard']), newFront, newBack, addFcBtn);

  // Study Notes panel
  const notesCard = el('div', { className: 'card' });
  const editingNote = state.notes.find((n) => n.id === editingNoteId);
  notesCard.append(
    el('div', { className: 'row-wrap space-between' }, [
      el('h2', {}, [ar ? `الملاحظات الدراسية (${state.notes.length})` : `Study Notes (${state.notes.length})`]),
      el('button', {}, [ar ? 'تصدير الملاحظات PDF' : 'Export Notes PDF'])
    ])
  );
  notesCard.querySelector('button')!.onclick = () => void triggerPdfExport('STUDY_NOTES');

  const nTitle = el('input', {
    placeholder: ar ? 'عنوان الملاحظة' : 'Note title',
    value: editingNote?.title ?? ''
  });
  const nBody = el('textarea', {
    rows: '4',
    placeholder: ar ? 'محتوى الملاحظة (Markdown)...' : 'Markdown study notes...'
  });
  nBody.value = editingNote?.contentMarkdown ?? '';

  const saveNRow = el('div', { className: 'row-wrap' });
  const saveN = el('button', { className: 'primary' }, [
    editingNote ? (ar ? 'تحديث الملاحظة' : 'Update Note') : ar ? 'حفظ الملاحظة' : 'Save Note'
  ]);
  saveN.onclick = async () => {
    if (!nTitle.value.trim()) return;
    const note: DesktopStudyNote = {
      id: editingNote ? editingNote.id : `note_${Date.now()}`,
      bookId: activeBook()?.id ?? 'general',
      linkedPage: activeBook()?.currentPage ?? 1,
      title: nTitle.value.trim(),
      contentMarkdown: nBody.value,
      updatedAtMillis: Date.now()
    };
    await api().upsertNote(note);
    if (editingNote) {
      state.notes = state.notes.map((n) => (n.id === note.id ? note : n));
      editingNoteId = '';
    } else {
      state.notes.unshift(note);
    }
    await refreshAnalytics();
    render();
  };
  saveNRow.append(saveN);
  if (editingNote) {
    const cancelEdit = el('button', {}, [ar ? 'إلغاء التعديل' : 'Cancel']);
    cancelEdit.onclick = () => {
      editingNoteId = '';
      render();
    };
    saveNRow.append(cancelEdit);
  }
  notesCard.append(nTitle, nBody, saveNRow);

  for (const n of state.notes.slice(0, 12)) {
    const nCard = el('div', { className: 'passage' });
    const editB = el('button', {}, [ar ? 'تعديل' : 'Edit']);
    editB.onclick = () => {
      editingNoteId = n.id;
      render();
    };
    const delB = el('button', { className: 'danger' }, [ar ? 'حذف' : 'Delete']);
    delB.onclick = async () => {
      await api().deleteNote(n.id);
      state.notes = state.notes.filter((x) => x.id !== n.id);
      if (editingNoteId === n.id) editingNoteId = '';
      await refreshAnalytics();
      render();
    };
    nCard.append(
      el('div', { className: 'row-wrap space-between' }, [
        el('strong', {}, [n.title]),
        el('span', { className: 'badge' }, [`p.${n.linkedPage}`])
      ]),
      el('p', { className: 'muted', style: 'margin:0;white-space:pre-wrap;' }, [n.contentMarkdown.slice(0, 220)]),
      el('div', { className: 'row-wrap' }, [editB, delB])
    );
    notesCard.append(nCard);
  }

  container.append(el('section', { className: 'grid-2' }, [fcCard, notesCard]));
}

function renderAnalyticsTab(container: HTMLElement): void {
  const ar = isAr();
  const rep = analyticsReport;
  if (!rep) {
    container.append(el('div', { className: 'card' }, [el('p', { className: 'muted' }, ['Loading analytics...'])]));
    return;
  }

  const headerCard = el('div', { className: 'card' });
  const exportProgBtn = el('button', { className: 'primary' }, [ar ? 'تقرير التقدم PDF' : 'Progress Report PDF']);
  exportProgBtn.onclick = () => void triggerPdfExport('STUDY_PROGRESS_REPORT');
  const exportAnalyticsBtn = el('button', {}, [ar ? 'تحليلات التعلم PDF' : 'Analytics PDF']);
  exportAnalyticsBtn.onclick = () => void triggerPdfExport('LEARNING_ANALYTICS');

  headerCard.append(
    el('div', { className: 'row-wrap space-between' }, [
      el('h2', {}, [ar ? 'تحليلات التقدم الدراسي' : 'Study Progress Analytics']),
      el('div', { className: 'row-wrap' }, [exportProgBtn, exportAnalyticsBtn])
    ])
  );

  const kpis = [
    [ar ? 'التقدم العام' : 'Overall Progress', `${rep.overallProgressPercent}%`],
    [ar ? 'موضع القراءة' : 'Reader Position', `${rep.readerPositionPageSum}/${rep.totalPagesCount}`],
    [ar ? 'دقة الأسئلة' : 'Question Accuracy', rep.hasAttemptedQuestions ? `${rep.questionAccuracyPercent}%` : '—'],
    [ar ? 'معدل الاختبارات' : 'Exam Average', rep.submittedExamsCount > 0 ? `${rep.avgExamScorePercent}%` : '—'],
    [ar ? 'دقائق التركيز' : 'Focus Time', `${rep.totalRecordedFocusMinutes}m`],
    [ar ? 'السلسلة الموثقة' : 'Verified Streak', rep.isStreakVerifiedFromHistory ? `${rep.reliableStreakDays}d` : '—']
  ];
  const kpiGrid = el('div', { className: 'kpi-grid' });
  for (const [lbl, val] of kpis) {
    kpiGrid.append(el('div', { className: 'kpi-box' }, [el('span', { className: 'muted' }, [lbl]), el('strong', {}, [val])]));
  }
  headerCard.append(kpiGrid);
  container.append(headerCard);

  // Charts row
  const chartsGrid = el('section', { className: 'grid-2' });

  // Activity bar chart
  const actCard = el('div', { className: 'card' });
  const b7 = el('button', { className: analyticsRangeMode === '7D' ? 'primary' : '' }, [ar ? '7 أيام' : '7 Days']);
  b7.onclick = () => {
    analyticsRangeMode = '7D';
    selectedChartDayIdx = null;
    render();
  };
  const b4w = el('button', { className: analyticsRangeMode === '4W' ? 'primary' : '' }, [ar ? '4 أسابيع' : '4 Weeks']);
  b4w.onclick = () => {
    analyticsRangeMode = '4W';
    selectedChartDayIdx = null;
    render();
  };
  actCard.append(
    el('div', { className: 'row-wrap space-between' }, [
      el('h3', {}, [ar ? 'نشاط الدراسة عبر الزمن' : 'Study Activity Timeline']),
      el('div', { className: 'row-wrap' }, [b7, b4w])
    ])
  );

  if (!rep.hasReliableTimelineData) {
    actCard.append(
      el('p', { className: 'muted' }, [
        ar
          ? 'لا توجد بيانات زمنية كافية بعد. سجّل جلسة تركيز أو أجب عن اختبار لتفعيل الرسم البياني.'
          : 'No reliable timestamped activity yet. Record a focus session or submit an exam to activate timeline bars.'
      ])
    );
  } else {
    const arr = analyticsRangeMode === '7D' ? rep.dailyActivity : rep.weeklyActivity;
    const maxVal = Math.max(1, ...arr.map((pt) => Math.max(pt.studyMinutes, pt.totalEvents * 10)));
    const svg = svgEl('svg', { viewBox: '0 0 360 150', class: 'chart-svg', role: 'img' });
    arr.forEach((pt, idx) => {
      const metric = pt.studyMinutes > 0 ? pt.studyMinutes : pt.totalEvents * 10;
      const barW = 300 / Math.max(1, arr.length);
      const h = Math.max(6, Math.round((metric / maxVal) * 95));
      const x = 24 + idx * barW + barW * 0.18;
      const y = 115 - h;
      const rect = svgEl('rect', {
        x: String(x),
        y: String(y),
        width: String(Math.max(14, barW * 0.64)),
        height: String(h),
        rx: '5',
        fill: selectedChartDayIdx === idx ? 'var(--success)' : 'var(--primary)',
        style: 'cursor:pointer;'
      });
      rect.onclick = () => {
        selectedChartDayIdx = idx;
        render();
      };
      const lbl = svgEl('text', {
        x: String(x + barW * 0.32),
        y: '136',
        'font-size': '10',
        fill: 'var(--muted)',
        'text-anchor': 'middle'
      });
      lbl.textContent = ('label' in pt ? pt.label : pt.weekLabel).slice(0, 7);
      svg.append(rect, lbl);
    });
    actCard.append(svg);

    if (selectedChartDayIdx !== null && arr[selectedChartDayIdx]) {
      const sel = arr[selectedChartDayIdx];
      const label = 'dateKey' in sel ? sel.dateKey : `${sel.weekLabel} (${sel.startDateKey} – ${sel.endDateKey})`;
      actCard.append(
        el('div', { className: 'passage' }, [
          `${label}: ${sel.studyMinutes}m • ${sel.totalEvents} ${ar ? 'نشاط' : 'events'} • ${sel.questionsPracticed} ${ar ? 'سؤال' : 'questions'}`
        ])
      );
    }
  }

  // Exam history trend chart
  const examCard = el('div', { className: 'card' });
  examCard.append(el('h3', {}, [ar ? 'مسار أداء الاختبارات' : 'Exam Performance Trend']));
  if (rep.examHistory.length === 0) {
    examCard.append(el('p', { className: 'muted' }, [ar ? 'أكمل اختباراً واحداً على الأقل لعرض منحنى النتائج.' : 'Submit at least one graded exam to view trend history.']));
  } else {
    const svg = svgEl('svg', { viewBox: '0 0 360 150', class: 'chart-svg', role: 'img' });
    svg.append(
      svgEl('line', { x1: '25', y1: '20', x2: '340', y2: '20', stroke: 'var(--border)', 'stroke-dasharray': '3 3' }),
      svgEl('line', { x1: '25', y1: '70', x2: '340', y2: '70', stroke: 'var(--border)', 'stroke-dasharray': '3 3' }),
      svgEl('line', { x1: '25', y1: '120', x2: '340', y2: '120', stroke: 'var(--border)' })
    );
    const ptsStr = rep.examHistory
      .map((pt, i) => {
        const x = rep.examHistory.length === 1 ? 180 : 30 + (i / (rep.examHistory.length - 1)) * 300;
        const y = 120 - (Math.max(0, Math.min(100, pt.percentage)) / 100) * 100;
        return `${x},${y}`;
      })
      .join(' ');
    svg.append(svgEl('polyline', { fill: 'none', stroke: 'var(--success)', 'stroke-width': '2.5', points: ptsStr }));
    rep.examHistory.forEach((pt, i) => {
      const x = rep.examHistory.length === 1 ? 180 : 30 + (i / (rep.examHistory.length - 1)) * 300;
      const y = 120 - (Math.max(0, Math.min(100, pt.percentage)) / 100) * 100;
      const circle = svgEl('circle', {
        cx: String(x),
        cy: String(y),
        r: selectedExamPointIdx === i ? '6' : '4.5',
        fill: selectedExamPointIdx === i ? 'var(--warning)' : 'var(--primary)',
        stroke: 'var(--surface)',
        'stroke-width': '1.5',
        style: 'cursor:pointer;'
      });
      circle.onclick = () => {
        selectedExamPointIdx = i;
        render();
      };
      svg.append(circle);
    });
    examCard.append(svg);

    if (selectedExamPointIdx !== null && rep.examHistory[selectedExamPointIdx]) {
      const e = rep.examHistory[selectedExamPointIdx];
      examCard.append(el('div', { className: 'passage' }, [`${e.title} — ${e.percentage}% (${e.score}/${e.totalMarks})`]));
    }
  }
  chartsGrid.append(actCard, examCard);
  container.append(chartsGrid);

  // Topics & Recommendations
  const lowerGrid = el('section', { className: 'grid-2' });
  const topicCard = el('div', { className: 'card' });
  topicCard.append(el('h3', {}, [ar ? 'المواضيع الضعيفة والقوية' : 'Weak & Strong Topics']));
  if (rep.weakTopics.length === 0) {
    topicCard.append(el('p', { className: 'muted' }, [ar ? 'لا توجد نقاط ضعف مسجلة حتى الآن.' : 'No weak topics detected yet.']));
  } else {
    for (const tp of rep.weakTopics) {
      const row = el('div', { className: 'passage' });
      const pracBtn = el('button', { className: 'primary' }, [ar ? 'تدريب موجّه' : 'Practice Topic']);
      pracBtn.onclick = () => {
        examTopicFilter = tp.topic;
        mistakeOnlyFilter = false;
        activeTab = 'exams';
        render();
      };
      row.append(
        el('div', { className: 'row-wrap space-between' }, [
          el('strong', {}, [`${tp.topic} — ${tp.accuracyPercent}%`]),
          pracBtn
        ]),
        el('span', { className: 'muted' }, [`${tp.unresolvedMistakes} ${ar ? 'أخطاء غير محلولة' : 'unresolved mistakes'}`])
      );
      topicCard.append(row);
    }
  }

  if (rep.strongTopics.length > 0) {
    topicCard.append(el('h4', {}, [ar ? 'نقاط القوة' : 'Strong Topics']));
    for (const st of rep.strongTopics) {
      topicCard.append(el('div', { className: 'passage' }, [`${st.topic} — ${st.accuracyPercent}% (${st.attempts})`]));
    }
  }

  const compRecCard = el('div', { className: 'card' });
  compRecCard.append(el('h3', {}, [ar ? 'مقارنة الفترات والتوصيات' : 'Period Comparison & Recommendations']));
  if (!rep.periodComparison.hasComparableActivity) {
    compRecCard.append(el('p', { className: 'muted' }, [ar ? 'يلزم نشاط خلال أسبوعين للمقارنة.' : 'Activity across two weeks is required to compare periods.']));
  } else {
    compRecCard.append(
      el('div', { className: 'kpi-grid' }, [
        el('div', { className: 'kpi-box' }, [
          el('span', { className: 'muted' }, [ar ? 'آخر 7 أيام' : 'Recent 7d']),
          el('strong', {}, [`${rep.periodComparison.recentStudyMinutes}m`])
        ]),
        el('div', { className: 'kpi-box' }, [
          el('span', { className: 'muted' }, [ar ? 'الـ 7 أيام السابقة' : 'Prior 7d']),
          el('strong', {}, [`${rep.periodComparison.priorStudyMinutes}m`])
        ]),
        el('div', { className: 'kpi-box' }, [
          el('span', { className: 'muted' }, [ar ? 'الفرق' : 'Delta']),
          el('strong', {}, [`${rep.periodComparison.studyMinutesDelta >= 0 ? '+' : ''}${rep.periodComparison.studyMinutesDelta}m`])
        ])
      ])
    );
  }

  for (const rec of rep.recommendations) {
    const labelMap: Record<string, string> = {
      START_FIRST_BOOK: ar ? 'أضف كتابك الأول لتبدأ التحليلات.' : 'Import your first textbook to unlock full analytics.',
      LOG_TIMED_STUDY: ar ? 'سجّل جلسة تركيز لتتبع الوقت الفعلي.' : 'Record a focus session to unlock reliable time metrics.',
      REVIEW_WEAK_TOPICS: ar ? `راجع الموضوع الأضعف: ${rec.primaryArg ?? ''} (${rec.secondaryCount ?? 0}).` : `Focus on weak topic: ${rec.primaryArg ?? ''} (${rec.secondaryCount ?? 0} mistakes).`,
      DUE_FLASHCARDS: ar ? `لديك ${rec.secondaryCount ?? 0} بطاقة مستحقة للمراجعة.` : `${rec.secondaryCount ?? 0} spaced-repetition cards due.`,
      OVERDUE_TASKS: ar ? `لديك ${rec.secondaryCount ?? 0} مهام متأخرة.` : `${rec.secondaryCount ?? 0} overdue study task(s).`,
      EXAM_SCORE_DROP: ar ? 'انخفض معدل اختباراتك مؤخراً؛ راجع الأخطاء.' : 'Recent exam scores dropped compared to the prior period.',
      MAINTAIN_MOMENTUM: ar ? 'وتيرة ممتازة! حافظ على الانتظام والمراجعة.' : 'Steady learning momentum — keep practicing consistently.'
    };
    compRecCard.append(el('div', { className: 'passage' }, [labelMap[rec.code] ?? rec.code]));
  }

  if (rep.subjectProgress.length > 0) {
    compRecCard.append(el('h4', {}, [ar ? 'التقدم حسب المادة' : 'Subject Progress']));
    for (const sp of rep.subjectProgress) {
      const pct = sp.totalPagesCount > 0 ? Math.min(100, Math.round((sp.readerPositionPageSum / sp.totalPagesCount) * 100)) : 0;
      const track = el('div', { className: 'progress-track' }, [
        el('div', { className: 'progress-fill', style: `width:${pct}%;` })
      ]);
      compRecCard.append(
        el('div', { className: 'passage' }, [
          el('div', { className: 'row-wrap space-between' }, [
            el('strong', {}, [sp.subjectName]),
            el('span', { className: 'muted' }, [`${sp.readerPositionPageSum}/${sp.totalPagesCount}p • ${sp.focusMinutes}m`])
          ]),
          track
        ])
      );
    }
  }

  lowerGrid.append(topicCard, compRecCard);
  container.append(lowerGrid);
}

function renderPlannerTab(container: HTMLElement): void {
  const ar = isAr();

  // Focus timer & session logger card
  const focusCard = el('div', { className: 'card' });
  focusCard.append(el('h2', {}, [ar ? 'مؤقت التركيز وسجل الجلسات' : 'Deep Focus Timer & Session Log']));

  const clockEl = el('div', { className: 'flashcard-face', style: 'text-align:center;' }, [
    el('span', { className: 'muted' }, [ar ? 'الوقت المتبقي' : 'Remaining Time']),
    el('strong', { id: 'focus-clock-readout', style: 'font-size:2.4rem;' }, [formatClock(focusTimerRemainingSec)])
  ]);

  const presetRow = el('div', { className: 'row-wrap' });
  for (const mins of [15, 25, 45, 60]) {
    const pBtn = el('button', { className: focusTimerPresetMinutes === mins ? 'primary' : '' }, [`${mins}m`]);
    pBtn.onclick = () => {
      if (focusTimerRunning) return;
      focusTimerPresetMinutes = mins;
      focusTimerRemainingSec = mins * 60;
      render();
    };
    presetRow.append(pBtn);
  }

  const subjIn = el('input', {
    placeholder: ar ? 'المادة' : 'Subject',
    value: focusTimerSubject
  });
  subjIn.oninput = () => {
    focusTimerSubject = subjIn.value;
  };
  const goalIn = el('input', {
    placeholder: ar ? 'هدف الجلسة' : 'Session goal (optional)',
    value: focusTimerGoal
  });
  goalIn.oninput = () => {
    focusTimerGoal = goalIn.value;
  };

  const timerBtns = el('div', { className: 'row-wrap' });
  const startPauseBtn = el('button', { className: 'primary' }, [
    focusTimerRunning ? (ar ? 'إيقاف مؤقت' : 'Pause') : ar ? 'بدء المؤقت' : 'Start Focus'
  ]);
  startPauseBtn.onclick = () => toggleFocusTimer();

  const completeBtn = el('button', {}, [ar ? 'إنهاء وحفظ الجلسة' : 'Finish & Record']);
  completeBtn.onclick = () => void completeFocusTimerSession();

  const quickLogBtn = el('button', {}, [ar ? `تسجيل ${focusTimerPresetMinutes}د فوراً` : `Log ${focusTimerPresetMinutes}m Now`]);
  quickLogBtn.onclick = () => void completeFocusTimerSession(focusTimerPresetMinutes);

  timerBtns.append(startPauseBtn, completeBtn, quickLogBtn);
  focusCard.append(clockEl, presetRow, subjIn, goalIn, timerBtns);

  const sessions = state.focusSessions ?? [];
  if (sessions.length > 0) {
    focusCard.append(el('h4', {}, [ar ? `آخر الجلسات (${sessions.length})` : `Recent Sessions (${sessions.length})`]));
    for (const s of sessions.slice(0, 6)) {
      focusCard.append(
        el('div', { className: 'passage' }, [
          el('strong', {}, [`${s.subjectName} — ${s.durationMinutes}m`]),
          el('span', { className: 'muted' }, [s.goalText ?? ''])
        ])
      );
    }
  }

  // Planner To-Do Manager card
  const planCard = el('div', { className: 'card' });
  const revPdfBtn = el('button', {}, [ar ? 'تصدير خطة المراجعة PDF' : 'Export Revision Plan PDF']);
  revPdfBtn.onclick = () => void triggerPdfExport('REVISION_PLAN');

  planCard.append(
    el('div', { className: 'row-wrap space-between' }, [
      el('h2', {}, [ar ? 'مخطط المهام الدراسية' : 'Study Planner & Tasks']),
      revPdfBtn
    ])
  );

  const tTitle = el('input', { placeholder: ar ? 'عنوان المهمة الدراسية...' : 'Study task title...' });
  const tSubj = el('input', { placeholder: ar ? 'المادة' : 'Subject', value: activeBook()?.subjectName ?? 'General' });
  const tMins = el('input', { type: 'number', min: '5', max: '240', value: '30' });
  const addTaskBtn = el('button', { className: 'primary' }, [ar ? 'إضافة مهمة' : 'Add Task']);
  addTaskBtn.onclick = async () => {
    if (!tTitle.value.trim()) return;
    state.tasks = state.tasks ?? [];
    state.tasks.unshift({
      id: `task_${Date.now()}`,
      title: tTitle.value.trim(),
      taskType: 'REVISION',
      subjectName: tSubj.value.trim() || 'General',
      bookId: activeBook()?.id,
      dueDateMillis: Date.now() + 86_400_000,
      estimatedMinutes: Math.max(5, Math.min(240, Math.floor(Number(tMins.value) || 30))),
      priority: 'MEDIUM',
      completed: false
    });
    await persist();
    await refreshAnalytics();
    render();
  };
  planCard.append(tTitle, el('div', { className: 'grid-2' }, [tSubj, tMins]), addTaskBtn);

  const tasks = state.tasks ?? [];
  if (tasks.length === 0) {
    planCard.append(el('p', { className: 'muted' }, [ar ? 'لا توجد مهام مجدولة بعد.' : 'No study tasks yet.']));
  } else {
    for (const task of tasks) {
      const row = el('div', { className: 'passage' });
      const cb = el('input', { type: 'checkbox', className: 'checkbox-inline' });
      cb.checked = task.completed;
      cb.onchange = async () => {
        task.completed = cb.checked;
        task.completedAtMillis = cb.checked ? Date.now() : undefined;
        await persist();
        await refreshAnalytics();
        render();
      };
      const delTask = el('button', { className: 'danger' }, [ar ? 'حذف' : 'Remove']);
      delTask.onclick = async () => {
        state.tasks = (state.tasks ?? []).filter((x) => x.id !== task.id);
        await persist();
        await refreshAnalytics();
        render();
      };
      const label = el('span', { style: task.completed ? 'text-decoration:line-through;opacity:0.65;' : '' }, [
        `${task.title} (${task.subjectName} • ${task.estimatedMinutes}m)`
      ]);
      row.append(el('div', { className: 'row-wrap space-between' }, [el('label', { className: 'row-wrap' }, [cb, label]), delTask]));
      planCard.append(row);
    }
  }

  container.append(el('section', { className: 'grid-2' }, [focusCard, planCard]));
}

function renderAiStudioTab(container: HTMLElement): void {
  const ar = isAr();
  const studioCard = el('div', { className: 'card' });
  studioCard.append(el('h2', {}, [ar ? 'مساعد الدراسة الذكي' : 'AI Study Assistant']));

  const actions: Array<[StudyAssistantAction, string]> = [
    ['QA', ar ? 'سؤال وجواب' : 'Grounded Q&A'],
    ['EXPLAIN_CHAPTER', ar ? 'شرح فصل' : 'Explain Chapter'],
    ['SIMPLIFY_CONCEPT', ar ? 'تبسيط مفهوم' : 'Simplify Concept'],
    ['CONFIGURABLE_SUMMARY', ar ? 'ملخص مرن' : 'Configurable Summary'],
    ['COMPARE_CONCEPTS', ar ? 'مقارنة مفاهيم' : 'Compare Concepts'],
    ['STEP_BY_STEP_PROBLEM', ar ? 'حل خطوة بخطوة' : 'Step-by-Step Solver'],
    ['MISTAKE_ANALYSIS', ar ? 'تحليل الأخطاء' : 'Mistake Analysis'],
    ['REVISION_PLAN', ar ? 'خطة مراجعة' : 'Revision Plan'],
    ['TARGETED_EXAM', ar ? 'توليد اختبار موجّه' : 'Targeted Exam'],
    ['SESSION_COACHING', ar ? 'توجيه الجلسة' : 'Session Coaching'],
    ['SOCRATIC_TUTOR', ar ? 'المعلّم السقراطي' : 'Socratic Tutor']
  ];

  const modeSel = el('select', {});
  for (const [code, lbl] of actions) {
    const opt = el('option', { value: code }, [lbl]);
    if (code === assistantAction) opt.selected = true;
    modeSel.append(opt);
  }
  modeSel.onchange = () => {
    assistantAction = modeSel.value as StudyAssistantAction;
    render();
  };

  const bookSel = el('select', {});
  for (const b of state.books) {
    const opt = el('option', { value: b.id }, [b.title]);
    if (b.id === (selectedBookId || state.books[0]?.id)) opt.selected = true;
    bookSel.append(opt);
  }
  bookSel.onchange = () => {
    selectedBookId = bookSel.value;
    render();
  };

  const topControls = el('div', { className: 'grid-2' }, [
    el('label', { className: 'field-label' }, [ar ? 'الوضع' : 'Assistant Mode', modeSel]),
    el('label', { className: 'field-label' }, [ar ? 'الكتاب المرجعي' : 'Source Textbook', bookSel])
  ]);
  studioCard.append(topControls);

  const subControls = el('div', { className: 'grid-2' });
  if (assistantAction === 'EXPLAIN_CHAPTER' || assistantAction === 'CONFIGURABLE_SUMMARY' || assistantAction === 'TARGETED_EXAM') {
    const chIn = el('input', { type: 'number', min: '1', max: '500', value: String(assistantChapter) });
    chIn.oninput = () => {
      assistantChapter = Math.max(1, Math.floor(Number(chIn.value) || 1));
    };
    subControls.append(el('label', { className: 'field-label' }, [ar ? 'رقم الفصل' : 'Chapter #', chIn]));
  }
  if (assistantAction === 'CONFIGURABLE_SUMMARY') {
    const lvlSel = el('select', {});
    for (const lv of ['BRIEF', 'STANDARD', 'DEEP', 'EXAM_REVISION'] as SummaryDetailLevel[]) {
      const opt = el('option', { value: lv }, [lv]);
      if (lv === assistantSummaryLevel) opt.selected = true;
      lvlSel.append(opt);
    }
    lvlSel.onchange = () => {
      assistantSummaryLevel = lvlSel.value as SummaryDetailLevel;
    };
    subControls.append(el('label', { className: 'field-label' }, [ar ? 'مستوى الملخص' : 'Summary Depth', lvlSel]));
  }
  if (assistantAction === 'COMPARE_CONCEPTS') {
    const secondIn = el('input', {
      placeholder: ar ? 'المفهوم الثاني للمقارنة' : 'Second concept to compare',
      value: assistantSecondConcept
    });
    secondIn.oninput = () => {
      assistantSecondConcept = secondIn.value;
    };
    subControls.append(el('label', { className: 'field-label' }, [ar ? 'المفهوم الثاني' : 'Second Concept', secondIn]));
  }
  if (assistantAction === 'TARGETED_EXAM') {
    const cntIn = el('input', { type: 'number', min: '2', max: '8', value: String(assistantQuestionCount) });
    cntIn.oninput = () => {
      assistantQuestionCount = Math.max(2, Math.min(8, Math.floor(Number(cntIn.value) || 4)));
    };
    const diffSel = el('select', {});
    for (const d of ['EASY', 'MEDIUM', 'HARD', 'MIXED'] as const) {
      const opt = el('option', { value: d }, [d]);
      if (d === assistantDifficulty) opt.selected = true;
      diffSel.append(opt);
    }
    diffSel.onchange = () => {
      assistantDifficulty = diffSel.value as typeof assistantDifficulty;
    };
    subControls.append(
      el('label', { className: 'field-label' }, [ar ? 'عدد الأسئلة' : 'Question Count', cntIn]),
      el('label', { className: 'field-label' }, [ar ? 'الصعوبة' : 'Difficulty', diffSel])
    );
  }
  if (assistantAction === 'SOCRATIC_TUTOR') {
    const appSel = el('select', {});
    for (const ap of [
      'SOCRATIC',
      'STEP_BY_STEP',
      'EXAMPLES',
      'EXPLAIN_SIMPLY',
      'EXAM_PREP',
      'MISCONCEPTION_CORRECTION',
      'COMPARE_CONCEPTS',
      'RESEARCH_ASSISTANCE'
    ] as TutorApproach[]) {
      const opt = el('option', { value: ap }, [ap]);
      if (ap === assistantTutorApproach) opt.selected = true;
      appSel.append(opt);
    }
    appSel.onchange = () => {
      assistantTutorApproach = appSel.value as TutorApproach;
    };
    subControls.append(el('label', { className: 'field-label' }, [ar ? 'أسلوب التدريس' : 'Tutor Approach', appSel]));
  }
  if (subControls.children.length > 0) studioCard.append(subControls);

  const promptIn = el('textarea', {
    rows: '3',
    placeholder: ar ? 'أدخل سؤالك أو المفهوم أو المسألة هنا...' : 'Enter your question, concept, problem, or tutor message...'
  });
  promptIn.value = assistantPrompt;
  promptIn.oninput = () => {
    assistantPrompt = promptIn.value;
  };
  studioCard.append(promptIn);

  const runRow = el('div', { className: 'row-wrap' });
  const runBtn = el('button', { className: 'primary', ...(assistantBusy ? { disabled: 'true' } : {}) }, [
    assistantBusy ? (ar ? 'جاري التنفيذ...' : 'Running...') : ar ? 'تشغيل المساعد الذكي' : 'Run AI Assistant'
  ]);
  runBtn.onclick = async () => {
    assistantBusy = true;
    render();
    try {
      const bk = activeBook();
      const res = await api().runStudyAssistant({
        action: assistantAction,
        bookId: bk?.id,
        chapterNumber: assistantChapter,
        pageNumber: bk?.currentPage,
        userPrompt: assistantPrompt.trim() || undefined,
        secondConcept: assistantSecondConcept.trim() || undefined,
        summaryLevel: assistantSummaryLevel,
        difficulty: assistantDifficulty,
        questionCount: assistantQuestionCount,
        tutorApproach: assistantTutorApproach,
        tutorHistory: assistantAction === 'SOCRATIC_TUTOR' ? assistantTutorHistory : undefined
      });
      assistantOutput = res;
      if (assistantAction === 'SOCRATIC_TUTOR') {
        if (assistantPrompt.trim()) {
          assistantTutorHistory.push({ role: 'student', text: assistantPrompt.trim() });
        }
        assistantTutorHistory.push({ role: 'tutor', text: res.text });
        assistantPrompt = '';
      }
    } catch (err) {
      banner = err instanceof Error ? err.message : 'Assistant request failed';
    } finally {
      assistantBusy = false;
      render();
    }
  };
  runRow.append(runBtn);

  if (assistantAction === 'SOCRATIC_TUTOR' && assistantTutorHistory.length > 0) {
    const clearChatBtn = el('button', {}, [ar ? 'محادثة جديدة' : 'Reset Tutor']);
    clearChatBtn.onclick = () => {
      assistantTutorHistory = [];
      assistantOutput = null;
      render();
    };
    runRow.append(clearChatBtn);
  }
  studioCard.append(runRow);
  container.append(studioCard);

  if (assistantAction === 'SOCRATIC_TUTOR' && assistantTutorHistory.length > 0) {
    const chatCard = el('div', { className: 'card' });
    chatCard.append(el('h3', {}, [ar ? 'جلسة المعلّم الذكي' : 'Tutor Transcript']));
    for (const turn of assistantTutorHistory) {
      chatCard.append(
        el('div', { className: 'passage' }, [
          el('strong', {}, [turn.role === 'student' ? (ar ? 'أنت' : 'Student') : ar ? 'المعلّم' : 'Tutor']),
          el('p', { style: 'margin:0;white-space:pre-wrap;' }, [turn.text])
        ])
      );
    }
    container.append(chatCard);
  }

  if (assistantOutput) {
    const outCard = el('div', { className: 'card' });
    outCard.append(
      el('div', { className: 'row-wrap space-between' }, [
        el('h3', {}, [ar ? 'نتيجة المساعد' : 'Assistant Output']),
        el('span', { className: 'badge ok' }, [`${assistantOutput.provider} • ${assistantOutput.model}`])
      ]),
      el('div', { className: 'passage', style: 'white-space:pre-wrap;' }, [assistantOutput.text])
    );

    const outBtns = el('div', { className: 'row-wrap' });
    const saveNoteBtn = el('button', {}, [ar ? 'حفظ في الملاحظات' : 'Save to Notes']);
    saveNoteBtn.onclick = async () => {
      const note: DesktopStudyNote = {
        id: `note_${Date.now()}`,
        bookId: activeBook()?.id ?? 'general',
        linkedPage: activeBook()?.currentPage ?? 1,
        title: `AI ${assistantOutput!.action}`,
        contentMarkdown: assistantOutput!.text,
        updatedAtMillis: Date.now()
      };
      await api().upsertNote(note);
      state.notes.unshift(note);
      await refreshAnalytics();
      banner = ar ? 'تم حفظ المخرجات في الملاحظات.' : 'Saved assistant output to Notes.';
      render();
    };
    outBtns.append(saveNoteBtn);

    if (assistantOutput.revisionPlan && assistantOutput.revisionPlan.steps.length > 0) {
      const applyPlanBtn = el('button', { className: 'primary' }, [ar ? 'تطبيق على المخطط' : 'Apply Steps to Planner']);
      applyPlanBtn.onclick = async () => {
        state.tasks = state.tasks ?? [];
        const baseTs = Date.now();
        assistantOutput!.revisionPlan!.steps.forEach((step, idx) => {
          state.tasks!.unshift({
            id: `task_${baseTs}_${idx}`,
            title: `${step.dayLabel}: ${step.topic}`,
            taskType: step.taskType || 'REVISION',
            subjectName: activeBook()?.subjectName ?? 'General',
            bookId: activeBook()?.id,
            chapterNumber: step.chapterNumber,
            dueDateMillis: baseTs + (idx + 1) * 86_400_000,
            estimatedMinutes: step.durationMinutes || 30,
            priority: step.priority || 'MEDIUM',
            completed: false
          });
        });
        await persist();
        await refreshAnalytics();
        activeTab = 'planner';
        banner = ar ? 'تمت إضافة خطة المراجعة إلى المخطط.' : 'Added revision steps to Study Planner.';
        render();
      };
      const pdfPlanBtn = el('button', {}, [ar ? 'خطة PDF' : 'Export Plan PDF']);
      pdfPlanBtn.onclick = () => void triggerPdfExport('REVISION_PLAN');
      outBtns.append(applyPlanBtn, pdfPlanBtn);
    }

    if (assistantOutput.generatedQuestions && assistantOutput.generatedQuestions.length > 0) {
      const addQsBtn = el('button', { className: 'primary' }, [
        ar
          ? `إضافة (${assistantOutput.generatedQuestions.length}) أسئلة للبنك`
          : `Save ${assistantOutput.generatedQuestions.length} Questions to Exam Bank`
      ]);
      addQsBtn.onclick = async () => {
        state.questions.unshift(...assistantOutput!.generatedQuestions!);
        await persist();
        await refreshAnalytics();
        activeTab = 'exams';
        banner = ar ? 'تمت إضافة الأسئلة المولّدة لبنك الاختبارات.' : 'Saved generated questions to Exam Bank.';
        render();
      };
      outBtns.append(addQsBtn);
    }

    outCard.append(outBtns);
    container.append(outCard);
  }
}

function renderSecurityTab(container: HTMLElement): void {
  const ar = isAr();

  // Left card: Privacy, AI Engine, Vault
  const aiVaultCard = el('div', { className: 'card' });
  aiVaultCard.append(el('h2', {}, [ar ? 'محرك الذكاء وخزنة الأسرار' : 'AI Provider & Encrypted Vault']));

  const privRow = el('label', { className: 'row-wrap' });
  const privChk = el('input', { type: 'checkbox', className: 'checkbox-inline' });
  privChk.checked = state.localOnlyPrivacyMode;
  privChk.onchange = async () => {
    state.localOnlyPrivacyMode = privChk.checked;
    await persist();
    render();
  };
  privRow.append(privChk, el('span', {}, [ar ? 'وضع الخصوصية المحلي فقط (حظر السحابة و Gemini)' : 'Local-Only Privacy Mode (Blocks Gemini & Cloud)']));

  const stratSel = el('select', {});
  for (const s of ['AUTO', 'OLLAMA_FIRST', 'GEMINI_FIRST', 'OLLAMA_ONLY', 'GEMINI_ONLY']) {
    const opt = el('option', { value: s }, [s]);
    if (s === state.aiConfig.strategy) opt.selected = true;
    stratSel.append(opt);
  }
  stratSel.onchange = async () => {
    state.aiConfig.strategy = stratSel.value;
    await persist();
    render();
  };

  const fbLbl = el('label', { className: 'row-wrap' });
  const fbChk = el('input', { type: 'checkbox', className: 'checkbox-inline' });
  fbChk.checked = state.aiConfig.fallbackEnabled;
  fbChk.onchange = async () => {
    state.aiConfig.fallbackEnabled = fbChk.checked;
    await persist();
    render();
  };
  fbLbl.append(fbChk, el('span', {}, [ar ? 'تفعيل التبديل التلقائي (Fallback)' : 'Enable Automatic Fallback']));

  const epIn = el('input', { value: state.aiConfig.ollamaEndpoint, placeholder: 'http://127.0.0.1:11434' });
  const olModelIn = el('input', { value: state.aiConfig.ollamaModel, placeholder: 'llama3.2:3b' });
  const gmModelIn = el('input', { value: state.aiConfig.geminiModel, placeholder: 'gemini-3-flash-preview' });
  const saveCfgBtn = el('button', { className: 'primary' }, [ar ? 'حفظ إعدادات الذكاء' : 'Save AI Settings']);
  saveCfgBtn.onclick = async () => {
    state.aiConfig.ollamaEndpoint = epIn.value.trim();
    state.aiConfig.ollamaModel = olModelIn.value.trim();
    state.aiConfig.geminiModel = gmModelIn.value.trim();
    await persist();
    banner = ar ? 'تم حفظ إعدادات الذكاء.' : 'Saved AI settings.';
    render();
  };

  const testBtn = el('button', {}, [ar ? 'اختبار اتصال Ollama' : 'Test Ollama']);
  testBtn.onclick = async () => {
    const res = await api().testOllama();
    ollamaTestResult = `${res.message} (${res.models.join(', ')})`;
    render();
  };

  const keyIn = el('input', { type: 'password', placeholder: 'AIza...' });
  const saveKeyBtn = el('button', {}, [ar ? 'حفظ مفتاح Gemini المشفر' : 'Save Encrypted Gemini Key']);
  saveKeyBtn.onclick = async () => {
    if (!keyIn.value.trim()) return;
    await api().setSecret('gemini_api_key', keyIn.value.trim());
    hasGeminiKey = await api().getSecretStatus('gemini_api_key');
    banner = ar ? 'تم تشفير المفتاح وحفظه في الخزنة.' : 'Encrypted Gemini key stored in OS vault.';
    render();
  };

  aiVaultCard.append(
    privRow,
    el('label', { className: 'field-label' }, [ar ? 'استراتيجية المزود' : 'AI Routing Strategy', stratSel]),
    fbLbl,
    el('label', { className: 'field-label' }, ['Ollama Endpoint', epIn]),
    el('label', { className: 'field-label' }, ['Ollama Model', olModelIn]),
    el('label', { className: 'field-label' }, ['Gemini Model', gmModelIn]),
    el('div', { className: 'row-wrap' }, [saveCfgBtn, testBtn]),
    ...(ollamaTestResult ? [el('div', { className: 'passage' }, [ollamaTestResult])] : []),
    el('span', { className: `badge ${hasGeminiKey ? 'ok' : 'warn'}` }, [
      hasGeminiKey ? (ar ? 'المفتاح محفوظ ومشفر في الخزنة' : 'Encrypted Gemini Key Stored') : ar ? 'لا يوجد مفتاح محفوظ' : 'No Gemini Key Stored'
    ]),
    el('div', { className: 'row-wrap' }, [keyIn, saveKeyBtn])
  );

  // Right card: Cloud Account & Export
  const cloudCard = el('div', { className: 'card' });
  cloudCard.append(el('h2', {}, [ar ? 'حساب سُورا السحابي والمزامنة' : 'SŌRA Cloud Account & Sync']));
  if (!authInfo.configured) {
    cloudCard.append(
      el('p', { className: 'muted' }, [
        ar
          ? 'المتغيرات السحابية لسطح المكتب غير مهيأة حالياً. يعمل التطبيق دون اتصال وبأمان محلي كامل.'
          : 'Desktop Firebase config env vars are not set. Running securely offline with encrypted local vault.'
      ])
    );
  } else if (!authInfo.signedIn) {
    const emailIn = el('input', { type: 'email', placeholder: 'email@example.com' });
    const passIn = el('input', { type: 'password', placeholder: 'Password' });
    const nameIn = el('input', { placeholder: ar ? 'الاسم (لإنشاء حساب)' : 'Display name (for sign up)' });
    const inBtn = el('button', { className: 'primary' }, [ar ? 'تسجيل الدخول' : 'Sign In']);
    inBtn.onclick = async () => {
      try {
        await api().authSignIn(emailIn.value.trim(), passIn.value);
        authInfo = await api().authStatus();
        state = await api().loadState();
        await refreshAnalytics();
        banner = ar ? 'تم تسجيل الدخول.' : 'Signed in to SŌRA Cloud.';
      } catch (e) {
        banner = e instanceof Error ? e.message : 'Sign-in failed';
      }
      render();
    };
    const upBtn = el('button', {}, [ar ? 'إنشاء حساب' : 'Create Account']);
    upBtn.onclick = async () => {
      try {
        await api().authSignUp(emailIn.value.trim(), passIn.value, nameIn.value.trim());
        authInfo = await api().authStatus();
        state = await api().loadState();
        await refreshAnalytics();
        banner = ar ? 'تم إنشاء الحساب.' : 'Account created.';
      } catch (e) {
        banner = e instanceof Error ? e.message : 'Sign-up failed';
      }
      render();
    };
    cloudCard.append(emailIn, passIn, nameIn, el('div', { className: 'row-wrap' }, [inBtn, upBtn]));
  } else {
    cloudCard.append(el('span', { className: 'badge ok' }, [`${authInfo.displayName || authInfo.email} (${authInfo.uid})`]));
    const outBtn = el('button', {}, [ar ? 'تسجيل الخروج' : 'Sign Out']);
    outBtn.onclick = async () => {
      await api().authSignOut();
      authInfo = await api().authStatus();
      state = await api().loadState();
      await refreshAnalytics();
      render();
    };
    const delConfirmIn = el('input', {
      placeholder: ar ? 'اكتب DELETE لحذف الحساب والبيانات نهائياً' : 'Type DELETE to erase account & cloud data'
    });
    const delAccBtn = el('button', { className: 'danger' }, [ar ? 'حذف الحساب نهائياً' : 'Delete Account & Cloud Data']);
    delAccBtn.onclick = async () => {
      try {
        await api().authDeleteAccount(delConfirmIn.value.trim());
        authInfo = await api().authStatus();
        state = await api().loadState();
        await refreshAnalytics();
        banner = ar ? 'تم حذف الحساب وبيانات السحابة.' : 'Account and cloud data deleted.';
      } catch (e) {
        banner = e instanceof Error ? e.message : 'Delete account failed';
      }
      render();
    };
    cloudCard.append(outBtn, delConfirmIn, delAccBtn);
  }

  const syncBtn = el('button', { className: 'primary' }, [ar ? 'مزامنة الآن' : 'Sync Now']);
  syncBtn.onclick = async () => {
    syncStatus = await api().syncNow();
    if (syncStatus.status === 'SYNCED' || syncStatus.status === 'CONFLICT_RESOLVED') {
      state = await api().loadState();
      await refreshAnalytics();
    }
    banner = syncStatus.lastError ? `Sync error: ${syncStatus.lastError}` : `Sync: ${syncStatus.status}`;
    render();
  };
  const retryBtn = el('button', {}, [ar ? 'إعادة محاولة المتعثرة' : 'Retry Dead Letters']);
  retryBtn.onclick = async () => {
    const count = await api().retryDeadLetters();
    banner = ar ? `تمت إعادة جدولة ${count} عنصراً.` : `Re-queued ${count} failed sync operations.`;
    render();
  };
  const jsonBtn = el('button', {}, [ar ? 'تصدير JSON (دون أسرار)' : 'Export Workspace JSON (No Secrets)']);
  jsonBtn.onclick = async () => {
    const out = await api().exportJson();
    if (out) banner = ar ? `تم التصدير إلى: ${out}` : `Exported to: ${out}`;
    render();
  };

  cloudCard.append(el('div', { className: 'row-wrap' }, [syncBtn, retryBtn, jsonBtn]));
  container.append(el('section', { className: 'grid-2' }, [aiVaultCard, cloudCard]));
}

function render(): void {
  const root = document.getElementById('app');
  if (!root) return;
  document.documentElement.lang = state.language;
  document.documentElement.dir = state.language === 'ar' ? 'rtl' : 'ltr';
  document.documentElement.dataset.theme = state.theme === 'light' ? 'light' : 'dark';
  root.replaceChildren();

  const shell = el('div', { className: 'desktop-shell' });
  shell.append(renderHeader());

  const mainStage = el('main', { className: 'main-stage' });
  if (banner) {
    const dismiss = el('button', {}, ['×']);
    dismiss.onclick = () => {
      banner = '';
      render();
    };
    mainStage.append(
      el('div', { className: 'card banner-notice' }, [
        el('div', { className: 'row-wrap space-between' }, [el('span', {}, [banner]), dismiss])
      ])
    );
  }

  switch (activeTab) {
    case 'library':
      renderLibraryTab(mainStage);
      break;
    case 'reader':
      renderReaderTab(mainStage);
      break;
    case 'exams':
      renderExamsTab(mainStage);
      break;
    case 'flashcards':
      renderFlashcardsTab(mainStage);
      break;
    case 'analytics':
      renderAnalyticsTab(mainStage);
      break;
    case 'planner':
      renderPlannerTab(mainStage);
      break;
    case 'aiStudio':
      renderAiStudioTab(mainStage);
      break;
    case 'security':
      renderSecurityTab(mainStage);
      break;
  }

  const frame = el('div', { className: 'workspace-frame' }, [renderSidebar(), mainStage]);
  shell.append(frame);
  root.append(shell);
}

void bootstrap();
