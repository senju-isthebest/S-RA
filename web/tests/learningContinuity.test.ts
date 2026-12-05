import { describe, expect, it } from 'vitest';
import { computeStudyAnalytics, selectQuestionsForTopicPractice } from '../src/engine/analyticsEngine';
import {
  MAX_QUESTION_ATTEMPT_HISTORY,
  getFlashcardsForReview,
  parseUploadedTextBook,
  recordQuestionOutcome,
  recordQuestionResponse,
  retrievePassages
} from '../src/engine/textbookEngine';
import type { Flashcard, QuestionItem } from '../src/types/sora';

const DAY = 86_400_000;

function question(overrides: Partial<QuestionItem> = {}): QuestionItem {
  return {
    id: 'q1', bookId: 'b1', chapterNumber: 1, sourcePage: 1, questionType: 'MCQ', difficulty: 'MEDIUM',
    marks: 1, questionText: 'Q?', options: ['A', 'B'], correctAnswer: 'A', explanation: '', topic: 'Motion',
    ...overrides
  };
}

function card(overrides: Partial<Flashcard> = {}): Flashcard {
  return {
    id: 'c1', bookId: 'b1', chapterNumber: 1, front: 'F', back: 'B',
    easeFactor: 2.5, intervalDays: 1, repetitions: 0, nextReviewAtMillis: 0,
    ...overrides
  };
}

describe('recording question outcomes', () => {
  it('updates counters, writes newest-first dated history and resolves a mistake on a later correct answer', () => {
    const original = question();
    const wrong = recordQuestionOutcome(original, false, 1_000);
    expect(wrong).toMatchObject({ attempts: 1, correctCount: 0, incorrectCount: 1, mistakeResolved: false, lastAttemptAtMillis: 1_000 });

    const fixed = recordQuestionOutcome(wrong, true, 2_000);
    expect(fixed).toMatchObject({ attempts: 2, correctCount: 1, incorrectCount: 1, mistakeResolved: true, lastAttemptAtMillis: 2_000 });
    expect(fixed.attemptHistory).toEqual([{ atMillis: 2_000, correct: true }, { atMillis: 1_000, correct: false }]);

    // The input is never mutated.
    expect(original.attempts).toBeUndefined();
    expect(original.attemptHistory).toBeUndefined();
  });

  it('reopens a resolved mistake after a new wrong answer and leaves a clean question without a mistake flag', () => {
    const resolved = question({ attempts: 3, correctCount: 2, incorrectCount: 1, mistakeResolved: true });
    expect(recordQuestionOutcome(resolved, false, 5_000).mistakeResolved).toBe(false);
    expect(recordQuestionOutcome(question(), true, 5_000).mistakeResolved).toBeUndefined();
  });

  it('bounds the attempt history and ignores malformed stored entries', () => {
    let current = question({ attemptHistory: [{ atMillis: Number.NaN, correct: true }] });
    for (let index = 1; index <= MAX_QUESTION_ATTEMPT_HISTORY + 5; index++) {
      current = recordQuestionOutcome(current, index % 2 === 0, index * 1_000);
    }
    expect(current.attemptHistory).toHaveLength(MAX_QUESTION_ATTEMPT_HISTORY);
    expect(current.attemptHistory?.[0].atMillis).toBe((MAX_QUESTION_ATTEMPT_HISTORY + 5) * 1_000);
    expect(current.attemptHistory?.every((entry) => Number.isFinite(entry.atMillis))).toBe(true);
    expect(current.attempts).toBe(MAX_QUESTION_ATTEMPT_HISTORY + 5);
  });

  it('does not log a blank exam answer as a failed attempt', () => {
    const base = question();
    expect(recordQuestionResponse(base, '   ', false, 1_000)).toBe(base);
    expect(recordQuestionResponse(base, 'B', false, 1_000).incorrectCount).toBe(1);
  });

  it('feeds analytics: recorded practice is dated and a corrected mistake leaves the weak topics', () => {
    const book = parseUploadedTextBook('Motion', 'Science', 'Motion describes changes in position.').book;
    const now = new Date(2026, 0, 15, 12, 0, 0).getTime();
    let q = question({ bookId: book.id });
    q = recordQuestionOutcome(q, false, now - DAY);
    const withMistake = computeStudyAnalytics({ books: [book], questions: [q], flashcards: [], exams: [], notes: [], nowMillis: now });
    expect(withMistake.weakTopics.map((topic) => topic.topic)).toContain('Motion');

    q = recordQuestionOutcome(q, true, now - 3_600_000);
    const afterFix = computeStudyAnalytics({ books: [book], questions: [q], flashcards: [], exams: [], notes: [], nowMillis: now });
    expect(afterFix.weakTopics.find((topic) => topic.unresolvedMistakes > 0)).toBeUndefined();
    expect(afterFix.dailyActivity[6].questionsPracticed).toBe(1);
    expect(afterFix.dailyActivity[5].questionsPracticed).toBe(1);
  });
});

describe('flashcard review queue', () => {
  const now = 1_800_000_000_000;

  it('keeps a stable stored order for the full list and scopes by book', () => {
    const cards = [card({ id: 'a', nextReviewAtMillis: now + DAY }), card({ id: 'b', bookId: 'b2' }), card({ id: 'c', nextReviewAtMillis: now - DAY })];
    expect(getFlashcardsForReview(cards, { bookId: 'b1', nowMillis: now }).map((c) => c.id)).toEqual(['a', 'c']);
    expect(getFlashcardsForReview(cards, { nowMillis: now }).map((c) => c.id)).toEqual(['a', 'b', 'c']);
    expect(getFlashcardsForReview(cards, { bookId: '', nowMillis: now })).toHaveLength(3);
  });

  it('returns only due cards, most overdue first, with deterministic ties', () => {
    const cards = [
      card({ id: 'future', nextReviewAtMillis: now + 1 }),
      card({ id: 'recent', nextReviewAtMillis: now - 1_000 }),
      card({ id: 'zz-old', nextReviewAtMillis: now - 5 * DAY }),
      card({ id: 'aa-old', nextReviewAtMillis: now - 5 * DAY })
    ];
    expect(getFlashcardsForReview(cards, { dueOnly: true, nowMillis: now }).map((c) => c.id)).toEqual(['aa-old', 'zz-old', 'recent']);
  });

  it('does not reorder or mutate the caller\'s array', () => {
    const cards = [card({ id: 'b', nextReviewAtMillis: 2 }), card({ id: 'a', nextReviewAtMillis: 1 })];
    getFlashcardsForReview(cards, { dueOnly: true, nowMillis: 10 });
    expect(cards.map((c) => c.id)).toEqual(['b', 'a']);
  });
});

describe('lexical retrieval metadata', () => {
  const pages = [{ pageNumber: 1, text: 'Mitochondria produce ATP. The membrane controls transport of ions.' }];

  it('reports real query-term coverage and no expansion terms for plain BM25', () => {
    const full = retrievePassages('mitochondria membrane', pages, [], 3);
    expect(full[0].queryCoveragePercent).toBe(100);
    expect(full[0].expandedTerms).toEqual([]);

    const partial = retrievePassages('mitochondria membrane quantum', pages, [], 3);
    expect(partial[0].queryCoveragePercent).toBe(67);
  });
});

describe('analytics reader-position semantics and topic practice', () => {
  const now = new Date(2026, 0, 15, 12, 0, 0).getTime();

  it('reports reader position per subject without treating it as completion', () => {
    const book = parseUploadedTextBook('Motion', 'Science', 'Motion describes changes in position.').book;
    const report = computeStudyAnalytics({ books: [book], questions: [], flashcards: [], exams: [], notes: [], nowMillis: now });
    expect(report.subjectProgress[0]).toMatchObject({ readerPositionPageSum: 1, totalPagesCount: 1 });
    expect(report.totalPagesRead).toBe(report.readerPositionPageSum);
    expect(report.overallProgressPercent).toBe(0);
  });

  it('bases overall progress only on evidence (answers, exams, reviews)', () => {
    const book = parseUploadedTextBook('Motion', 'Science', 'Motion describes changes in position.').book;
    const q = question({ bookId: book.id, attempts: 2, correctCount: 1, incorrectCount: 1 });
    const report = computeStudyAnalytics({ books: [book], questions: [q], flashcards: [], exams: [], notes: [], nowMillis: now });
    expect(report.overallProgressPercent).toBe(50);
  });

  it('counts each real attempt timestamp once and rolls them into the weekly summary', () => {
    const book = parseUploadedTextBook('Motion', 'Science', 'Motion describes changes in position.').book;
    const q = question({
      bookId: book.id,
      lastAttemptAtMillis: now - 1_000,
      attemptHistory: [{ atMillis: now - 1_000, correct: true }, { atMillis: now - 2_000, correct: false }, { atMillis: now + DAY, correct: true }]
    });
    const report = computeStudyAnalytics({ books: [book], questions: [q], flashcards: [], exams: [], notes: [], nowMillis: now });
    expect(report.dailyActivity[6].questionsPracticed).toBe(2);
    expect(report.weeklyActivity[3].questionsPracticed).toBe(2);
    expect(report.hasReliableTimelineData).toBe(true);
    expect(report.recommendations.map((r) => r.code)).not.toContain('LOG_TIMED_STUDY');
  });

  it('selects practice by chapter title when a question has no topic, case-insensitively, and honours the limit', () => {
    const book = { ...parseUploadedTextBook('Cells', 'Biology', 'Cells have membranes.').book, id: 'b1' };
    const books = [{ ...book, chapters: [{ id: 'c1', chapterNumber: 1, title: 'Cell Structure', startPage: 1, endPage: 1, summary: '' }] }];
    const pool = [
      question({ id: 'a', topic: undefined }),
      question({ id: 'b', topic: 'cell structure' }),
      question({ id: 'c', topic: 'Other' })
    ];
    const target = { bookId: 'b1', chapterNumber: 1, topic: 'CELL STRUCTURE' };
    expect(selectQuestionsForTopicPractice(pool, books, target).map((x) => x.id)).toEqual(['a', 'b']);
    expect(selectQuestionsForTopicPractice(pool, books, target, 1)).toHaveLength(1);
    expect(selectQuestionsForTopicPractice(pool, books, { ...target, topic: '' }).map((x) => x.id)).toEqual(['a', 'b', 'c']);
  });

  it('prefers the recommended difficulty only inside a priority tier', () => {
    const pool = [
      question({ id: 'mistake-easy', difficulty: 'EASY', attempts: 1, incorrectCount: 1, mistakeResolved: false }),
      question({ id: 'unseen-hard', difficulty: 'HARD', attempts: 0 }),
      question({ id: 'unseen-easy', difficulty: 'EASY', attempts: 0, sourcePage: 1 })
    ];
    const target = { bookId: 'b1', chapterNumber: 1, topic: 'Motion' };
    expect(selectQuestionsForTopicPractice(pool, [], target, 12, 'HARD').map((x) => x.id))
      .toEqual(['mistake-easy', 'unseen-hard', 'unseen-easy']);
  });
});
