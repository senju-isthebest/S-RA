import { describe, expect, it } from 'vitest';
import { createAiFindingNote, createFlashcardsFromQuestions } from '../src/engine/learningBridge';
import type { Flashcard, QuestionItem } from '../src/types/sora';
import type { ResearchEvidence } from '../src/engine/researchEngine';

const evidence: ResearchEvidence[] = [{
  id: 'S1',
  bookId: 'book-a',
  bookTitle: 'Cell Biology',
  subjectName: 'Biology',
  chapterNumber: 2,
  pageNumber: 7,
  excerpt: 'Mitochondria generate ATP through cellular respiration.',
  relevance: 0.9
}];

const question: QuestionItem = {
  id: 'q1',
  bookId: 'book-a',
  chapterNumber: 2,
  sourcePage: 7,
  questionType: 'MCQ',
  difficulty: 'EASY',
  marks: 1,
  questionText: 'What do mitochondria generate?',
  options: ['ATP', 'DNA'],
  correctAnswer: 'ATP',
  explanation: 'Cellular respiration produces ATP.',
  attempts: 0,
  correctCount: 0,
  incorrectCount: 0
};

const existingCard: Flashcard = {
  id: 'fc-existing',
  bookId: 'book-a',
  chapterNumber: 2,
  front: 'What do mitochondria generate?',
  back: 'ATP',
  easeFactor: 2.5,
  intervalDays: 1,
  repetitions: 0,
  nextReviewAtMillis: 1
};

describe('AI finding to durable study note bridge', () => {
  it('creates a bounded, source-linked note with evidence provenance', () => {
    const note = createAiFindingNote({
      bookId: 'book-a',
      bookTitle: 'Cell Biology',
      chapterNumber: 2,
      actionLabel: 'Evidence Research',
      question: 'How do mitochondria generate ATP?',
      answer: 'They use cellular respiration [S1].',
      provider: 'OLLAMA',
      model: 'local-test',
      evidence,
      language: 'en',
      nowMillis: 12345
    });

    expect(note).not.toBeNull();
    expect(note).toMatchObject({
      bookId: 'book-a',
      chapterNumber: 2,
      linkedPage: 7,
      updatedAtMillis: 12345
    });
    expect(note?.id).toMatch(/^note_ai_12345_/);
    expect(note?.title).toContain('Cell Biology');
    expect(note?.title).toContain('Evidence Research');
    expect(note?.contentMarkdown).toContain('## Question');
    expect(note?.contentMarkdown).toContain('How do mitochondria generate ATP?');
    expect(note?.contentMarkdown).toContain('[S1] Cell Biology · Ch.2 · p.7');
    expect(note?.contentMarkdown).toContain('Mitochondria generate ATP');
    expect(note?.contentMarkdown).toContain('OLLAMA');
    expect(note?.contentMarkdown).toContain('do not prove entailment');
  });

  it('supports Arabic note structure and states when no evidence was retrieved', () => {
    const note = createAiFindingNote({
      actionLabel: 'بحث مدعوم بالمصادر',
      question: 'كيف تعمل المتقدرات؟',
      answer: 'تنتج ATP.',
      fallbackPage: 3,
      language: 'ar',
      nowMillis: 1
    });

    expect(note?.contentMarkdown).toContain('## السؤال');
    expect(note?.contentMarkdown).toContain('## مقاطع المصدر');
    expect(note?.contentMarkdown).toContain('لم تُسترجَع مقاطع مصدر');
    expect(note?.linkedPage).toBe(3);
  });

  it('returns null when there is nothing meaningful to save', () => {
    expect(createAiFindingNote({ actionLabel: 'QA', question: '   ', answer: '  ' })).toBeNull();
  });

  it('caps note content so it cannot bypass storage bounds', () => {
    const note = createAiFindingNote({
      actionLabel: 'QA',
      question: 'Q'.repeat(700),
      answer: 'A'.repeat(10_000),
      nowMillis: 1
    });

    expect(note).not.toBeNull();
    expect(note!.title.length).toBeLessThanOrEqual(140);
    expect(note!.contentMarkdown.length).toBeLessThanOrEqual(20_000);
  });
});

describe('generated questions to flashcards bridge', () => {
  it('creates source-linked cards with options included on the front', () => {
    const cards = createFlashcardsFromQuestions([question], [], 500);
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({
      bookId: 'book-a',
      chapterNumber: 2,
      nextReviewAtMillis: 500,
      easeFactor: 2.5,
      intervalDays: 1,
      repetitions: 0
    });
    expect(cards[0].front).toContain('What do mitochondria generate?');
    expect(cards[0].front).toContain('1. ATP');
    expect(cards[0].back).toContain('ATP');
    expect(cards[0].back).toContain('Cellular respiration');
    expect(cards[0].id).toMatch(/^fc_ai_/);
  });

  it('skips existing cards and duplicates within the same batch', () => {
    const cards = createFlashcardsFromQuestions(
      [question, { ...question, id: 'q2' }],
      [{ ...existingCard, front: question.questionText, back: `${question.correctAnswer}\n\n${question.explanation}` }]
    );
    expect(cards).toHaveLength(0);
  });

  it('drops questions without a usable answer', () => {
    expect(createFlashcardsFromQuestions([
      { ...question, id: 'empty', correctAnswer: '   ' },
      { ...question, id: 'blank-front', questionText: '' }
    ])).toEqual([]);
  });

  it('produces stable ids for identical questions', () => {
    const first = createFlashcardsFromQuestions([question], [], 1)[0];
    const second = createFlashcardsFromQuestions([question], [], 2)[0];
    expect(first.id).toBe(second.id);
  });
});
