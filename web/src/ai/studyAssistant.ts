import type { AiProviderConfig, AppLanguage, Book, QuestionItem, TutorApproach, TutorTurn } from '../types/sora';
import { generateWithRouter, redactSecrets } from './aiRouter';
import { retrievePassages } from '../engine/textbookEngine';
import type { StudyAnalyticsReport } from '../engine/analyticsEngine';
import {
  auditResearchCitations,
  formatResearchEvidence,
  retrieveResearchEvidence,
  type CitationAudit,
  type ResearchEvidence
} from '../engine/researchEngine';

export type SummaryDetailLevel = 'BRIEF' | 'STANDARD' | 'DEEP' | 'EXAM_REVISION';

export type StudyAssistantAction =
  | 'QA'
  | 'EXPLAIN_CHAPTER'
  | 'SIMPLIFY_CONCEPT'
  | 'CONFIGURABLE_SUMMARY'
  | 'COMPARE_CONCEPTS'
  | 'STEP_BY_STEP_PROBLEM'
  | 'MISTAKE_ANALYSIS'
  | 'REVISION_PLAN'
  | 'TARGETED_EXAM'
  | 'SESSION_COACHING'
  | 'SOCRATIC_TUTOR'
  | 'MULTI_SOURCE_RESEARCH';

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

const TUTOR_APPROACH_INSTRUCTIONS: Record<TutorApproach, string> = {
  SOCRATIC: 'Guide with questions and small hints so the student can reason toward the idea instead of being told it.',
  STEP_BY_STEP: 'Break the idea into short numbered steps and move through them one step at a time.',
  EXAMPLES: 'Teach through a concrete example or analogy first, then connect it back to the textbook definition.',
  EXPLAIN_SIMPLY: 'Use plain language, short sentences and everyday wording; define any technical term the first time it appears.',
  EXAM_PREP: 'Frame the idea around how it is tested: name the likely question forms and the points that earn marks.',
  MISCONCEPTION_CORRECTION: 'Identify the precise misconception in the student\'s message, explain why it is tempting, and replace it with the correct idea.',
  COMPARE_CONCEPTS: 'Compare the concepts along shared dimensions such as definition, cause, example and when each applies.',
  RESEARCH_ASSISTANCE: 'Treat claims as research statements: point to direct source support in the book and say clearly when the book does not support a claim.'
};

/** Teaching-style instructions injected into the tutor system prompt for a given approach. */
export function tutorApproachInstructions(approach: TutorApproach): string {
  return TUTOR_APPROACH_INSTRUCTIONS[approach];
}

export type TutorHistoryTurn = Pick<TutorTurn, 'role' | 'text'>;

const MAX_TUTOR_HISTORY_TURNS = 12;
const MAX_TUTOR_TURN_CHARS = 600;

export interface StudyAssistantRequest {
  action: StudyAssistantAction;
  /** Primary book (kept for backward compatibility with single-book callers). */
  book?: Book;
  /** Books in scope. Used by multi-source research; falls back to `book` when omitted. */
  books?: Book[];
  /** Earlier turns of the current Socratic session, oldest first. */
  tutorHistory?: readonly TutorHistoryTurn[];
  tutorApproach?: TutorApproach;
  chapterNumber?: number;
  pageNumber?: number;
  userPrompt?: string;
  secondConcept?: string;
  summaryLevel?: SummaryDetailLevel;
  difficulty?: 'EASY' | 'MEDIUM' | 'HARD' | 'MIXED';
  questionCount?: number;
  analytics?: StudyAnalyticsReport;
  questions?: QuestionItem[];
}

export interface StudyAssistantResponse {
  action: StudyAssistantAction;
  text: string;
  /** `LOCAL` means no model was called (for example, research found no source passages). */
  provider: 'OLLAMA' | 'GEMINI' | 'SORA' | 'LOCAL';
  model: string;
  researchEvidence?: ResearchEvidence[];
  citationAudit?: CitationAudit;
  revisionPlan?: RevisionPlanResult;
  mistakeAnalysis?: MistakeAnalysisResult;
  generatedQuestions?: QuestionItem[];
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

function buildGroundedBookContext(req: StudyAssistantRequest, retrievalQuery = req.userPrompt ?? ''): string {
  const book = req.book;
  if (!book) return '';
  if (req.pageNumber && req.pageNumber >= 1) {
    const pg = book.pages.find((p) => p.pageNumber === req.pageNumber);
    if (pg) {
      return `Book: ${book.title} (Subject: ${book.subjectName})\n[Page ${pg.pageNumber}]\n${pg.text.slice(0, 3500)}`;
    }
  }
  if (req.chapterNumber && req.chapterNumber >= 1) {
    const ch = book.chapters.find((c) => c.chapterNumber === req.chapterNumber);
    const chPages = book.pages
      .filter((p) => (!ch ? true : p.pageNumber >= ch.startPage && p.pageNumber <= ch.endPage))
      .slice(0, 6)
      .map((p) => `[p.${p.pageNumber}] ${p.text.slice(0, 800)}`)
      .join('\n');
    return `Book: ${book.title}\nChapter ${req.chapterNumber}: ${ch?.title ?? ''}\n${ch?.summary ? `Chapter Summary: ${ch.summary}\n` : ''}${chPages}`.slice(
      0,
      5000
    );
  }
  const hits = retrievalQuery.trim()
    ? retrievePassages(retrievalQuery, book.pages, book.chapters, 5, 5000)
    : [];
  if (hits.length > 0) {
    return `Book: ${book.title}\n${hits.map((h) => `[Ch.${h.chapterNumber || 1}, p.${h.pageNumber}] ${h.excerpt}`).join('\n\n')}`;
  }
  return `Book: ${book.title} (${book.subjectName})\n${book.overview}\n${book.pages
    .slice(0, 4)
    .map((p) => `[p.${p.pageNumber}] ${p.text.slice(0, 900)}`)
    .join('\n')}`.slice(0, 5000);
}

function formatTutorHistory(history: readonly TutorHistoryTurn[]): string {
  return history
    .slice(-MAX_TUTOR_HISTORY_TURNS)
    .map((turn) => `${turn.role === 'tutor' ? 'Tutor' : 'Student'}: ${turn.text.trim().slice(0, MAX_TUTOR_TURN_CHARS)}`)
    .join('\n');
}

export async function runStudyAssistant(
  req: StudyAssistantRequest,
  lang: AppLanguage,
  aiConfig: AiProviderConfig,
  runtimeGeminiApiKey: string,
  localOnlyPrivacyMode: boolean,
  signal?: AbortSignal,
  fetchImpl: typeof fetch = fetch,
  options?: { gatewayBaseUrl?: string; firebaseIdToken?: string }
): Promise<StudyAssistantResponse> {
  const targetLang = lang === 'ar' ? 'Arabic' : 'English';
  const context = buildGroundedBookContext(req);
  const weakList = (req.analytics?.weakTopics ?? [])
    .slice(0, 5)
    .map((t) => `${t.topic} (${t.accuracyPercent}%, ${t.unresolvedMistakes} mistakes)`)
    .join(', ');

  let systemPrompt = `You are SŌRA Academic Study Assistant. Respond clearly in ${targetLang}. Cite [p.X] when referencing book passages and never fabricate quotes.`;
  let userPrompt = '';
  let researchEvidence: ResearchEvidence[] | undefined;

  switch (req.action) {
    case 'QA':
      userPrompt = `Context:\n${context}\n\nStudent Question:\n${req.userPrompt || 'Summarize the key concepts here.'}`;
      break;
    case 'EXPLAIN_CHAPTER':
      userPrompt = `Explain Chapter ${req.chapterNumber || 1} thoroughly with core intuition, key definitions, and formulas.\n\nContext:\n${context}`;
      break;
    case 'SIMPLIFY_CONCEPT':
      userPrompt = `Simplify the following concept clearly with intuitive everyday analogies and clear steps.\nConcept: ${req.userPrompt}\n\nContext:\n${context}`;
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
      const history = (req.tutorHistory ?? []).filter((turn) => turn.text.trim().length > 0);
      const latest = req.userPrompt?.trim()
        || (history.length === 0
          ? 'Help me understand the main idea of this material.'
          : '(No new message. Continue from your last question.)');
      // Short replies such as "yes" retrieve nothing useful, so retrieval also sees recent turns.
      const retrievalQuery = [...history.slice(-4).map((turn) => turn.text), req.userPrompt ?? ''].join(' ');
      const tutorContext = buildGroundedBookContext(req, retrievalQuery);
      systemPrompt = `You are SŌRA Socratic Tutor. Respond in ${targetLang}. Ground every hint in the book context and cite [p.X]; never invent facts or quotes that are not in the context. Ask at most one clear question at a time. Acknowledge what is right in the student's latest message and address what is not. Do not state the full answer outright unless the student has tried again or asks for it; offer a small hint first. Keep the reply under 150 words. Teaching approach: ${tutorApproachInstructions(req.tutorApproach ?? 'SOCRATIC')}`;
      userPrompt = `Book context:\n${tutorContext || '(no book selected)'}\n\n${history.length > 0 ? `This session so far:\n${formatTutorHistory(history)}\n\n` : 'This session so far: (just started)\n\n'}Student's latest message: ${latest}`;
      break;
    }
    case 'MULTI_SOURCE_RESEARCH': {
      const question = req.userPrompt?.trim() ?? '';
      if (!question) throw new Error('A research question is required for multi-source research.');
      const sources = req.books && req.books.length > 0 ? req.books : req.book ? [req.book] : [];
      const evidence = retrieveResearchEvidence(question, sources);
      researchEvidence = evidence;
      if (evidence.length === 0) {
        // Never ask a model for a "research" answer without evidence to ground it.
        return {
          action: req.action,
          text: lang === 'ar'
            ? 'لم يتم العثور على مقاطع مطابقة في المصادر المحددة، لذلك لم يُنشأ جواب. جرّب صياغة مختلفة أو أضف مصادر.'
            : 'No matching passages were found in the selected sources, so no answer was generated. Try different wording or add sources.',
          provider: 'LOCAL',
          model: 'evidence-retrieval',
          researchEvidence: evidence,
          citationAudit: auditResearchCitations('', evidence)
        };
      }
      systemPrompt = `You are SŌRA Research Assistant. Respond in ${targetLang}. Answer ONLY from the numbered source passages. Put the source id in square brackets, for example [S1], right after each claim it supports, and never cite an id that is not listed. If the sources do not answer the question, say so plainly. Use these sections: Answer; Evidence across sources; Agreements and differences; Limits or open questions.`;
      userPrompt = `Research question: ${question}\n\nSource passages:\n${formatResearchEvidence(evidence)}`;
      break;
    }
  }

  const aiResult = await generateWithRouter(userPrompt, systemPrompt, aiConfig, fetchImpl, {
    localOnlyPrivacyMode,
    runtimeGeminiApiKey,
    signal,
    gatewayBaseUrl: options?.gatewayBaseUrl,
    firebaseIdToken: options?.firebaseIdToken
  });

  const cleanReply = redactSecrets(aiResult.text, [runtimeGeminiApiKey]);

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

  if (req.action === 'MULTI_SOURCE_RESEARCH' && researchEvidence) {
    return {
      action: req.action,
      text: cleanReply,
      provider: aiResult.provider,
      model: aiResult.model,
      researchEvidence,
      citationAudit: auditResearchCitations(cleanReply, researchEvidence)
    };
  }

  return {
    action: req.action,
    text: cleanReply,
    provider: aiResult.provider,
    model: aiResult.model
  };
}
