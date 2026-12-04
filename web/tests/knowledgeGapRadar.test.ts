import { describe, expect, it } from 'vitest';
import { buildAdaptiveLearningPlan } from '../src/engine/adaptiveLearning';
import { buildKnowledgeGapRadar } from '../src/engine/knowledgeGapRadar';
import { parseUploadedTextBook } from '../src/engine/textbookEngine';
import type { Book, QuestionItem } from '../src/types/sora';

const now = new Date(2026, 11, 3, 12, 0, 0).getTime();
const day = 86_400_000;

function makeBook(id: string, text: string): Book {
  return {
    ...parseUploadedTextBook('Cell Biology', 'Biology', text).book,
    id,
    chapters: [{ id: 'ch1', chapterNumber: 1, title: 'Cell structure', startPage: 1, endPage: 1, summary: '' }]
  };
}

function question(overrides: Partial<QuestionItem>): QuestionItem {
  return {
    id: 'q1', bookId: 'book_a', chapterNumber: 1, sourcePage: 1, questionType: 'MCQ', difficulty: 'MEDIUM',
    marks: 1, questionText: 'Question?', options: ['A', 'B'], correctAnswer: 'A', explanation: '',
    topic: 'Cell structure', attempts: 0, correctCount: 0, incorrectCount: 0,
    ...overrides
  };
}

function radarFor(book: Book, questions: QuestionItem[], maxGaps = 8) {
  const plan = buildAdaptiveLearningPlan({ books: [book], questions, flashcards: [], nowMillis: now });
  return buildKnowledgeGapRadar({ plan, books: [book], maxGaps });
}

describe('Knowledge Gap Radar', () => {
  it('reports repeated mistakes from recorded outcomes instead of reading progress', () => {
    const book = makeBook('book_a', 'Cell structure controls transport across the membrane.');
    const questions = [1, 2, 3, 4].map((index) => question({
      id: `q${index}`, attempts: 2, correctCount: 0, incorrectCount: 2,
      lastAttemptAtMillis: now - day
    }));
    const radar = radarFor(book, questions);

    expect(radar.gaps.some((gap) => gap.kind === 'REPEATED_MISTAKES')).toBe(true);
    expect(radar.summary.repeatedMistakes).toBeGreaterThan(0);
  });

  it('separates weak local source coverage from learner weakness', () => {
    const book = makeBook('book_b', 'Cell structure controls transport across the membrane.');
    const questions = [question({
      id: 'unseen', bookId: 'book_b', topic: 'Quantum chromodynamics', attempts: 0
    })];
    const radar = radarFor(book, questions);
    const coverageGap = radar.gaps.find((gap) => gap.kind === 'WEAK_SOURCE_COVERAGE');

    expect(coverageGap).toBeDefined();
    expect(coverageGap?.topic).toBe('Quantum chromodynamics');
    expect(coverageGap?.recommendedAction).toBe('READ_SOURCE');
    expect(radar.gaps.some((gap) => gap.kind === 'UNATTEMPTED_CONCEPT')).toBe(true);
  });

  it('does not label a well-covered, well-answered topic as a gap', () => {
    const book = makeBook('book_c', 'Cell structure controls transport across the membrane.');
    const questions = [1, 2, 3, 4].map((index) => question({
      id: `strong${index}`, attempts: 2, correctCount: 2, incorrectCount: 0,
      mistakeResolved: true, lastAttemptAtMillis: now
    }));
    const radar = radarFor(book, questions);

    expect(radar.gaps).toEqual([]);
    expect(radar.summary.weakSourceCoverage).toBe(0);
  });

  it('keeps the radar bounded with many topics', () => {
    const book = makeBook('book_d', 'Cell structure controls transport across the membrane.');
    const questions = Array.from({ length: 20 }, (_, index) => question({
      id: `q${index}`, topic: `Unseen concept ${index}`
    }));
    const radar = radarFor(book, questions, 5);

    expect(radar.gaps.length).toBeLessThanOrEqual(5);
    expect(radar.gaps.every((gap) => typeof gap.priorityScore === 'number')).toBe(true);
  });
});
