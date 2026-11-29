import React, { useRef, useState } from 'react';
import type { StudyAnalyticsReport } from '../engine/analyticsEngine';
import {
  runStudyAssistant,
  type RevisionPlanResult,
  type StudyAssistantAction,
  type SummaryDetailLevel
} from '../ai/studyAssistant';
import { t } from '../i18n/translations';
import type { AiProviderConfig, AppLanguage, Book, QuestionItem } from '../types/sora';

interface AiAssistantPanelProps {
  open: boolean;
  onClose: () => void;
  lang: AppLanguage;
  book?: Book;
  aiConfig: AiProviderConfig;
  runtimeGeminiKey: string;
  localOnlyPrivacyMode: boolean;
  analytics: StudyAnalyticsReport;
  questions: QuestionItem[];
  onApplyRevisionPlan: (plan: RevisionPlanResult) => void;
  onAddGeneratedQuestions: (qs: QuestionItem[]) => void;
  onExportRevisionPlanPdf: (plan: RevisionPlanResult) => void;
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
  'SESSION_COACHING'
];

export const AiAssistantPanel: React.FC<AiAssistantPanelProps> = ({
  open,
  onClose,
  lang,
  book,
  aiConfig,
  runtimeGeminiKey,
  localOnlyPrivacyMode,
  analytics,
  questions,
  onApplyRevisionPlan,
  onAddGeneratedQuestions,
  onExportRevisionPlanPdf
}) => {
  const [action, setAction] = useState<StudyAssistantAction>('QA');
  const [summaryLevel, setSummaryLevel] = useState<SummaryDetailLevel>('STANDARD');
  const [scope, setScope] = useState<'BOOK' | 'CHAPTER' | 'PAGE'>('BOOK');
  const [selectedChapter, setSelectedChapter] = useState<number>(book?.chapters[0]?.chapterNumber ?? 1);
  const [promptInput, setPromptInput] = useState('');
  const [compareInput, setCompareInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [revisionPlan, setRevisionPlan] = useState<RevisionPlanResult | null>(null);
  const [generatedQuestions, setGeneratedQuestions] = useState<QuestionItem[] | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const abortRef = useRef<AbortController | null>(null);

  if (!open) return null;

  const ar = lang === 'ar';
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
      SESSION_COACHING: ['Study Session Coaching', 'توجيه جلسة المذاكرة']
    };
    return ar ? labels[act][1] : labels[act][0];
  };

  const runTask = async () => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setBusy(true);
    setErrorMsg('');
    setReplyText('');
    setRevisionPlan(null);
    setGeneratedQuestions(null);
    try {
      const res = await runStudyAssistant(
        {
          action,
          book,
          chapterNumber: scope === 'CHAPTER' ? selectedChapter : undefined,
          pageNumber: scope === 'PAGE' ? book?.currentPage : undefined,
          userPrompt: promptInput.trim(),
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
        ctrl.signal
      );
      setReplyText(`${res.text}\n\n(${res.provider} • ${res.model})`);
      if (res.revisionPlan) setRevisionPlan(res.revisionPlan);
      if (res.generatedQuestions) setGeneratedQuestions(res.generatedQuestions);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'AI assistant task failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={t(lang, 'aiAssistantTitle')}>
      <div className="modal-card">
        <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
          <h3 style={{ margin: 0 }}>{t(lang, 'aiAssistantTitle')}</h3>
          <button
            type="button"
            className="tab-btn"
            onClick={() => {
              abortRef.current?.abort();
              onClose();
            }}
          >
            ×
          </button>
        </div>

        <div className="grid-2">
          <div>
            <label>{t(lang, 'aiAssistantActionLabel')}</label>
            <select value={action} onChange={(e) => setAction(e.target.value as StudyAssistantAction)}>
              {ACTIONS.map((a) => (
                <option key={a} value={a}>
                  {actionLabel(a)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label>{t(lang, 'aiAssistantScopeLabel')}</label>
            <select value={scope} onChange={(e) => setScope(e.target.value as 'BOOK' | 'CHAPTER' | 'PAGE')}>
              <option value="BOOK">{book ? book.title : ar ? 'كامل المساحة' : 'Entire Workspace'}</option>
              <option value="CHAPTER">{ar ? 'فصل محدد' : 'Selected Chapter'}</option>
              <option value="PAGE">{ar ? `الصفحة الحالية (${book?.currentPage ?? 1})` : `Current Page (${book?.currentPage ?? 1})`}</option>
            </select>
          </div>
        </div>

        {scope === 'CHAPTER' && book && book.chapters.length > 0 && (
          <select value={selectedChapter} onChange={(e) => setSelectedChapter(Number(e.target.value))}>
            {book.chapters.map((c) => (
              <option key={c.id} value={c.chapterNumber}>
                Ch.{c.chapterNumber}: {c.title}
              </option>
            ))}
          </select>
        )}

        {action === 'CONFIGURABLE_SUMMARY' && (
          <div>
            <label>{t(lang, 'aiAssistantSummaryDepth')}</label>
            <select value={summaryLevel} onChange={(e) => setSummaryLevel(e.target.value as SummaryDetailLevel)}>
              <option value="BRIEF">{ar ? 'موجز سريع' : 'Brief'}</option>
              <option value="STANDARD">{ar ? 'قياسي متوازن' : 'Standard'}</option>
              <option value="DEEP">{ar ? 'تحليل معمق' : 'Deep Analysis'}</option>
              <option value="EXAM_REVISION">{ar ? 'مراجعة اختبار' : 'Exam Revision Sheet'}</option>
            </select>
          </div>
        )}

        <textarea
          rows={3}
          value={promptInput}
          onChange={(e) => setPromptInput(e.target.value)}
          placeholder={t(lang, 'aiAssistantPromptPlaceholder')}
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
        {replyText && <pre style={{ whiteSpace: 'pre-wrap', margin: 0, fontFamily: 'inherit' }}>{replyText}</pre>}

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
          </div>
        )}
      </div>
    </div>
  );
};
