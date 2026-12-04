import { describe, expect, it } from 'vitest';
import { createStudyArtifact, generateAiStudyArtifact, validateAiStudyArtifact } from '../src/engine/studyStudio';
import type { Book, Flashcard, QuestionItem } from '../src/types/sora';

const book: Book = {
  id: 'book-a', title: 'Cell Biology', subjectName: 'Biology', totalPages: 2, currentPage: 1,
  lastUpdatedMillis: 1, bookmarkedPages: [], highlightsByPage: {}, overview: '', formulaSheet: '',
  chapters: [{ id: 'c1', chapterNumber: 1, title: 'Cells', startPage: 1, endPage: 2, summary: 'Cells contain genetic material.' }],
  pages: [{ pageNumber: 1, text: 'Cells contain genetic material.' }, { pageNumber: 2, text: 'The membrane controls transport.' }]
};
const question: QuestionItem = {
  id: 'q1', bookId: 'book-a', chapterNumber: 1, sourcePage: 2, questionType: 'SHORT_ANSWER', difficulty: 'EASY',
  marks: 1, questionText: 'What controls transport?', options: [], correctAnswer: 'The membrane', explanation: 'Source statement.', attempts: 0, correctCount: 0, incorrectCount: 0
};
const cards: Flashcard[] = [{ id: 'fc1', bookId: 'book-a', chapterNumber: 1, front: 'Cell?', back: 'Basic unit', easeFactor: 2.5, intervalDays: 0, repetitions: 0, nextReviewAtMillis: 0 }];

describe('source-grounded Study Studio artifacts', () => {
  it('creates a chapter guide with source page references', () => {
    const artifact = createStudyArtifact(book, 'STUDY_GUIDE', [], []);
    expect(artifact.contentMarkdown).toContain('Cells contain genetic material.');
    expect(artifact.contentMarkdown).toContain('Source pages: 1, 2');
    expect(artifact.sourcePages).toEqual([1, 2]);
  });

  it('includes only the selected book’s saved questions and cards', () => {
    const artifact = createStudyArtifact(book, 'QUESTION_BANK', [question, { ...question, id: 'other', bookId: 'other' }], cards);
    expect(artifact.contentMarkdown).toContain('What controls transport?');
    expect(artifact.contentMarkdown).not.toContain('other');
    expect(createStudyArtifact(book, 'FLASHCARD_SHEET', [], cards).contentMarkdown).toContain('Basic unit');
  });

  it('accepts only AI materials whose inline citations resolve to real book pages', () => {
    const valid = JSON.stringify({ title: 'Cell quiz', contentMarkdown: '## Question\nWhat controls transport? [p:2]\n\nAnswer: membrane [p:2]', sourcePages: [2] });
    expect(validateAiStudyArtifact(valid, book)).toMatchObject({ title: 'Cell quiz', sourcePages: [2], generationMode: 'AI' });
    expect(validateAiStudyArtifact(JSON.stringify({ title: 'Quiz', contentMarkdown: 'An unsupported answer [p:99] with enough text for validation.', sourcePages: [99] }), book)).toBeNull();
    expect(validateAiStudyArtifact(JSON.stringify({ title: 'Quiz', contentMarkdown: 'Supported passage [p:2] with enough content for validation.', sourcePages: [2, 99] }), book)).toBeNull();
    expect(validateAiStudyArtifact(JSON.stringify({ title: 'Quiz', contentMarkdown: 'Answer without any page citation; still enough text here.', sourcePages: [2] }), book)).toBeNull();
  });

  it('generates an editable artifact through the configured local provider with source context', async () => {
    const config = {
      strategy: 'OLLAMA_ONLY' as const, fallbackEnabled: false, ollamaEndpoint: 'http://localhost:11434',
      ollamaModel: 'local-test', geminiModel: 'gemini-test', geminiApiKey: '', timeoutMs: 1000
    };
    const output = JSON.stringify({
      title: 'Cell quiz', contentMarkdown: '# Cell quiz\n\n1. What controls transport? [p:2]\n\nAnswer: The membrane. [p:2]', sourcePages: [2],
      questions: [{ questionText: 'What controls transport?', questionType: 'MCQ', difficulty: 'EASY', sourcePage: 2, options: ['The membrane', 'The nucleus'], correctAnswer: 'The membrane', explanation: 'The source states this on page 2.', marks: 1, topic: 'Cell transport' }]
    });
    const fetchImpl: typeof fetch = async (_url, init) => {
      const body = JSON.parse(String(init?.body)) as { messages: Array<{ content: string }> };
      const prompt = body.messages[1].content;
      expect(prompt).toContain('[p:2] The membrane controls transport.');
      expect(prompt).toContain('practice quiz');
      return new Response(JSON.stringify({ message: { content: output } }), { status: 200 });
    };
    const artifact = await generateAiStudyArtifact(book, 'PRACTICE_QUIZ', config, { language: 'en', fetchImpl });
    expect(artifact).toMatchObject({ title: 'Cell quiz', sourcePages: [2], generationMode: 'AI', generatedQuestions: [{ bookId: 'book-a', sourcePage: 2, correctAnswer: 'The membrane', topic: 'Cell transport', attempts: 0 }] });
  });

  it('rejects generated quiz items with unsupported types, pages, or answer keys', () => {
    const base = { questionText: 'What controls transport?', questionType: 'MCQ', difficulty: 'EASY', sourcePage: 2, options: ['Membrane', 'Nucleus'], correctAnswer: 'Membrane', explanation: 'The source identifies the membrane.', marks: 1 };
    const artifact = (question: Record<string, unknown>) => JSON.stringify({
      title: 'Quiz', contentMarkdown: 'A grounded question [p:2] with an explanation and answer.', sourcePages: [2], questions: [question]
    });
    expect(validateAiStudyArtifact(artifact(base), book, 'PRACTICE_QUIZ')?.generatedQuestions).toHaveLength(1);
    expect(validateAiStudyArtifact(artifact({ ...base, questionType: 'ESSAY' }), book, 'PRACTICE_QUIZ')).toBeNull();
    expect(validateAiStudyArtifact(artifact({ ...base, sourcePage: 99 }), book, 'PRACTICE_QUIZ')).toBeNull();
    expect(validateAiStudyArtifact(artifact({ ...base, correctAnswer: 'Cytoplasm' }), book, 'PRACTICE_QUIZ')).toBeNull();
  });
});
