import type { AiStrategy, DesktopWorkspaceState, QuestionItem } from '../shared/models.js';

export const ALLOWED_SECRET_KEYS = new Set([
  'gemini_api_key',
  'firebase_refresh_token',
  'firebase_id_token'
]);

const VALID_STRATEGIES = new Set<AiStrategy>([
  'AUTO',
  'OLLAMA_FIRST',
  'GEMINI_FIRST',
  'OLLAMA_ONLY',
  'GEMINI_ONLY'
]);

export function validateSecretKeyName(keyName: unknown): string {
  if (typeof keyName !== 'string' || !ALLOWED_SECRET_KEYS.has(keyName)) {
    throw new Error(`Unauthorized secret key name: ${String(keyName)}`);
  }
  return keyName;
}

export function validateSecretValue(val: unknown): string {
  if (typeof val !== 'string') throw new Error('Secret value must be a string');
  if (val.length > 8192) throw new Error('Secret value exceeds maximum allowed length');
  return val.trim();
}

export function validateWorkspaceStateInput(input: unknown): DesktopWorkspaceState {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('Invalid workspace state object');
  }
  const raw = input as Record<string, unknown>;
  const language = raw.language === 'ar' ? 'ar' : raw.language === 'en' ? 'en' : null;
  if (!language) throw new Error('Invalid language value');

  const privacy = typeof raw.localOnlyPrivacyMode === 'boolean' ? raw.localOnlyPrivacyMode : false;
  const rawAi = (raw.aiConfig && typeof raw.aiConfig === 'object' ? raw.aiConfig : {}) as Record<string, unknown>;
  const strategy = typeof rawAi.strategy === 'string' && VALID_STRATEGIES.has(rawAi.strategy as AiStrategy)
    ? (rawAi.strategy as AiStrategy)
    : 'AUTO';

  const rawBooks = Array.isArray(raw.books) ? raw.books.slice(0, 200) : null;
  const rawQuestions = Array.isArray(raw.questions) ? raw.questions.slice(0, 5000) : null;
  const rawFlashcards = Array.isArray(raw.flashcards) ? raw.flashcards.slice(0, 5000) : null;
  const rawNotes = Array.isArray(raw.notes) ? raw.notes.slice(0, 2000) : null;

  if (!rawBooks || !rawQuestions || !rawFlashcards || !rawNotes) {
    throw new Error('Workspace collections must be arrays');
  }

  const books: DesktopWorkspaceState['books'] = [];
  for (const item of rawBooks) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const b = item as Record<string, unknown>;
    if (typeof b.id !== 'string' || !b.id.trim()) continue;
    const bookId = b.id.trim().slice(0, 160);
    const totalPages = Math.max(1, Math.min(5000, Math.floor(Number(b.totalPages ?? 1) || 1)));
    const currentPage = Math.max(1, Math.min(totalPages, Math.floor(Number(b.currentPage ?? 1) || 1)));
    const pages = Array.isArray(b.pages)
      ? b.pages.slice(0, 5000).map((p, idx) => {
          const rec = (p && typeof p === 'object' ? p : {}) as Record<string, unknown>;
          return {
            pageNumber: Math.max(1, Math.min(5000, Math.floor(Number(rec.pageNumber ?? idx + 1) || idx + 1))),
            text: typeof rec.text === 'string' ? rec.text.slice(0, 50_000) : ''
          };
        })
      : [];
    const chapters = Array.isArray(b.chapters)
      ? b.chapters.slice(0, 500).map((ch, idx) => {
          const rec = (ch && typeof ch === 'object' ? ch : {}) as Record<string, unknown>;
          const startPage = Math.max(1, Math.min(totalPages, Math.floor(Number(rec.startPage ?? 1) || 1)));
          const endPage = Math.max(startPage, Math.min(totalPages, Math.floor(Number(rec.endPage ?? totalPages) || totalPages)));
          return {
            id: typeof rec.id === 'string' && rec.id.trim() ? rec.id.slice(0, 160) : `${bookId.slice(0, 80)}_ch${idx + 1}`,
            chapterNumber: Math.max(1, Math.min(500, Math.floor(Number(rec.chapterNumber ?? idx + 1) || idx + 1))),
            title: typeof rec.title === 'string' ? rec.title.slice(0, 200) : `Chapter ${idx + 1}`,
            startPage,
            endPage,
            summary: typeof rec.summary === 'string' ? rec.summary.slice(0, 4000) : undefined
          };
        })
      : [];
    const highlightsByPage: Record<number, string[]> = {};
    if (b.highlightsByPage && typeof b.highlightsByPage === 'object' && !Array.isArray(b.highlightsByPage)) {
      for (const [k, v] of Object.entries(b.highlightsByPage as Record<string, unknown>)) {
        const pn = Number(k);
        if (Number.isInteger(pn) && pn >= 1 && pn <= 5000 && Array.isArray(v)) {
          highlightsByPage[pn] = v.filter((x): x is string => typeof x === 'string').slice(0, 100).map((s) => s.slice(0, 1000));
        }
      }
    }
    books.push({
      id: bookId,
      title: typeof b.title === 'string' ? b.title.slice(0, 200) : 'Textbook',
      subjectName: typeof b.subjectName === 'string' ? b.subjectName.slice(0, 120) : 'General',
      totalPages,
      currentPage,
      lastUpdatedMillis: Number(b.lastUpdatedMillis ?? Date.now()) || Date.now(),
      bookmarkedPages: Array.isArray(b.bookmarkedPages)
        ? b.bookmarkedPages.map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= totalPages).slice(0, 500)
        : [],
      highlightsByPage,
      chapters,
      pages
    });
  }

  const questions: DesktopWorkspaceState['questions'] = [];
  for (const item of rawQuestions) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const q = item as Record<string, unknown>;
    if (typeof q.id !== 'string' || typeof q.questionText !== 'string') continue;
    const diff = q.difficulty === 'EASY' || q.difficulty === 'HARD' ? q.difficulty : 'MEDIUM';
    questions.push({
      id: q.id.slice(0, 160),
      bookId: typeof q.bookId === 'string' ? q.bookId.slice(0, 160) : 'general',
      chapterNumber: Math.max(0, Math.min(500, Math.floor(Number(q.chapterNumber ?? 1) || 1))),
      sourcePage: Math.max(1, Math.min(5000, Math.floor(Number(q.sourcePage ?? 1) || 1))),
      questionType: typeof q.questionType === 'string' ? q.questionType.slice(0, 40) : 'SHORT_ANSWER',
      difficulty: diff,
      marks: Math.max(1, Math.min(100, Math.floor(Number(q.marks ?? 1) || 1))),
      questionText: q.questionText.slice(0, 4000),
      options: Array.isArray(q.options) ? q.options.filter((x): x is string => typeof x === 'string').slice(0, 12).map((s) => s.slice(0, 500)) : [],
      correctAnswer: typeof q.correctAnswer === 'string' ? q.correctAnswer.slice(0, 4000) : '',
      explanation: typeof q.explanation === 'string' ? q.explanation.slice(0, 4000) : '',
      topic: typeof q.topic === 'string' ? q.topic.slice(0, 160) : undefined,
      attempts: Number.isFinite(Number(q.attempts)) ? Math.max(0, Math.min(10_000, Math.floor(Number(q.attempts)))) : undefined,
      correctCount: Number.isFinite(Number(q.correctCount)) ? Math.max(0, Math.min(10_000, Math.floor(Number(q.correctCount)))) : undefined,
      incorrectCount: Number.isFinite(Number(q.incorrectCount)) ? Math.max(0, Math.min(10_000, Math.floor(Number(q.incorrectCount)))) : undefined,
      mistakeResolved: typeof q.mistakeResolved === 'boolean' ? q.mistakeResolved : undefined
    });
  }

  const flashcards: DesktopWorkspaceState['flashcards'] = [];
  for (const item of rawFlashcards) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const f = item as Record<string, unknown>;
    if (typeof f.id !== 'string' || typeof f.front !== 'string' || typeof f.back !== 'string') continue;
    const rating = f.lastRating === 'EASY' || f.lastRating === 'GOOD' || f.lastRating === 'HARD' || f.lastRating === 'UNSEEN'
      ? f.lastRating
      : undefined;
    flashcards.push({
      id: f.id.slice(0, 160),
      bookId: typeof f.bookId === 'string' ? f.bookId.slice(0, 160) : 'general',
      chapterNumber: Math.max(0, Math.min(500, Math.floor(Number(f.chapterNumber ?? 1) || 1))),
      front: f.front.slice(0, 2000),
      back: f.back.slice(0, 4000),
      easeFactor: Math.max(1.3, Math.min(5, Number(f.easeFactor ?? 2.5) || 2.5)),
      intervalDays: Math.max(0, Math.min(3650, Math.floor(Number(f.intervalDays ?? 1) || 1))),
      repetitions: Math.max(0, Math.min(1000, Math.floor(Number(f.repetitions ?? 0) || 0))),
      nextReviewAtMillis: Number(f.nextReviewAtMillis ?? Date.now()) || Date.now(),
      lastRating: rating,
      lastReviewedAtMillis: Number.isFinite(Number(f.lastReviewedAtMillis)) ? Number(f.lastReviewedAtMillis) : undefined
    });
  }

  const notes: DesktopWorkspaceState['notes'] = [];
  for (const item of rawNotes) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const n = item as Record<string, unknown>;
    if (typeof n.id !== 'string' || typeof n.title !== 'string') continue;
    notes.push({
      id: n.id.slice(0, 160),
      bookId: typeof n.bookId === 'string' ? n.bookId.slice(0, 160) : 'general',
      linkedPage: Math.max(1, Math.min(5000, Math.floor(Number(n.linkedPage ?? 1) || 1))),
      title: n.title.slice(0, 200),
      contentMarkdown: typeof n.contentMarkdown === 'string' ? n.contentMarkdown.slice(0, 30_000) : '',
      updatedAtMillis: Number(n.updatedAtMillis ?? Date.now()) || Date.now()
    });
  }

  const exams: NonNullable<DesktopWorkspaceState['exams']> = Array.isArray(raw.exams)
    ? raw.exams.slice(0, 500).flatMap((item) => {
        if (!item || typeof item !== 'object' || Array.isArray(item)) return [];
        const ex = item as Record<string, unknown>;
        if (typeof ex.id !== 'string' || typeof ex.title !== 'string') return [];
        return [{
          id: ex.id.slice(0, 160),
          title: ex.title.slice(0, 200),
          bookId: typeof ex.bookId === 'string' ? ex.bookId.slice(0, 160) : 'general',
          questionIds: Array.isArray(ex.questionIds) ? ex.questionIds.filter((x): x is string => typeof x === 'string').slice(0, 200) : [],
          answersByQuestionId: (ex.answersByQuestionId && typeof ex.answersByQuestionId === 'object' && !Array.isArray(ex.answersByQuestionId))
            ? Object.fromEntries(Object.entries(ex.answersByQuestionId as Record<string, unknown>).filter(([, v]) => typeof v === 'string').map(([k, v]) => [k.slice(0, 160), (v as string).slice(0, 4000)]))
            : {},
          score: Math.max(0, Number(ex.score ?? 0) || 0),
          totalMarks: Math.max(0, Number(ex.totalMarks ?? 0) || 0),
          percentage: Math.max(0, Math.min(100, Number(ex.percentage ?? 0) || 0)),
          createdAtMillis: Number(ex.createdAtMillis ?? Date.now()) || Date.now(),
          submittedAtMillis: Number.isFinite(Number(ex.submittedAtMillis)) ? Number(ex.submittedAtMillis) : undefined,
          timeSpentSeconds: Number.isFinite(Number(ex.timeSpentSeconds)) ? Math.max(0, Number(ex.timeSpentSeconds)) : undefined,
          status: ex.status === 'SUBMITTED' ? 'SUBMITTED' : 'IN_PROGRESS'
        }];
      })
    : [];

  const focusSessions: NonNullable<DesktopWorkspaceState['focusSessions']> = Array.isArray(raw.focusSessions)
    ? raw.focusSessions.slice(0, 1000).flatMap((item) => {
        if (!item || typeof item !== 'object' || Array.isArray(item)) return [];
        const fs = item as Record<string, unknown>;
        if (typeof fs.id !== 'string') return [];
        return [{
          id: fs.id.slice(0, 160),
          subjectName: typeof fs.subjectName === 'string' ? fs.subjectName.slice(0, 120) : 'General',
          bookId: typeof fs.bookId === 'string' ? fs.bookId.slice(0, 160) : undefined,
          chapterNumber: Number.isFinite(Number(fs.chapterNumber)) ? Number(fs.chapterNumber) : undefined,
          durationMinutes: Math.max(1, Math.min(600, Math.floor(Number(fs.durationMinutes ?? 25) || 25))),
          goalText: typeof fs.goalText === 'string' ? fs.goalText.slice(0, 240) : undefined,
          completedAtMillis: Number(fs.completedAtMillis ?? Date.now()) || Date.now()
        }];
      })
    : [];

  const tasks: NonNullable<DesktopWorkspaceState['tasks']> = Array.isArray(raw.tasks)
    ? raw.tasks.slice(0, 1000).flatMap((item) => {
        if (!item || typeof item !== 'object' || Array.isArray(item)) return [];
        const t = item as Record<string, unknown>;
        if (typeof t.id !== 'string' || typeof t.title !== 'string') return [];
        return [{
          id: t.id.slice(0, 160),
          title: t.title.slice(0, 200),
          taskType: typeof t.taskType === 'string' ? t.taskType.slice(0, 40) : 'REVISION',
          subjectName: typeof t.subjectName === 'string' ? t.subjectName.slice(0, 120) : 'General',
          bookId: typeof t.bookId === 'string' ? t.bookId.slice(0, 160) : undefined,
          chapterNumber: Number.isFinite(Number(t.chapterNumber)) ? Number(t.chapterNumber) : undefined,
          dueDateMillis: Number(t.dueDateMillis ?? Date.now()) || Date.now(),
          estimatedMinutes: Math.max(5, Math.min(480, Math.floor(Number(t.estimatedMinutes ?? 30) || 30))),
          priority: typeof t.priority === 'string' ? t.priority.slice(0, 20) : 'MEDIUM',
          completed: Boolean(t.completed),
          completedAtMillis: Number.isFinite(Number(t.completedAtMillis)) ? Number(t.completedAtMillis) : undefined
        }];
      })
    : [];

  return {
    language,
    localOnlyPrivacyMode: privacy,
    settingsUpdatedAtMillis: Number(raw.settingsUpdatedAtMillis ?? Date.now()) || Date.now(),
    aiConfig: {
      strategy,
      fallbackEnabled: typeof rawAi.fallbackEnabled === 'boolean' ? rawAi.fallbackEnabled : true,
      ollamaEndpoint: typeof rawAi.ollamaEndpoint === 'string' ? rawAi.ollamaEndpoint.slice(0, 512) : 'http://127.0.0.1:11434',
      ollamaModel: typeof rawAi.ollamaModel === 'string' ? rawAi.ollamaModel.slice(0, 128) : 'llama3.2:3b',
      geminiModel: typeof rawAi.geminiModel === 'string' ? rawAi.geminiModel.slice(0, 128) : 'gemini-3-flash-preview',
      timeoutMs: Math.max(5000, Math.min(180_000, Number(rawAi.timeoutMs ?? 30_000) || 30_000))
    },
    books,
    questions,
    flashcards,
    notes,
    exams,
    focusSessions,
    tasks
  };
}

export function validateAskBookArgs(bookId: unknown, query: unknown): { bookId: string; query: string } {
  if (typeof bookId !== 'string' || !bookId.trim() || bookId.length > 160) {
    throw new Error('Invalid bookId');
  }
  if (typeof query !== 'string' || !query.trim() || query.length > 4000) {
    throw new Error('Invalid query');
  }
  return { bookId: bookId.trim(), query: query.trim() };
}

export function validateEvaluateAnswerArgs(question: unknown, answer: unknown): { question: QuestionItem; answer: string } {
  if (!question || typeof question !== 'object' || Array.isArray(question)) {
    throw new Error('Invalid question payload');
  }
  const q = question as Record<string, unknown>;
  if (typeof q.id !== 'string' || typeof q.questionType !== 'string' || typeof q.correctAnswer !== 'string') {
    throw new Error('Malformed question fields');
  }
  if (typeof answer !== 'string' || answer.length > 16_000) {
    throw new Error('Invalid answer payload');
  }
  return { question: question as QuestionItem, answer };
}

export function validateEntityId(id: unknown): string {
  if (typeof id !== 'string' || !id.trim() || id.length > 160) {
    throw new Error('Invalid entity ID');
  }
  return id.trim();
}

export function validateAuthCredentials(
  email: unknown,
  password: unknown,
  displayName?: unknown
): { email: string; password: string; displayName: string } {
  if (typeof email !== 'string' || !email.trim() || email.length > 254 || !email.includes('@')) {
    throw new Error('Invalid email address');
  }
  if (typeof password !== 'string' || password.length < 6 || password.length > 512) {
    throw new Error('Password must be between 6 and 512 characters');
  }
  const cleanName = typeof displayName === 'string' ? displayName.trim().slice(0, 100) : '';
  return { email: email.trim(), password, displayName: cleanName };
}

export function validateNoteInput(input: unknown): DesktopWorkspaceState['notes'][number] {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('Invalid note object');
  }
  const n = input as Record<string, unknown>;
  const id = validateEntityId(n.id);
  if (typeof n.title !== 'string' || !n.title.trim()) {
    throw new Error('Note title is required');
  }
  return {
    id,
    bookId: typeof n.bookId === 'string' && n.bookId.trim() ? n.bookId.trim().slice(0, 160) : 'general',
    linkedPage: Math.max(1, Math.min(5000, Math.floor(Number(n.linkedPage ?? 1) || 1))),
    title: n.title.trim().slice(0, 200),
    contentMarkdown: typeof n.contentMarkdown === 'string' ? n.contentMarkdown.slice(0, 30_000) : '',
    updatedAtMillis: Number(n.updatedAtMillis ?? Date.now()) || Date.now()
  };
}
