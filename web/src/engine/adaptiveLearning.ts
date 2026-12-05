import type { Book, Flashcard, QuestionItem } from '../types/sora';

/**
 * Adaptive learning evidence model.
 *
 * SŌRA stores bounded per-question counters plus an optional newest-first
 * attempt history (max 20 entries). This module therefore treats that data as
 * *bounded evidence*, not as a complete learning history. It deliberately
 * refuses to publish an overall mastery percentage when there is not enough
 * independent evidence.
 */

export type EvidenceConfidence = 'NONE' | 'LOW' | 'MODERATE' | 'HIGH';
export type AdaptiveDifficulty = 'EASY' | 'MEDIUM' | 'HARD';

export type AdaptiveActionKind =
  | 'PRACTICE_QUESTIONS'
  | 'REVIEW_FLASHCARDS'
  | 'READ_SOURCE'
  | 'ASK_TUTOR'
  | 'COLLECT_EVIDENCE';

export type AdaptiveReasonCode =
  | 'UNRESOLVED_MISTAKES'
  | 'LOW_ACCURACY'
  | 'STALE_PRACTICE'
  | 'UNSEEN_QUESTIONS'
  | 'DUE_FLASHCARDS'
  | 'LIMITED_EVIDENCE'
  | 'RECENT_STRENGTH'
  | 'RECENT_REGRESSION';

export interface AdaptiveReason {
  code: AdaptiveReasonCode;
  count: number;
}

export interface TopicEvidence {
  attempts: number;
  distinctQuestions: number;
  correctCount: number;
  incorrectCount: number;
  unresolvedMistakes: number;
  accuracyPercent: number | null;
  /** Accuracy over the newest recorded attempts when a bounded attempt history exists. */
  recentAttempts: number;
  recentAccuracyPercent: number | null;
  confidence: EvidenceConfidence;
  lastPracticedAtMillis: number | null;
  daysSincePractice: number | null;
  dueFlashcards: number;
  sourcePages: number[];
}

export interface AdaptiveTopic {
  key: string;
  topic: string;
  bookId: string;
  bookTitle: string;
  subjectName: string;
  chapterNumber: number;
  questionCount: number;
  evidence: TopicEvidence;
  /** Null unless at least two independent questions and four attempts exist. */
  masteryEstimatePercent: number | null;
  recommendedDifficulty: AdaptiveDifficulty;
  priorityScore: number;
  reasons: AdaptiveReason[];
}

export interface AdaptiveAction {
  id: string;
  kind: AdaptiveActionKind;
  topic?: string;
  bookId?: string;
  bookTitle?: string;
  subjectName?: string;
  chapterNumber?: number;
  sourcePage?: number;
  count?: number;
  recommendedDifficulty: AdaptiveDifficulty;
  priorityScore: number;
  reasons: AdaptiveReason[];
  evidence: TopicEvidence;
}

export interface AdaptiveLearningPlan {
  generatedAtMillis: number;
  evidence: {
    totalQuestions: number;
    practicedQuestions: number;
    totalAttempts: number;
    distinctTopics: number;
    reliableTopics: number;
    limitedEvidenceTopics: number;
    lastEvidenceAtMillis: number | null;
  };
  /** Only computed from topics with at least MODERATE evidence confidence. */
  overallMasteryPercent: number | null;
  overallConfidence: EvidenceConfidence;
  topics: AdaptiveTopic[];
  priorities: AdaptiveAction[];
  dueFlashcardsCount: number;
  reliabilityWarnings: Array<{ code: 'NO_EVIDENCE' | 'LIMITED_EVIDENCE' | 'MISSING_TIMESTAMPS' }>;
}

const DAY_MS = 86_400_000;
const STALE_AFTER_DAYS = 14;
const MIN_RELIABLE_QUESTIONS = 2;
const MIN_RELIABLE_ATTEMPTS = 4;
const HIGH_CONFIDENCE_QUESTIONS = 4;
const HIGH_CONFIDENCE_ATTEMPTS = 8;

function confidenceFor(distinctQuestions: number, attempts: number): EvidenceConfidence {
  if (attempts >= HIGH_CONFIDENCE_ATTEMPTS && distinctQuestions >= HIGH_CONFIDENCE_QUESTIONS) return 'HIGH';
  if (attempts >= MIN_RELIABLE_ATTEMPTS && distinctQuestions >= MIN_RELIABLE_QUESTIONS) return 'MODERATE';
  if (attempts > 0) return 'LOW';
  return 'NONE';
}

function safeTimestamp(value: unknown, nowMillis: number): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= nowMillis ? value : null;
}

function recommendedDifficulty(accuracy: number | null, confidence: EvidenceConfidence): AdaptiveDifficulty {
  if (accuracy === null || confidence === 'NONE' || confidence === 'LOW') return 'MEDIUM';
  if (accuracy < 50) return 'EASY';
  if (accuracy < 80) return 'MEDIUM';
  return 'HARD';
}

function dueCardsFor(target: { bookId: string; chapterNumber: number }, flashcards: Flashcard[], nowMillis: number): number {
  return flashcards.filter((card) => card.bookId === target.bookId
    && card.chapterNumber === target.chapterNumber
    && card.nextReviewAtMillis <= nowMillis).length;
}

/** Newest bounded attempt records across a topic, ignoring malformed/undated entries. */
function recentAttemptsFor(questions: QuestionItem[], nowMillis: number, limit = 6): Array<{ atMillis: number; correct: boolean }> {
  const entries: Array<{ atMillis: number; correct: boolean }> = [];
  for (const question of questions) {
    if (!Array.isArray(question.attemptHistory)) continue;
    for (const entry of question.attemptHistory) {
      const atMillis = safeTimestamp(entry?.atMillis, nowMillis);
      if (atMillis !== null && typeof entry?.correct === 'boolean') entries.push({ atMillis, correct: entry.correct });
    }
  }
  return entries
    .sort((a, b) => b.atMillis - a.atMillis)
    .slice(0, Math.max(1, limit));
}

function topicNameFor(question: QuestionItem, book: Book | undefined): string {
  const chapter = book?.chapters.find((candidate) => candidate.chapterNumber === question.chapterNumber);
  return question.topic?.trim() || chapter?.title?.trim() || `Ch.${question.chapterNumber}`;
}

function buildTopic(
  questions: QuestionItem[],
  book: Book | undefined,
  flashcards: Flashcard[],
  nowMillis: number
): AdaptiveTopic | null {
  const first = questions[0];
  if (!first) return null;
  const topic = topicNameFor(first, book);
  const attempts = questions.reduce((sum, question) => sum + Math.max(0, question.attempts ?? 0), 0);
  const distinctQuestions = questions.length;
  const correctCount = questions.reduce(
    (sum, question) => sum + Math.min(question.attempts ?? 0, Math.max(0, question.correctCount ?? 0)),
    0
  );
  const incorrectCount = questions.reduce((sum, question) => sum + Math.max(0, question.incorrectCount ?? 0), 0);
  const unresolvedMistakes = questions.filter(
    (question) => (question.incorrectCount ?? 0) > 0 && question.mistakeResolved !== true
  ).length;
  const accuracyPercent = attempts > 0 ? Math.min(100, Math.round((correctCount / attempts) * 100)) : null;
  const recentHistory = recentAttemptsFor(questions, nowMillis);
  const recentAttempts = recentHistory.length;
  const recentAccuracyPercent = recentAttempts > 0
    ? Math.round((recentHistory.filter((entry) => entry.correct).length / recentAttempts) * 100)
    : null;
  const confidence = confidenceFor(distinctQuestions, attempts);

  let lastPracticedAtMillis: number | null = null;
  for (const question of questions) {
    const ts = safeTimestamp(question.lastAttemptAtMillis, nowMillis);
    if (ts !== null && (lastPracticedAtMillis === null || ts > lastPracticedAtMillis)) lastPracticedAtMillis = ts;
  }
  const daysSincePractice = lastPracticedAtMillis === null
    ? null
    : Math.max(0, Math.floor((nowMillis - lastPracticedAtMillis) / DAY_MS));
  const dueFlashcards = dueCardsFor(
    { bookId: first.bookId, chapterNumber: first.chapterNumber },
    flashcards,
    nowMillis
  );

  const reasons: AdaptiveReason[] = [];
  if (unresolvedMistakes > 0) reasons.push({ code: 'UNRESOLVED_MISTAKES', count: unresolvedMistakes });
  if (accuracyPercent !== null && accuracyPercent < 70) {
    reasons.push({ code: 'LOW_ACCURACY', count: Math.max(1, attempts) });
  }
  if (daysSincePractice !== null && daysSincePractice >= STALE_AFTER_DAYS) {
    reasons.push({ code: 'STALE_PRACTICE', count: daysSincePractice });
  }
  if (attempts === 0 && distinctQuestions > 0) {
    reasons.push({ code: 'UNSEEN_QUESTIONS', count: distinctQuestions });
  }
  if (dueFlashcards > 0) reasons.push({ code: 'DUE_FLASHCARDS', count: dueFlashcards });
  if (confidence === 'LOW') reasons.push({ code: 'LIMITED_EVIDENCE', count: distinctQuestions });
  if (confidence !== 'LOW' && confidence !== 'NONE' && accuracyPercent !== null
    && accuracyPercent >= 85 && unresolvedMistakes === 0
    && (recentAccuracyPercent === null || recentAccuracyPercent >= 50)) {
    reasons.push({ code: 'RECENT_STRENGTH', count: attempts });
  }
  if (recentAttempts >= 3 && recentAccuracyPercent !== null && recentAccuracyPercent < 50) {
    reasons.push({ code: 'RECENT_REGRESSION', count: recentAttempts });
  }

  // Transparent priority: errors first, then measured low accuracy, then
  // staleness and due reviews. Confidence discounts uncertain evidence instead
  // of pretending that one lucky answer proves mastery.
  let priorityScore = 0;
  if (unresolvedMistakes > 0) priorityScore += 40 + unresolvedMistakes * 8;
  if (accuracyPercent !== null && accuracyPercent < 70 && confidence !== 'NONE') {
    priorityScore += (70 - accuracyPercent) * 0.8;
  }
  if (daysSincePractice !== null && daysSincePractice >= STALE_AFTER_DAYS) {
    priorityScore += Math.min(20, daysSincePractice - STALE_AFTER_DAYS);
  }
  if (dueFlashcards > 0) priorityScore += Math.min(20, dueFlashcards * 2);
  if (recentAttempts >= 3 && recentAccuracyPercent !== null && recentAccuracyPercent < 50) priorityScore += 12;
  if (attempts === 0) priorityScore += 18;
  if (confidence === 'LOW') priorityScore -= 10;
  // Unseen questions are a genuine coverage gap, not uncertain masterylevels.
  if (confidence === 'NONE' && attempts > 0) priorityScore -= 20;

  const masteryEstimatePercent = confidence === 'MODERATE' || confidence === 'HIGH' ? accuracyPercent : null;

  return {
    key: `${first.bookId}::${first.chapterNumber}::${topic}`,
    topic,
    bookId: first.bookId,
    bookTitle: book?.title ?? first.bookId,
    subjectName: book?.subjectName ?? 'General',
    chapterNumber: first.chapterNumber,
    questionCount: distinctQuestions,
    evidence: {
      attempts,
      distinctQuestions,
      correctCount,
      incorrectCount,
      unresolvedMistakes,
      accuracyPercent,
      recentAttempts,
      recentAccuracyPercent,
      confidence,
      lastPracticedAtMillis,
      daysSincePractice,
      dueFlashcards,
      sourcePages: Array.from(new Set(questions.map((question) => question.sourcePage)))
        .filter((page) => Number.isInteger(page) && page > 0)
        .sort((a, b) => a - b)
        .slice(0, 8)
    },
    masteryEstimatePercent,
    recommendedDifficulty: recommendedDifficulty(accuracyPercent, confidence),
    priorityScore: Math.round(priorityScore * 10) / 10,
    reasons
  };
}

function actionForTopic(topic: AdaptiveTopic): AdaptiveAction {
  const base = {
    id: `adaptive_${topic.key}`,
    topic: topic.topic,
    bookId: topic.bookId,
    bookTitle: topic.bookTitle,
    subjectName: topic.subjectName,
    chapterNumber: topic.chapterNumber,
    recommendedDifficulty: topic.recommendedDifficulty,
    priorityScore: topic.priorityScore,
    reasons: topic.reasons,
    evidence: topic.evidence
  };
  if (topic.evidence.unresolvedMistakes > 0 || (topic.evidence.accuracyPercent !== null && topic.evidence.accuracyPercent < 70)) {
    return { ...base, kind: 'PRACTICE_QUESTIONS', count: topic.evidence.unresolvedMistakes || topic.questionCount };
  }
  if (topic.evidence.attempts === 0) {
    return { ...base, kind: 'COLLECT_EVIDENCE', count: topic.questionCount };
  }
  if (topic.evidence.dueFlashcards > 0) {
    return { ...base, kind: 'REVIEW_FLASHCARDS', count: topic.evidence.dueFlashcards };
  }
  if (topic.evidence.accuracyPercent !== null && topic.evidence.accuracyPercent >= 85) {
    return { ...base, kind: 'ASK_TUTOR', count: topic.evidence.attempts };
  }
  return { ...base, kind: 'READ_SOURCE', sourcePage: topic.evidence.sourcePages[0] };
}

/** Build an explainable, account-scoped adaptive study plan from bounded evidence. */
export function buildAdaptiveLearningPlan(input: {
  books: Book[];
  questions: QuestionItem[];
  flashcards: Flashcard[];
  nowMillis?: number;
}): AdaptiveLearningPlan {
  const nowMillis = input.nowMillis ?? Date.now();
  const bookById = new Map(input.books.map((book) => [book.id, book]));
  const buckets = new Map<string, QuestionItem[]>();
  for (const question of input.questions) {
    const topic = topicNameFor(question, bookById.get(question.bookId));
    const key = `${question.bookId}::${question.chapterNumber}::${topic}`;
    const bucket = buckets.get(key) ?? [];
    bucket.push(question);
    buckets.set(key, bucket);
  }

  const topics = Array.from(buckets.values())
    .map((questions) => buildTopic(questions, bookById.get(questions[0].bookId), input.flashcards, nowMillis))
    .filter((topic): topic is AdaptiveTopic => topic !== null)
    .sort((a, b) => b.priorityScore - a.priorityScore
      || (a.evidence.accuracyPercent ?? 101) - (b.evidence.accuracyPercent ?? 101)
      || a.topic.localeCompare(b.topic));

  const reliableTopics = topics.filter((topic) => topic.evidence.confidence === 'MODERATE' || topic.evidence.confidence === 'HIGH');
  const limitedEvidenceTopics = topics.filter((topic) => topic.evidence.confidence === 'LOW');
  const weightedMastery = reliableTopics.reduce(
    (acc, topic) => {
      const weight = Math.max(1, topic.evidence.attempts);
      return { weighted: acc.weighted + (topic.masteryEstimatePercent ?? 0) * weight, weight: acc.weight + weight };
    },
    { weighted: 0, weight: 0 }
  );
  const overallMasteryPercent = weightedMastery.weight > 0
    ? Math.min(100, Math.round(weightedMastery.weighted / weightedMastery.weight))
    : null;
  const overallConfidence: EvidenceConfidence = reliableTopics.some((topic) => topic.evidence.confidence === 'HIGH')
    ? 'HIGH'
    : reliableTopics.length > 0
      ? 'MODERATE'
      : limitedEvidenceTopics.length > 0
        ? 'LOW'
        : 'NONE';

  const priorities = topics
    .filter((topic) => topic.priorityScore > 0)
    .slice(0, 6)
    .map(actionForTopic);

  const dueFlashcardsCount = input.flashcards.filter((card) => card.nextReviewAtMillis <= nowMillis).length;
  if (dueFlashcardsCount > 0 && !priorities.some((action) => action.kind === 'REVIEW_FLASHCARDS')) {
    const earliest = input.flashcards
      .filter((card) => card.nextReviewAtMillis <= nowMillis)
      .slice()
      .sort((a, b) => a.nextReviewAtMillis - b.nextReviewAtMillis)[0];
    const book = earliest ? bookById.get(earliest.bookId) : undefined;
    priorities.push({
      id: 'adaptive_due_flashcards',
      kind: 'REVIEW_FLASHCARDS',
      bookId: earliest?.bookId,
      bookTitle: book?.title,
      subjectName: book?.subjectName,
      chapterNumber: earliest?.chapterNumber,
      count: dueFlashcardsCount,
      recommendedDifficulty: 'MEDIUM',
      priorityScore: Math.min(35, dueFlashcardsCount * 3),
      reasons: [{ code: 'DUE_FLASHCARDS', count: dueFlashcardsCount }],
      evidence: {
        attempts: 0,
        distinctQuestions: 0,
        correctCount: 0,
        incorrectCount: 0,
        unresolvedMistakes: 0,
        accuracyPercent: null,
        recentAttempts: 0,
        recentAccuracyPercent: null,
        confidence: 'NONE',
        lastPracticedAtMillis: null,
        daysSincePractice: null,
        dueFlashcards: dueFlashcardsCount,
        sourcePages: []
      }
    });
  }

  const practicedQuestions = input.questions.filter((question) => (question.attempts ?? 0) > 0);
  const totalAttempts = input.questions.reduce((sum, question) => sum + Math.max(0, question.attempts ?? 0), 0);
  let lastEvidenceAtMillis: number | null = null;
  let missingTimestampCount = 0;
  for (const question of practicedQuestions) {
    const ts = safeTimestamp(question.lastAttemptAtMillis, nowMillis);
    if (ts === null) missingTimestampCount++;
    else if (lastEvidenceAtMillis === null || ts > lastEvidenceAtMillis) lastEvidenceAtMillis = ts;
  }

  const reliabilityWarnings: AdaptiveLearningPlan['reliabilityWarnings'] = [];
  if (practicedQuestions.length === 0) reliabilityWarnings.push({ code: 'NO_EVIDENCE' });
  else if (totalAttempts < 5 || reliableTopics.length === 0) reliabilityWarnings.push({ code: 'LIMITED_EVIDENCE' });
  if (missingTimestampCount > 0) reliabilityWarnings.push({ code: 'MISSING_TIMESTAMPS' });

  return {
    generatedAtMillis: nowMillis,
    evidence: {
      totalQuestions: input.questions.length,
      practicedQuestions: practicedQuestions.length,
      totalAttempts,
      distinctTopics: topics.length,
      reliableTopics: reliableTopics.length,
      limitedEvidenceTopics: limitedEvidenceTopics.length,
      lastEvidenceAtMillis
    },
    overallMasteryPercent,
    overallConfidence,
    topics,
    priorities: priorities.sort((a, b) => b.priorityScore - a.priorityScore).slice(0, 6),
    dueFlashcardsCount,
    reliabilityWarnings
  };
}
