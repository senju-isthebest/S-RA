import React, { useState } from 'react';
import type { StudyAnalyticsReport } from '../engine/analyticsEngine';
import type { AdaptiveAction, AdaptiveLearningPlan } from '../engine/adaptiveLearning';
import type { KnowledgeGapRadar as KnowledgeGapRadarData } from '../engine/knowledgeGapRadar';
import { AdaptiveCoach } from './AdaptiveCoach';
import { KnowledgeGapRadar } from './KnowledgeGapRadar';
import { t } from '../i18n/translations';
import type { AppLanguage, Book, PlannerTask } from '../types/sora';

interface AnalyticsSectionProps {
  report: StudyAnalyticsReport;
  adaptivePlan: AdaptiveLearningPlan;
  gapRadar: KnowledgeGapRadarData;
  books: Book[];
  tasks: PlannerTask[];
  lang: AppLanguage;
  onLogFocusSession: (minutes: number, goal: string, bookId?: string) => void;
  onToggleTask: (taskId: string) => void;
  onOpenExportModal: () => void;
  onOpenAiAssistant: () => void;
  onOpenFlashcards: () => void;
  onPracticeWeakTopic: (topic: StudyAnalyticsReport['weakTopics'][number]) => void;
  onPracticeAdaptiveTopic: (action: AdaptiveAction) => void;
  onOpenSource: (bookId: string, pageNumber: number) => void;
  onAskTutor: (prompt: string) => void;
  onResearchGap?: (gap: KnowledgeGapRadarData['gaps'][number]) => void;
}

export const AnalyticsSection: React.FC<AnalyticsSectionProps> = ({
  report,
  adaptivePlan,
  gapRadar,
  books,
  tasks,
  lang,
  onLogFocusSession,
  onToggleTask,
  onOpenExportModal,
  onOpenAiAssistant,
  onOpenFlashcards,
  onPracticeWeakTopic,
  onPracticeAdaptiveTopic,
  onOpenSource,
  onAskTutor,
  onResearchGap
}) => {
  const [rangeMode, setRangeMode] = useState<'7D' | '4W'>('7D');
  const [selectedDayIdx, setSelectedDayIdx] = useState<number | null>(null);
  const [selectedExamIdx, setSelectedExamIdx] = useState<number | null>(null);
  const [focusMinutes, setFocusMinutes] = useState(25);
  const [focusGoal, setFocusGoal] = useState('');
  const [focusBookId, setFocusBookId] = useState(books[0]?.id ?? '');

  const ar = lang === 'ar';

  const recText = (code: string, arg = '', count = 0): string => {
    switch (code) {
      case 'START_FIRST_BOOK':
        return ar ? 'ارفع أو استورد كتابك الأول لتبدأ التحليلات.' : 'Import your first textbook to unlock analytics.';
      case 'LOG_TIMED_STUDY':
        return ar ? 'سجل جلسة تركيز مدروسة لتفعيل الخط الزمني للنشاط.' : 'Record a study focus session to activate timeline tracking.';
      case 'REVIEW_WEAK_TOPICS':
        return ar ? `راجع الموضوع الأضعف: ${arg} (${count} خطأ).` : `Review weak topic: ${arg} (${count} mistake(s)).`;
      case 'DUE_FLASHCARDS':
        return ar ? `لديك ${count} بطاقة استذكار مستحقة للمراجعة.` : `You have ${count} spaced-repetition card(s) due.`;
      case 'OVERDUE_TASKS':
        return ar ? `لديك ${count} مهام متأخرة تتطلب الإنجاز.` : `You have ${count} overdue study task(s).`;
      case 'EXAM_SCORE_DROP':
        return ar ? 'انخفضت نتائج اختباراتك الأخيرة مقارنة بالفترة السابقة؛ راجع الأخطاء.' : 'Recent exam average dipped vs prior period; review mistakes.';
      default:
        return ar ? 'حافظ على وتيرة التقدم المنتظم واستمر في المراجعة.' : 'Great momentum—keep up consistent practice and review.';
    }
  };

  const dailyBars = report.dailyActivity;
  const weeklyBars = report.weeklyActivity;
  const maxDailyMetric = Math.max(
    1,
    ...dailyBars.map((d) => Math.max(d.studyMinutes, d.totalEvents * 10))
  );
  const maxWeeklyMetric = Math.max(
    1,
    ...weeklyBars.map((w) => Math.max(w.studyMinutes, w.totalEvents * 10))
  );

  return (
    <div style={{ display: 'grid', gap: '1rem' }}>
      <div className="card">
        <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
          <h2 style={{ margin: 0 }}>{t(lang, 'analyticsTitle')}</h2>
          <div className="row-wrap">
            <button type="button" className="btn secondary" onClick={onOpenAiAssistant}>
              {t(lang, 'aiAssistantTitle')}
            </button>
            <button type="button" className="btn" onClick={onOpenExportModal}>
              {t(lang, 'exportPdfBtn')}
            </button>
          </div>
        </div>

        <div className="kpi-grid">
          <div className="kpi-box">
            <span className="muted">{ar ? 'التقدم العام' : 'Overall Progress'}</span>
            <strong>{report.overallProgressPercent}%</strong>
          </div>
          <div className="kpi-box">
            <span className="muted">{ar ? 'موضع القراءة المحفوظ' : 'Saved Reader Position'}</span>
            <strong>
              {report.readerPositionPageSum}/{report.totalPagesCount}
            </strong>
          </div>
          <div className="kpi-box">
            <span className="muted">{ar ? 'دقة الأسئلة' : 'Question Accuracy'}</span>
            <strong>{report.hasAttemptedQuestions ? `${report.questionAccuracyPercent}%` : '—'}</strong>
          </div>
          <div className="kpi-box">
            <span className="muted">{ar ? 'معدل الاختبارات' : 'Exam Average'}</span>
            <strong>{report.submittedExamsCount > 0 ? `${report.avgExamScorePercent}%` : '—'}</strong>
          </div>
          <div className="kpi-box">
            <span className="muted">{ar ? 'دقائق التركيز' : 'Focus Time'}</span>
            <strong>{report.totalRecordedFocusMinutes}m</strong>
          </div>
          <div className="kpi-box">
            <span className="muted">{ar ? 'السلسلة الموثقة' : 'Verified Streak'}</span>
            <strong>{report.isStreakVerifiedFromHistory ? `${report.reliableStreakDays}d` : '—'}</strong>
          </div>
        </div>
      </div>

      <AdaptiveCoach
        plan={adaptivePlan}
        lang={lang}
        onPracticeTopic={onPracticeAdaptiveTopic}
        onReviewFlashcards={onOpenFlashcards}
        onOpenSource={onOpenSource}
        onAskTutor={onAskTutor}
      />

      <KnowledgeGapRadar
        radar={gapRadar}
        lang={lang}
        onPracticeAction={onPracticeAdaptiveTopic}
        onReviewFlashcards={onOpenFlashcards}
        onOpenSource={onOpenSource}
        onAskTutor={onAskTutor}
        onResearchGap={onResearchGap}
      />

      <section className="grid-2">
        <div className="card">
          <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
            <h3 style={{ margin: 0 }}>{t(lang, 'analyticsActivityChart')}</h3>
            <div className="row-wrap">
              <button
                type="button"
                className={`tab-btn ${rangeMode === '7D' ? 'active' : ''}`}
                onClick={() => {
                  setRangeMode('7D');
                  setSelectedDayIdx(null);
                }}
              >
                {t(lang, 'analyticsRange7d')}
              </button>
              <button
                type="button"
                className={`tab-btn ${rangeMode === '4W' ? 'active' : ''}`}
                onClick={() => {
                  setRangeMode('4W');
                  setSelectedDayIdx(null);
                }}
              >
                {t(lang, 'analyticsRange4w')}
              </button>
            </div>
          </div>

          {!report.hasReliableTimelineData ? (
            <p className="muted">{t(lang, 'analyticsEmptyActivity')}</p>
          ) : (
            <>
              <svg viewBox="0 0 360 150" className="chart-svg" role="img" aria-label={t(lang, 'analyticsActivityChart')}>
                {(rangeMode === '7D' ? dailyBars : weeklyBars).map((pt, idx) => {
                  const arr = rangeMode === '7D' ? dailyBars : weeklyBars;
                  const maxVal = rangeMode === '7D' ? maxDailyMetric : maxWeeklyMetric;
                  const metric = pt.studyMinutes > 0 ? pt.studyMinutes : pt.totalEvents * 10;
                  const barW = 300 / Math.max(1, arr.length);
                  const h = Math.max(6, Math.round((metric / maxVal) * 95));
                  const x = 24 + idx * barW + barW * 0.18;
                  const y = 115 - h;
                  const label = 'label' in pt ? pt.label : pt.weekLabel;
                  return (
                    <g key={idx} style={{ cursor: 'pointer' }} onClick={() => setSelectedDayIdx(idx)}>
                      <rect
                        x={x}
                        y={y}
                        width={Math.max(12, barW * 0.64)}
                        height={h}
                        rx={5}
                        fill={selectedDayIdx === idx ? 'var(--success)' : 'var(--primary)'}
                      />
                      <text x={x + barW * 0.32} y={136} fontSize="10" fill="var(--muted)" textAnchor="middle">
                        {label.slice(0, 7)}
                      </text>
                    </g>
                  );
                })}
              </svg>
              {selectedDayIdx !== null && (
                <div className="passage-card">
                  {rangeMode === '7D' && dailyBars[selectedDayIdx] ? (
                    <span>
                      <strong>{dailyBars[selectedDayIdx].dateKey}</strong> — {dailyBars[selectedDayIdx].studyMinutes}m •{' '}
                      {dailyBars[selectedDayIdx].totalEvents} {ar ? 'أحداث' : 'events'} •{' '}
                      {dailyBars[selectedDayIdx].questionsPracticed} {ar ? 'أسئلة تمت ممارستها' : 'questions practiced'}
                    </span>
                  ) : (
                    weeklyBars[selectedDayIdx] && (
                      <span>
                        <strong>{weeklyBars[selectedDayIdx].weekLabel}</strong> ({weeklyBars[selectedDayIdx].startDateKey} –{' '}
                        {weeklyBars[selectedDayIdx].endDateKey}) — {weeklyBars[selectedDayIdx].studyMinutes}m •{' '}
                        {weeklyBars[selectedDayIdx].totalEvents} {ar ? 'أحداث' : 'events'} •{' '}
                        {weeklyBars[selectedDayIdx].questionsPracticed} {ar ? 'أسئلة تمت ممارستها' : 'questions practiced'}
                      </span>
                    )
                  )}
                </div>
              )}
            </>
          )}
        </div>

        <div className="card">
          <h3 style={{ margin: 0 }}>{t(lang, 'analyticsExamChart')}</h3>
          {report.examHistory.length === 0 ? (
            <p className="muted">{t(lang, 'analyticsEmptyExams')}</p>
          ) : (
            <>
              <svg viewBox="0 0 360 150" className="chart-svg" role="img" aria-label={t(lang, 'analyticsExamChart')}>
                <line x1="25" y1="20" x2="340" y2="20" stroke="var(--border)" strokeDasharray="3 3" />
                <line x1="25" y1="70" x2="340" y2="70" stroke="var(--border)" strokeDasharray="3 3" />
                <line x1="25" y1="120" x2="340" y2="120" stroke="var(--border)" />
                <polyline
                  fill="none"
                  stroke="var(--success)"
                  strokeWidth="2.5"
                  points={report.examHistory
                    .map((pt, i) => {
                      const x = report.examHistory.length === 1 ? 180 : 30 + (i / (report.examHistory.length - 1)) * 300;
                      const y = 120 - (Math.max(0, Math.min(100, pt.percentage)) / 100) * 100;
                      return `${x},${y}`;
                    })
                    .join(' ')}
                />
                {report.examHistory.map((pt, i) => {
                  const x = report.examHistory.length === 1 ? 180 : 30 + (i / (report.examHistory.length - 1)) * 300;
                  const y = 120 - (Math.max(0, Math.min(100, pt.percentage)) / 100) * 100;
                  return (
                    <circle
                      key={pt.examId}
                      cx={x}
                      cy={y}
                      r={selectedExamIdx === i ? 6 : 4.5}
                      fill={selectedExamIdx === i ? 'var(--warning)' : 'var(--primary)'}
                      stroke="var(--surface)"
                      strokeWidth="1.5"
                      style={{ cursor: 'pointer' }}
                      onClick={() => setSelectedExamIdx(i)}
                    />
                  );
                })}
              </svg>
              {selectedExamIdx !== null && report.examHistory[selectedExamIdx] && (
                <div className="passage-card">
                  <strong>{report.examHistory[selectedExamIdx].title}</strong> —{' '}
                  {report.examHistory[selectedExamIdx].percentage}% ({report.examHistory[selectedExamIdx].score}/
                  {report.examHistory[selectedExamIdx].totalMarks})
                </div>
              )}
            </>
          )}
        </div>
      </section>

      <section className="grid-2">
        <div className="card">
          <h3>{t(lang, 'analyticsPeriodComp')}</h3>
          {!report.periodComparison.hasComparableActivity ? (
            <p className="muted">{t(lang, 'analyticsEmptyComparison')}</p>
          ) : (
            <div className="kpi-grid">
              <div className="kpi-box">
                <span className="muted">{ar ? 'آخر 7 أيام' : 'Recent 7d'}</span>
                <strong>
                  {report.periodComparison.recentStudyMinutes}m ({report.periodComparison.recentEventsCount}{' '}
                  {ar ? 'نشاط' : 'events'})
                </strong>
              </div>
              <div className="kpi-box">
                <span className="muted">{ar ? '7 أيام سابقة' : 'Prior 7d'}</span>
                <strong>
                  {report.periodComparison.priorStudyMinutes}m ({report.periodComparison.priorEventsCount}{' '}
                  {ar ? 'نشاط' : 'events'})
                </strong>
              </div>
              <div className="kpi-box">
                <span className="muted">{ar ? 'الفرق' : 'Study Delta'}</span>
                <strong>
                  {report.periodComparison.studyMinutesDelta >= 0 ? '+' : ''}
                  {report.periodComparison.studyMinutesDelta}m
                </strong>
              </div>
            </div>
          )}

          <h4>{t(lang, 'analyticsRecommendations')}</h4>
          {report.recommendations.map((rec, i) => (
            <div key={i} className="passage-card">
              {recText(rec.code, rec.primaryArg ?? '', rec.secondaryCount ?? 0)}
              {rec.code === 'DUE_FLASHCARDS' && (
                <button type="button" className="btn secondary" onClick={onOpenFlashcards}>
                  {ar ? 'ابدأ المراجعة' : 'Review due cards'}
                </button>
              )}
              {rec.code === 'REVIEW_WEAK_TOPICS' && (() => {
                const topic = report.weakTopics.find((item) => item.topic === rec.primaryArg);
                return topic ? (
                  <button type="button" className="btn secondary" onClick={() => onPracticeWeakTopic(topic)}>
                    {ar ? 'ابدأ تدريباً موجّهاً' : 'Start targeted practice'}
                  </button>
                ) : null;
              })()}
            </div>
          ))}
        </div>

        <div className="card">
          <h3>{t(lang, 'logFocusTitle')}</h3>
          <div className="grid-2">
            <div>
              <label htmlFor="focus-minutes">{t(lang, 'logFocusMinutes')}</label>
              <input
                id="focus-minutes"
                type="number"
                min={5}
                max={300}
                value={focusMinutes}
                onChange={(e) => setFocusMinutes(Math.max(5, Number(e.target.value) || 25))}
              />
            </div>
            <div>
              <label htmlFor="focus-book">{t(lang, 'uploadBookTitle')}</label>
              <select id="focus-book" value={focusBookId} onChange={(e) => setFocusBookId(e.target.value)}>
                <option value="">{ar ? 'دراسة عامة' : 'General Study'}</option>
                {books.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <input
            aria-label={t(lang, 'logFocusGoal')}
            value={focusGoal}
            onChange={(e) => setFocusGoal(e.target.value)}
            placeholder={t(lang, 'logFocusGoal')}
          />
          <button
            type="button"
            className="btn"
            onClick={() => {
              onLogFocusSession(focusMinutes, focusGoal.trim() || 'Focused Study', focusBookId || undefined);
              setFocusGoal('');
            }}
          >
            {t(lang, 'logFocusBtn')}
          </button>

          {tasks.length > 0 && (
            <div style={{ marginTop: 8 }}>
              <h4>{t(lang, 'plannerTasksTitle')}</h4>
              {tasks.slice(0, 6).map((task) => (
                <label key={task.id} className="passage-card row-wrap" style={{ justifyContent: 'space-between' }}>
                  <span>
                    <input
                      type="checkbox"
                      style={{ width: 'auto', marginInlineEnd: 8 }}
                      checked={task.completed}
                      onChange={() => onToggleTask(task.id)}
                    />
                    <span style={{ textDecoration: task.completed ? 'line-through' : 'none' }}>{task.title}</span>
                  </span>
                  <span className="muted">{task.estimatedMinutes}m</span>
                </label>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="grid-2">
        <div className="card">
          <h3>{t(lang, 'analyticsWeakTopics')}</h3>
          {report.weakTopics.length === 0 ? (
            <p className="muted">—</p>
          ) : (
            report.weakTopics.map((tp, idx) => (
              <div key={idx} className="passage-card">
                <strong>{tp.topic}</strong> — {tp.accuracyPercent}% ({tp.unresolvedMistakes}{' '}
                {ar ? 'خطأ' : 'unresolved'})
              </div>
            ))
          )}
          <h3>{t(lang, 'analyticsStrongTopics')}</h3>
          {report.strongTopics.length === 0 ? (
            <p className="muted">—</p>
          ) : (
            report.strongTopics.map((tp, idx) => (
              <div key={idx} className="passage-card">
                <strong>{tp.topic}</strong> — {tp.accuracyPercent}% ({tp.attempts} {ar ? 'محاولة' : 'attempts'})
              </div>
            ))
          )}
        </div>

        <div className="card">
          <h3>{t(lang, 'analyticsSubjects')}</h3>
          {report.subjectProgress.length === 0 ? (
            <p className="muted">{t(lang, 'noBooksEmpty')}</p>
          ) : (
            report.subjectProgress.map((sp) => (
              <div key={sp.subjectName} className="passage-card">
                <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                  <strong>{sp.subjectName}</strong>
                  <span className="badge ok">
                    {ar
                      ? `موضع القراءة ${sp.readerPositionPageSum}/${sp.totalPagesCount} صفحة • ${sp.focusMinutes} د`
                      : `Reader position ${sp.readerPositionPageSum}/${sp.totalPagesCount} pages • ${sp.focusMinutes}m`}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
};
