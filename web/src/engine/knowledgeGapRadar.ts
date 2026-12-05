import type {
  AdaptiveAction,
  AdaptiveLearningPlan,
  AdaptiveTopic,
  EvidenceConfidence,
  TopicEvidence
} from './adaptiveLearning';
import type { Book } from '../types/sora';
import { retrievePassagesHybrid, tokenizeSemantic } from './semanticRetrieval';

/**
 * Knowledge Gap Radar combines two different kinds of evidence:
 *  - learning evidence already computed by the adaptive plan (mistakes,
 *    measured accuracy, unattempted questions, stale practice)
 *  - local source coverage from offline retrieval for the same topic wording.
 *
 * Weak retrieval is reported as "source coverage needs review", never as proof
 * that the learner is wrong or that the library lacks the concept.
 */

export type KnowledgeGapKind =
  | 'REPEATED_MISTAKES'
  | 'LOW_ACCURACY'
  | 'UNATTEMPTED_CONCEPT'
  | 'STALE_REVIEW'
  | 'WEAK_SOURCE_COVERAGE';

export type KnowledgeGapAction = 'PRACTICE' | 'READ_SOURCE' | 'ASK_TUTOR' | 'REVIEW_FLASHCARDS';

export interface KnowledgeGap {
  id: string;
  kind: KnowledgeGapKind;
  topic: string;
  bookId: string;
  bookTitle: string;
  subjectName: string;
  chapterNumber: number;
  sourcePage?: number;
  priorityScore: number;
  confidence: EvidenceConfidence;
  recommendedAction: KnowledgeGapAction;
  evidence: {
    attempts: number;
    accuracyPercent: number | null;
    unresolvedMistakes: number;
    lastPracticedDaysAgo: number | null;
    passageCount: number;
    bestPassageScore: number;
    queryCoveragePercent: number;
  };
}

export interface KnowledgeGapRadar {
  generatedAtMillis: number;
  gaps: KnowledgeGap[];
  summary: {
    repeatedMistakes: number;
    lowAccuracy: number;
    unattemptedConcepts: number;
    staleReviews: number;
    weakSourceCoverage: number;
  };
}

function actionForKind(kind: KnowledgeGapKind, topic: AdaptiveTopic): KnowledgeGapAction {
  if (kind === 'REPEATED_MISTAKES' || kind === 'LOW_ACCURACY' || kind === 'UNATTEMPTED_CONCEPT') return 'PRACTICE';
  if (kind === 'STALE_REVIEW') return 'REVIEW_FLASHCARDS';
  return topic.evidence.sourcePages.length > 0 ? 'READ_SOURCE' : 'ASK_TUTOR';
}

function gapFromTopic(topic: AdaptiveTopic, kind: KnowledgeGapKind, priorityBonus: number): KnowledgeGap {
  return {
    id: `${kind}_${topic.key}`,
    kind,
    topic: topic.topic,
    bookId: topic.bookId,
    bookTitle: topic.bookTitle,
    subjectName: topic.subjectName,
    chapterNumber: topic.chapterNumber,
    sourcePage: topic.evidence.sourcePages[0],
    priorityScore: Math.round((topic.priorityScore + priorityBonus) * 10) / 10,
    confidence: topic.evidence.confidence,
    recommendedAction: actionForKind(kind, topic),
    evidence: {
      attempts: topic.evidence.attempts,
      accuracyPercent: topic.evidence.accuracyPercent,
      unresolvedMistakes: topic.evidence.unresolvedMistakes,
      lastPracticedDaysAgo: topic.evidence.daysSincePractice,
      passageCount: 0,
      bestPassageScore: 0,
      queryCoveragePercent: 0
    }
  };
}

/** Convert a radar gap into the existing adaptive action shape so practice flows stay shared. */
export function adaptiveActionForGap(gap: KnowledgeGap): AdaptiveAction {
  const evidence: TopicEvidence = {
    attempts: gap.evidence.attempts,
    distinctQuestions: 0,
    correctCount: 0,
    incorrectCount: gap.evidence.unresolvedMistakes,
    unresolvedMistakes: gap.evidence.unresolvedMistakes,
    accuracyPercent: gap.evidence.accuracyPercent,
    recentAttempts: 0,
    recentAccuracyPercent: null,
    confidence: gap.confidence,
    lastPracticedAtMillis: null,
    daysSincePractice: gap.evidence.lastPracticedDaysAgo,
    dueFlashcards: 0,
    sourcePages: gap.sourcePage ? [gap.sourcePage] : []
  };
  const kind: AdaptiveAction['kind'] = gap.recommendedAction === 'PRACTICE'
    ? (gap.evidence.attempts === 0 ? 'COLLECT_EVIDENCE' : 'PRACTICE_QUESTIONS')
    : gap.recommendedAction === 'REVIEW_FLASHCARDS'
      ? 'REVIEW_FLASHCARDS'
      : gap.recommendedAction === 'READ_SOURCE'
        ? 'READ_SOURCE'
        : 'ASK_TUTOR';
  return {
    id: `gap_${gap.id}`,
    kind,
    topic: gap.topic,
    bookId: gap.bookId,
    bookTitle: gap.bookTitle,
    subjectName: gap.subjectName,
    chapterNumber: gap.chapterNumber,
    sourcePage: gap.sourcePage,
    count: gap.evidence.unresolvedMistakes || undefined,
    recommendedDifficulty: gap.evidence.accuracyPercent !== null && gap.evidence.accuracyPercent < 50 ? 'EASY' : 'MEDIUM',
    priorityScore: gap.priorityScore,
    reasons: [{ code: 'LIMITED_EVIDENCE', count: gap.evidence.attempts }],
    evidence
  };
}

/** Build a bounded radar from an existing adaptive plan and the current library. */
export function buildKnowledgeGapRadar(input: {
  plan: AdaptiveLearningPlan;
  books: Book[];
  maxGaps?: number;
}): KnowledgeGapRadar {
  const maxGaps = Math.max(1, Math.min(12, input.maxGaps ?? 8));
  const bookById = new Map(input.books.map((book) => [book.id, book]));
  const gaps: KnowledgeGap[] = [];

  // Learning-evidence gaps first; source checks below are bounded to this same set.
  const candidates = input.plan.topics.slice(0, 16);
  for (const topic of candidates) {
    if (topic.evidence.unresolvedMistakes > 0 && topic.evidence.confidence !== 'NONE') {
      gaps.push(gapFromTopic(topic, 'REPEATED_MISTAKES', 20));
    } else if (topic.evidence.accuracyPercent !== null
      && topic.evidence.accuracyPercent < 70
      && topic.evidence.confidence !== 'NONE'
      && topic.evidence.confidence !== 'LOW') {
      gaps.push(gapFromTopic(topic, 'LOW_ACCURACY', 10));
    }
    if (topic.evidence.attempts === 0) {
      gaps.push(gapFromTopic(topic, 'UNATTEMPTED_CONCEPT', 4));
    } else if (topic.evidence.daysSincePractice !== null && topic.evidence.daysSincePractice >= 14) {
      gaps.push(gapFromTopic(topic, 'STALE_REVIEW', 6));
    }
  }

  for (const topic of candidates) {
    const book = bookById.get(topic.bookId);
    if (!book || book.pages.length === 0) continue;
    if (tokenizeSemantic(topic.topic).length < 2) continue;
    const hits = retrievePassagesHybrid(topic.topic, book.pages, book.chapters, 3, 3_000);
    const best = hits[0];
    if (!best) {
      gaps.push(gapFromTopic(topic, 'WEAK_SOURCE_COVERAGE', 8));
      continue;
    }
    const coverage = best.queryCoveragePercent ?? 0;
    if (coverage < 50 || best.score < 1) {
      const gap = gapFromTopic(topic, 'WEAK_SOURCE_COVERAGE', 8);
      gap.evidence.passageCount = hits.length;
      gap.evidence.bestPassageScore = Math.round(best.score * 100) / 100;
      gap.evidence.queryCoveragePercent = coverage;
      gap.recommendedAction = 'READ_SOURCE';
      gaps.push(gap);
    }
  }

  const sorted = gaps
    .sort((a, b) => b.priorityScore - a.priorityScore
      || a.topic.localeCompare(b.topic)
      || a.kind.localeCompare(b.kind))
    .slice(0, maxGaps);

  return {
    generatedAtMillis: input.plan.generatedAtMillis,
    gaps: sorted,
    summary: {
      repeatedMistakes: sorted.filter((gap) => gap.kind === 'REPEATED_MISTAKES').length,
      lowAccuracy: sorted.filter((gap) => gap.kind === 'LOW_ACCURACY').length,
      unattemptedConcepts: sorted.filter((gap) => gap.kind === 'UNATTEMPTED_CONCEPT').length,
      staleReviews: sorted.filter((gap) => gap.kind === 'STALE_REVIEW').length,
      weakSourceCoverage: sorted.filter((gap) => gap.kind === 'WEAK_SOURCE_COVERAGE').length
    }
  };
}
