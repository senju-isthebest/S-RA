import React from 'react';
import type { AdaptiveAction } from '../engine/adaptiveLearning';
import {
  adaptiveActionForGap,
  type KnowledgeGap,
  type KnowledgeGapKind,
  type KnowledgeGapRadar as KnowledgeGapRadarData
} from '../engine/knowledgeGapRadar';
import type { AppLanguage } from '../types/sora';

interface KnowledgeGapRadarProps {
  radar: KnowledgeGapRadarData;
  lang: AppLanguage;
  onPracticeAction: (action: AdaptiveAction) => void;
  onReviewFlashcards: () => void;
  onOpenSource: (bookId: string, pageNumber: number) => void;
  onAskTutor: (prompt: string) => void;
  onResearchGap?: (gap: KnowledgeGap) => void;
}

export const KnowledgeGapRadar: React.FC<KnowledgeGapRadarProps> = ({
  radar,
  lang,
  onPracticeAction,
  onReviewFlashcards,
  onOpenSource,
  onAskTutor,
  onResearchGap
}) => {
  const ar = lang === 'ar';

  const kindLabel = (kind: KnowledgeGapKind): string => {
    const labels: Record<KnowledgeGapKind, [string, string]> = {
      REPEATED_MISTAKES: ['Repeated mistakes', 'أخطاء متكررة'],
      LOW_ACCURACY: ['Low measured accuracy', 'دقة مقاسة منخفضة'],
      UNATTEMPTED_CONCEPT: ['Unattempted concept', 'مفهوم لم يُجرّب'],
      STALE_REVIEW: ['Stale practice', 'مراجعة متأخرة'],
      WEAK_SOURCE_COVERAGE: ['Weak source coverage', 'تغطية مصدرية ضعيفة']
    };
    return ar ? labels[kind][1] : labels[kind][0];
  };

  const reasonText = (gap: KnowledgeGap): string => {
    switch (gap.kind) {
      case 'REPEATED_MISTAKES':
        return ar
          ? `${gap.evidence.unresolvedMistakes} أخطاء غير معالجة عبر ${gap.evidence.attempts} محاولة.`
          : `${gap.evidence.unresolvedMistakes} unresolved mistake(s) across ${gap.evidence.attempts} attempts.`;
      case 'LOW_ACCURACY':
        return ar
          ? `دقة ${gap.evidence.accuracyPercent ?? 0}٪ عبر ${gap.evidence.attempts} محاولة.`
          : `${gap.evidence.accuracyPercent ?? 0}% accuracy across ${gap.evidence.attempts} attempts.`;
      case 'UNATTEMPTED_CONCEPT':
        return ar ? 'لا توجد إجابات مسجلة لهذا المفهوم بعد.' : 'No recorded answers for this concept yet.';
      case 'STALE_REVIEW':
        return ar
          ? `آخر تدريب مسجل قبل ${gap.evidence.lastPracticedDaysAgo ?? 0} يوماً.`
          : `Last recorded practice ${gap.evidence.lastPracticedDaysAgo ?? 0} days ago.`;
      case 'WEAK_SOURCE_COVERAGE':
        return ar
          ? `المسترجع من المصدر ${gap.evidence.passageCount} مقاطع، وتغطية كلمات الاستعلام ${gap.evidence.queryCoveragePercent}٪؛ راجع الصياغة أو أضف مصادر.`
          : `Retrieval found ${gap.evidence.passageCount} passage(s) with ${gap.evidence.queryCoveragePercent}% query-term coverage; review wording or add sources.`;
      default:
        return '';
    }
  };

  const actionLabel = (gap: KnowledgeGap): string => {
    switch (gap.recommendedAction) {
      case 'PRACTICE': return ar ? 'ابدأ تدريباً' : 'Start practice';
      case 'READ_SOURCE': return ar ? 'افتح المصدر' : 'Open source';
      case 'ASK_TUTOR': return ar ? 'اسأل المدرّس' : 'Ask Tutor';
      case 'REVIEW_FLASHCARDS': return ar ? 'راجع البطاقات' : 'Review cards';
      default: return ar ? 'افتح' : 'Open';
    }
  };

  const runAction = (gap: KnowledgeGap) => {
    const action = adaptiveActionForGap(gap);
    if (action.kind === 'REVIEW_FLASHCARDS') {
      onReviewFlashcards();
    } else if (action.kind === 'READ_SOURCE') {
      onOpenSource(gap.bookId, gap.sourcePage ?? 1);
    } else if (action.kind === 'ASK_TUTOR') {
      onAskTutor(ar
        ? `اشرح مفهوم «${gap.topic}» من مصادري، وبيّن ما الذي لا تدعمه المصادر بوضوح.`
        : `Explain "${gap.topic}" using my sources and state clearly what they do not support.`);
    } else {
      onPracticeAction(action);
    }
  };

  const summaryItems: Array<[string, string, number]> = [
    [ar ? 'أخطاء متكررة' : 'Repeated mistakes', ar ? 'محاولات مسجلة' : 'recorded issues', radar.summary.repeatedMistakes],
    [ar ? 'مفاهيم لم تُجرّب' : 'Unattempted concepts', ar ? 'تغطية مفقودة' : 'coverage gaps', radar.summary.unattemptedConcepts],
    [ar ? 'تغطية مصدرية ضعيفة' : 'Weak source coverage', ar ? 'مصادر للمراجعة' : 'sources to review', radar.summary.weakSourceCoverage],
    [ar ? 'مراجعات متأخرة' : 'Stale reviews', ar ? 'موضوعات' : 'topics', radar.summary.staleReviews]
  ];

  return (
    <section className="card gap-radar" aria-labelledby="gap-radar-title">
      <p className="classroom-kicker">{ar ? 'رادار فجوات المعرفة' : 'KNOWLEDGE GAP RADAR'}</p>
      <h2 id="gap-radar-title" style={{ marginBlock: 4 }}>
        {ar ? 'رادار فجوات المعرفة' : 'Knowledge Gap Radar'}
      </h2>
      <p className="muted" style={{ margin: 0 }}>
        {ar
          ? 'يجمع نتائجك المسجلة مع قوة تغطية مصادرك المحلية. التغطية الضعيفة تعني الحاجة للمراجعة، لا أن المعلومة خاطئة.'
          : 'Combines recorded outcomes with local source coverage. Weak coverage means review is needed, not that the information is wrong.'}
      </p>

      <div className="kpi-grid gap-radar-summary">
        {summaryItems.map(([label, note, count]) => (
          <div className="kpi-box" key={label}>
            <span className="muted">{label}</span>
            <strong>{count}</strong>
            <small className="muted">{note}</small>
          </div>
        ))}
      </div>

      {radar.gaps.length === 0 ? (
        <p className="muted">
          {ar
            ? 'لا توجد فجوات واضحة في الأدلة المسجلة أو تغطية المصادر حالياً. أضف أسئلة أو مصادر لتوسيع الفحص.'
            : 'No clear gaps in recorded evidence or source coverage right now. Add questions or sources to broaden the check.'}
        </p>
      ) : (
        <div className="gap-radar-list">
          {radar.gaps.map((gap) => (
            <article className="gap-item" key={gap.id}>
              <div className="gap-item-main">
                <div>
                  <strong>{gap.topic}</strong>
                  <p className="muted" style={{ margin: 0 }}>
                    {gap.bookTitle} · {ar ? `الفصل ${gap.chapterNumber}` : `Chapter ${gap.chapterNumber}`}
                  </p>
                </div>
                <div className="row-wrap">
                  <span className="badge warn">{kindLabel(gap.kind)}</span>
                  <span className="badge">
                    {gap.confidence === 'NONE'
                      ? (ar ? 'لا توجد أدلة كافية' : 'No evidence yet')
                      : ar ? `ثقة ${gap.confidence}` : `${gap.confidence} confidence`}
                  </span>
                </div>
              </div>
              <p style={{ margin: 0 }}>{reasonText(gap)}</p>
              <div className="row-wrap gap-item-footer">
                <span className="muted">
                  {ar ? 'الأولوية' : 'Priority'} {Math.round(gap.priorityScore)}
                  {gap.evidence.accuracyPercent !== null && ` · ${ar ? 'الدقة' : 'Accuracy'} ${gap.evidence.accuracyPercent}%`}
                </span>
                <div className="row-wrap">
                  {onResearchGap && (
                    <button type="button" className="btn secondary" onClick={() => onResearchGap(gap)}>
                      {ar ? 'ابحث في المصادر' : 'Research sources'}
                    </button>
                  )}
                  <button type="button" className="btn secondary" onClick={() => runAction(gap)}>
                    {actionLabel(gap)}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <p className="universe-method-note">
        {ar
          ? 'القراءة وحدها لا تُعد إتقاناً، وضعف الاسترجاع لا يُعد دليلاً على غياب المفهوم. تُستخدم الأدلة المسجلة والمصادر المحلية فقط.'
          : 'Reading alone is not mastery, and weak retrieval is not proof that a concept is absent. Only recorded evidence and local sources are used.'}
      </p>
    </section>
  );
};
