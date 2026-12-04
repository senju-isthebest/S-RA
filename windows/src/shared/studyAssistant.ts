import { redactSecrets, routeAiRequest } from './aiRouter.js';
import type { DesktopAnalyticsReport } from './analyticsEngine.js';
import { retrievePassages } from './bookRetriever.js';
import type {
  AiProviderConfig,
  AppLanguage,
  Book,
  QuestionItem,
  StudyAssistantAction,
  SummaryDetailLevel,
  TutorApproach
} from './models.js';

export interface RevisionPlanStep {
  dayLabel: string;
  topic: string;
  chapterNumber: number;
  taskType: string;
  durationMinutes: number;
  priority: string;
  goal: string;
}

export interface RevisionPlanResult {
  summary: string;
  focusAreas: string[];
  steps: RevisionPlanStep[];
  studyCoachTip: string;
}

export interface MistakeAnalysisResult {
  summary: string;
  weakTopics: string[];
  rootCauses: string[];
  actionableFixes: string[];
}

export interface DesktopStudyAssistantRequest {
  action: StudyAssistantAction;
  book?: Book;
  chapterNumber?: number;
  pageNumber?: number;
  userPrompt?: string;
  secondConcept?: string;
  summaryLevel?: SummaryDetailLevel;
  difficulty?: 'EASY' | 'MEDIUM' | 'HARD' | 'MIXED';
  questionCount?: number;
  analytics?: DesktopAnalyticsReport;
  questions?: QuestionItem[];
  tutorHistory?: Array<{ role: 'student' | 'tutor'; text: string }>;
  tutorApproach?: TutorApproach;
}

export interface DesktopStudyAssistantResponse {
  action: StudyAssistantAction;
  text: string;
  provider: 'OLLAMA' | 'GEMINI';
  model: string;
  revisionPlan?: RevisionPlanResult;
  mistakeAnalysis?: MistakeAnalysisResult;
  generatedQuestions?: QuestionItem[];
}

export function tutorApproachInstructions(approach: TutorApproach = 'SOCRATIC'): string {
  switch (approach) {
    case 'STEP_BY_STEP':
      return 'Teach in short numbered steps. Explain one step at a time and verify understanding before moving on.';
    case 'EXAMPLES':
      return 'Start with a concrete example or analogy, connect it to the precise concept, then ask the student to apply it.';
    case 'EXPLAIN_SIMPLY':
      return 'Explain in plain language with short sentences, define unavoidable jargon, and ask one simple check question.';
    case 'EXAM_PREP':
      return 'Identify the likely exam question, core recall cue, compact model answer, and one common trap.';
    case 'MISCONCEPTION_CORRECTION':
      return 'Diagnose the learner claim, contrast it with the source-supported model, and ask them to restate the fix.';
    case 'COMPARE_CONCEPTS':
      return 'Compare concepts across definition, mechanism, use-case, and common confusion.';
    case 'RESEARCH_ASSISTANCE':
      return 'Use only supplied source context, distinguish direct support from inference, and cite page numbers.';
    case 'SOCRATIC':
    default:
      return 'Use Socratic prompts: help the student reason toward the idea instead of giving the final answer right away.';
  }
}

function safeExtractJsonObject(raw: string): Record<string, unknown> | null {
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    const parsed = JSON.parse(raw.slice(start, end + 1));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function buildGroundedBookContext(req: DesktopStudyAssistantRequest): string {
  const book = req.book;
  if (!book) return '';
  if (req.pageNumber && req.pageNumber >= 1) {
    const pg = book.pages.find((p) => p.pageNumber === req.pageNumber);
    if (pg) {
      return `Book: ${book.title} (${book.subjectName})\n[Page ${pg.pageNumber}]\n${pg.text.slice(0, 3500)}`;
    }
  }
  if (req.chapterNumber && req.chapterNumber >= 1) {
    const ch = book.chapters.find((c) => c.chapterNumber === req.chapterNumber);
    const chPages = book.pages
      .filter((p) => (!ch ? true : p.pageNumber >= ch.startPage && p.pageNumber <= ch.endPage))
      .slice(0, 6)
      .map((p) => `[p.${p.pageNumber}] ${p.text.slice(0, 800)}`)
      .join('\n');
    return `Book: ${book.title}\nChapter ${req.chapterNumber}: ${ch?.title ?? ''}\n${ch?.summary ? `Chapter Summary: ${ch.summary}\n` : ''}${chPages}`.slice(0, 5000);
  }
  const hits = req.userPrompt?.trim()
    ? retrievePassages(req.userPrompt, book.pages, book.chapters, 5, 5000)
    : [];
  if (hits.length > 0) {
    return `Book: ${book.title}\n${hits.map((h) => `[Ch.${h.chapterNumber || 1}, p.${h.pageNumber}] ${h.excerpt}`).join('\n\n')}`;
  }
  return `Book: ${book.title} (${book.subjectName})\n${book.pages
    .slice(0, 4)
    .map((p) => `[p.${p.pageNumber}] ${p.text.slice(0, 900)}`)
    .join('\n')}`.slice(0, 5000);
}

export async function runDesktopStudyAssistant(
  req: DesktopStudyAssistantRequest,
  lang: AppLanguage,
  aiConfig: AiProviderConfig,
  geminiApiKey: string,
  localOnlyPrivacyMode: boolean,
  fetchImpl: typeof fetch = fetch,
  signal?: AbortSignal
): Promise<DesktopStudyAssistantResponse> {
  const targetLang = lang === 'ar' ? 'Arabic' : 'English';
  const context = buildGroundedBookContext(req);
  const weakList = (req.analytics?.weakTopics ?? [])
    .slice(0, 5)
    .map((t) => `${t.topic} (${t.accuracyPercent}%, ${t.unresolvedMistakes} mistakes)`)
    .join(', ');

  let systemPrompt = `You are SŌRA Academic Study Assistant. Respond clearly in ${targetLang}. Cite [p.X] when referencing book passages and never fabricate quotes.`;
  let userPrompt = '';

  switch (req.action) {
    case 'QA':
      userPrompt = `Context:\n${context}\n\nStudent Question:\n${req.userPrompt || 'Summarize the key concepts here.'}`;
      break;
    case 'EXPLAIN_CHAPTER':
      userPrompt = `Explain Chapter ${req.chapterNumber || 1} thoroughly with core intuition, key definitions, and formulas.\n\nContext:\n${context}`;
      break;
    case 'SIMPLIFY_CONCEPT':
      userPrompt = `Simplify the concept clearly with everyday analogies and clear steps.\nConcept: ${req.userPrompt}\n\nContext:\n${context}`;
      break;
    case 'CONFIGURABLE_SUMMARY': {
      const level = req.summaryLevel ?? 'STANDARD';
      const depthDesc =
        level === 'BRIEF'
          ? 'brief 4-6 bullets'
          : level === 'DEEP'
            ? 'comprehensive deep analysis with definitions, formulas, and subtleties'
            : level === 'EXAM_REVISION'
              ? 'high-yield exam revision sheet with traps to avoid'
              : 'balanced structured study summary';
      userPrompt = `Produce a ${depthDesc} (${level}) in ${targetLang}:\n\n${context}\n${req.userPrompt ? `\nFocus: ${req.userPrompt}` : ''}`;
      break;
    }
    case 'COMPARE_CONCEPTS':
      userPrompt = `Compare and contrast clearly (Similarities, Key Differences, When to Use Each, Example):\nConcept A: ${req.userPrompt}\nConcept B: ${req.secondConcept || 'related principle'}\n\nContext:\n${context}`;
      break;
    case 'STEP_BY_STEP_PROBLEM':
      userPrompt = `Solve step by step showing Given, Equations/Principles Used, Stepwise Derivation, and Verification:\nProblem:\n${req.userPrompt}\n\nContext:\n${context}`;
      break;
    case 'MISTAKE_ANALYSIS': {
      const missed = (req.questions ?? [])
        .filter((q) => (q.incorrectCount ?? 0) > 0 && !q.mistakeResolved)
        .slice(0, 8)
        .map((q) => `- [${q.topic || `Ch.${q.chapterNumber}`}] ${q.questionText.slice(0, 120)} (key: ${q.correctAnswer.slice(0, 80)})`)
        .join('\n');
      systemPrompt = `You are SŌRA Diagnostic Tutor. Return strict JSON: {"summary":string,"weakTopics":string[],"rootCauses":string[],"actionableFixes":string[]} written in ${targetLang}.`;
      userPrompt = `Analyze student weaknesses and missed questions.\nWeak Topics: ${weakList || 'None recorded yet'}\nMissed Questions:\n${missed || 'None recorded yet'}\n${req.userPrompt ? `Notes: ${req.userPrompt}` : ''}`;
      break;
    }
    case 'REVISION_PLAN': {
      systemPrompt = `You are SŌRA Study Planner. Return strict JSON: {"summary":string,"focusAreas":string[],"studyCoachTip":string,"steps":[{"dayLabel":string,"topic":string,"chapterNumber":number,"taskType":"REVISION"|"PRACTICE"|"READING"|"FLASHCARDS","durationMinutes":number,"priority":"HIGH"|"MEDIUM"|"LOW","goal":string}]} written in ${targetLang}.`;
      userPrompt = `Build a personalized 4-step revision plan for book "${req.book?.title ?? 'Study Material'}".\nWeak Topics: ${weakList || 'General coverage'}\nOverall Progress: ${req.analytics?.overallProgressPercent ?? 0}%\nDue Flashcards: ${req.analytics?.dueFlashcardsCount ?? 0}\n${req.userPrompt ? `Student Goal: ${req.userPrompt}` : ''}`;
      break;
    }
    case 'TARGETED_EXAM': {
      const cnt = Math.max(2, Math.min(8, req.questionCount ?? 4));
      systemPrompt = `You are SŌRA Exam Generator. Return strict JSON: {"questions":[{"questionText":string,"questionType":"MCQ"|"TRUE_FALSE"|"SHORT_ANSWER","difficulty":"EASY"|"MEDIUM"|"HARD","topic":string,"chapterNumber":number,"sourcePage":number,"options":string[],"correctAnswer":string,"explanation":string,"marks":number}]} written in ${targetLang}.`;
      userPrompt = `Generate ${cnt} ${req.difficulty ?? 'MEDIUM'} practice questions grounded in this material.\nWeak Topics to prioritize: ${weakList || 'Core chapter concepts'}\nContext:\n${context}\n${req.userPrompt ? `Focus: ${req.userPrompt}` : ''}`;
      break;
    }
    case 'SESSION_COACHING':
      userPrompt = `Give concise actionable study coaching for the next 30-45 minute study block.\nBook: ${req.book?.title ?? 'All Subjects'}\nWeak Topics: ${weakList || 'None flagged'}\nQuestion Accuracy: ${req.analytics?.questionAccuracyPercent ?? 0}%\nStudent Prompt: ${req.userPrompt || 'What should I study next?'}`;
      break;
    case 'SOCRATIC_TUTOR': {
      systemPrompt = `You are SŌRA's adaptive tutor. Respond in ${targetLang}. Use supplied material as source of truth and cite pages when available. Ask one clear question at a time. ${tutorApproachInstructions(req.tutorApproach)}`;
      const history = (req.tutorHistory ?? [])
        .slice(-8)
        .map((turn) => `${turn.role === 'student' ? 'Student' : 'Tutor'}: ${turn.text.slice(0, 1200)}`)
        .join('\n');
      userPrompt = `Learning context:\n${context}\n\n${history ? `This session so far:\n${history}\n\n` : ''}Student message: ${req.userPrompt?.trim() || 'Help me understand the main idea.'}\nTutor response:`;
      break;
    }
  }

  const aiResult = await routeAiRequest(userPrompt, systemPrompt, aiConfig, geminiApiKey, fetchImpl, {
    localOnlyPrivacyMode,
    signal
  });
  const cleanReply = redactSecrets(aiResult.text, [geminiApiKey]);

  if (req.action === 'MISTAKE_ANALYSIS') {
    const parsed = safeExtractJsonObject(cleanReply);
    if (parsed) {
      const mistakeAnalysis: MistakeAnalysisResult = {
        summary: String(parsed.summary ?? cleanReply).slice(0, 1200),
        weakTopics: Array.isArray(parsed.weakTopics) ? parsed.weakTopics.map(String) : [],
        rootCauses: Array.isArray(parsed.rootCauses) ? parsed.rootCauses.map(String) : [],
        actionableFixes: Array.isArray(parsed.actionableFixes) ? parsed.actionableFixes.map(String) : []
      };
      return {
        action: req.action,
        text: mistakeAnalysis.summary,
        provider: aiResult.provider,
        model: aiResult.model,
        mistakeAnalysis
      };
    }
  }

  if (req.action === 'REVISION_PLAN') {
    const parsed = safeExtractJsonObject(cleanReply);
    if (parsed) {
      const stepsRaw = Array.isArray(parsed.steps) ? parsed.steps : [];
      const steps: RevisionPlanStep[] = stepsRaw.slice(0, 8).map((item, idx) => {
        const s = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        return {
          dayLabel: String(s.dayLabel ?? `Day ${idx + 1}`).slice(0, 40),
          topic: String(s.topic ?? `Chapter ${req.chapterNumber ?? idx + 1}`).slice(0, 120),
          chapterNumber: Math.max(1, Number(s.chapterNumber ?? req.chapterNumber ?? 1) || 1),
          taskType: String(s.taskType ?? 'REVISION').slice(0, 30),
          durationMinutes: Math.max(10, Math.min(180, Number(s.durationMinutes ?? 30) || 30)),
          priority: String(s.priority ?? 'HIGH').slice(0, 20),
          goal: String(s.goal ?? 'Review key concepts and test recall.').slice(0, 240)
        };
      });
      const revisionPlan: RevisionPlanResult = {
        summary: String(parsed.summary ?? 'Personalized Revision Schedule').slice(0, 1000),
        focusAreas: Array.isArray(parsed.focusAreas) ? parsed.focusAreas.map(String) : [],
        steps,
        studyCoachTip: String(parsed.studyCoachTip ?? '').slice(0, 400)
      };
      return {
        action: req.action,
        text: revisionPlan.summary,
        provider: aiResult.provider,
        model: aiResult.model,
        revisionPlan
      };
    }
  }

  if (req.action === 'TARGETED_EXAM') {
    const parsed = safeExtractJsonObject(cleanReply);
    if (parsed && Array.isArray(parsed.questions)) {
      const bookId = req.book?.id ?? 'general';
      const ts = Date.now();
      const generatedQuestions: QuestionItem[] = parsed.questions.slice(0, 10).map((item, idx) => {
        const q = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        const rawType = String(q.questionType ?? 'SHORT_ANSWER');
        const questionType =
          rawType === 'MCQ' || rawType === 'TRUE_FALSE' || rawType === 'SHORT_ANSWER' ? rawType : 'SHORT_ANSWER';
        const rawDiff = String(q.difficulty ?? 'MEDIUM');
        const difficulty: 'EASY' | 'MEDIUM' | 'HARD' =
          rawDiff === 'EASY' || rawDiff === 'HARD' ? rawDiff : 'MEDIUM';
        return {
          id: `ai_q_${ts}_${idx}`,
          bookId,
          chapterNumber: Math.max(1, Number(q.chapterNumber ?? req.chapterNumber ?? 1) || 1),
          sourcePage: Math.max(1, Number(q.sourcePage ?? req.pageNumber ?? 1) || 1),
          questionType,
          difficulty,
          marks: Math.max(1, Math.min(10, Number(q.marks ?? 2) || 2)),
          questionText: String(q.questionText ?? '').slice(0, 600),
          options: Array.isArray(q.options) ? q.options.map(String).slice(0, 6) : [],
          correctAnswer: String(q.correctAnswer ?? '').slice(0, 400),
          explanation: String(q.explanation ?? '').slice(0, 600),
          topic: q.topic ? String(q.topic).slice(0, 100) : undefined
        };
      });
      return {
        action: req.action,
        text: `${generatedQuestions.length} targeted practice questions generated.`,
        provider: aiResult.provider,
        model: aiResult.model,
        generatedQuestions
      };
    }
  }

  return {
    action: req.action,
    text: cleanReply,
    provider: aiResult.provider,
    model: aiResult.model
  };
}
