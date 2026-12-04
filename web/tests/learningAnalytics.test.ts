import { describe, expect, it } from 'vitest';
import { computeStudyAnalytics, selectQuestionsForTopicPractice } from '../src/engine/analyticsEngine';
import { parseUploadedTextBook } from '../src/engine/textbookEngine';

describe('learning analytics data boundaries', () => {
  it('does not count a default page position as completed learning progress', () => {
    const book = parseUploadedTextBook('Single page', 'Science', 'A short lesson about motion.').book;
    const report = computeStudyAnalytics({
      books: [book],
      questions: [],
      flashcards: [],
      exams: [],
      notes: [],
      nowMillis: 1_800_000_000_000
    });

    expect(report.readerPositionPageSum).toBe(1);
    expect(report.totalPagesCount).toBe(1);
    expect(report.overallProgressPercent).toBe(0);
    expect(report.hasReliableTimelineData).toBe(false);
    expect(report.recommendations).toContainEqual({ code: 'LOG_TIMED_STUDY' });
  });

  it('tracks dated question practice from real attempt timestamps and ignores undated or future-only counts', () => {
    const book = parseUploadedTextBook('Motion', 'Science', 'Motion describes changes in position.').book;
    const now = new Date(2026, 0, 15, 12, 0, 0).getTime();
    const report = computeStudyAnalytics({
      books: [book],
      questions: [
        { id: 'q_today', bookId: book.id, chapterNumber: 1, sourcePage: 1, questionType: 'MCQ', difficulty: 'EASY', marks: 1, questionText: 'Q?', options: ['A'], correctAnswer: 'A', explanation: '', attempts: 3, lastAttemptAtMillis: now },
        { id: 'q_legacy', bookId: book.id, chapterNumber: 1, sourcePage: 1, questionType: 'MCQ', difficulty: 'EASY', marks: 1, questionText: 'Q?', options: ['A'], correctAnswer: 'A', explanation: '', attempts: 5 },
        { id: 'q_future', bookId: book.id, chapterNumber: 1, sourcePage: 1, questionType: 'MCQ', difficulty: 'EASY', marks: 1, questionText: 'Q?', options: ['A'], correctAnswer: 'A', explanation: '', attempts: 2, lastAttemptAtMillis: now + 86_400_000 }
      ],
      flashcards: [], exams: [], notes: [], nowMillis: now
    });

    const today = report.dailyActivity[report.dailyActivity.length - 1];
    expect(today.questionsPracticed).toBe(1);
    expect(today.totalEvents).toBe(1);
  });

  it('builds weak-topic practice from matching saved questions and prioritizes unresolved mistakes', () => {
    const book = parseUploadedTextBook('Motion', 'Science', 'Motion describes changes in position.').book;
    const base = { bookId: book.id, chapterNumber: 1, sourcePage: 1, questionType: 'MCQ' as const, difficulty: 'EASY' as const, marks: 1, questionText: 'Q?', options: ['A', 'B'], correctAnswer: 'A', explanation: '', topic: 'Transport' };
    const questions = [
      { ...base, id: 'unseen', attempts: 0 },
      { ...base, id: 'mistake', attempts: 2, incorrectCount: 2, correctCount: 0, mistakeResolved: false },
      { ...base, id: 'resolved', attempts: 3, incorrectCount: 1, correctCount: 2, mistakeResolved: true },
      { ...base, id: 'other-topic', topic: 'Energy' },
      { ...base, id: 'other-book', bookId: 'another-book' }
    ];
    const selected = selectQuestionsForTopicPractice(questions, [book], { bookId: book.id, chapterNumber: 1, topic: 'Transport' });
    expect(selected.map((question) => question.id)).toEqual(['mistake', 'unseen', 'resolved']);
  });
});
