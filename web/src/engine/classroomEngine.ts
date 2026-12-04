import { generateWithRouter } from '../ai/aiRouter';
import type { AiProviderConfig, AppLanguage, Book, BookPage, ClassroomLesson, InteractiveClassroom, QuestionItem, StudyNote } from '../types/sora';

const MAX_LESSONS = 8;
const MAX_SOURCE_CHARS = 9000;

/** Picks only locally gradable saved questions whose page is in the lesson's source set. */
export function findClassroomCheckpoints(
  lesson: ClassroomLesson,
  bookId: string,
  questions: QuestionItem[],
  limit = 3
): QuestionItem[] {
  const gradable = questions.filter((question) => question.bookId === bookId
    && lesson.sourcePages.includes(question.sourcePage)
    && ['MCQ', 'TRUE_FALSE', 'FILL_BLANK'].includes(question.questionType)
    && question.correctAnswer.trim().length > 0);
  const urgency = (question: QuestionItem): number => {
    if ((question.incorrectCount ?? 0) > 0 && question.mistakeResolved !== true) return 0;
    if ((question.attempts ?? 0) === 0) return 1;
    return 2;
  };
  const accuracy = (question: QuestionItem): number => (question.correctCount ?? 0) / Math.max(1, question.attempts ?? 0);
  return gradable
    .sort((a, b) => urgency(a) - urgency(b)
      || accuracy(a) - accuracy(b)
      || a.sourcePage - b.sourcePage
      || a.id.localeCompare(b.id))
    .slice(0, Math.max(1, Math.min(5, Math.floor(limit))));
}

/** Backwards-compatible single-checkpoint helper (highest-urgency match). */
export function findClassroomCheckpoint(lesson: ClassroomLesson, bookId: string, questions: QuestionItem[]): QuestionItem | undefined {
  return findClassroomCheckpoints(lesson, bookId, questions, 1)[0];
}

const SOURCE_BLANK_STOPWORDS = new Set([
  'about', 'above', 'after', 'again', 'against', 'because', 'before', 'being', 'below', 'between', 'could',
  'does', 'doing', 'during', 'each', 'from', 'further', 'have', 'having', 'into', 'more', 'most', 'other',
  'over', 'same', 'should', 'some', 'such', 'than', 'that', 'their', 'them', 'then', 'there', 'these',
  'they', 'this', 'those', 'through', 'under', 'until', 'very', 'were', 'what', 'when', 'where', 'which',
  'while', 'with', 'would', 'your', 'هذه', 'هذا', 'التي', 'الذي', 'على', 'إلى', 'الى', 'عن', 'مع', 'من',
  'في', 'كان', 'كانت', 'يكون', 'أن', 'إن', 'او', 'أو', 'ثم', 'كل', 'بعض', 'بين', 'حتى', 'عند', 'لقد'
]);

function sourceSentences(page: BookPage): string[] {
  return page.text
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?؟])\s+/u)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length >= 50 && sentence.length <= 260);
}

/** Unique, unambiguous words that can be removed from a source sentence. */
function blankCandidates(sentence: string): Array<{ term: string; index: number }> {
  const candidates: Array<{ term: string; index: number }> = [];
  const matcher = /\p{L}[\p{L}\p{N}'’-]{4,}/gu;
  for (let match = matcher.exec(sentence); match; match = matcher.exec(sentence)) {
    const term = match[0];
    if (SOURCE_BLANK_STOPWORDS.has(term.toLocaleLowerCase())) continue;
    const occurrences = sentence.match(new RegExp(`(?<![\\p{L}\\p{N}])${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'giu'))?.length ?? 0;
    if (occurrences === 1) candidates.push({ term, index: match.index });
  }
  return candidates.sort((a, b) => b.term.length - a.term.length || a.index - b.index);
}

function chapterNumberFor(book: Book, pageNumber: number): number {
  return book.chapters.find((chapter) => pageNumber >= chapter.startPage && pageNumber <= chapter.endPage)?.chapterNumber ?? 1;
}

/**
 * Build deterministic fill-in-the-blank checks directly from cited source text.
 * These are local cloze questions, not AI output: the answer is the exact word
 * removed from a real page, and the full sentence is kept as the explanation.
 */
export function buildSourceCheckpointQuestions(lesson: ClassroomLesson, book: Book, limit = 3): QuestionItem[] {
  const max = Math.max(1, Math.min(5, Math.floor(limit)));
  const questions: QuestionItem[] = [];
  for (const pageNumber of lesson.sourcePages) {
    if (questions.length >= max) break;
    const page = book.pages.find((candidate) => candidate.pageNumber === pageNumber);
    if (!page || !page.text.trim()) continue;
    const sentences = sourceSentences(page);
    for (const sentence of sentences) {
      const chosen = blankCandidates(sentence)[0];
      if (!chosen) continue;
      questions.push({
        id: `source_check_${book.id}_p${pageNumber}_${questions.length + 1}`,
        bookId: book.id,
        chapterNumber: chapterNumberFor(book, pageNumber),
        sourcePage: pageNumber,
        questionType: 'FILL_BLANK',
        difficulty: 'MEDIUM',
        marks: 1,
        questionText: `${sentence.slice(0, chosen.index)}____${sentence.slice(chosen.index + chosen.term.length)}`,
        options: [],
        correctAnswer: chosen.term,
        explanation: `Source page ${pageNumber}: ${sentence}`,
        topic: lesson.title
      });
      break;
    }
  }
  return questions;
}

/**
 * Turn cited source sentences into a bounded practice sequence. Every item is
 * local and deterministic: the key is an exact word from the sentence, and the
 * explanation reproduces that sentence. Multiple-choice distractors are other
 * words from the same cited page, so no outside fact or AI claim is introduced.
 * These items are not written into the question bank.
 */
export function buildSourceQuizSequence(
  lesson: ClassroomLesson,
  book: Book,
  limit = 4,
  lang: AppLanguage = 'en'
): QuestionItem[] {
  const max = Math.max(1, Math.min(6, Math.floor(limit)));
  const questions: QuestionItem[] = [];
  for (const pageNumber of lesson.sourcePages) {
    if (questions.length >= max) break;
    const page = book.pages.find((candidate) => candidate.pageNumber === pageNumber);
    if (!page || !page.text.trim()) continue;
    const sentences = sourceSentences(page);
    const pageTerms = Array.from(new Set(sentences.flatMap((sentence) => blankCandidates(sentence).map((candidate) => candidate.term))));
    const perPage = Math.min(2, max - questions.length);
    for (const sentence of sentences.slice(0, perPage)) {
      if (questions.length >= max) break;
      const chosen = blankCandidates(sentence)[0];
      if (!chosen) continue;
      const cloze = `${sentence.slice(0, chosen.index)}____${sentence.slice(chosen.index + chosen.term.length)}`;
      const useChoice = questions.length % 2 === 1;
      const similar = pageTerms
        .filter((term) => term.toLocaleLowerCase() !== chosen.term.toLocaleLowerCase())
        .sort((a, b) => Math.abs(a.length - chosen.term.length) - Math.abs(b.length - chosen.term.length) || a.localeCompare(b));
      const distractors = similar.slice(0, 2);
      if (useChoice && distractors.length < 2) continue;
      // Keep the answer off the first position so it is not a fixed pattern.
      const options = useChoice
        ? [distractors[0], chosen.term, distractors[1]]
        : [];
      questions.push({
        id: `source_quiz_${book.id}_p${pageNumber}_${questions.length + 1}`,
        bookId: book.id,
        chapterNumber: chapterNumberFor(book, pageNumber),
        sourcePage: pageNumber,
        questionType: useChoice ? 'MCQ' : 'FILL_BLANK',
        difficulty: useChoice ? 'EASY' : 'MEDIUM',
        marks: 1,
        questionText: useChoice
          ? `${cloze}\n\n${lang === 'ar' ? 'اختر الكلمة الناقصة:' : 'Choose the missing word:'}`
          : cloze,
        options,
        correctAnswer: chosen.term,
        explanation: `Source page ${pageNumber}: ${sentence}`,
        topic: lesson.title
      });
    }
  }
  return questions;
}

/**
 * Validate generated source checks before an explicit user-controlled bank
 * insertion. Nothing is added automatically: invalid pages, duplicate IDs,
 * ungradable types, and missing answer keys are filtered out, and counters are
 * initialized so adaptive analytics never treats an unsaved check as practiced.
 */
export function prepareSourceQuestionsForBank(
  candidates: QuestionItem[],
  book: Book,
  existing: QuestionItem[]
): QuestionItem[] {
  const existingIds = new Set(existing.map((question) => question.id));
  const pages = new Set(book.pages.map((page) => page.pageNumber));
  return candidates
    .filter((question) => question.bookId === book.id
      && pages.has(question.sourcePage)
      && !existingIds.has(question.id)
      && ['MCQ', 'TRUE_FALSE', 'FILL_BLANK'].includes(question.questionType)
      && question.questionText.trim().length > 0
      && question.correctAnswer.trim().length > 0
      && (question.questionType !== 'MCQ' || question.options.some((option) => option.toLocaleLowerCase() === question.correctAnswer.toLocaleLowerCase())))
    .map((question) => ({
      ...question,
      attempts: 0,
      correctCount: 0,
      incorrectCount: 0,
      mistakeResolved: false,
      attemptHistory: []
    }));
}

/**
 * Render a saved classroom as plain Markdown for offline review.
 * Includes only stored lesson/source data and locally saved checkpoints; it
 * does not add facts that were not already present in the classroom record.
 */
export function classroomToMarkdown(
  classroom: InteractiveClassroom,
  book: Book | undefined,
  questions: QuestionItem[],
  lang: AppLanguage = 'en'
): string {
  const ar = lang === 'ar';
  const lines: string[] = [];
  lines.push(`# ${classroom.title}`);
  lines.push('');
  lines.push(classroom.description);
  if (book) lines.push('', ar ? `الكتاب: ${book.title}` : `Book: ${book.title}`);
  lines.push('', ar
    ? `> ${classroom.generationMode === 'AI' ? 'صُفّ المحتوى بمساعدة الذكاء الاصطناعي؛ تحقق من كل ادعاء مقابل صفحات المصدر.' : 'مسار إرشادي مبني على صفحات المصدر.'}`
    : `> ${classroom.generationMode === 'AI' ? 'AI-assisted classroom content. Verify each claim against the cited source pages.' : 'Source-guided classroom sequenced from the cited source pages.'}`);

  classroom.lessons.forEach((lesson, index) => {
    lines.push('', `## ${index + 1}. ${lesson.title}`, '');
    if (lesson.learningObjectives?.length) {
      lines.push(ar ? '### أهداف الدرس' : '### Learning objectives', '');
      for (const objective of lesson.learningObjectives) lines.push(`- ${objective}`);
      lines.push('');
    }
    lines.push(lesson.explanation, '');
    lines.push(ar
      ? `**صفحات المصدر:** ${lesson.sourcePages.join('، ')}`
      : `**Source pages:** ${lesson.sourcePages.join(', ')}`);
    lines.push('', ar ? `**سؤال التأمل:** ${lesson.reflectionQuestion}` : `**Reflection:** ${lesson.reflectionQuestion}`);
    if (lesson.hint) lines.push('', ar ? `**تلميح:** ${lesson.hint}` : `**Hint:** ${lesson.hint}`);
    if (lesson.selfCheck) lines.push('', ar ? `**تحقق ذاتي:** ${lesson.selfCheck}` : `**Self-check:** ${lesson.selfCheck}`);

    const savedCheckpoints = findClassroomCheckpoints(lesson, classroom.bookId, questions, 3);
    const checkpoints = savedCheckpoints.length > 0
      ? savedCheckpoints
      : book ? buildSourceQuizSequence(lesson, book, 4, lang) : [];
    if (checkpoints.length > 0) {
      lines.push('', ar ? '### تحقق من الفهم' : '### Check your understanding', '');
      checkpoints.forEach((question, questionIndex) => {
        lines.push(`${questionIndex + 1}. ${question.questionText}`);
        if (question.options.length > 0 && question.questionType !== 'FILL_BLANK') {
          for (const option of question.options) lines.push(`   - ${option}`);
        }
        lines.push(`   - ${ar ? 'الإجابة' : 'Answer'}: ${question.correctAnswer}`);
        if (question.explanation.trim()) lines.push(`   - ${ar ? 'الشرح' : 'Explanation'}: ${question.explanation.trim()}`);
      });
    }
  });

  lines.push('');
  if (ar) lines.push('_صُدّر من استوديو الفصل المحلي في SŌRA._');
  else lines.push('_Exported from the local SŌRA classroom workspace._');
  return lines.join('\n');
}

function classroomId(now: number): string {
  const suffix = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2, 10);
  return `class_${now}_${suffix}`;
}

function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function parseJsonObject(raw: string): Record<string, unknown> | null {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    const parsed: unknown = JSON.parse(cleaned.slice(start, end + 1));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

function sourceContext(book: Book): string {
  const blocks: string[] = [];
  let remaining = MAX_SOURCE_CHARS;
  for (const chapter of book.chapters.slice(0, MAX_LESSONS)) {
    const pages = book.pages.filter((page) => page.pageNumber >= chapter.startPage && page.pageNumber <= chapter.endPage);
    for (const page of pages) {
      if (remaining <= 0) break;
      const excerpt = page.text.trim().slice(0, Math.min(1500, remaining));
      if (excerpt) {
        blocks.push(`[page ${page.pageNumber}] ${excerpt}`);
        remaining -= excerpt.length;
      }
    }
    if (remaining <= 0) break;
  }
  if (!blocks.length) {
    for (const chapter of book.chapters.slice(0, MAX_LESSONS)) {
      if (remaining <= 0) break;
      const excerpt = chapter.summary.trim().slice(0, Math.min(900, remaining));
      if (excerpt) {
        blocks.push(`[pages ${chapter.startPage}-${chapter.endPage}] ${excerpt}`);
        remaining -= excerpt.length;
      }
    }
  }
  return blocks.join('\n\n');
}

/**
 * Derive lesson aims strictly from an existing chapter summary.
 * No claim is added: each objective is a trimmed sentence of the source summary.
 */
function objectivesFromSummary(summary: string): string[] {
  return summary
    .split(/(?<=[.!?؟])\s+|\n+/u)
    .map((sentence) => sentence.trim().replace(/\s+/g, ' '))
    .filter((sentence) => sentence.length >= 12 && sentence.length <= 200)
    .slice(0, 3);
}

function sourceGuidedLessons(book: Book): ClassroomLesson[] {
  const chapters = book.chapters.slice(0, MAX_LESSONS);
  if (chapters.length === 0 && book.pages.length > 0) {
    return book.pages.slice(0, MAX_LESSONS).map((page, index) => ({
      id: `lesson_${index + 1}`,
      title: `Page ${page.pageNumber}`,
      explanation: 'Read the source passage, then explain its main idea in your own words.',
      sourcePages: [page.pageNumber],
      reflectionQuestion: 'What is the most important idea on this page?',
      hint: 'Look for the subject and what the source says about it.',
      selfCheck: 'Can you state the idea clearly and point to the supporting sentence?',
      learningObjectives: [
        'Identify the central claim on this page.',
        'Support your explanation with a sentence from the source.'
      ]
    }));
  }
  return chapters.map((chapter) => ({
    id: `lesson_${chapter.chapterNumber}`,
    title: chapter.title || `Chapter ${chapter.chapterNumber}`,
    explanation: 'Read the cited passage and build your own explanation before moving on.',
    sourcePages: book.pages
      .filter((page) => page.pageNumber >= chapter.startPage && page.pageNumber <= chapter.endPage)
      .map((page) => page.pageNumber)
      .slice(0, 4),
    reflectionQuestion: `What is the key idea in “${chapter.title}”? Explain it in your own words.`,
    hint: 'Start with the main subject, then describe the relationship or change explained in the source.',
    selfCheck: chapter.summary.trim().slice(0, 500) || 'Check your explanation against the cited source passage.',
    learningObjectives: objectivesFromSummary(chapter.summary)
  }));
}

export function createSourceGuidedClassroom(book: Book, nowMillis = Date.now()): InteractiveClassroom {
  const lessons = sourceGuidedLessons(book);
  return {
    id: classroomId(nowMillis),
    bookId: book.id,
    title: `${book.title} — Interactive Classroom`,
    description: `A source-guided lesson sequence built from ${book.title}.`,
    createdAtMillis: nowMillis,
    generationMode: 'SOURCE_GUIDED',
    lessons,
    completedLessonIds: []
  };
}

export function createClassroomReflectionNote(
  bookId: string,
  bookTitle: string,
  lessonTitle: string,
  question: string,
  answer: string,
  sourcePage?: number,
  nowMillis = Date.now()
): StudyNote | null {
  const cleanAnswer = answer.trim().slice(0, 4000);
  if (!cleanAnswer) return null;
  const noteId = classroomId(nowMillis).replace(/^class_/, 'note_reflection_');
  const linkedPage = Number.isInteger(sourcePage) && sourcePage! > 0 ? sourcePage! : 1;
  return {
    id: noteId,
    bookId,
    chapterNumber: 1,
    linkedPage,
    title: `${bookTitle || 'Classroom'}: ${lessonTitle || 'Reflection'}`.slice(0, 140),
    contentMarkdown: `## Reflection question\n${question.trim().slice(0, 600)}\n\n## My explanation\n${cleanAnswer}\n\n${sourcePage ? `_Source: page ${linkedPage}._` : ''}`,
    updatedAtMillis: nowMillis
  };
}

export function validateGeneratedClassroom(raw: string, book: Book, nowMillis = Date.now()): InteractiveClassroom | null {
  const parsed = parseJsonObject(raw);
  if (!parsed || !Array.isArray(parsed.lessons)) return null;
  const allowedPages = new Set(book.pages.map((page) => page.pageNumber));
  const lessons: ClassroomLesson[] = parsed.lessons.slice(0, MAX_LESSONS).flatMap((value, index) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
    const row = value as Record<string, unknown>;
    const sourcePages = Array.isArray(row.sourcePages)
      ? Array.from(new Set(row.sourcePages.map(Number).filter((page) => Number.isInteger(page) && allowedPages.has(page)))).slice(0, 4)
      : [];
    const citations = sourcePages;
    const title = text(row.title, 120);
    const explanation = text(row.explanation, 2400);
    const reflectionQuestion = text(row.reflectionQuestion, 600);
    if (!title || !explanation || !reflectionQuestion || citations.length === 0) return [];
    const learningObjectives = Array.isArray(row.learningObjectives)
      ? Array.from(new Set(row.learningObjectives
        .map((objective) => text(objective, 200))
        .filter((objective) => objective.length >= 8)))
        .slice(0, 4)
      : [];
    return [{
      id: `lesson_${index + 1}`,
      title,
      explanation,
      sourcePages: citations,
      reflectionQuestion,
      hint: text(row.hint, 600) || 'Review the cited passage and identify its central idea.',
      selfCheck: text(row.selfCheck, 900) || 'Compare your explanation with the cited source text.',
      ...(learningObjectives.length > 0 ? { learningObjectives } : {})
    }];
  });
  if (lessons.length === 0) return null;
  return {
    id: classroomId(nowMillis),
    bookId: book.id,
    title: text(parsed.title, 140) || `${book.title} — Interactive Classroom`,
    description: text(parsed.description, 400) || `AI-generated classroom based on ${book.title}.`,
    createdAtMillis: nowMillis,
    generationMode: 'AI',
    lessons,
    completedLessonIds: []
  };
}

export async function generateInteractiveClassroom(
  book: Book,
  options: {
    language: AppLanguage;
    aiConfig: AiProviderConfig;
    runtimeGeminiApiKey?: string;
    localOnlyPrivacyMode?: boolean;
    fetchImpl?: typeof fetch;
    nowMillis?: number;
  }
): Promise<{ classroom: InteractiveClassroom; usedFallback: boolean }> {
  const context = sourceContext(book);
  if (!context) return { classroom: createSourceGuidedClassroom(book, options.nowMillis), usedFallback: true };
  try {
    const result = await generateWithRouter(
      `Create a short, interactive classroom using only the source material below. Return one JSON object with title, description, and 1-8 lessons according to source length. Each lesson must have title, explanation, sourcePages (integers appearing in the source labels), learningObjectives (1-3 concise aims directly supported by the cited pages), reflectionQuestion, hint, and selfCheck. Use only supplied page numbers and keep each explanation concise. Do not invent facts not supported by the source. Language: ${options.language === 'ar' ? 'Arabic' : 'English'}.\n\nBook: ${book.title}\nSubject: ${book.subjectName}\n\nSOURCE MATERIAL:\n${context}`,
      'You are a careful classroom lesson designer. Output valid JSON only. Each lesson must cite sourcePages from the supplied source labels. Reflection activities are not graded; selfCheck should invite comparison with the source, not claim an authoritative answer.',
      options.aiConfig,
      options.fetchImpl ?? fetch,
      { localOnlyPrivacyMode: options.localOnlyPrivacyMode, runtimeGeminiApiKey: options.runtimeGeminiApiKey }
    );
    const classroom = validateGeneratedClassroom(result.text, book, options.nowMillis);
    return classroom
      ? { classroom, usedFallback: false }
      : { classroom: createSourceGuidedClassroom(book, options.nowMillis), usedFallback: true };
  } catch {
    return { classroom: createSourceGuidedClassroom(book, options.nowMillis), usedFallback: true };
  }
}
