import React, { useEffect, useRef, useState } from 'react';
import type { StudyAnalyticsReport } from '../engine/analyticsEngine';
import {
  runStudyAssistant,
  type RevisionPlanResult,
  type StudyAssistantAction,
  type SummaryDetailLevel
} from '../ai/studyAssistant';
import { t } from '../i18n/translations';
import type { ClaimCitationAudit, ResearchEvidence } from '../engine/researchEngine';
import { detectEvidenceConflicts, type ConflictSignal, type EvidenceConflict } from '../engine/evidenceConflicts';
import type { AiFindingNoteInput } from '../engine/learningBridge';
import type { AiProviderConfig, AppLanguage, Book, QuestionItem, TutorApproach, TutorTurn } from '../types/sora';

interface AiAssistantPanelProps {
  open: boolean;
  onClose: () => void;
  initialTutorPrompt?: string;
  initialResearchPrompt?: string;
  tutorApproach: TutorApproach;
  onTutorApproachChange: (approach: TutorApproach) => void;
  lang: AppLanguage;
  book?: Book;
  books: Book[];
  aiConfig: AiProviderConfig;
  runtimeGeminiKey: string;
  localOnlyPrivacyMode: boolean;
  gatewayBaseUrl?: string;
  firebaseIdToken?: string;
  analytics: StudyAnalyticsReport;
  questions: QuestionItem[];
  onApplyRevisionPlan: (plan: RevisionPlanResult) => void;
  onAddGeneratedQuestions: (qs: QuestionItem[]) => void;
  onAddQuestionsAsFlashcards: (qs: QuestionItem[]) => number;
  onSaveFindingAsNote: (finding: AiFindingNoteInput) => boolean;
  onExportRevisionPlanPdf: (plan: RevisionPlanResult) => void;
  onOpenEvidence: (bookId: string, pageNumber: number) => void;
  tutorConversationId?: string;
  savedTutorTurns?: TutorTurn[];
  onTutorTurnsChange?: (turns: TutorTurn[]) => void;
}

const ACTIONS: StudyAssistantAction[] = [
  'QA',
  'EXPLAIN_CHAPTER',
  'SIMPLIFY_CONCEPT',
  'CONFIGURABLE_SUMMARY',
  'COMPARE_CONCEPTS',
  'STEP_BY_STEP_PROBLEM',
  'MISTAKE_ANALYSIS',
  'REVISION_PLAN',
  'TARGETED_EXAM',
  'SESSION_COACHING',
  'SOCRATIC_TUTOR',
  'MULTI_SOURCE_RESEARCH'
];

export const AiAssistantPanel: React.FC<AiAssistantPanelProps> = ({
  open,
  onClose,
  initialTutorPrompt = '',
  initialResearchPrompt = '',
  tutorApproach,
  onTutorApproachChange,
  lang,
  book,
  books,
  aiConfig,
  runtimeGeminiKey,
  localOnlyPrivacyMode,
  gatewayBaseUrl,
  firebaseIdToken,
  analytics,
  questions,
  onApplyRevisionPlan,
  onAddGeneratedQuestions,
  onAddQuestionsAsFlashcards,
  onSaveFindingAsNote,
  onExportRevisionPlanPdf,
  onOpenEvidence,
  tutorConversationId = 'workspace',
  savedTutorTurns = [],
  onTutorTurnsChange
}) => {
  const [action, setAction] = useState<StudyAssistantAction>('QA');
  const [summaryLevel, setSummaryLevel] = useState<SummaryDetailLevel>('STANDARD');
  const [scope, setScope] = useState<'BOOK' | 'CHAPTER' | 'PAGE' | 'WORKSPACE'>(book ? 'BOOK' : 'WORKSPACE');
  const [selectedChapter, setSelectedChapter] = useState<number>(book?.chapters[0]?.chapterNumber ?? 1);
  const [promptInput, setPromptInput] = useState('');
  const [compareInput, setCompareInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [resultProvider, setResultProvider] = useState('');
  const [resultModel, setResultModel] = useState('');
  const [revisionPlan, setRevisionPlan] = useState<RevisionPlanResult | null>(null);
  const [generatedQuestions, setGeneratedQuestions] = useState<QuestionItem[] | null>(null);
  const [researchEvidence, setResearchEvidence] = useState<ResearchEvidence[] | null>(null);
  const [citedEvidenceIds, setCitedEvidenceIds] = useState<string[]>([]);
  const [unknownEvidenceIds, setUnknownEvidenceIds] = useState<string[]>([]);
  const [claimAudits, setClaimAudits] = useState<ClaimCitationAudit[]>([]);
  const [uncitedClaimCount, setUncitedClaimCount] = useState(0);
  const [unknownCitationClaimCount, setUnknownCitationClaimCount] = useState(0);
  const [evidenceConflicts, setEvidenceConflicts] = useState<EvidenceConflict[]>([]);
  const [tutorHistory, setTutorHistory] = useState<TutorTurn[]>([]);
  const [errorMsg, setErrorMsg] = useState('');
  const [saveStatus, setSaveStatus] = useState('');
  const abortRef = useRef<AbortController | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = dialogRef.current;
    const focusableSelector = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])';
    const getFocusable = () => Array.from(dialog?.querySelectorAll<HTMLElement>(focusableSelector) ?? [])
      .filter((element) => element.getAttribute('aria-hidden') !== 'true');
    getFocusable()[0]?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        abortRef.current?.abort();
        setPromptInput('');
        onClose();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = getFocusable();
      if (focusable.length === 0) {
        event.preventDefault();
        dialog?.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || !dialog?.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !dialog?.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (previousFocusRef.current?.isConnected) previousFocusRef.current.focus();
    };
  }, [open]);

  useEffect(() => {
    if (!open || !initialTutorPrompt) return;
    setAction('SOCRATIC_TUTOR');
    setScope(book ? 'BOOK' : 'WORKSPACE');
    setPromptInput(initialTutorPrompt);
    setSaveStatus('');
  }, [open, initialTutorPrompt, book]);

  useEffect(() => {
    if (!open || !initialResearchPrompt) return;
    setAction('MULTI_SOURCE_RESEARCH');
    setScope('WORKSPACE');
    setPromptInput(initialResearchPrompt);
    setSaveStatus('');
  }, [open, initialResearchPrompt]);

  useEffect(() => {
    if (!open) return;
    setTutorHistory(savedTutorTurns.slice(-40));
    // Conversation identity changes only when the selected book changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, tutorConversationId]);

  if (!open) return null;

  const ar = lang === 'ar';

  const commitTutorHistory = (next: TutorTurn[]) => {
    const bounded = next.slice(-12);
    setTutorHistory(bounded);
    onTutorTurnsChange?.(bounded);
  };
  const actionLabel = (act: StudyAssistantAction): string => {
    const labels: Record<StudyAssistantAction, [string, string]> = {
      QA: ['Textbook Q&A', 'سؤال وجواب في الكتاب'],
      EXPLAIN_CHAPTER: ['Explain Chapter', 'شرح الفصل'],
      SIMPLIFY_CONCEPT: ['Simplify Concept', 'تبسيط مفهوم'],
      CONFIGURABLE_SUMMARY: ['Configurable Summary', 'ملخص بدرجة تفصيل محددة'],
      COMPARE_CONCEPTS: ['Compare Concepts', 'مقارنة مفهومين'],
      STEP_BY_STEP_PROBLEM: ['Step-by-Step Solver', 'حل مسألة بالخطوات'],
      MISTAKE_ANALYSIS: ['Mistake & Weakness Analysis', 'تحليل الأخطاء ونقاط الضعف'],
      REVISION_PLAN: ['Personalized Revision Plan', 'خطة مراجعة مخصصة'],
      TARGETED_EXAM: ['Targeted Exam Generator', 'توليد أسئلة اختبار مستهدفة'],
      SESSION_COACHING: ['Study Session Coaching', 'توجيه جلسة المذاكرة'],
      SOCRATIC_TUTOR: ['Socratic Tutor', 'مدرّس سقراطي'],
      MULTI_SOURCE_RESEARCH: ['Evidence Research', 'بحث مدعوم بالمصادر']
    };
    return ar ? labels[act][1] : labels[act][0];
  };

  const chapterForPage = (pageNumber: number | undefined): number => {
    if (!book || !pageNumber) return 1;
    return book.chapters.find((chapter) => pageNumber >= chapter.startPage && pageNumber <= chapter.endPage)?.chapterNumber ?? 1;
  };

  const saveFinding = (questionText: string, answerText: string, sources = researchEvidence ?? []) => {
    const primarySource = sources[0];
    const saved = onSaveFindingAsNote({
      bookId: primarySource?.bookId ?? book?.id ?? 'general',
      bookTitle: primarySource?.bookTitle ?? book?.title,
      chapterNumber: primarySource?.chapterNumber ?? chapterForPage(book?.currentPage),
      actionLabel: actionLabel(action),
      question: questionText,
      answer: answerText,
      provider: resultProvider,
      model: resultModel,
      evidence: sources,
      fallbackPage: book?.currentPage,
      language: lang
    });
    setSaveStatus(saved
      ? (ar ? 'تم حفظ النتيجة في الملاحظات مع صفحات المصدر.' : 'Saved to Notes with source pages.')
      : (ar ? 'لا توجد نتيجة قابلة للحفظ بعد.' : 'There is nothing to save yet.'));
  };

  const conflictLabel = (signal: ConflictSignal): string => {
    const labels: Record<ConflictSignal, [string, string]> = {
      NEGATION: ['Opposing negation', 'نفي متعارض'],
      OPPOSING_TERMS: ['Opposing direction', 'اتجاه متعارض'],
      DIFFERENT_VALUES: ['Different measured values', 'قيم مقيسة مختلفة']
    };
    return ar ? labels[signal][1] : labels[signal][0];
  };

  const conflictConfidenceLabel = (confidence: EvidenceConflict['confidence']): string => {
    if (confidence === 'MODERATE') return ar ? 'ثقة متوسطة' : 'MODERATE confidence';
    return ar ? 'ثقة منخفضة' : 'LOW confidence';
  };

  const runTask = async () => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setBusy(true);
    setErrorMsg('');
    setSaveStatus('');
    setReplyText('');
    setResultProvider('');
    setResultModel('');
    setRevisionPlan(null);
    setGeneratedQuestions(null);
    setResearchEvidence(null);
    setCitedEvidenceIds([]);
    setUnknownEvidenceIds([]);
    setClaimAudits([]);
    setUncitedClaimCount(0);
    setUnknownCitationClaimCount(0);
    setEvidenceConflicts([]);
    try {
      const res = await runStudyAssistant(
        {
          action,
          book,
          books: scope === 'WORKSPACE' ? books : book ? [book] : [],
          chapterNumber: scope === 'CHAPTER' ? selectedChapter : undefined,
          pageNumber: scope === 'PAGE' ? book?.currentPage : undefined,
          userPrompt: promptInput.trim(),
          tutorHistory: action === 'SOCRATIC_TUTOR' ? tutorHistory : undefined,
          tutorApproach: action === 'SOCRATIC_TUTOR' ? tutorApproach : undefined,
          secondConcept: compareInput.trim() || undefined,
          summaryLevel,
          difficulty: 'MEDIUM',
          questionCount: 4,
          analytics,
          questions
        },
        lang,
        aiConfig,
        runtimeGeminiKey,
        localOnlyPrivacyMode,
        ctrl.signal,
        fetch,
        { gatewayBaseUrl, firebaseIdToken }
      );
      setReplyText(`${res.text}\n\n(${res.provider} • ${res.model})`);
      setResultProvider(res.provider);
      setResultModel(res.model);
      if (action === 'SOCRATIC_TUTOR') {
        const studentText = promptInput.trim() || (tutorHistory.length === 0 ? 'Help me understand the main idea.' : '');
        const now = Date.now();
        commitTutorHistory([
          ...tutorHistory,
          ...(studentText ? [{ role: 'student' as const, text: studentText, atMillis: now }] : []),
          { role: 'tutor' as const, text: res.text, atMillis: now }
        ]);
        setPromptInput('');
      }
      if (res.revisionPlan) setRevisionPlan(res.revisionPlan);
      if (res.generatedQuestions) setGeneratedQuestions(res.generatedQuestions);
      if (res.researchEvidence) {
        setResearchEvidence(res.researchEvidence);
        setEvidenceConflicts(detectEvidenceConflicts(res.researchEvidence));
      }
      if (res.citationAudit) {
        setCitedEvidenceIds(res.citationAudit.citedEvidenceIds);
        setUnknownEvidenceIds(res.citationAudit.unknownEvidenceIds);
        setClaimAudits(res.citationAudit.claimAudits);
        setUncitedClaimCount(res.citationAudit.uncitedClaimCount);
        setUnknownCitationClaimCount(res.citationAudit.unknownCitationClaimCount);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'AI assistant task failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="ai-assistant-title">
      <div className="modal-card" ref={dialogRef} tabIndex={-1}>
        <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
          <h3 id="ai-assistant-title" style={{ margin: 0 }}>{t(lang, 'aiAssistantTitle')}</h3>
          <button
            type="button"
            className="tab-btn"
            aria-label={ar ? 'إغلاق النافذة' : 'Close dialog'}
            onClick={() => {
              abortRef.current?.abort();
              setPromptInput('');
              onClose();
            }}
          >
            ×
          </button>
        </div>

        <div className="grid-2">
          <div>
            <label htmlFor="ai-action">{t(lang, 'aiAssistantActionLabel')}</label>
            <select id="ai-action" aria-label={t(lang, 'aiAssistantActionLabel')} value={action} onChange={(event) => {
              const nextAction = event.target.value as StudyAssistantAction;
              setAction(nextAction);
              if (nextAction === 'MULTI_SOURCE_RESEARCH') setScope('WORKSPACE');
              else if (action === 'MULTI_SOURCE_RESEARCH') setScope(book ? 'BOOK' : 'WORKSPACE');
            }}>
              {ACTIONS.map((a) => (
                <option key={a} value={a}>
                  {actionLabel(a)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="ai-scope">{t(lang, 'aiAssistantScopeLabel')}</label>
            <select id="ai-scope" aria-label={t(lang, 'aiAssistantScopeLabel')} value={scope} onChange={(e) => setScope(e.target.value as 'BOOK' | 'CHAPTER' | 'PAGE' | 'WORKSPACE')}>
              <option value="BOOK" disabled={!book}>{book ? book.title : ar ? 'الكتاب المحدد' : 'Selected book'}</option>
              {action === 'MULTI_SOURCE_RESEARCH' ? (
                <option value="WORKSPACE">{ar ? `كل المكتبة (${books.length} كتاب)` : `Entire library (${books.length} books)`}</option>
              ) : (
                <>
                  <option value="CHAPTER">{ar ? 'فصل محدد' : 'Selected Chapter'}</option>
                  <option value="PAGE">{ar ? `الصفحة الحالية (${book?.currentPage ?? 1})` : `Current Page (${book?.currentPage ?? 1})`}</option>
                </>
              )}
            </select>
          </div>
        </div>

        {scope === 'CHAPTER' && book && book.chapters.length > 0 && (
          <select aria-label={ar ? 'فصل محدد' : 'Selected Chapter'} value={selectedChapter} onChange={(e) => setSelectedChapter(Number(e.target.value))}>
            {book.chapters.map((c) => (
              <option key={c.id} value={c.chapterNumber}>
                Ch.{c.chapterNumber}: {c.title}
              </option>
            ))}
          </select>
        )}

        {action === 'CONFIGURABLE_SUMMARY' && (
          <div>
            <label htmlFor="ai-summary-depth">{t(lang, 'aiAssistantSummaryDepth')}</label>
            <select id="ai-summary-depth" aria-label={t(lang, 'aiAssistantSummaryDepth')} value={summaryLevel} onChange={(e) => setSummaryLevel(e.target.value as SummaryDetailLevel)}>
              <option value="BRIEF">{ar ? 'موجز سريع' : 'Brief'}</option>
              <option value="STANDARD">{ar ? 'قياسي متوازن' : 'Standard'}</option>
              <option value="DEEP">{ar ? 'تحليل معمق' : 'Deep Analysis'}</option>
              <option value="EXAM_REVISION">{ar ? 'مراجعة اختبار' : 'Exam Revision Sheet'}</option>
            </select>
          </div>
        )}

        {action === 'SOCRATIC_TUTOR' && (
          <div>
            <label htmlFor="tutor-approach">{ar ? 'طريقة الشرح لهذه الجلسة' : 'Teaching approach for this session'}</label>
            <select id="tutor-approach" value={tutorApproach} onChange={(event) => onTutorApproachChange(event.target.value as TutorApproach)}>
              <option value="SOCRATIC">{ar ? 'أسئلة سقراطية' : 'Socratic questions'}</option>
              <option value="STEP_BY_STEP">{ar ? 'خطوة بخطوة' : 'Step by step'}</option>
              <option value="EXAMPLES">{ar ? 'أمثلة وتشبيهات أولاً' : 'Examples and analogies first'}</option>
              <option value="EXPLAIN_SIMPLY">{ar ? 'اشرح ببساطة' : 'Explain simply'}</option>
              <option value="EXAM_PREP">{ar ? 'استعداد للاختبار' : 'Exam preparation'}</option>
              <option value="MISCONCEPTION_CORRECTION">{ar ? 'تصحيح مفهوم خاطئ' : 'Correct a misconception'}</option>
              <option value="COMPARE_CONCEPTS">{ar ? 'قارن بين مفهومين' : 'Compare concepts'}</option>
              <option value="RESEARCH_ASSISTANCE">{ar ? 'إرشاد بحثي' : 'Research assistance'}</option>
            </select>
            <p className="muted">{ar ? 'يمكنك تغييره في أي وقت. يُحفظ الاختيار محلياً ضمن مساحة العمل، ولا يُرفع أو يُستخدم للتتبع.' : 'Change this at any time. The preference stays in this local workspace; it is not uploaded or used for tracking.'}</p>
            {tutorHistory.length > 0 && (
              <div className="row-wrap" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="badge">{ar ? `محادثة محفوظة محلياً (${tutorHistory.length} رسالة)` : `Saved locally (${tutorHistory.length} messages)`}</span>
                <button type="button" className="btn secondary" onClick={() => commitTutorHistory([])}>
                  {ar ? 'محادثة جديدة' : 'New conversation'}
                </button>
              </div>
            )}
          </div>
        )}

        <textarea
          rows={3}
          value={promptInput}
          onChange={(e) => setPromptInput(e.target.value)}
          placeholder={action === 'MULTI_SOURCE_RESEARCH'
            ? ar ? 'ما السؤال الذي تريد بحثه عبر كتبك؟' : 'What question should I research across your books?'
            : action === 'SOCRATIC_TUTOR'
              ? tutorHistory.length > 0
                ? ar ? 'اكتب إجابتك أو طريقة تفكيرك...' : 'Share your answer or reasoning...'
                : ar ? 'ما الفكرة التي تريد فهمها؟' : 'What idea would you like to understand?'
              : t(lang, 'aiAssistantPromptPlaceholder')}
        />

        {action === 'COMPARE_CONCEPTS' && (
          <input
            value={compareInput}
            onChange={(e) => setCompareInput(e.target.value)}
            placeholder={t(lang, 'aiAssistantComparePlaceholder')}
          />
        )}

        <div className="row-wrap">
          <button type="button" className="btn" disabled={busy} onClick={runTask}>
            {busy ? '...' : t(lang, 'aiAssistantRunBtn')}
          </button>
          {busy && (
            <button type="button" className="btn danger" onClick={() => abortRef.current?.abort()}>
              {t(lang, 'aiAssistantCancelBtn')}
            </button>
          )}
        </div>

        {errorMsg && <p className="badge warn">{errorMsg}</p>}
        {action === 'SOCRATIC_TUTOR' && tutorHistory.length > 0 && (
          <section className="tutor-transcript" aria-label={ar ? 'جلسة التدريس' : 'Tutoring session'} role="log" aria-live="polite">
            {tutorHistory.map((turn, index) => (
              <article className="passage-card" key={`${index}-${turn.role}`}>
                <strong>{turn.role === 'student' ? (ar ? 'أنت' : 'You') : (ar ? 'سُورا' : 'SŌRA Tutor')}</strong>
                <p style={{ whiteSpace: 'pre-wrap', marginBottom: 0 }}>{turn.text}</p>
              </article>
            ))}
            {(() => {
              const lastTutorTurn = [...tutorHistory].reverse().find((turn) => turn.role === 'tutor');
              const lastStudentTurn = [...tutorHistory].reverse().find((turn) => turn.role === 'student');
              if (!lastTutorTurn) return null;
              return (
                <button type="button" className="btn secondary" onClick={() => saveFinding(lastStudentTurn?.text ?? '', lastTutorTurn.text, [])}>
                  {ar ? 'حفظ آخر شرح في الملاحظات' : 'Save last explanation to Notes'}
                </button>
              );
            })()}
          </section>
        )}
        {replyText && action !== 'SOCRATIC_TUTOR' && (
          <>
            <pre style={{ whiteSpace: 'pre-wrap', margin: 0, fontFamily: 'inherit' }}>{replyText}</pre>
            <div className="row-wrap">
              <button type="button" className="btn secondary" onClick={() => saveFinding(promptInput.trim(), replyText)}>
                {ar ? 'حفظ النتيجة في الملاحظات' : 'Save finding to Notes'}
              </button>
              {researchEvidence && researchEvidence.length > 0 && (
                <span className="muted">{ar ? `${researchEvidence.length} مقطع مصدر سيُربط بالملاحظة.` : `${researchEvidence.length} source passage(s) will be linked.`}</span>
              )}
            </div>
          </>
        )}
        {saveStatus && <p className="badge ok" role="status">{saveStatus}</p>}

        {revisionPlan && (
          <div className="passage-card">
            {revisionPlan.steps.map((st, idx) => (
              <div key={idx} style={{ marginBottom: 6 }}>
                <strong>
                  {st.dayLabel} • {st.topic} ({st.durationMinutes}m)
                </strong>
                <div className="muted">{st.goal}</div>
              </div>
            ))}
            <div className="row-wrap">
              <button type="button" className="btn" onClick={() => onApplyRevisionPlan(revisionPlan)}>
                {t(lang, 'aiAssistantApplyPlanBtn')}
              </button>
              <button type="button" className="btn secondary" onClick={() => onExportRevisionPlanPdf(revisionPlan)}>
                {t(lang, 'aiAssistantExportPlanBtn')}
              </button>
            </div>
          </div>
        )}

        {generatedQuestions && generatedQuestions.length > 0 && (
          <div className="row-wrap">
            <button type="button" className="btn" onClick={() => onAddGeneratedQuestions(generatedQuestions)}>
              {t(lang, 'aiAssistantAddQuestionsBtn')} ({generatedQuestions.length})
            </button>
            <button
              type="button"
              className="btn secondary"
              onClick={() => {
                const created = onAddQuestionsAsFlashcards(generatedQuestions);
                setSaveStatus(created > 0
                  ? (ar ? `أُضيفت ${created} بطاقة مراجعة مرتبطة بالأسئلة.` : `Added ${created} review card(s) linked to these questions.`)
                  : (ar ? 'كل الأسئلة لها بطاقات مطابقة بالفعل.' : 'Matching review cards already exist for these questions.'));
              }}
            >
              {ar ? 'إنشاء بطاقات مراجعة' : 'Create review cards'}
            </button>
          </div>
        )}

        {evidenceConflicts.length > 0 && (
          <section className="evidence-conflicts" aria-label={ar ? 'تعارات محتملة بين المصادر' : 'Possible source conflicts'}>
            <h4 style={{ margin: 0 }}>
              {ar ? 'تعارات محتملة بين المصادر' : 'Possible source conflicts'}
            </h4>
            <p className="muted" style={{ margin: 0 }}>
              {ar
                ? 'إشارات لفظية أولية للمراجعة؛ لا تعني أن أحد المصادر خاطئ. قد يرجع التعارض إلى اختلاف التعريف أو التوقيت أو النطاق.'
                : 'Lexical triage signals for review; neither source is declared wrong. Definitions, dates, or scope may explain the difference.'}
            </p>
            {evidenceConflicts.map((conflict) => (
              <article className="evidence-conflict" key={conflict.id}>
                <div className="row-wrap">
                  <span className="badge warn">{conflictLabel(conflict.signal)}</span>
                  <span className="badge">{conflictConfidenceLabel(conflict.confidence)}</span>
                </div>
                {conflict.sharedTerms.length > 0 && (
                  <p className="muted" style={{ margin: 0 }}>
                    {ar ? 'مفاهيم مشتركة' : 'Shared concepts'}: {conflict.sharedTerms.join(', ')}
                  </p>
                )}
                {([0, 1] as const).map((index) => (
                  <div className="evidence-conflict-claim" key={conflict.evidenceIds[index]}>
                    <button
                      type="button"
                      className="research-source-link"
                      onClick={() => {
                        const source = researchEvidence?.find((item) => item.id === conflict.evidenceIds[index]);
                        if (source) onOpenEvidence(source.bookId, source.pageNumber);
                      }}
                    >
                      [{conflict.evidenceIds[index]}] {conflict.bookTitles[index]}
                    </button>
                    <p>{index === 0 ? conflict.claimA : conflict.claimB}</p>
                  </div>
                ))}
              </article>
            ))}
          </section>
        )}

        {researchEvidence && (
          <section className="research-evidence" aria-label={ar ? 'الأدلة المسترجعة' : 'Retrieved evidence'}>
            <div className="row-wrap research-evidence-heading">
              <strong>{ar ? 'مقاطع المصدر' : 'Source passages'}</strong>
              <span className="muted">{researchEvidence.length} {ar ? 'مقاطع' : 'passages'}</span>
            </div>
            {unknownEvidenceIds.length > 0 && (
              <p className="badge warn" role="status">
                {ar
                  ? `إحالات غير موجودة في النتائج (${unknownCitationClaimCount} عبارة): ${unknownEvidenceIds.join(', ')}`
                  : `Unverified citation IDs in ${unknownCitationClaimCount} claim(s): ${unknownEvidenceIds.join(', ')}`}
              </p>
            )}
            {claimAudits.some((claim) => claim.support === 'WEAK_SUPPORT') && (
              <p className="badge warn" role="status">
                {ar
                  ? `${claimAudits.filter((claim) => claim.support === 'WEAK_SUPPORT').length} عبارة تحتاج تحققاً: تداخل لفظي ضعيف أو أرقام غير موجودة في المقاطع المُستشهد بها.`
                  : `${claimAudits.filter((claim) => claim.support === 'WEAK_SUPPORT').length} claim(s) need verification: weak lexical overlap or unverified figures in their cited passages.`}
              </p>
            )}
            {uncitedClaimCount > 0 && (
              <p className="badge" role="status">
                {ar
                  ? `${uncitedClaimCount} عبارة دون إحالة؛ راجع المصادر قبل الاعتماد عليها.`
                  : `${uncitedClaimCount} claim(s) have no citation; check the sources before relying on them.`}
              </p>
            )}
            {claimAudits.some((claim) => claim.support === 'WEAK_SUPPORT' || claim.support === 'UNCITED' || claim.support === 'UNKNOWN_CITATION') && (
              <details className="citation-review">
                <summary>{ar ? 'مراجعة العبارات التي تحتاج تحققاً' : 'Review claims needing verification'}</summary>
                {claimAudits
                  .filter((claim) => claim.support === 'WEAK_SUPPORT' || claim.support === 'UNCITED' || claim.support === 'UNKNOWN_CITATION')
                  .slice(0, 6)
                  .map((claim, index) => (
                    <p key={`${claim.support}_${index}`}>
                      <span className="badge">{claim.support === 'UNCITED'
                        ? (ar ? 'بلا إحالة' : 'UNCITED')
                        : claim.support === 'UNKNOWN_CITATION'
                          ? (ar ? 'إحالة غير معروفة' : 'UNKNOWN CITATION')
                          : (ar ? 'تحقق مطلوب' : 'VERIFY')}</span>{' '}
                      {claim.sentence}
                      {claim.matchedTerms.length > 0 && (
                        <span className="muted"> — {ar ? 'كلمات مشتركة' : 'shared terms'}: {claim.matchedTerms.join(', ')}</span>
                      )}
                      {claim.unverifiedNumbers.length > 0 && (
                        <span className="muted"> — {ar ? 'أرقام غير موجودة في المصدر' : 'figures not in cited passage'}: {claim.unverifiedNumbers.join(', ')}</span>
                      )}
                    </p>
                  ))}
              </details>
            )}
            {researchEvidence.length === 0 && (
              <p className="muted">{ar ? 'لم يتم العثور على أدلة مطابقة.' : 'No matching evidence passages were found.'}</p>
            )}
            {researchEvidence.map((source) => (
              <article className="research-source" key={source.id}>
                <div className="row-wrap research-source-heading">
                  <span className={citedEvidenceIds.includes(source.id) ? 'badge ok' : 'badge'}>[{source.id}]</span>
                  <button type="button" className="research-source-link" onClick={() => onOpenEvidence(source.bookId, source.pageNumber)}>
                    {source.bookTitle} · Ch.{source.chapterNumber} · p.{source.pageNumber}
                  </button>
                </div>
                <p>{source.excerpt}</p>
              </article>
            ))}
          </section>
        )}
      </div>
    </div>
  );
};
