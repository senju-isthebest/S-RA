import React, { useEffect, useMemo, useState } from 'react';
import type { InteractiveClassroom as Classroom, Book, AppLanguage, QuestionItem } from '../types/sora';
import { evaluateAnswerOffline } from '../engine/textbookEngine';
import { buildSourceQuizSequence, classroomToMarkdown, findClassroomCheckpoints, prepareSourceQuestionsForBank } from '../engine/classroomEngine';

interface InteractiveClassroomProps {
  books: Book[];
  questions: QuestionItem[];
  classrooms: Classroom[];
  lang: AppLanguage;
  onGenerate: (book: Book) => Promise<{ classroom: Classroom; usedFallback: boolean }>;
  onSave: (classroom: Classroom) => void;
  onOpenSource: (bookId: string, page: number) => void;
  onAskTutor: (question: string) => void;
  onSaveReflection: (bookId: string, lessonTitle: string, question: string, answer: string, sourcePage?: number) => void;
  onRecordQuestionAnswer: (questionId: string, correct: boolean) => void;
  /** Adds reviewed source checks to the local bank; returns the number added. */
  onPromoteQuestions: (questions: QuestionItem[]) => number;
}

export const InteractiveClassroom: React.FC<InteractiveClassroomProps> = ({
  books, questions, classrooms, lang, onGenerate, onSave, onOpenSource, onAskTutor, onSaveReflection, onRecordQuestionAnswer, onPromoteQuestions
}) => {
  const ar = lang === 'ar';
  const [bookId, setBookId] = useState(books[0]?.id ?? '');
  const [classroomId, setClassroomId] = useState('');
  const [lessonIndex, setLessonIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [showSelfCheck, setShowSelfCheck] = useState(false);
  const [reflectionAnswer, setReflectionAnswer] = useState('');
  const [practiceAnswer, setPracticeAnswer] = useState('');
  const [practiceResult, setPracticeResult] = useState<{ correct: boolean; feedback: string; answer: string } | null>(null);
  const [checkpointIndex, setCheckpointIndex] = useState(0);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!books.some((book) => book.id === bookId)) setBookId(books[0]?.id ?? '');
  }, [books, bookId]);

  useEffect(() => {
    if (classroomId && classrooms.some((item) => item.id === classroomId)) return;
    setClassroomId(classrooms.slice().sort((a, b) => b.createdAtMillis - a.createdAtMillis)[0]?.id ?? '');
  }, [classrooms, classroomId]);

  const classroom = classrooms.find((item) => item.id === classroomId);
  const book = books.find((item) => item.id === (classroom?.bookId ?? bookId));
  const lesson = classroom?.lessons[lessonIndex];
  const completedCount = classroom?.completedLessonIds.length ?? 0;
  const sourcePassages = useMemo(() => lesson && book
    ? lesson.sourcePages.map((pageNumber) => book.pages.find((page) => page.pageNumber === pageNumber)).filter((page) => page !== undefined)
    : [], [book, lesson]);
  const checkpointState = useMemo(() => {
    if (!lesson || !book) return { list: [] as QuestionItem[], sourceDerived: false };
    const saved = findClassroomCheckpoints(lesson, book.id, questions, 3);
    if (saved.length > 0) return { list: saved, sourceDerived: false };
    const generated = buildSourceQuizSequence(lesson, book, 4, lang);
    return { list: generated, sourceDerived: generated.length > 0 };
  }, [book, lesson, questions, lang]);
  const checkpoints = checkpointState.list;
  const checkpointsAreSourceDerived = checkpointState.sourceDerived;
  const promotableQuestions = useMemo(() => book && checkpointsAreSourceDerived
    ? prepareSourceQuestionsForBank(checkpoints, book, questions)
    : [], [book, checkpoints, checkpointsAreSourceDerived, questions]);
  const checkpoint = checkpoints[Math.min(checkpointIndex, Math.max(0, checkpoints.length - 1))];

  useEffect(() => {
    setCheckpointIndex(0);
    setPracticeAnswer('');
    setPracticeResult(null);
  }, [lesson?.id, classroom?.id]);

  const generate = async () => {
    if (!book || busy) return;
    setBusy(true);
    setNotice('');
    try {
      const result = await onGenerate(book);
      onSave(result.classroom);
      setClassroomId(result.classroom.id);
      setBookId(book.id);
      setLessonIndex(0);
      setShowHint(false);
      setShowSelfCheck(false);
      setPracticeAnswer('');
      setPracticeResult(null);
      setNotice(result.usedFallback
        ? (ar ? 'تعذر استخدام مزود الذكاء الاصطناعي؛ أنشأنا مساراً إرشادياً من نص المصدر المحفوظ.' : 'AI generation was unavailable; a source-guided lesson sequence was created from the saved text.')
        : (ar ? 'أُنشئ الفصل وحُفظ على هذا الجهاز.' : 'Classroom generated and saved on this device.'));
    } catch {
      setNotice(ar ? 'تعذر إعداد الفصل الآن. لم يتم تغيير الفصول المحفوظة.' : 'The classroom could not be prepared. Your saved classrooms were not changed.');
    } finally {
      setBusy(false);
    }
  };

  const toggleComplete = () => {
    if (!classroom || !lesson) return;
    const completed = new Set(classroom.completedLessonIds);
    if (completed.has(lesson.id)) completed.delete(lesson.id);
    else completed.add(lesson.id);
    onSave({ ...classroom, completedLessonIds: Array.from(completed) });
  };

  return (
    <section className="classroom-layout">
      <header className="card classroom-header">
        <div>
          <p className="classroom-kicker">{ar ? 'تعلّم تفاعلي مرتبط بالمصدر' : 'SOURCE-LINKED INTERACTIVE LEARNING'}</p>
          <h2>{ar ? 'الفصل التفاعلي' : 'Interactive Classroom'}</h2>
          <p className="muted">{ar ? 'حوّل كتاباً إلى دروس قصيرة، وتأملات، ومقاطع مصدر قابلة للتحقق.' : 'Turn a book into short lessons, reflection checkpoints, and verifiable source passages.'}</p>
        </div>
        <span className="classroom-device-note">{ar ? 'محفوظ محلياً لكل حساب' : 'Saved locally per account'}</span>
      </header>

      <div className="grid-2 classroom-workspace">
        <aside className="card classroom-rail">
          <label htmlFor="classroom-book">{ar ? 'أنشئ من كتاب' : 'Create from a book'}</label>
          {books.length === 0 ? (
            <p className="passage-card">{ar ? 'أضف كتاباً إلى مكتبتك أولاً.' : 'Add a book to your library first.'}</p>
          ) : (
            <>
              <select id="classroom-book" value={bookId} onChange={(event) => setBookId(event.target.value)}>
                {books.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
              </select>
              <button type="button" className="btn" onClick={() => void generate()} disabled={busy || !book}>
                {busy ? (ar ? 'جارٍ إعداد الدرس…' : 'Preparing lesson…') : (ar ? 'أنشئ فصلاً تفاعلياً' : 'Generate classroom')}
              </button>
            </>
          )}
          {notice && <p className="passage-card classroom-notice" role="status">{notice}</p>}
          <h3>{ar ? 'فصولك المحفوظة' : 'Saved classrooms'}</h3>
          {classrooms.length === 0 ? (
            <p className="muted">{ar ? 'سيظهر فصلك هنا بعد إنشائه.' : 'Your classrooms will appear here after creation.'}</p>
          ) : (
            <div className="classroom-list">
              {classrooms.slice().sort((a, b) => b.createdAtMillis - a.createdAtMillis).map((item) => {
                const sourceBook = books.find((candidate) => candidate.id === item.bookId);
                const isSelected = item.id === classroomId;
                return (
                  <button key={item.id} type="button" className={`classroom-list-item ${isSelected ? 'selected' : ''}`} aria-pressed={isSelected} onClick={() => {
                    setClassroomId(item.id);
                    setBookId(item.bookId);
                    setLessonIndex(0);
                    setShowHint(false);
                    setShowSelfCheck(false);
                    setReflectionAnswer('');
                    setPracticeAnswer('');
                    setPracticeResult(null);
                  }}>
                    <strong>{item.title}</strong>
                    <span>{sourceBook?.title ?? (ar ? 'مصدر محذوف' : 'Source unavailable')} · {item.completedLessonIds.length}/{item.lessons.length}</span>
                  </button>
                );
              })}
            </div>
          )}
        </aside>

        {classroom && lesson && book ? (
          <article className="card classroom-lesson" aria-labelledby="classroom-title">
            <div className="row-wrap classroom-meta">
              <span className="badge">{classroom.generationMode === 'AI' ? (ar ? 'شرح مولّد بالذكاء الاصطناعي' : 'AI-generated lesson') : (ar ? 'مسار إرشادي من المصدر' : 'Source-guided lesson')}</span>
              <span className="muted">{lessonIndex + 1} / {classroom.lessons.length}</span>
              <button type="button" className="btn secondary" onClick={() => {
                const markdown = classroomToMarkdown(classroom, book, questions, lang);
                const blobUrl = URL.createObjectURL(new Blob([markdown], { type: 'text/markdown;charset=utf-8' }));
                const link = document.createElement('a');
                link.href = blobUrl;
                link.download = `${classroom.title.replace(/[^\p{L}\p{N}-]+/gu, '-').replace(/^-|-$/g, '') || 'classroom'}.md`;
                link.click();
                URL.revokeObjectURL(blobUrl);
              }}>{ar ? 'تصدير الفصل' : 'Export classroom'}</button>
            </div>
            <div className="classroom-progress" role="progressbar" aria-label={ar ? 'الدروس التي تمت مراجعتها' : 'Lessons reviewed'} aria-valuemin={0} aria-valuemax={classroom.lessons.length} aria-valuenow={completedCount}>
              <span style={{ width: `${classroom.lessons.length ? (completedCount / classroom.lessons.length) * 100 : 0}%` }} />
            </div>
            <h2 id="classroom-title">{lesson.title}</h2>
            {lesson.learningObjectives && lesson.learningObjectives.length > 0 && (
              <section className="classroom-objectives" aria-label={ar ? 'أهداف الدرس' : 'Lesson objectives'}>
                <p className="classroom-kicker">{ar ? 'بنهاية هذا الدرس ستستطيع' : 'BY THE END OF THIS LESSON'}</p>
                <ul>
                  {lesson.learningObjectives.map((objective) => <li key={objective}>{objective}</li>)}
                </ul>
                {classroom.generationMode === 'AI' && (
                  <small className="muted">{ar ? 'صيغت الأهداف آلياً من المصدر؛ تحقق منها مقابل المقطع أدناه.' : 'Objectives were drafted from the source; verify them against the passage below.'}</small>
                )}
              </section>
            )}
            <p className="classroom-explanation">{lesson.explanation}</p>

            <section className="classroom-evidence" aria-label={ar ? 'مقاطع المصدر' : 'Source passages'}>
              <h3>{ar ? 'ارجع إلى المصدر' : 'Check the source'}</h3>
              {sourcePassages.length === 0 ? (
                <p className="muted">{ar ? 'نص الصفحات غير متاح؛ راجع الكتاب الأصلي.' : 'Page text is unavailable; consult the original book.'}</p>
              ) : sourcePassages.map((passage) => (
                <blockquote key={passage.pageNumber}>
                  <p>{passage.text.slice(0, 900)}{passage.text.length > 900 ? '…' : ''}</p>
                  <button type="button" className="text-link" onClick={() => onOpenSource(book.id, passage.pageNumber)}>
                    {ar ? `افتح الصفحة ${passage.pageNumber} في الكتاب` : `Open page ${passage.pageNumber} in book`}
                  </button>
                </blockquote>
              ))}
              {classroom.generationMode === 'AI' && <p className="muted classroom-caveat">{ar ? 'الشرح مولّد آلياً؛ تحقق من كل ادعاء بمقارنته مع المقطع أعلاه.' : 'The explanation is AI-generated. Check each claim against the passage above.'}</p>}
            </section>

            {checkpoint && (
              <section className="classroom-quiz" aria-labelledby="classroom-quiz-title">
                <p className="classroom-kicker">
                  {ar ? 'تحقق من الفهم' : 'CHECK YOUR UNDERSTANDING'}
                  {checkpoints.length > 1 ? ` · ${checkpointIndex + 1}/${checkpoints.length}` : ''}
                  {checkpointsAreSourceDerived ? (ar ? ' · من نص المصدر' : ' · from source text') : ''}
                </p>
                <h3 id="classroom-quiz-title">{checkpoint.questionText}</h3>
                {checkpointsAreSourceDerived && (
                  <small className="muted">{ar
                    ? 'كل سؤال من عبارة على الصفحة المذكورة؛ اختر أو اكتب الكلمة الأصلية التي أُزيلت.'
                    : 'Each check comes from a cited sentence; choose or type the exact word that was removed.'}</small>
                )}
                {checkpoint.questionType === 'FILL_BLANK' ? (
                  <label className="classroom-answer-input">
                    <span>{ar ? 'إجابتك' : 'Your answer'}</span>
                    <input value={practiceAnswer} onChange={(event) => { setPracticeAnswer(event.target.value); setPracticeResult(null); }} disabled={!!practiceResult} />
                  </label>
                ) : (
                  <div className="classroom-options" role="group" aria-label={ar ? 'خيارات الإجابة' : 'Answer choices'}>
                    {(checkpoint.questionType === 'TRUE_FALSE' ? ['True', 'False'] : checkpoint.options).map((option) => (
                      <label key={option} className="classroom-option">
                        <input type="radio" name={`classroom-${checkpoint.id}`} value={option} checked={practiceAnswer === option} disabled={!!practiceResult} onChange={() => setPracticeAnswer(option)} />
                        <span>{option}</span>
                      </label>
                    ))}
                  </div>
                )}
                {!practiceResult ? (
                  <button type="button" className="btn secondary" disabled={!practiceAnswer.trim()} onClick={() => {
                    const result = evaluateAnswerOffline(checkpoint, practiceAnswer);
                    setPracticeResult({ correct: result.isCorrect, feedback: result.feedback, answer: checkpoint.correctAnswer });
                    if (!checkpointsAreSourceDerived) onRecordQuestionAnswer(checkpoint.id, result.isCorrect);
                  }}>{ar ? 'تحقق من إجابتي' : 'Check my answer'}</button>
                ) : (
                  <div className={`classroom-quiz-result ${practiceResult.correct ? 'correct' : 'incorrect'}`} role="status">
                    <strong>{practiceResult.correct ? (ar ? 'إجابة صحيحة' : 'Correct') : (ar ? 'راجع الإجابة' : 'Review this answer')}</strong>
                    <p>{practiceResult.feedback}</p>
                    {!practiceResult.correct && <p>{checkpointsAreSourceDerived ? (ar ? 'الكلمة في المصدر:' : 'Word in the source:') : (ar ? 'الإجابة المحفوظة:' : 'Saved answer:')} {practiceResult.answer}</p>}
                    {checkpoint.explanation && <p>{checkpoint.explanation}</p>}
                    <small>{checkpointsAreSourceDerived
                      ? (ar ? 'تم التحقق محلياً مقابل الكلمة الموجودة في الصفحة.' : 'Checked locally against the word shown on the source page.')
                      : (ar ? 'تم التحقق محلياً باستخدام مفتاح الإجابة المحفوظ.' : 'Checked locally against the saved answer key.')}</small>
                  </div>
                )}
                {checkpoints.length > 1 && practiceResult && (
                  <div className="row-wrap classroom-checkpoint-nav">
                    {checkpointIndex < checkpoints.length - 1 ? (
                      <button type="button" className="btn secondary" onClick={() => {
                        setCheckpointIndex((index) => index + 1);
                        setPracticeAnswer('');
                        setPracticeResult(null);
                      }}>{ar ? 'السؤال التالي' : 'Next check'}</button>
                    ) : (
                      <small className="muted">{ar ? 'أكملت أسئلة التحقق المتاحة لهذا الدرس.' : 'You have completed the available checks for this lesson.'}</small>
                    )}
                  </div>
                )}
              </section>
            )}

            {checkpointsAreSourceDerived && promotableQuestions.length > 0 && (
              <section className="classroom-bank-promo" aria-label={ar ? 'إضافة تحققات المصدر إلى بنك الأسئلة' : 'Add source checks to question bank'}>
                <p className="muted">{ar
                  ? 'هذه الأسئلة مستخرجة آلياً من صفحات المصدر. يمكنك مراجعتها وإضافتها إلى بنك الأسئلة المحلي لحسابك.'
                  : 'These checks were extracted mechanically from the cited pages. You can review and add them to this account’s local question bank.'}</p>
                <button type="button" className="btn secondary" onClick={() => {
                  const message = ar
                    ? `إضافة ${promotableQuestions.length} سؤالاً من نص المصدر إلى بنك الأسئلة المحلي؟ راجع الإجابات في بنك الأسئلة قبل استخدامها في الامتحانات. لن تُضاف إلى السحابة.`
                    : `Add ${promotableQuestions.length} source-derived checks to your local question bank? Review their answer keys in the bank before using them in exams. Nothing will be uploaded.`;
                  if (typeof window !== 'undefined' && !window.confirm(message)) return;
                  const added = onPromoteQuestions(promotableQuestions);
                  setNotice(added > 0
                    ? (ar ? `أُضيف ${added} سؤالاً إلى بنك الأسئلة المحلي.` : `Added ${added} checks to the local question bank.`)
                    : (ar ? 'لم تُضف أسئلة جديدة.' : 'No new checks were added.'));
                }}>{ar ? `راجع وأضف ${promotableQuestions.length} أسئلة إلى البنك` : `Review & add ${promotableQuestions.length} checks to bank`}</button>
              </section>
            )}

            <section className="classroom-checkpoint">
              <p className="classroom-kicker">{ar ? 'توقف وفكّر' : 'PAUSE AND THINK'}</p>
              <h3>{lesson.reflectionQuestion}</h3>
              <div className="row-wrap">
                <button type="button" className="btn secondary" onClick={() => setShowHint((value) => !value)} aria-expanded={showHint}>
                  {showHint ? (ar ? 'إخفاء التلميح' : 'Hide hint') : (ar ? 'تلميح' : 'Show a hint')}
                </button>
                <button type="button" className="btn secondary" onClick={() => setShowSelfCheck((value) => !value)} aria-expanded={showSelfCheck}>
                  {showSelfCheck ? (ar ? 'إخفاء المراجعة الذاتية' : 'Hide self-check') : (ar ? 'راجع إجابتك مع المصدر' : 'Compare with source')}
                </button>
                <button type="button" className="btn secondary" onClick={() => onAskTutor(lesson.reflectionQuestion)}>
                  {ar ? 'ناقش مع المدرّس' : 'Discuss with Tutor'}
                </button>
              </div>
              <label htmlFor="classroom-reflection">{ar ? 'اكتب شرحك بكلماتك' : 'Write your explanation in your own words'}</label>
              <textarea id="classroom-reflection" rows={4} maxLength={4000} value={reflectionAnswer} onChange={(event) => setReflectionAnswer(event.target.value)} placeholder={ar ? 'دوّن ما فهمته قبل مراجعة التلميح…' : 'Capture what you understand before checking the hint…'} />
              <div className="row-wrap">
                <button type="button" className="btn secondary" disabled={!reflectionAnswer.trim()} onClick={() => onSaveReflection(book.id, lesson.title, lesson.reflectionQuestion, reflectionAnswer.trim(), lesson.sourcePages[0])}>
                  {ar ? 'احفظ التأمل كملاحظة' : 'Save reflection as a note'}
                </button>
              </div>
              {showHint && <p className="passage-card">{lesson.hint}</p>}
              {showSelfCheck && <p className="passage-card">{lesson.selfCheck}</p>}
            </section>

            <footer className="row-wrap classroom-footer">
              <button type="button" className="btn secondary" disabled={lessonIndex === 0} onClick={() => { setLessonIndex((index) => index - 1); setShowHint(false); setShowSelfCheck(false); setReflectionAnswer(''); setPracticeAnswer(''); setPracticeResult(null); }}>
                {ar ? 'الدرس السابق' : 'Previous lesson'}
              </button>
              <button type="button" className={`btn ${classroom.completedLessonIds.includes(lesson.id) ? 'secondary' : ''}`} onClick={toggleComplete} aria-pressed={classroom.completedLessonIds.includes(lesson.id)}>
                {classroom.completedLessonIds.includes(lesson.id) ? (ar ? 'تمت المراجعة ✓' : 'Reviewed ✓') : (ar ? 'علّم كمُراجع' : 'Mark reviewed')}
              </button>
              <button type="button" className="btn secondary" disabled={lessonIndex >= classroom.lessons.length - 1} onClick={() => { setLessonIndex((index) => index + 1); setShowHint(false); setShowSelfCheck(false); setReflectionAnswer(''); setPracticeAnswer(''); setPracticeResult(null); }}>
                {ar ? 'الدرس التالي' : 'Next lesson'}
              </button>
            </footer>
          </article>
        ) : (
          <div className="card classroom-empty">
            <h3>{ar ? 'ابدأ فصلاً من مصادرك' : 'Start a classroom from your sources'}</h3>
            <p className="muted">{books.length ? (ar ? 'اختر كتاباً وأنشئ دروساً مرتبطة بمقاطع حقيقية من المصدر.' : 'Choose a book to create lessons linked to real source passages.') : (ar ? 'ستحتاج إلى كتاب مستورد قبل إنشاء الفصل.' : 'Import a book before you create a classroom.')}</p>
          </div>
        )}
      </div>
    </section>
  );
};
