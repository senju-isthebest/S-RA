import React from 'react';
import type {
  AdaptiveAction,
  AdaptiveLearningPlan,
  AdaptiveReasonCode,
  EvidenceConfidence
} from '../engine/adaptiveLearning';
import type { AppLanguage } from '../types/sora';

interface AdaptiveCoachProps {
  plan: AdaptiveLearningPlan;
  lang: AppLanguage;
  onPracticeTopic: (action: AdaptiveAction) => void;
  onReviewFlashcards: () => void;
  onOpenSource: (bookId: string, pageNumber: number) => void;
  onAskTutor: (prompt: string) => void;
}

const CONFIDENCE_LABEL: Record<EvidenceConfidence, [string, string]> = {
  NONE: ['No evidence', 'لا توجد أدلة'],
  LOW: ['Low confidence', 'ثقة منخفضة'],
  MODERATE: ['Moderate confidence', 'ثقة متوسطة'],
  HIGH: ['High confidence', 'ثقة عالية']
};

export const AdaptiveCoach: React.FC<AdaptiveCoachProps> = ({
  plan,
  lang,
  onPracticeTopic,
  onReviewFlashcards,
  onOpenSource,
  onAskTutor
}) => {
  const ar = lang === 'ar';
  const confidence = CONFIDENCE_LABEL[plan.overallConfidence];

  const reasonText = (code: AdaptiveReasonCode, count: number): string => {
    switch (code) {
      case 'UNRESOLVED_MISTAKES':
        return ar ? `${count} خطأ غير مُعالج` : `${count} unresolved mistake${count === 1 ? '' : 's'}`;
      case 'LOW_ACCURACY':
        return ar ? `دقة أقل من ٧٠٪ عبر ${count} محاولة` : `Accuracy below 70% across ${count} attempt${count === 1 ? '' : 's'}`;
      case 'STALE_PRACTICE':
        return ar ? `لا يوجد تدريب مسجل منذ ${count} يوماً` : `No recorded practice for ${count} day${count === 1 ? '' : 's'}`;
      case 'UNSEEN_QUESTIONS':
        return ar ? `${count} سؤالاً لم يُجرّب بعد` : `${count} question${count === 1 ? '' : 's'} never attempted`;
      case 'DUE_FLASHCARDS':
        return ar ? `${count} بطاقة مستحقة للمراجعة` : `${count} card${count === 1 ? '' : 's'} due for review`;
      case 'LIMITED_EVIDENCE':
        return ar ? `أدلة محدودة (${count} سؤالاً)` : `Limited evidence (${count} question${count === 1 ? '' : 's'})`;
      case 'RECENT_STRENGTH':
        return ar ? `أداء قوي مؤخراً (${count} محاولة)` : `Recent strength (${count} attempt${count === 1 ? '' : 's'})`;
      case 'RECENT_REGRESSION':
        return ar ? `تراجع في آخر ${count} محاولات مسجلة` : `Recent answers declined across the last ${count} recorded attempts`;
      default:
        return '';
    }
  };

  const actionLabel = (action: AdaptiveAction): string => {
    switch (action.kind) {
      case 'PRACTICE_QUESTIONS':
        return ar ? 'ابدأ تدريباً مستهدفاً' : 'Start targeted practice';
      case 'COLLECT_EVIDENCE':
        return ar ? 'جرّب أسئلة هذا الموضوع' : 'Try this topic’s questions';
      case 'REVIEW_FLASHCARDS':
        return ar ? 'راجع البطاقات المستحقة' : 'Review due cards';
      case 'READ_SOURCE':
        return ar ? 'افتح صفحة المصدر' : 'Open the source page';
      case 'ASK_TUTOR':
        return ar ? 'ناقش مع المدرّس' : 'Discuss with Tutor';
      default:
        return ar ? 'ابدأ' : 'Start';
    }
  };

  const onAction = (action: AdaptiveAction) => {
    switch (action.kind) {
      case 'PRACTICE_QUESTIONS':
      case 'COLLECT_EVIDENCE':
        onPracticeTopic(action);
        break;
      case 'REVIEW_FLASHCARDS':
        onReviewFlashcards();
        break;
      case 'READ_SOURCE':
        if (action.bookId) onOpenSource(action.bookId, action.sourcePage ?? 1);
        break;
      case 'ASK_TUTOR':
        onAskTutor(ar
          ? `ساعدني على تعميق فهمي لموضوع «${action.topic ?? action.bookTitle ?? ''}» في الكتاب «${action.bookTitle ?? ''}». اطرح عليّ سؤالاً واحداً في كل مرة، واستخدم المصدر للتحقق.`
          : `Help me deepen my understanding of "${action.topic ?? action.bookTitle ?? ''}" in "${action.bookTitle ?? ''}". Ask me one question at a time and use the source to check my reasoning.`);
        break;
    }
  };

  return (
    <section className="card adaptive-coach" aria-labelledby="adaptive-coach-title">
      <div className="row-wrap" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <p className="classroom-kicker">{ar ? 'توصيات مبنية على الأدلة' : 'EVIDENCE-BASED GUIDANCE'}</p>
          <h2 id="adaptive-coach-title" style={{ marginBlock: 4 }}>{ar ? 'مدرّب التعلّم التكيفي' : 'Adaptive Learning Coach'}</h2>
          <p className="muted" style={{ margin: 0 }}>
            {ar
              ? 'يستخدم نتائج الأسئلة والبطاقات المسجلة فقط، ويشرح سبب كل توصية.'
              : 'Uses only recorded question outcomes and review dates, and explains every recommendation.'}
          </p>
        </div>
        <span className={`badge ${plan.overallConfidence === 'HIGH' || plan.overallConfidence === 'MODERATE' ? 'ok' : 'warn'}`}>
          {ar ? confidence[1] : confidence[0]}
        </span>
      </div>

      <div className="adaptive-summary">
        <div className="kpi-box">
          <span className="muted">{ar ? 'إتقان موثّق' : 'Evidence-based mastery'}</span>
          <strong>{plan.overallMasteryPercent === null ? (ar ? 'أدلة غير كافية' : 'Not enough evidence') : `${plan.overallMasteryPercent}%`}</strong>
          <small className="muted">
            {plan.overallMasteryPercent === null
              ? (ar ? 'لن نعرض نسبة إتقان حتى تتوفر أسئلة ومحاولات كافية.' : 'No mastery score is shown until there are enough independent questions and attempts.')
              : (ar ? 'محسوبة من موضوعات ذات ثقة متوسطة أو عالية فقط.' : 'Calculated only from topics with moderate or high confidence.')}
          </small>
        </div>
        <div className="kpi-box">
          <span className="muted">{ar ? 'الأسئلة الممارسة' : 'Questions practiced'}</span>
          <strong>{plan.evidence.practicedQuestions}/{plan.evidence.totalQuestions}</strong>
          <small className="muted">{plan.evidence.totalAttempts} {ar ? 'محاولة مسجلة' : 'recorded attempts'}</small>
        </div>
        <div className="kpi-box">
          <span className="muted">{ar ? 'الموضوعات الموثقة' : 'Reliable topics'}</span>
          <strong>{plan.evidence.reliableTopics}</strong>
          <small className="muted">{plan.evidence.limitedEvidenceTopics} {ar ? 'موضوعاً بأدلة محدودة' : 'with limited evidence'}</small>
        </div>
      </div>

      {plan.reliabilityWarnings.length > 0 && (
        <ul className="adaptive-warnings" aria-label={ar ? 'ملاحظات موثوقية البيانات' : 'Data reliability notes'}>
          {plan.reliabilityWarnings.map((warning) => (
            <li key={warning.code}>
              {warning.code === 'NO_EVIDENCE'
                ? (ar ? 'لم تُسجّل أي إجابات أسئلة بعد؛ التوصيات الحالية تغطي أسئلة لم تُجرّب.' : 'No question answers have been recorded yet; current suggestions cover unattempted questions.')
                : warning.code === 'LIMITED_EVIDENCE'
                  ? (ar ? 'الأدلة أقل من الحد اللازم لحكم موثوق على الإتقان. جرّب أسئلة إضافية ضمن الموضوع.' : 'Evidence is below the threshold for a reliable mastery judgement. Try more questions in the topic.')
                  : (ar ? 'بعض المحاولات القديمة لا تحمل طابعاً زمنياً؛ لا تُعامل كنشاط حديث.' : 'Some legacy attempts have no timestamp; they are not treated as recent activity.')}
            </li>
          ))}
        </ul>
      )}

      <h3>{ar ? 'الأولويات التالية' : 'Focus next'}</h3>
      {plan.priorities.length === 0 ? (
        <p className="muted">
          {ar
            ? 'لا توجد أدلة كافية بعد. أضف أسئلة أو جرّب اختباراً قصيراً لتفعيل التوصيات.'
            : 'There is not enough evidence yet. Add questions or try a short exam to activate recommendations.'}
        </p>
      ) : (
        <div className="adaptive-priority-list">
          {plan.priorities.map((action) => (
            <article className="adaptive-priority" key={action.id}>
              <div className="adaptive-priority-main">
                <div>
                  <strong>{action.topic ?? action.bookTitle ?? (ar ? 'مراجعة عامة' : 'General review')}</strong>
                  <p className="muted">
                    {action.bookTitle && action.topic ? `${action.bookTitle} · ` : ''}
                    {action.chapterNumber ? (ar ? `الفصل ${action.chapterNumber}` : `Chapter ${action.chapterNumber}`) : ''}
                  </p>
                </div>
                <span className="badge">{ar ? `أولوية ${Math.round(action.priorityScore)}` : `Priority ${Math.round(action.priorityScore)}`}</span>
              </div>
              <ul className="adaptive-reasons">
                {action.reasons.map((reason) => (
                  <li key={`${action.id}_${reason.code}`}>{reasonText(reason.code, reason.count)}</li>
                ))}
              </ul>
              <div className="row-wrap adaptive-priority-footer">
                <span className="muted">
                  {action.evidence.accuracyPercent === null
                    ? (ar ? 'لا توجد دقة مقاسة بعد' : 'No measured accuracy yet')
                    : `${ar ? 'الدقة' : 'Accuracy'} ${action.evidence.accuracyPercent}% · ${action.evidence.attempts} ${ar ? 'محاولة' : 'attempts'} · ${action.evidence.distinctQuestions} ${ar ? 'سؤالاً' : 'questions'}`}
                  {' · '}
                  {ar ? 'الصعوبة المقترحة' : 'Suggested difficulty'}: {action.recommendedDifficulty}
                </span>
                <button type="button" className="btn secondary" onClick={() => onAction(action)}>
                  {actionLabel(action)}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      <p className="universe-method-note">
        {ar
          ? 'لا تُستخدم القراءة أو مجرد فتح الصفحات كدليل على الإتقان. تقيس التوصيات الإجابات المسجلة، والأخطاء غير المعالجة، وتواريخ المراجعة فقط.'
          : 'Reading position or opening pages is not treated as mastery evidence. Recommendations use recorded answers, unresolved mistakes, and review dates only.'}
      </p>
    </section>
  );
};
