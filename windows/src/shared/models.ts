export type AppLanguage = 'en' | 'ar';
export type DesktopTheme = 'dark' | 'light';
export type AiStrategy = 'AUTO' | 'OLLAMA_FIRST' | 'GEMINI_FIRST' | 'OLLAMA_ONLY' | 'GEMINI_ONLY';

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
  summary?: string;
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
  chapters: Chapter[];
  pages: BookPage[];
}

export interface QuestionItem {
  id: string;
  bookId: string;
  chapterNumber: number;
  sourcePage: number;
  questionType: string;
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
  lastAttemptAtMillis?: number;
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
  lastRating?: 'EASY' | 'MEDIUM' | 'GOOD' | 'HARD' | 'UNSEEN';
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
  timeoutMs: number;
}

export type TutorApproach =
  | 'SOCRATIC'
  | 'STEP_BY_STEP'
  | 'EXAMPLES'
  | 'EXPLAIN_SIMPLY'
  | 'EXAM_PREP'
  | 'MISCONCEPTION_CORRECTION'
  | 'COMPARE_CONCEPTS'
  | 'RESEARCH_ASSISTANCE';

export type SummaryDetailLevel = 'BRIEF' | 'STANDARD' | 'DEEP' | 'EXAM_REVISION';

export type StudyAssistantAction =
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

export type ExportDocType =
  | 'STUDY_NOTES'
  | 'TEXTBOOK_SUMMARY'
  | 'GENERATED_EXAM'
  | 'EXAM_ANSWER_KEY'
  | 'FLASHCARDS'
  | 'STUDY_PROGRESS_REPORT'
  | 'CHAPTER_SUMMARY'
  | 'LEARNING_ANALYTICS'
  | 'REVISION_PLAN';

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
  status: 'IDLE' | 'SYNCING' | 'SYNCED' | 'OFFLINE_QUEUED' | 'CONFLICT_RESOLVED' | 'ERROR';
  pendingCount: number;
  deadLetterCount?: number;
  conflictsResolved: number;
  lastSyncedAtMillis: number;
  lastError: string;
  localOnlyMode: boolean;
}

export interface AuthSession {
  uid: string;
  email: string;
  displayName: string;
  idToken: string;
  refreshToken: string;
  expiresAtMillis: number;
}

export interface FirebaseDesktopConfig {
  apiKey: string;
  projectId: string;
  databaseId: string;
}

export interface DesktopWorkspaceState {
  language: AppLanguage;
  theme?: DesktopTheme;
  localOnlyPrivacyMode: boolean;
  settingsUpdatedAtMillis?: number;
  aiConfig: AiProviderConfig;
  books: Book[];
  questions: QuestionItem[];
  flashcards: Flashcard[];
  notes: StudyNote[];
  exams?: ExamRecord[];
  focusSessions?: FocusSession[];
  tasks?: PlannerTask[];
}
