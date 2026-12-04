import { describe, expect, it } from 'vitest';
import { buildAdaptiveLearningPlan } from '../src/engine/adaptiveLearning';
import { selectQuestionsForTopicPractice } from '../src/engine/analyticsEngine';
import { parseUploadedTextBook } from '../src/engine/textbookEngine';
import type { Flashcard, QuestionItem } from '../src/types/sora';

const now = new Date(2026, 10, 30, 12, 0, 0).getTime();
const day = 86_400_000;

function makeBook(id = 'book_a') {
  const book = parseUploadedTextBook('Cell Biology', 'Biology', 'Cells contain a membrane. Mitochondria produce ATP. The membrane controls transport.').book;
  return { ...book, id, chapters: [{ id: 'ch1', chapterNumber: 1, title: 'Cell structure', startPage: 1, endPage: 1, summary: 'Cell structure.' }] };
}

function question(overrides: Partial<QuestionItem> = {}): QuestionItem {
  return {
    id: 'q1', bookId: 'book_a', chapterNumber: 1, sourcePage: 1, questionType: 'MCQ', difficulty: 'MEDIUM',
    marks: 1, questionText: 'Question?', options: ['A', 'B'], correctAnswer: 'A', explanation: '',
    topic: 'Cell structure', attempts: 0, correctCount: 0, incorrectCount: 0,
    ...overrides
  };
}

describe('adaptive learning evidence model', () => {
  it('refuses to publish mastery from a single lucky answer', () => {
    const plan = buildAdaptiveLearningPlan({
      books: [makeBook()],
      questions: [question({ attempts: 1, correctCount: 1, lastAttemptAtMillis: now })],
      flashcards: [],
      nowMillis: now
    });

    expect(plan.overallMasteryPercent).toBeNull();
    expect(plan.overallConfidence).toBe('LOW');
    expect(plan.topics[0].masteryEstimatePercent).toBeNull();
    expect(plan.reliabilityWarnings).toContainEqual({ code: 'LIMITED_EVIDENCE' });
  });

  it('publishes weighted mastery only for topics with enough independent evidence', () => {
    const questions = [1, 2, 3, 4].map((index) => question({
      id: `q${index}`,
      attempts: 2,
      correctCount: index <= 2 ? 1 : 0,
      incorrectCount: index <= 2 ? 1 : 2,
      mistakeResolved: false,
      lastAttemptAtMillis: now - day
    }));
    const plan = buildAdaptiveLearningPlan({ books: [makeBook()], questions, flashcards: [], nowMillis: now });

    expect(plan.topics[0].evidence.confidence).toBe('HIGH');
    expect(plan.overallConfidence).toBe('HIGH');
    expect(plan.overallMasteryPercent).toBe(25);
    expect(plan.topics[0].recommendedDifficulty).toBe('EASY');
    expect(plan.priorities[0]).toMatchObject({ kind: 'PRACTICE_QUESTIONS', recommendedDifficulty: 'EASY' });
    expect(plan.priorities[0].reasons.map((reason) => reason.code)).toEqual(expect.arrayContaining(['UNRESOLVED_MISTAKES', 'LOW_ACCURACY']));
  });

  it('uses recent strength to increase difficulty and identifies stale practice', () => {
    const strong = [1, 2, 3, 4].map((index) => question({
      id: `strong_${index}`, attempts: 3, correctCount: 3, incorrectCount: 0, mistakeResolved: true, lastAttemptAtMillis: now - 30 * day
    }));
    const plan = buildAdaptiveLearningPlan({ books: [makeBook()], questions: strong, flashcards: [], nowMillis: now });
    const topic = plan.topics[0];

    expect(topic.evidence.confidence).toBe('HIGH');
    expect(topic.recommendedDifficulty).toBe('HARD');
    expect(topic.reasons.map((reason) => reason.code)).toEqual(expect.arrayContaining(['RECENT_STRENGTH', 'STALE_PRACTICE']));
    expect(plan.overallMasteryPercent).toBe(100);
  });

  it('adds due flashcard work and unseen questions without inventing history', () => {
    const unseen = question({ id: 'unseen', attempts: 0, correctCount: 0, incorrectCount: 0 });
    const card: Flashcard = {
      id: 'fc1', bookId: 'book_a', chapterNumber: 1, front: 'ATP?', back: 'Energy',
      easeFactor: 2.5, intervalDays: 1, repetitions: 1, nextReviewAtMillis: now - day, lastRating: 'MEDIUM'
    };
    const plan = buildAdaptiveLearningPlan({ books: [makeBook()], questions: [unseen], flashcards: [card], nowMillis: now });

    expect(plan.dueFlashcardsCount).toBe(1);
    expect(plan.priorities.map((action) => action.kind)).toEqual(expect.arrayContaining(['COLLECT_EVIDENCE', 'REVIEW_FLASHCARDS']));
    expect(plan.evidence.practicedQuestions).toBe(0);
    expect(plan.reliabilityWarnings).toContainEqual({ code: 'NO_EVIDENCE' });
  });

  it('reports missing timestamps instead of assigning undated practice to today', () => {
    const plan = buildAdaptiveLearningPlan({
      books: [makeBook()],
      questions: [question({ attempts: 4, correctCount: 2, incorrectCount: 2 })],
      flashcards: [],
      nowMillis: now
    });

    expect(plan.reliabilityWarnings).toContainEqual({ code: 'MISSING_TIMESTAMPS' });
    expect(plan.evidence.lastEvidenceAtMillis).toBeNull();
    expect(plan.topics[0].evidence.daysSincePractice).toBeNull();
  });

  it('surfaces a recent decline from bounded attempt history without rewriting overall accuracy', () => {
    const plan = buildAdaptiveLearningPlan({
      books: [makeBook()],
      questions: [question({
        attempts: 4,
        correctCount: 3,
        incorrectCount: 1,
        mistakeResolved: true,
        lastAttemptAtMillis: now - day,
        attemptHistory: [
          { atMillis: now - day, correct: false },
          { atMillis: now - 2 * day, correct: false },
          { atMillis: now - 3 * day, correct: false },
          { atMillis: now - 4 * day, correct: true }
        ]
      })],
      flashcards: [],
      nowMillis: now
    });
    const topic = plan.topics[0];

    expect(topic.evidence.accuracyPercent).toBe(75);
    expect(topic.evidence.recentAttempts).toBe(4);
    expect(topic.evidence.recentAccuracyPercent).toBe(25);
    expect(topic.reasons).toContainEqual({ code: 'RECENT_REGRESSION', count: 4 });
    expect(topic.reasons.map((reason) => reason.code)).not.toContain('RECENT_STRENGTH');
  });

  it('ignores malformed or future attempt-history entries', () => {
    const plan = buildAdaptiveLearningPlan({
      books: [makeBook()],
      questions: [question({
        attempts: 3,
        correctCount: 3,
        incorrectCount: 0,
        mistakeResolved: true,
        lastAttemptAtMillis: now - day,
        attemptHistory: [
          { atMillis: now + day, correct: false },
          { atMillis: Number.NaN, correct: false },
          { atMillis: now - day, correct: true }
        ]
      })],
      flashcards: [],
      nowMillis: now
    });

    expect(plan.topics[0].evidence.recentAttempts).toBe(1);
    expect(plan.topics[0].evidence.recentAccuracyPercent).toBe(100);
    expect(plan.topics[0].reasons.map((reason) => reason.code)).not.toContain('RECENT_REGRESSION');
  });
});

describe('adaptive practice selection', () => {
  it('keeps urgency first but prefers the recommended difficulty as a tie-breaker', () => {
    const book = makeBook();
    const questions = [
      question({ id: 'easy', difficulty: 'EASY', attempts: 0 }),
      question({ id: 'hard', difficulty: 'HARD', attempts: 0 })
    ];
    const selected = selectQuestionsForTopicPractice(questions, [book], { bookId: book.id, chapterNumber: 1, topic: 'Cell structure' }, 12, 'HARD');
    expect(selected.map((item) => item.id)).toEqual(['hard', 'easy']);
  });
});
