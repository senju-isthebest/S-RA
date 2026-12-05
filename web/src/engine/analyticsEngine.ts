import type {
  Book,
  ExamRecord,
  Flashcard,
  FocusSession,
  PlannerTask,
  QuestionItem,
  StudyNote
} from '../types/sora';

export type AnalyticsRecommendationCode =
  | 'START_FIRST_BOOK'
  | 'LOG_TIMED_STUDY'
  | 'REVIEW_WEAK_TOPICS'
  | 'DUE_FLASHCARDS'
  | 'OVERDUE_TASKS'
  | 'EXAM_SCORE_DROP'
  | 'MAINTAIN_MOMENTUM';

export interface DailyActivityPoint {
  dateKey: string;
  label: string;
  studyMinutes: number;
  examsSubmitted: number;
  avgExamPercent: number | null;
  flashcardsReviewed: number;
  /** Dated question attempts (from attempt history / last-attempt timestamps) on this day. */
  questionsPracticed: number;
  tasksCompleted: number;
  notesUpdated: number;
  totalEvents: number;
}

export interface WeeklyActivitySummary {
  weekLabel: string;
  startDateKey: string;
  endDateKey: string;
  studyMinutes: number;
  examsSubmitted: number;
  avgExamPercent: number | null;
  questionsPracticed: number;
  totalEvents: number;
}

export interface ExamPerformancePoint {
  examId: string;
  title: string;
  timestampMillis: number;
  percentage: number;
  score: number;
  totalMarks: number;
}

export interface PeriodComparison {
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
}

export interface SubjectProgressMetric {
  subjectName: string;
  bookCount: number;
  /**
   * @deprecated Position-based, not completion. Kept for backward compatibility;
   * prefer `readerPositionPageSum` / `totalPagesCount`.
   */
  readingProgressPercent: number;
  /** Sum of the learners' current reader positions in this subject's books. */
  readerPositionPageSum: number;
  totalPagesCount: number;
  focusMinutes: number;
  questionAccuracyPercent: number | null;
}

export interface TopicPerformanceMetric {
  topic: string;
  bookId: string;
  chapterNumber: number;
  attempts: number;
  correctCount: number;
  incorrectCount: number;
  unresolvedMistakes: number;
  accuracyPercent: number;
}

export interface AnalyticsRecommendation {
  code: AnalyticsRecommendationCode;
  primaryArg?: string;
  secondaryCount?: number;
}

export interface StudyAnalyticsReport {
  generatedAtMillis: number;
  hasAnyActivityData: boolean;
  hasReliableTimelineData: boolean;
  overallProgressPercent: number;
  /**
   * @deprecated A reader position is a bookmark, not completed learning. Kept for
   * backward compatibility; it no longer contributes to `overallProgressPercent`.
   */
  readingCompletionPercent: number;
  /** @deprecated Alias of `readerPositionPageSum`. */
  totalPagesRead: number;
  /** Sum of current reader positions across all books (each at least page 1, capped at the book length). */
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
  dailyActivity: DailyActivityPoint[];
  weeklyActivity: WeeklyActivitySummary[];
  examHistory: ExamPerformancePoint[];
  periodComparison: PeriodComparison;
  subjectProgress: SubjectProgressMetric[];
  weakTopics: TopicPerformanceMetric[];
  strongTopics: TopicPerformanceMetric[];
  recommendations: AnalyticsRecommendation[];
}

const DAY_MS = 86_400_000;

function toLocalDateKey(epochMs: number): string {
  const d = new Date(epochMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function toShortLabel(epochMs: number): string {
  const d = new Date(epochMs);
  return `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
}

interface TimedEvent {
  ts: number;
  studyMinutes: number;
  examPercent: number | null;
  flashcardReviewed: boolean;
  taskCompleted: boolean;
  noteUpdated: boolean;
  questionPracticed?: boolean;
}

function isUsableTimestamp(value: unknown, nowMillis: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= nowMillis;
}

/**
 * Display/grouping name of a question's topic. Shared by analytics bucketing and
 * practice selection so both always agree on what a "topic" is.
 */
function questionTopicName(question: QuestionItem, book: Book | undefined): string {
  const chapterTitle = book?.chapters?.find((c) => c.chapterNumber === question.chapterNumber)?.title;
  return question.topic?.trim() || chapterTitle?.trim() || `Ch.${question.chapterNumber}`;
}

export interface TopicPracticeTarget {
  bookId: string;
  chapterNumber: number;
  /** Empty string means "the whole chapter". */
  topic: string;
}

/**
 * Builds a practice pool for one topic from the saved question bank.
 *
 * Priority: unresolved mistakes, then never-attempted questions, then everything
 * else (weakest accuracy first). When `preferredDifficulty` is given it only breaks
 * ties inside a priority tier, so it can never hide a mistake the learner still owes.
 */
export function selectQuestionsForTopicPractice(
  questions: QuestionItem[],
  books: Book[],
  target: TopicPracticeTarget,
  limit = 12,
  preferredDifficulty?: QuestionItem['difficulty']
): QuestionItem[] {
  const bookById = new Map(books.map((b) => [b.id, b]));
  const wantedTopic = target.topic.trim().toLowerCase();
  const tier = (q: QuestionItem): number => {
    if ((q.incorrectCount ?? 0) > 0 && !q.mistakeResolved) return 0;
    if ((q.attempts ?? 0) === 0) return 1;
    return 2;
  };
  const accuracy = (q: QuestionItem): number => Math.min(1, (q.correctCount ?? 0) / Math.max(1, q.attempts ?? 0));
  const difficultyRank = (q: QuestionItem): number => (preferredDifficulty && q.difficulty === preferredDifficulty ? 0 : 1);

  return questions
    .filter((q) => {
      if (q.bookId !== target.bookId || q.chapterNumber !== target.chapterNumber) return false;
      if (!wantedTopic) return true;
      return questionTopicName(q, bookById.get(q.bookId)).toLowerCase() === wantedTopic;
    })
    .sort((a, b) => {
      const ta = tier(a);
      const tb = tier(b);
      if (ta !== tb) return ta - tb;
      const byDifficulty = difficultyRank(a) - difficultyRank(b);
      if (byDifficulty !== 0) return byDifficulty;
      if (ta === 0) {
        return (b.incorrectCount ?? 0) - (a.incorrectCount ?? 0)
          || (a.lastAttemptAtMillis ?? 0) - (b.lastAttemptAtMillis ?? 0)
          || a.id.localeCompare(b.id);
      }
      if (ta === 1) return a.sourcePage - b.sourcePage || a.id.localeCompare(b.id);
      return accuracy(a) - accuracy(b)
        || (a.lastAttemptAtMillis ?? 0) - (b.lastAttemptAtMillis ?? 0)
        || a.id.localeCompare(b.id);
    })
    .slice(0, Math.max(1, Math.floor(limit)));
}

export function computeStudyAnalytics(input: {
  books: Book[];
  questions: QuestionItem[];
  flashcards: Flashcard[];
  exams: ExamRecord[];
  notes: StudyNote[];
  focusSessions?: FocusSession[];
  tasks?: PlannerTask[];
  nowMillis?: number;
}): StudyAnalyticsReport {
  const nowMillis = input.nowMillis ?? Date.now();
  const focusSessions = input.focusSessions ?? [];
  const tasks = input.tasks ?? [];

  const totalPagesCount = input.books.reduce((acc, b) => acc + Math.max(0, b.totalPages), 0);
  const readerPositionPageSum = input.books.reduce(
    (acc, b) => acc + (b.totalPages <= 0 ? 0 : Math.min(b.totalPages, Math.max(1, b.currentPage))),
    0
  );
  const readingCompletionPercent =
    totalPagesCount > 0 ? Math.min(100, Math.round((readerPositionPageSum / totalPagesCount) * 100)) : 0;

  const allChapters = input.books.flatMap((b) => b.chapters ?? []);
  const chaptersTotalCount = allChapters.length;
  const chaptersSummarizedCount = allChapters.filter((ch) => Boolean(ch.summary?.trim())).length;

  const attemptedQuestions = input.questions.filter((q) => (q.attempts ?? 0) > 0);
  const totalAttempts = attemptedQuestions.reduce((acc, q) => acc + (q.attempts ?? 0), 0);
  const totalCorrect = attemptedQuestions.reduce(
    (acc, q) => acc + Math.min(q.attempts ?? 0, q.correctCount ?? 0),
    0
  );
  const questionAccuracyPercent =
    totalAttempts > 0 ? Math.min(100, Math.round((totalCorrect / totalAttempts) * 100)) : 0;

  const reviewedCards = input.flashcards.filter((c) => c.lastRating && c.lastRating !== 'UNSEEN');
  const retainedCards = reviewedCards.filter((c) => c.lastRating !== 'HARD');
  const flashcardRetentionPercent =
    reviewedCards.length > 0 ? Math.min(100, Math.round((retainedCards.length / reviewedCards.length) * 100)) : 0;
  const dueFlashcardsCount = input.flashcards.filter((c) => c.nextReviewAtMillis <= nowMillis).length;

  const submittedExams = input.exams.filter((e) => e.status === 'SUBMITTED');
  const avgExamScorePercent =
    submittedExams.length > 0
      ? Math.min(100, Math.round(submittedExams.reduce((acc, e) => acc + e.percentage, 0) / submittedExams.length))
      : 0;

  const totalRecordedFocusMinutes = focusSessions.reduce((acc, fs) => acc + Math.max(0, fs.durationMinutes), 0);

  const progressSignals: number[] = [];
  // Reader position is deliberately NOT a progress signal: a default page-1 bookmark is not learning.
  if (totalAttempts > 0) progressSignals.push(questionAccuracyPercent);
  if (submittedExams.length > 0) progressSignals.push(avgExamScorePercent);
  if (reviewedCards.length > 0) progressSignals.push(flashcardRetentionPercent);
  const overallProgressPercent =
    progressSignals.length > 0
      ? Math.min(100, Math.round(progressSignals.reduce((a, b) => a + b, 0) / progressSignals.length))
      : 0;

  // Strictly persisted timestamps only
  const events: TimedEvent[] = [];
  for (const fs of focusSessions) {
    if (fs.completedAtMillis > 0) {
      events.push({ ts: fs.completedAtMillis, studyMinutes: Math.max(0, fs.durationMinutes), examPercent: null, flashcardReviewed: false, taskCompleted: false, noteUpdated: false });
    }
  }
  for (const ex of submittedExams) {
    const ts = ex.submittedAtMillis ?? ex.createdAtMillis;
    if (ts > 0) {
      events.push({
        ts,
        studyMinutes: Math.max(0, Math.round((ex.timeSpentSeconds ?? 0) / 60)),
        examPercent: ex.percentage,
        flashcardReviewed: false,
        taskCompleted: false,
        noteUpdated: false
      });
    }
  }
  for (const n of input.notes) {
    if (n.updatedAtMillis > 0) {
      events.push({ ts: n.updatedAtMillis, studyMinutes: 0, examPercent: null, flashcardReviewed: false, taskCompleted: false, noteUpdated: true });
    }
  }
  for (const fc of reviewedCards) {
    if (fc.lastReviewedAtMillis && fc.lastReviewedAtMillis > 0) {
      events.push({ ts: fc.lastReviewedAtMillis, studyMinutes: 0, examPercent: null, flashcardReviewed: true, taskCompleted: false, noteUpdated: false });
    }
  }
  for (const t of tasks) {
    if (t.completed && t.completedAtMillis && t.completedAtMillis > 0) {
      events.push({ ts: t.completedAtMillis, studyMinutes: 0, examPercent: null, flashcardReviewed: false, taskCompleted: true, noteUpdated: false });
    }
  }

  // Dated question practice: every real attempt timestamp (bounded history plus the
  // last-attempt marker, de-duplicated). Undated legacy counters and future-dated
  // values are ignored rather than being assigned to today.
  for (const q of input.questions) {
    const stamps = new Set<number>();
    for (const entry of Array.isArray(q.attemptHistory) ? q.attemptHistory : []) {
      if (isUsableTimestamp(entry?.atMillis, nowMillis)) stamps.add(entry.atMillis);
    }
    if (isUsableTimestamp(q.lastAttemptAtMillis, nowMillis)) stamps.add(q.lastAttemptAtMillis);
    for (const ts of stamps) {
      events.push({ ts, studyMinutes: 0, examPercent: null, flashcardReviewed: false, taskCompleted: false, noteUpdated: false, questionPracticed: true });
    }
  }

  const eventsByDate = new Map<string, TimedEvent[]>();
  for (const ev of events) {
    const k = toLocalDateKey(ev.ts);
    const list = eventsByDate.get(k) ?? [];
    list.push(ev);
    eventsByDate.set(k, list);
  }

  const todayAnchor = new Date(nowMillis);
  todayAnchor.setHours(12, 0, 0, 0);
  const todayMs = todayAnchor.getTime();

  const dailyActivity: DailyActivityPoint[] = [];
  for (let offset = 6; offset >= 0; offset--) {
    const dayMs = todayMs - offset * DAY_MS;
    const dateKey = toLocalDateKey(dayMs);
    const evs = eventsByDate.get(dateKey) ?? [];
    const examScores = evs.map((e) => e.examPercent).filter((x): x is number => x !== null);
    dailyActivity.push({
      dateKey,
      label: toShortLabel(dayMs),
      studyMinutes: evs.reduce((a, b) => a + b.studyMinutes, 0),
      examsSubmitted: examScores.length,
      avgExamPercent: examScores.length > 0 ? examScores.reduce((a, b) => a + b, 0) / examScores.length : null,
      flashcardsReviewed: evs.filter((e) => e.flashcardReviewed).length,
      questionsPracticed: evs.filter((e) => e.questionPracticed).length,
      tasksCompleted: evs.filter((e) => e.taskCompleted).length,
      notesUpdated: evs.filter((e) => e.noteUpdated).length,
      totalEvents: evs.length
    });
  }

  const weeklyActivity: WeeklyActivitySummary[] = [];
  for (let w = 3; w >= 0; w--) {
    const endDayMs = todayMs - w * 7 * DAY_MS;
    const startDayMs = endDayMs - 6 * DAY_MS;
    const startKey = toLocalDateKey(startDayMs);
    const endKey = toLocalDateKey(endDayMs);
    const evs = events.filter((ev) => {
      const k = toLocalDateKey(ev.ts);
      return k >= startKey && k <= endKey;
    });
    const examScores = evs.map((e) => e.examPercent).filter((x): x is number => x !== null);
    weeklyActivity.push({
      weekLabel: toShortLabel(startDayMs),
      startDateKey: startKey,
      endDateKey: endKey,
      studyMinutes: evs.reduce((a, b) => a + b.studyMinutes, 0),
      examsSubmitted: examScores.length,
      avgExamPercent: examScores.length > 0 ? examScores.reduce((a, b) => a + b, 0) / examScores.length : null,
      questionsPracticed: evs.filter((e) => e.questionPracticed).length,
      totalEvents: evs.length
    });
  }

  const examHistory: ExamPerformancePoint[] = submittedExams
    .map((ex) => ({
      examId: ex.id,
      title: ex.title,
      timestampMillis: ex.submittedAtMillis ?? ex.createdAtMillis,
      percentage: Math.max(0, Math.min(100, ex.percentage)),
      score: ex.score,
      totalMarks: ex.totalMarks
    }))
    .sort((a, b) => a.timestampMillis - b.timestampMillis);

  const recentCut = nowMillis - 7 * DAY_MS;
  const priorCut = nowMillis - 14 * DAY_MS;
  const recentEvs = events.filter((e) => e.ts >= recentCut && e.ts <= nowMillis);
  const priorEvs = events.filter((e) => e.ts >= priorCut && e.ts < recentCut);

  const recentStudyMinutes = recentEvs.reduce((a, b) => a + b.studyMinutes, 0);
  const priorStudyMinutes = priorEvs.reduce((a, b) => a + b.studyMinutes, 0);
  const recentExamScores = recentEvs.map((e) => e.examPercent).filter((x): x is number => x !== null);
  const priorExamScores = priorEvs.map((e) => e.examPercent).filter((x): x is number => x !== null);
  const recentExamAvg = recentExamScores.length > 0 ? recentExamScores.reduce((a, b) => a + b, 0) / recentExamScores.length : null;
  const priorExamAvg = priorExamScores.length > 0 ? priorExamScores.reduce((a, b) => a + b, 0) / priorExamScores.length : null;

  const periodComparison: PeriodComparison = {
    recentStudyMinutes,
    priorStudyMinutes,
    studyMinutesDelta: recentStudyMinutes - priorStudyMinutes,
    recentExamAvgPercent: recentExamAvg,
    priorExamAvgPercent: priorExamAvg,
    examAvgDeltaPercent: recentExamAvg !== null && priorExamAvg !== null ? recentExamAvg - priorExamAvg : null,
    recentEventsCount: recentEvs.length,
    priorEventsCount: priorEvs.length,
    hasComparableActivity: recentEvs.length > 0 && priorEvs.length > 0,
    hasComparableExams: recentExamAvg !== null && priorExamAvg !== null
  };

  // Reliable streak from real date keys
  let streak = 0;
  if (eventsByDate.size > 0) {
    const todayKey = toLocalDateKey(todayMs);
    const yesterdayKey = toLocalDateKey(todayMs - DAY_MS);
    let cursorOffset = eventsByDate.has(todayKey) ? 0 : eventsByDate.has(yesterdayKey) ? 1 : -1;
    if (cursorOffset >= 0) {
      while (eventsByDate.has(toLocalDateKey(todayMs - cursorOffset * DAY_MS))) {
        streak++;
        cursorOffset++;
      }
    }
  }

  // Subject progress
  const subjectSet = Array.from(
    new Set([...input.books.map((b) => b.subjectName || 'General'), ...focusSessions.map((f) => f.subjectName || 'General')])
  );
  const subjectProgress: SubjectProgressMetric[] = subjectSet.map((subjectName) => {
    const subjBooks = input.books.filter((b) => (b.subjectName || 'General') === subjectName);
    const ids = new Set(subjBooks.map((b) => b.id));
    const totalP = subjBooks.reduce((a, b) => a + Math.max(0, b.totalPages), 0);
    const readP = subjBooks.reduce((a, b) => a + (b.totalPages <= 0 ? 0 : Math.min(b.totalPages, Math.max(1, b.currentPage))), 0);
    const subjQ = attemptedQuestions.filter((q) => ids.has(q.bookId));
    const qAtt = subjQ.reduce((a, q) => a + (q.attempts ?? 0), 0);
    const qCor = subjQ.reduce((a, q) => a + Math.min(q.attempts ?? 0, q.correctCount ?? 0), 0);
    const subjFocus = focusSessions.filter((f) => (f.subjectName || 'General') === subjectName).reduce((a, f) => a + f.durationMinutes, 0);
    return {
      subjectName,
      bookCount: subjBooks.length,
      readingProgressPercent: totalP > 0 ? Math.min(100, Math.round((readP / totalP) * 100)) : 0,
      readerPositionPageSum: readP,
      totalPagesCount: totalP,
      focusMinutes: subjFocus,
      questionAccuracyPercent: qAtt > 0 ? Math.min(100, Math.round((qCor / qAtt) * 100)) : null
    };
  });

  // Weak & strong topics
  const bookById = new Map(input.books.map((b) => [b.id, b]));
  const topicBuckets = new Map<string, QuestionItem[]>();
  for (const q of input.questions) {
    if ((q.attempts ?? 0) === 0 && (q.incorrectCount ?? 0) === 0) continue;
    const topic = questionTopicName(q, bookById.get(q.bookId));
    const key = `${q.bookId}::${q.chapterNumber}::${topic}`;
    const arr = topicBuckets.get(key) ?? [];
    arr.push(q);
    topicBuckets.set(key, arr);
  }
  const topicMetrics: TopicPerformanceMetric[] = [];
  for (const [key, qs] of topicBuckets.entries()) {
    const [bookId, chStr, ...rest] = key.split('::');
    const topic = rest.join('::');
    const attempts = qs.reduce((a, q) => a + (q.attempts ?? 0), 0);
    const correctCount = qs.reduce((a, q) => a + Math.min(q.attempts ?? 0, q.correctCount ?? 0), 0);
    const incorrectCount = qs.reduce((a, q) => a + (q.incorrectCount ?? 0), 0);
    const unresolvedMistakes = qs.filter((q) => (q.incorrectCount ?? 0) > 0 && !q.mistakeResolved).length;
    const accuracyPercent = attempts > 0 ? Math.min(100, Math.round((correctCount / attempts) * 100)) : 0;
    topicMetrics.push({
      topic,
      bookId,
      chapterNumber: Number(chStr) || 1,
      attempts,
      correctCount,
      incorrectCount,
      unresolvedMistakes,
      accuracyPercent
    });
  }

  const weakTopics = topicMetrics
    .filter((t) => t.unresolvedMistakes > 0 || (t.attempts > 0 && t.accuracyPercent < 70))
    .sort((a, b) => b.unresolvedMistakes - a.unresolvedMistakes || a.accuracyPercent - b.accuracyPercent)
    .slice(0, 8);

  const strongTopics = topicMetrics
    .filter((t) => t.attempts > 0 && t.accuracyPercent >= 80 && t.unresolvedMistakes === 0)
    .sort((a, b) => b.accuracyPercent - a.accuracyPercent || b.attempts - a.attempts)
    .slice(0, 8);

  const recommendations: AnalyticsRecommendation[] = [];
  if (input.books.length === 0) {
    recommendations.push({ code: 'START_FIRST_BOOK' });
  }
  if (weakTopics.length > 0) {
    recommendations.push({
      code: 'REVIEW_WEAK_TOPICS',
      primaryArg: weakTopics[0].topic,
      secondaryCount: weakTopics.reduce((a, w) => a + Math.max(1, w.unresolvedMistakes), 0)
    });
  }
  if (dueFlashcardsCount > 0) {
    recommendations.push({ code: 'DUE_FLASHCARDS', secondaryCount: dueFlashcardsCount });
  }
  const overdueTasks = tasks.filter((t) => !t.completed && t.dueDateMillis < nowMillis).length;
  if (overdueTasks > 0) {
    recommendations.push({ code: 'OVERDUE_TASKS', secondaryCount: overdueTasks });
  }
  if (periodComparison.examAvgDeltaPercent !== null && periodComparison.examAvgDeltaPercent <= -5) {
    recommendations.push({
      code: 'EXAM_SCORE_DROP',
      secondaryCount: Math.round(-periodComparison.examAvgDeltaPercent)
    });
  }
  if (events.length === 0 && input.books.length > 0) {
    recommendations.push({ code: 'LOG_TIMED_STUDY' });
  }
  if (recommendations.length === 0 && input.books.length > 0) {
    recommendations.push({ code: 'MAINTAIN_MOMENTUM', secondaryCount: overallProgressPercent });
  }

  return {
    generatedAtMillis: nowMillis,
    hasAnyActivityData:
      input.books.length > 0 ||
      attemptedQuestions.length > 0 ||
      reviewedCards.length > 0 ||
      submittedExams.length > 0 ||
      focusSessions.length > 0 ||
      input.notes.length > 0,
    hasReliableTimelineData: events.length > 0,
    overallProgressPercent,
    readingCompletionPercent,
    totalPagesRead: readerPositionPageSum,
    readerPositionPageSum,
    totalPagesCount,
    chaptersTotalCount,
    chaptersSummarizedCount,
    questionAccuracyPercent,
    hasAttemptedQuestions: attemptedQuestions.length > 0,
    attemptedQuestionsCount: attemptedQuestions.length,
    flashcardRetentionPercent,
    hasReviewedFlashcards: reviewedCards.length > 0,
    reviewedFlashcardsCount: reviewedCards.length,
    dueFlashcardsCount,
    submittedExamsCount: submittedExams.length,
    avgExamScorePercent,
    totalRecordedFocusMinutes,
    focusSessionsCount: focusSessions.length,
    notesCount: input.notes.length,
    reliableStreakDays: streak,
    isStreakVerifiedFromHistory: streak > 0,
    dailyActivity,
    weeklyActivity,
    examHistory,
    periodComparison,
    subjectProgress,
    weakTopics,
    strongTopics,
    recommendations
  };
}
