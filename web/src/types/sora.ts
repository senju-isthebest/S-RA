export type AppLanguage = 'en' | 'ar';

export type AiStrategy = 'AUTO' | 'OLLAMA_FIRST' | 'GEMINI_FIRST' | 'OLLAMA_ONLY' | 'GEMINI_ONLY';

export type QuestionType =
  | 'MCQ'
  | 'TRUE_FALSE'
  | 'FILL_BLANK'
  | 'MATCHING'
  | 'ORDERING'
  | 'SHORT_ANSWER'
  | 'LONG_ANSWER'
  | 'ESSAY'
  | 'DEFINITION'
  | 'EXPLAIN_JUSTIFY'
  | 'COMPARE_CONTRAST'
  | 'TERMINOLOGY'
  | 'CALCULATION'
  | 'WORD_PROBLEM'
  | 'CASE_STUDY'
  | 'APPLICATION'
  | 'COMPREHENSION'
  | 'DIAGRAM_ID'
  | 'TABLE_INTERP'
  | 'FORMULA_BASED';

export interface BookPage {
  pageNumber: number;
  text: string;
}

export interface Chapter {
  id: string;
  chapterNumber: number;
  title: string;
  startPage: number;
  endPage: number;
  summary: string;
}

export interface Book {
  id: string;
  title: string;
  subjectName: string;
  totalPages: number;
  currentPage: number;
  lastUpdatedMillis: number;
  bookmarkedPages: number[];
  highlightsByPage: Record<number, string[]>;
  overview: string;
  formulaSheet: string;
  chapters: Chapter[];
  pages: BookPage[];
}

export interface QuestionItem {
  id: string;
  bookId: string;
  chapterNumber: number;
  sourcePage: number;
  questionType: QuestionType;
  difficulty: 'EASY' | 'MEDIUM' | 'HARD';
  marks: number;
  questionText: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
  topic?: string;
  attempts?: number;
  correctCount?: number;
  incorrectCount?: number;
  mistakeResolved?: boolean;
}

export interface AnswerEvaluation {
  isCorrect: boolean;
  scoreRatio: number;
  awardedMarks: number;
  feedback: string;
  gradedByAi: boolean;
}

export interface ExamRecord {
  id: string;
  title: string;
  bookId: string;
  questionIds: string[];
  answersByQuestionId: Record<string, string>;
  flaggedQuestionIds: string[];
  evaluationsByQuestionId: Record<string, AnswerEvaluation>;
  score: number;
  totalMarks: number;
  percentage: number;
  createdAtMillis: number;
  submittedAtMillis?: number;
  timeSpentSeconds?: number;
  status: 'IN_PROGRESS' | 'SUBMITTED';
}

export interface Flashcard {
  id: string;
  bookId: string;
  chapterNumber: number;
  front: string;
  back: string;
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  nextReviewAtMillis: number;
  lastRating?: 'EASY' | 'GOOD' | 'HARD' | 'UNSEEN';
  lastReviewedAtMillis?: number;
}

export interface FocusSession {
  id: string;
  subjectName: string;
  bookId?: string;
  chapterNumber?: number;
  durationMinutes: number;
  goalText?: string;
  completedAtMillis: number;
}

export interface PlannerTask {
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

export interface StudyNote {
  id: string;
  bookId: string;
  chapterNumber: number;
  linkedPage: number;
  title: string;
  contentMarkdown: string;
  updatedAtMillis: number;
}

export interface RetrievedPassage {
  chapterNumber: number;
  pageNumber: number;
  score: number;
  excerpt: string;
}

export interface AiProviderConfig {
  strategy: AiStrategy;
  fallbackEnabled: boolean;
  ollamaEndpoint: string;
  ollamaModel: string;
  geminiModel: string;
  /** Runtime-only key; never persisted in localStorage workspace JSON */
  geminiApiKey: string;
  timeoutMs: number;
}

export interface UserSettings {
  language: AppLanguage;
  localOnlyPrivacyMode: boolean;
  aiConfig: AiProviderConfig;
  updatedAtMillis: number;
}

export type SyncStatus = 'IDLE' | 'SYNCING' | 'SYNCED' | 'OFFLINE_QUEUED' | 'CONFLICT_RESOLVED' | 'ERROR';

export interface SyncOperation {
  id: string;
  opType:
    | 'UPSERT_BOOK'
    | 'SYNC_BOOK_PAGES'
    | 'DELETE_BOOK'
    | 'UPSERT_NOTE'
    | 'DELETE_NOTE'
    | 'SUBMIT_EXAM'
    | 'SYNC_PREFS';
  entityId: string;
  payloadJson: string;
  createdAtMillis: number;
  attempts: number;
  lastError: string;
}

export interface SyncState {
  status: SyncStatus;
  pendingCount: number;
  deadLetterCount?: number;
  conflictsResolved: number;
  lastSyncedAtMillis: number;
  lastError: string;
  localOnlyMode: boolean;
  /** True for a failure that must stay visible across restarts (e.g. quarantined corrupt queue). */
  stickyError?: boolean;
}

export interface AuthSession {
  uid: string;
  email: string;
  displayName: string;
  idToken: string;
  refreshToken: string;
  expiresAtMillis: number;
}

export interface SoraWorkspaceState {
  books: Book[];
  questions: QuestionItem[];
  flashcards: Flashcard[];
  exams: ExamRecord[];
  notes: StudyNote[];
  focusSessions?: FocusSession[];
  tasks?: PlannerTask[];
  settings: UserSettings;
}
