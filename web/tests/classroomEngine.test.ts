import { describe, expect, it } from 'vitest';
import { buildSourceCheckpointQuestions, buildSourceQuizSequence, classroomToMarkdown, createClassroomReflectionNote, createSourceGuidedClassroom, findClassroomCheckpoint, findClassroomCheckpoints, generateInteractiveClassroom, prepareSourceQuestionsForBank, validateGeneratedClassroom } from '../src/engine/classroomEngine';
import { evaluateAnswerOffline } from '../src/engine/textbookEngine';
import type { Book, QuestionItem } from '../src/types/sora';

const book: Book = {
  id: 'bio', title: 'Cell Biology', subjectName: 'Biology', totalPages: 2, currentPage: 1,
  lastUpdatedMillis: 1, bookmarkedPages: [], highlightsByPage: {}, overview: '', formulaSheet: '',
  chapters: [{ id: 'c1', chapterNumber: 1, title: 'Cell membrane', startPage: 1, endPage: 2, summary: 'The membrane controls transport.' }],
  pages: [{ pageNumber: 1, text: 'Cells have a membrane.' }, { pageNumber: 2, text: 'The membrane controls transport.' }]
};

describe('interactive classroom generation', () => {
  it('builds an offline classroom with only real source pages', () => {
    const classroom = createSourceGuidedClassroom(book, 1234);
    expect(classroom.generationMode).toBe('SOURCE_GUIDED');
    expect(classroom.createdAtMillis).toBe(1234);
    expect(classroom.lessons[0].sourcePages).toEqual([1, 2]);
    expect(classroom.completedLessonIds).toEqual([]);
  });

  it('accepts valid model lessons and drops unknown page citations', () => {
    const generated = validateGeneratedClassroom(JSON.stringify({
      title: 'Membranes',
      lessons: [
        { title: 'Transport', explanation: 'The membrane regulates movement.', sourcePages: [2], reflectionQuestion: 'Why regulate movement?', hint: 'Inspect page 2.', selfCheck: 'Compare to page 2.' },
        { title: 'Unsupported', explanation: 'Unsupported lesson.', sourcePages: [99], reflectionQuestion: 'Explain it.' }
      ]
    }), book, 99);
    expect(generated?.generationMode).toBe('AI');
    expect(generated?.lessons).toHaveLength(1);
    expect(generated?.lessons[0].sourcePages).toEqual([2]);
  });

  it('rejects malformed model output rather than inventing lesson content', () => {
    expect(validateGeneratedClassroom('not JSON', book)).toBeNull();
    expect(validateGeneratedClassroom('{"lessons":[{"title":"No citation","explanation":"Text","reflectionQuestion":"Question?","sourcePages":[900]}]}', book)).toBeNull();
  });

  it('uses the existing local AI provider and safely falls back on invalid model output', async () => {
    const config = {
      strategy: 'OLLAMA_ONLY' as const, fallbackEnabled: false, ollamaEndpoint: 'http://localhost:11434',
      ollamaModel: 'local-test', geminiModel: 'gemini-test', geminiApiKey: '', timeoutMs: 1000
    };
    const responseText = JSON.stringify({ title: 'Cell class', lessons: [{
      title: 'Membrane', explanation: 'The membrane controls transport.', sourcePages: [2],
      reflectionQuestion: 'What does it control?', hint: 'Review page 2.', selfCheck: 'Compare with page 2.'
    }] });
    const fetchImpl: typeof fetch = async () => new Response(JSON.stringify({ message: { content: responseText } }), { status: 200 });
    const generated = await generateInteractiveClassroom(book, { language: 'en', aiConfig: config, fetchImpl, nowMillis: 500 });
    expect(generated.usedFallback).toBe(false);
    expect(generated.classroom.generationMode).toBe('AI');
    expect(generated.classroom.lessons[0].sourcePages).toEqual([2]);

    const invalidFetch: typeof fetch = async () => new Response(JSON.stringify({ message: { content: 'not valid JSON' } }), { status: 200 });
    const fallback = await generateInteractiveClassroom(book, { language: 'en', aiConfig: config, fetchImpl: invalidFetch, nowMillis: 501 });
    expect(fallback.usedFallback).toBe(true);
    expect(fallback.classroom.generationMode).toBe('SOURCE_GUIDED');
  });

  it('creates a bounded reflection note linked to its source page', () => {
    expect(createClassroomReflectionNote('bio', 'Cell Biology', 'Membranes', 'What is controlled?', 'My answer', 2, 400)).toMatchObject({
      bookId: 'bio', linkedPage: 2, updatedAtMillis: 400, contentMarkdown: expect.stringContaining('_Source: page 2._')
    });
    expect(createClassroomReflectionNote('bio', 'Cell Biology', 'Membranes', 'Q?', '   ', 2, 400)).toBeNull();
  });

  it('selects only objective questions tied to cited source pages', () => {
    const lesson = createSourceGuidedClassroom(book, 1).lessons[0];
    const question = (overrides: Partial<QuestionItem>): QuestionItem => ({
      id: 'q', bookId: 'bio', chapterNumber: 1, sourcePage: 2, questionType: 'MCQ', difficulty: 'EASY', marks: 1,
      questionText: 'What does the membrane control?', options: ['Transport', 'Color'], correctAnswer: 'Transport', explanation: '', ...overrides
    });
    expect(findClassroomCheckpoint(lesson, 'bio', [question({})])?.id).toBe('q');
    expect(findClassroomCheckpoint(lesson, 'bio', [question({ bookId: 'other' })])).toBeUndefined();
    expect(findClassroomCheckpoint(lesson, 'bio', [question({ sourcePage: 99 })])).toBeUndefined();
    expect(findClassroomCheckpoint(lesson, 'bio', [question({ questionType: 'ESSAY' })])).toBeUndefined();
  });

  it('orders multiple lesson checkpoints by mistakes, then unseen items, and caps the list', () => {
    const lesson = createSourceGuidedClassroom(book, 1).lessons[0];
    const question = (overrides: Partial<QuestionItem>): QuestionItem => ({
      id: 'q', bookId: 'bio', chapterNumber: 1, sourcePage: 1, questionType: 'MCQ', difficulty: 'EASY', marks: 1,
      questionText: 'What does the membrane control?', options: ['Transport', 'Color'], correctAnswer: 'Transport', explanation: '',
      attempts: 0, correctCount: 0, incorrectCount: 0, ...overrides
    });
    const list = [
      question({ id: 'weak', attempts: 3, correctCount: 1, incorrectCount: 2, mistakeResolved: false }),
      question({ id: 'unseen_a' }),
      question({ id: 'seen_low', attempts: 4, correctCount: 1, incorrectCount: 3, mistakeResolved: true }),
      question({ id: 'unseen_b' })
    ];

    const ordered = findClassroomCheckpoints(lesson, 'bio', list, 3);
    expect(ordered.map((item) => item.id)).toEqual(['weak', 'unseen_a', 'unseen_b']);
    expect(findClassroomCheckpoints(lesson, 'bio', list, 99)).toHaveLength(4);
    expect(findClassroomCheckpoints(lesson, 'bio', [question({ id: 'essay', questionType: 'ESSAY' })])).toEqual([]);
  });

  it('derives source-guided objectives only from the existing chapter summary', () => {
    const lesson = createSourceGuidedClassroom(book, 1).lessons[0];
    expect(lesson.learningObjectives).toEqual(['The membrane controls transport.']);

    const noSummary = { ...book, chapters: [{ ...book.chapters[0], summary: '' }] };
    expect(createSourceGuidedClassroom(noSummary, 1).lessons[0].learningObjectives).toEqual([]);
  });

  it('sanitizes and bounds AI learning objectives', () => {
    const generated = validateGeneratedClassroom(JSON.stringify({
      title: 'Membranes',
      lessons: [{
        title: 'Transport', explanation: 'The membrane regulates movement.', sourcePages: [2],
        learningObjectives: ['Explain how the membrane controls transport.', '  ', 'Explain how the membrane controls transport.', 'Name one transported substance.'],
        reflectionQuestion: 'Why regulate movement?', hint: 'Inspect page 2.', selfCheck: 'Compare to page 2.'
      }]
    }), book, 99);
    expect(generated?.lessons[0].learningObjectives).toEqual([
      'Explain how the membrane controls transport.',
      'Name one transported substance.'
    ]);

    const legacy = validateGeneratedClassroom(JSON.stringify({
      title: 'Legacy',
      lessons: [{
        title: 'Transport', explanation: 'The membrane regulates movement.', sourcePages: [2],
        reflectionQuestion: 'Why regulate movement?', hint: 'Inspect page 2.', selfCheck: 'Compare to page 2.'
      }]
    }), book, 99);
    expect(legacy?.lessons[0].learningObjectives).toBeUndefined();
  });

  it('exports a classroom with objectives, source pages, and locally saved checkpoints', () => {
    const classroom = createSourceGuidedClassroom(book, 1234);
    const question: QuestionItem = {
      id: 'q_export', bookId: 'bio', chapterNumber: 1, sourcePage: 2, questionType: 'MCQ', difficulty: 'EASY', marks: 1,
      questionText: 'What does the membrane control?', options: ['Transport', 'Color'], correctAnswer: 'Transport', explanation: 'The source names transport.'
    };

    const markdown = classroomToMarkdown(classroom, book, [question], 'en');
    expect(markdown).toContain('# Cell Biology — Interactive Classroom');
    expect(markdown).toContain('### Learning objectives');
    expect(markdown).toContain('- The membrane controls transport.');
    expect(markdown).toContain('**Source pages:** 1, 2');
    expect(markdown).toContain('What does the membrane control?');
    expect(markdown).toContain('- Answer: Transport');
    expect(markdown).not.toContain('AI-assisted classroom content');

    const arabic = classroomToMarkdown(classroom, book, [question], 'ar');
    expect(arabic).toContain('### تحقق من الفهم');
    expect(arabic).toContain('**صفحات المصدر:**');
  });

  it('builds deterministic cloze checks from cited source sentences when no saved questions exist', () => {
    const sourceBook: Book = {
      ...book,
      pages: [
        { pageNumber: 1, text: 'The cell membrane controls the movement of water and nutrients into the cell.' },
        { pageNumber: 2, text: 'Mitochondria produce usable energy through cellular respiration in most living cells.' }
      ]
    };
    const classroom = createSourceGuidedClassroom(sourceBook, 1);
    const lesson = classroom.lessons[0];
    const checks = buildSourceCheckpointQuestions(lesson, sourceBook, 2);

    expect(checks).toHaveLength(2);
    expect(checks.every((item) => item.questionType === 'FILL_BLANK' && item.questionText.includes('____'))).toBe(true);
    expect(checks.map((item) => item.sourcePage)).toEqual([1, 2]);
    expect(checks[0].correctAnswer).not.toBe('the');
    expect(checks[0].explanation).toContain(checks[0].correctAnswer);
    expect(checks[0].questionText).not.toContain(checks[0].correctAnswer);
    expect(buildSourceCheckpointQuestions(lesson, sourceBook, 2).map((item) => item.id)).toEqual(checks.map((item) => item.id));

    const exported = classroomToMarkdown(classroom, sourceBook, [], 'en');
    expect(exported).toContain('### Check your understanding');
    expect(exported).toContain('____');
  });

  it('builds a bounded source quiz sequence with verifiable keys and no outside claims', () => {
    const sourceBook: Book = {
      ...book,
      pages: [
        { pageNumber: 1, text: 'The cell membrane controls the movement of water and dissolved nutrients into the cell. Chlorophyll pigments absorb light energy inside the chloroplast.' },
        { pageNumber: 2, text: 'Mitochondria release usable energy from glucose during cellular respiration. Ribosomes assemble amino acids into proteins for the cell.' }
      ]
    };
    const classroom = createSourceGuidedClassroom(sourceBook, 1);
    const lesson = classroom.lessons[0];
    const sequence = buildSourceQuizSequence(lesson, sourceBook, 6);

    expect(sequence).toHaveLength(4);
    expect(sequence.map((item) => item.questionType)).toEqual(['FILL_BLANK', 'MCQ', 'FILL_BLANK', 'MCQ']);
    expect(buildSourceQuizSequence(lesson, sourceBook, 6).map((item) => item.id)).toEqual(sequence.map((item) => item.id));
    for (const item of sequence) {
      const source = sourceBook.pages.find((page) => page.pageNumber === item.sourcePage)!;
      expect(source.text).toContain(item.correctAnswer);
      expect(item.explanation).toContain(item.correctAnswer);
      expect(item.questionText).not.toContain(item.correctAnswer);
      expect(evaluateAnswerOffline(item, item.correctAnswer).isCorrect).toBe(true);
      if (item.questionType === 'MCQ') {
        expect(item.options).toHaveLength(3);
        expect(new Set(item.options).size).toBe(3);
        expect(item.options[1]).toBe(item.correctAnswer);
        for (const option of item.options) expect(source.text).toContain(option);
        expect(evaluateAnswerOffline(item, item.options[0]).isCorrect).toBe(false);
      }
    }
    expect(buildSourceQuizSequence(lesson, sourceBook, 1)).toHaveLength(1);

    const arabic = buildSourceQuizSequence(lesson, sourceBook, 4, 'ar');
    expect(arabic[1].questionText).toContain('اختر الكلمة الناقصة');
    const exported = classroomToMarkdown(classroom, sourceBook, [], 'en');
    expect((exported.match(/Choose the missing word:/g) ?? []).length).toBe(2);
  });

  it('promotes only valid source checks into the bank after explicit user action', () => {
    const sourceBook: Book = {
      ...book,
      pages: [
        { pageNumber: 1, text: 'The cell membrane controls the movement of water and dissolved nutrients into the cell. Chlorophyll pigments absorb light energy inside the chloroplast.' },
        { pageNumber: 2, text: 'Mitochondria release usable energy from glucose during cellular respiration. Ribosomes assemble amino acids into proteins for the cell.' }
      ]
    };
    const classroom = createSourceGuidedClassroom(sourceBook, 1);
    const sequence = buildSourceQuizSequence(classroom.lessons[0], sourceBook, 4);
    const invalid = [
      { ...sequence[0], id: 'bad_page', sourcePage: 99 },
      { ...sequence[0], id: 'bad_book', bookId: 'missing' },
      { ...sequence[0], id: 'bad_key', correctAnswer: '' },
      { ...sequence[0], id: 'bad_mcq', questionType: 'MCQ' as const, options: ['alpha', 'beta'], correctAnswer: 'omega' }
    ];
    const prepared = prepareSourceQuestionsForBank([...sequence, ...invalid], sourceBook, [sequence[0]]);

    expect(prepared.map((item) => item.id)).toEqual(sequence.slice(1).map((item) => item.id));
    expect(prepared.every((item) => item.attempts === 0 && item.correctCount === 0 && item.incorrectCount === 0 && item.mistakeResolved === false)).toBe(true);
    expect(prepared.every((item) => Array.isArray(item.attemptHistory) && item.attemptHistory?.length === 0)).toBe(true);
    expect(sequence[0].attempts).toBeUndefined();
  });
});
