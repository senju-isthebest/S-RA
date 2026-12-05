export type AppLanguage = 'en' | 'ar';

export type ThemeMode = 'DARK' | 'LIGHT';

export type TutorApproach =
  | 'SOCRATIC'
  | 'STEP_BY_STEP'
  | 'EXAMPLES'
  | 'EXPLAIN_SIMPLY'
  | 'EXAM_PREP'
  | 'MISCONCEPTION_CORRECTION'
  | 'COMPARE_CONCEPTS'
  | 'RESEARCH_ASSISTANCE';

export type AiStrategy =
  | 'AUTO'
  | 'OLLAMA_FIRST'
  | 'GEMINI_FIRST'
  | 'OLLAMA_ONLY'
  | 'GEMINI_ONLY';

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

export interface QuestionAttempt {
  atMillis: number;
  correct: boolean;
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
  attemptHistory?: QuestionAttempt[];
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
  /**
   * Review ratings use the HARD / MEDIUM / EASY scale of the review UI and SM-2 scheduler.
   * `GOOD` is a legacy synonym of `MEDIUM` that may still exist in older saved or synced data.
   */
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
  expandedTerms: string[];
  queryCoveragePercent: number;
}

export interface StudyArtifact {
  title: string;
  contentMarkdown: string;
  sourcePages: number[];
  generationMode?: 'SOURCE' | 'AI';
  generatedQuestions?: QuestionItem[];
}

export type SavedStudyArtifactKind =
  | 'STUDY_GUIDE'
  | 'QUESTION_BANK'
  | 'FLASHCARD_SHEET'
  | 'PRACTICE_QUIZ'
  | 'GLOSSARY'
  | 'LESSON_PLAN'
  | 'COMPARISON_TABLE';

export interface SavedStudyArtifact {
  id: string;
  bookId: string;
  bookTitle: string;
  kind: SavedStudyArtifactKind;
  title: string;
  contentMarkdown: string;
  sourcePages: number[];
  generationMode: 'SOURCE' | 'AI';
  createdAtMillis: number;
  updatedAtMillis: number;
  generatedQuestionCount?: number;
}

export interface ClassroomLesson {
  id: string;
  title: string;
  explanation: string;
  sourcePages: number[];
  reflectionQuestion: string;
  hint: string;
  selfCheck: string;
  learningObjectives?: string[];
}

export interface InteractiveClassroom {
  id: string;
  bookId: string;
  title: string;
  description: string;
  createdAtMillis: number;
  generationMode: 'SOURCE_GUIDED' | 'AI';
  lessons: ClassroomLesson[];
  completedLessonIds: string[];
}

export type Classroom = InteractiveClassroom;

export interface TutorTurn {
  role: 'student' | 'tutor';
  text: string;
  atMillis: number;
}

export interface TutorConversation {
  id: string;
  bookId?: string;
  title: string;
  updatedAtMillis: number;
  turns: TutorTurn[];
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
  themeMode: ThemeMode;
  tutorApproach: TutorApproach;
  localOnlyPrivacyMode: boolean;
  aiConfig: AiProviderConfig;
  updatedAtMillis: number;
}

export type SyncStatus =
  | 'IDLE'
  | 'SYNCING'
  | 'SYNCED'
  | 'OFFLINE_QUEUED'
  | 'CONFLICT_RESOLVED'
  | 'ERROR';

export interface SyncOperation {
  id: string;
  opType:
    | 'UPSERT_BOOK'
    | 'SYNC_BOOK_PAGES'
    | 'DELETE_BOOK'
    | 'UPSERT_NOTE'
    | 'DELETE_NOTE'
    | 'UPSERT_FLASHCARD'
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
  studyArtifacts?: SavedStudyArtifact[];
  classrooms?: InteractiveClassroom[];
  tutorConversations?: TutorConversation[];
  settings: UserSettings;
}
