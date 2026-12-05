import { redactSecrets } from '../ai/aiRouter';
import type { RevisionPlanResult } from '../ai/studyAssistant';
import type {
  AppLanguage,
  Book,
  Chapter,
  ExamRecord,
  Flashcard,
  QuestionItem,
  StudyNote
} from '../types/sora';
import type { StudyAnalyticsReport } from './analyticsEngine';

export type ExportDocType =
  | 'STUDY_NOTES'
  | 'TEXTBOOK_SUMMARY'
  | 'GENERATED_EXAM'
  | 'EXAM_ANSWER_KEY'
  | 'FLASHCARDS'
  | 'STUDY_PROGRESS_REPORT'
  | 'CHAPTER_SUMMARY'
  | 'LEARNING_ANALYTICS'
  | 'REVISION_PLAN';

export type ExportBlock =
  | { kind: 'paragraph'; text: string }
  | { kind: 'bullets'; items: string[] }
  | { kind: 'kv'; pairs: Array<[string, string]> }
  | { kind: 'callout'; title: string; body: string }
  | { kind: 'divider' };

export interface ExportSection {
  title: string;
  blocks: ExportBlock[];
}

export interface ExportDocumentRequest {
  docType: ExportDocType;
  title: string;
  subtitle: string;
  studentName: string;
  language: AppLanguage;
  includeToc: boolean;
  sections: ExportSection[];
  secretsToRedact?: string[];
  generatedAtMillis?: number;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function cleanText(raw: string, secrets: string[]): string {
  return escapeHtml(redactSecrets(raw, secrets));
}

function formatDate(millis: number, lang: AppLanguage): string {
  try {
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA' : 'en-US', {
      year: 'numeric',
      month: 'short',
      day: '2-digit'
    }).format(new Date(millis));
  } catch {
    return new Date(millis).toISOString().slice(0, 10);
  }
}

export function docTypeDisplayLabel(docType: ExportDocType, lang: AppLanguage): string {
  const ar = lang === 'ar';
  switch (docType) {
    case 'STUDY_NOTES':
      return ar ? 'ملاحظات الدراسة' : 'STUDY NOTES';
    case 'TEXTBOOK_SUMMARY':
      return ar ? 'ملخص الكتاب الشامل' : 'TEXTBOOK SUMMARY';
    case 'GENERATED_EXAM':
      return ar ? 'ورقة اختبار' : 'GENERATED EXAM';
    case 'EXAM_ANSWER_KEY':
      return ar ? 'نموذج الإجابات' : 'ANSWER KEY';
    case 'FLASHCARDS':
      return ar ? 'بطاقات الحفظ' : 'FLASHCARDS';
    case 'STUDY_PROGRESS_REPORT':
      return ar ? 'تقرير التقدم الدراسي' : 'STUDY PROGRESS REPORT';
    case 'CHAPTER_SUMMARY':
      return ar ? 'ملخص الفصل' : 'CHAPTER SUMMARY';
    case 'LEARNING_ANALYTICS':
      return ar ? 'تحليلات التعلم' : 'LEARNING ANALYTICS';
    case 'REVISION_PLAN':
      return ar ? 'خطة المراجعة' : 'REVISION PLAN';
  }
}

export const WebExportFactory = {
  forStudyNotes(
    notes: StudyNote[],
    bookTitle: string,
    studentName: string,
    language: AppLanguage,
    secretsToRedact: string[] = []
  ): ExportDocumentRequest {
    const ar = language === 'ar';
    const sections: ExportSection[] =
      notes.length === 0
        ? [
            {
              title: ar ? 'الملاحظات الدراسية' : 'Study Notes',
              blocks: [{ kind: 'paragraph', text: ar ? 'لا توجد ملاحظات مسجلة بعد.' : 'No study notes recorded yet.' }]
            }
          ]
        : notes.map((note) => ({
            title: note.title || (ar ? 'ملاحظة بدون عنوان' : 'Untitled Note'),
            blocks: [
              {
                kind: 'kv',
                pairs: [
                  [ar ? 'الفصل' : 'Chapter', String(note.chapterNumber || 1)],
                  [ar ? 'الصفحة' : 'Page', String(note.linkedPage || 1)],
                  [ar ? 'آخر تحديث' : 'Updated', formatDate(note.updatedAtMillis, language)]
                ]
              },
              { kind: 'paragraph', text: note.contentMarkdown || (ar ? '(محتوى فارغ)' : '(Empty content)') }
            ]
          }));

    return {
      docType: 'STUDY_NOTES',
      title: ar ? `ملف الملاحظات — ${bookTitle}` : `Study Notes — ${bookTitle}`,
      subtitle: ar ? 'تصدير منسق للملاحظات والملخصات' : 'Structured Academic Study Notes Export',
      studentName,
      language,
      includeToc: sections.length >= 2,
      sections,
      secretsToRedact
    };
  },

  forTextbookSummary(
    book: Book,
    studentName: string,
    language: AppLanguage,
    secretsToRedact: string[] = []
  ): ExportDocumentRequest {
    const ar = language === 'ar';
    const sections: ExportSection[] = [
      {
        title: ar ? 'النظرة العامة للكتاب' : 'Executive Textbook Overview',
        blocks: [
          {
            kind: 'kv',
            pairs: [
              [ar ? 'الكتاب' : 'Book', book.title],
              [ar ? 'المادة' : 'Subject', book.subjectName],
              [ar ? 'الصفحات' : 'Pages', `${book.currentPage}/${book.totalPages}`],
              [ar ? 'الفصول' : 'Chapters', String(book.chapters.length)]
            ]
          },
          { kind: 'paragraph', text: book.overview || (ar ? 'لم يتم توليد ملخص عام بعد.' : 'Overview pending AI chapter synthesis.') }
        ]
      }
    ];
    if (book.formulaSheet) {
      sections.push({
        title: ar ? 'ورقة القوانين والمعادلات' : 'Formula & Principle Sheet',
        blocks: [{ kind: 'callout', title: ar ? 'القوانين' : 'Key Formulas', body: book.formulaSheet }]
      });
    }
    book.chapters
      .slice()
      .sort((a, b) => a.chapterNumber - b.chapterNumber)
      .forEach((ch) => {
        sections.push({
          title: ar ? `الفصل ${ch.chapterNumber}: ${ch.title}` : `Chapter ${ch.chapterNumber}: ${ch.title}`,
          blocks: [
            {
              kind: 'kv',
              pairs: [[ar ? 'نطاق الصفحات' : 'Page Range', `${ch.startPage}–${ch.endPage}`]]
            },
            { kind: 'paragraph', text: ch.summary || (ar ? 'لا يوجد ملخص مسجل.' : 'No summary recorded yet.') }
          ]
        });
      });

    return {
      docType: 'TEXTBOOK_SUMMARY',
      title: ar ? `ملخص الكتاب الشامل: ${book.title}` : `Textbook Summary: ${book.title}`,
      subtitle: ar ? 'تجميع الفصول والمفاهيم الأساسية' : 'Complete Textbook Synthesis & Chapter Guide',
      studentName,
      language,
      includeToc: sections.length >= 2,
      sections,
      secretsToRedact
    };
  },

  forChapterSummary(
    bookTitle: string,
    chapter: Chapter,
    pagesText: string,
    studentName: string,
    language: AppLanguage,
    secretsToRedact: string[] = []
  ): ExportDocumentRequest {
    const ar = language === 'ar';
    return {
      docType: 'CHAPTER_SUMMARY',
      title: ar ? `ملخص الفصل ${chapter.chapterNumber}: ${chapter.title}` : `Chapter ${chapter.chapterNumber} Summary: ${chapter.title}`,
      subtitle: bookTitle,
      studentName,
      language,
      includeToc: true,
      sections: [
        {
          title: ar ? 'بيانات الفصل' : 'Chapter Metadata',
          blocks: [
            {
              kind: 'kv',
              pairs: [
                [ar ? 'الكتاب' : 'Book', bookTitle],
                [ar ? 'الفصل' : 'Chapter', `${chapter.chapterNumber}: ${chapter.title}`],
                [ar ? 'الصفحات' : 'Pages', `${chapter.startPage}–${chapter.endPage}`]
              ]
            }
          ]
        },
        {
          title: ar ? 'الملخص المفصل' : 'Chapter Synthesis',
          blocks: [
            {
              kind: 'callout',
              title: ar ? 'الخلاصة' : 'Key Takeaways',
              body: chapter.summary || pagesText.slice(0, 1200) || (ar ? 'لا يوجد ملخص.' : 'No summary yet.')
            }
          ]
        }
      ],
      secretsToRedact
    };
  },

  forGeneratedExam(
    examTitle: string,
    questions: QuestionItem[],
    studentName: string,
    language: AppLanguage,
    secretsToRedact: string[] = []
  ): ExportDocumentRequest {
    const ar = language === 'ar';
    const totalMarks = questions.reduce((acc, q) => acc + Math.max(1, q.marks), 0);
    return {
      docType: 'GENERATED_EXAM',
      title: examTitle,
      subtitle: ar ? 'ورقة أسئلة اختبار سُورا القابل للطباعة' : 'SŌRA Printable Question Paper',
      studentName,
      language,
      includeToc: false,
      sections: [
        {
          title: ar ? 'بيانات الاختبار' : 'Exam Information',
          blocks: [
            {
              kind: 'kv',
              pairs: [
                [ar ? 'عدد الأسئلة' : 'Questions', String(questions.length)],
                [ar ? 'مجموع الدرجات' : 'Total Marks', String(totalMarks)],
                [ar ? 'التاريخ' : 'Date', formatDate(Date.now(), language)]
              ]
            }
          ]
        },
        {
          title: ar ? 'الأسئلة' : 'Questions',
          blocks:
            questions.length === 0
              ? [{ kind: 'paragraph', text: ar ? 'لا توجد أسئلة.' : 'No questions selected.' }]
              : questions.map((q, idx) => ({
                  kind: 'callout',
                  title: `${idx + 1}. [${q.difficulty}] (${q.marks} pts) ${q.questionText}`,
                  body:
                    q.options.length > 0
                      ? q.options.map((o, oIdx) => `${String.fromCharCode(65 + oIdx)}) ${o}`).join('\n')
                      : ar
                        ? 'الإجابة: _______________________________________'
                        : 'Answer: _______________________________________'
                }))
        }
      ],
      secretsToRedact
    };
  },

  forExamAnswerKey(
    examTitle: string,
    questions: QuestionItem[],
    examRecord: ExamRecord | undefined,
    studentName: string,
    language: AppLanguage,
    secretsToRedact: string[] = []
  ): ExportDocumentRequest {
    const ar = language === 'ar';
    const sections: ExportSection[] = [];
    if (examRecord && examRecord.status === 'SUBMITTED') {
      sections.push({
        title: ar ? 'ملخص نتيجة الاختبار' : 'Submitted Score Summary',
        blocks: [
          {
            kind: 'kv',
            pairs: [
              [ar ? 'الدرجة' : 'Score', `${examRecord.score}/${examRecord.totalMarks}`],
              [ar ? 'النسبة' : 'Percentage', `${examRecord.percentage}%`]
            ]
          }
        ]
      });
    }
    sections.push({
      title: ar ? 'نموذج الإجابات والتفسير' : 'Answer Key & Scientific Explanations',
      blocks: questions.map((q, idx) => ({
        kind: 'callout',
        title: `${idx + 1}. ${q.questionText}`,
        body: [
          `${ar ? 'الإجابة الصحيحة:' : 'Correct Answer:'} ${q.correctAnswer}`,
          q.explanation ? `${ar ? 'التفسير:' : 'Explanation:'} ${q.explanation}` : '',
          `${ar ? 'المرجع:' : 'Source:'} Ch.${q.chapterNumber} • p.${q.sourcePage}`
        ]
          .filter(Boolean)
          .join('\n')
      }))
    });
    return {
      docType: 'EXAM_ANSWER_KEY',
      title: ar ? `نموذج الإجابات — ${examTitle}` : `Answer Key — ${examTitle}`,
      subtitle: ar ? 'الحلول المعتمدة وتفسير الإجابات' : 'Verified Solutions & Explanations',
      studentName,
      language,
      includeToc: sections.length >= 2,
      sections,
      secretsToRedact
    };
  },

  forFlashcards(
    deckTitle: string,
    cards: Flashcard[],
    studentName: string,
    language: AppLanguage,
    secretsToRedact: string[] = []
  ): ExportDocumentRequest {
    const ar = language === 'ar';
    const sections: ExportSection[] = [];
    if (cards.length === 0) {
      sections.push({
        title: ar ? 'البطاقات التعليمية' : 'Flashcards',
        blocks: [{ kind: 'paragraph', text: ar ? 'لا توجد بطاقات متاحة.' : 'No flashcards available yet.' }]
      });
    } else {
      for (let i = 0; i < cards.length; i += 12) {
        const chunk = cards.slice(i, i + 12);
        sections.push({
          title: ar ? `المجموعة ${Math.floor(i / 12) + 1}` : `Card Set ${Math.floor(i / 12) + 1}`,
          blocks: chunk.map((fc, j) => ({
            kind: 'callout',
            title: `#${i + j + 1} • Ch.${fc.chapterNumber} • ${fc.intervalDays}d`,
            body: `${ar ? 'الوجه' : 'Front'}: ${fc.front}\n${ar ? 'الخلف' : 'Back'}: ${fc.back}`
          }))
        });
      }
    }
    return {
      docType: 'FLASHCARDS',
      title: ar ? `مجموعة البطاقات: ${deckTitle}` : `Flashcards Deck: ${deckTitle}`,
      subtitle: ar ? `${cards.length} بطاقة مراجعة ذكية` : `${cards.length} Spaced-Repetition Study Cards`,
      studentName,
      language,
      includeToc: sections.length >= 2,
      sections,
      secretsToRedact
    };
  },

  forStudyProgressReport(
    report: StudyAnalyticsReport,
    books: Book[],
    studentName: string,
    language: AppLanguage,
    secretsToRedact: string[] = []
  ): ExportDocumentRequest {
    const ar = language === 'ar';
    return {
      docType: 'STUDY_PROGRESS_REPORT',
      title: ar ? 'تقرير التقدم الدراسي' : 'Study Progress Report',
      subtitle: ar ? 'إحصائيات موثقة من سجل الدراسة الفعلي' : 'Verified Real-Data Learning Progress Summary',
      studentName,
      language,
      includeToc: true,
      sections: [
        {
          title: ar ? 'ملخص الإنجاز العام' : 'Overall Progress Overview',
          blocks: [
            {
              kind: 'kv',
              pairs: [
                [ar ? 'التقدم العام' : 'Overall Progress', `${report.overallProgressPercent}%`],
                [ar ? 'موضع القراءة' : 'Reader Position', `${report.readerPositionPageSum}/${report.totalPagesCount} ${ar ? 'صفحة (موضع، وليس إنجازًا)' : 'pages (a position, not completion)'}`],
                [ar ? 'الفصول الملخصة' : 'Chapters Synthesized', `${report.chaptersSummarizedCount}/${report.chaptersTotalCount}`],
                [ar ? 'السلسلة الموثقة' : 'Verified Streak', report.isStreakVerifiedFromHistory ? `${report.reliableStreakDays}d` : '-']
              ]
            }
          ]
        },
        {
          title: ar ? 'حالة الكتب والمواد' : 'Book & Subject Breakdown',
          blocks:
            books.length === 0
              ? [{ kind: 'paragraph', text: ar ? 'لا توجد كتب مضافة.' : 'No books added yet.' }]
              : [
                  {
                    kind: 'bullets',
                    items: books.map(
                      (b) => `${b.title} (${b.subjectName}) — p.${b.currentPage}/${b.totalPages}`
                    )
                  }
                ]
        }
      ],
      secretsToRedact
    };
  },

  forLearningAnalytics(
    report: StudyAnalyticsReport,
    studentName: string,
    language: AppLanguage,
    secretsToRedact: string[] = []
  ): ExportDocumentRequest {
    const ar = language === 'ar';
    const sections: ExportSection[] = [
      {
        title: ar ? 'مؤشرات الأداء التحليلية' : 'Core Analytics Metrics',
        blocks: [
          {
            kind: 'kv',
            pairs: [
              [ar ? 'دقة الأسئلة' : 'Question Accuracy', report.hasAttemptedQuestions ? `${report.questionAccuracyPercent}%` : '-'],
              [ar ? 'معدل الاختبارات' : 'Exam Average', report.submittedExamsCount > 0 ? `${report.avgExamScorePercent}%` : '-'],
              [ar ? 'ثبات البطاقات' : 'Card Retention', report.hasReviewedFlashcards ? `${report.flashcardRetentionPercent}%` : '-'],
              [ar ? 'دقائق التركيز' : 'Focus Time', `${report.totalRecordedFocusMinutes}m`]
            ]
          }
        ]
      },
      {
        title: ar ? 'مقارنة آخر 7 أيام بالفترة السابقة' : 'Recent 7 Days vs Prior 7 Days',
        blocks: [
          {
            kind: 'kv',
            pairs: [
              [ar ? 'دقائق الفترة الأخيرة' : 'Recent 7d Study', `${report.periodComparison.recentStudyMinutes}m`],
              [ar ? 'دقائق الفترة السابقة' : 'Prior 7d Study', `${report.periodComparison.priorStudyMinutes}m`],
              [ar ? 'التغير' : 'Delta', `${report.periodComparison.studyMinutesDelta}m`],
              [
                ar ? 'متوسط الاختبارات الأخير' : 'Recent Exam Avg',
                report.periodComparison.recentExamAvgPercent !== null ? `${Math.round(report.periodComparison.recentExamAvgPercent)}%` : '-'
              ]
            ]
          }
        ]
      }
    ];
    if (report.weakTopics.length > 0) {
      sections.push({
        title: ar ? 'المواضيع التي تحتاج مراجعة' : 'Weak Topics Requiring Revision',
        blocks: [
          {
            kind: 'bullets',
            items: report.weakTopics.map(
              (t) => `${t.topic} — ${t.accuracyPercent}% (${t.unresolvedMistakes} ${ar ? 'خطأ' : 'unresolved'})`
            )
          }
        ]
      });
    }
    if (report.strongTopics.length > 0) {
      sections.push({
        title: ar ? 'المواضيع القوية' : 'Strong & Mastered Topics',
        blocks: [
          {
            kind: 'bullets',
            items: report.strongTopics.map((t) => `${t.topic} — ${t.accuracyPercent}% (${t.attempts} ${ar ? 'محاولة' : 'attempts'})`)
          }
        ]
      });
    }
    if (report.examHistory.length > 0) {
      sections.push({
        title: ar ? 'سجل نتائج الاختبارات' : 'Exam History',
        blocks: [
          {
            kind: 'bullets',
            items: report.examHistory.map(
              (e) => `${formatDate(e.timestampMillis, language)}: ${e.title} — ${e.percentage}% (${e.score}/${e.totalMarks})`
            )
          }
        ]
      });
    }
    return {
      docType: 'LEARNING_ANALYTICS',
      title: ar ? 'تقرير تحليلات التعلم الشامل' : 'Learning Analytics Report',
      subtitle: ar ? 'تحليل الاتجاهات، نقاط الضعف والقوة، ومقارنة الفترات' : 'Performance Trends, Weak/Strong Topics & Period Comparison',
      studentName,
      language,
      includeToc: sections.length >= 2,
      sections,
      secretsToRedact
    };
  },

  forRevisionPlan(
    plan: RevisionPlanResult,
    bookTitle: string,
    studentName: string,
    language: AppLanguage,
    secretsToRedact: string[] = []
  ): ExportDocumentRequest {
    const ar = language === 'ar';
    return {
      docType: 'REVISION_PLAN',
      title: ar ? `خطة المراجعة الذكية — ${bookTitle}` : `Personalized Revision Plan — ${bookTitle}`,
      subtitle: ar ? 'جدول مراجعة مخصص مبني على الأداء' : 'Targeted Revision Schedule & Coaching Plan',
      studentName,
      language,
      includeToc: true,
      sections: [
        {
          title: ar ? 'ملخص الخطة' : 'Revision Strategy',
          blocks: [
            { kind: 'paragraph', text: plan.summary },
            ...(plan.focusAreas.length > 0
              ? [{ kind: 'callout' as const, title: ar ? 'محاور التركيز' : 'Focus Areas', body: plan.focusAreas.join(' • ') }]
              : []),
            ...(plan.studyCoachTip
              ? [{ kind: 'callout' as const, title: ar ? 'نصيحة المدرب' : 'Study Coach Tip', body: plan.studyCoachTip }]
              : [])
          ]
        },
        {
          title: ar ? 'جدول الجلسات المقترح' : 'Session Schedule',
          blocks:
            plan.steps.length === 0
              ? [{ kind: 'paragraph', text: ar ? 'لا توجد جلسات مقترحة.' : 'No scheduled steps.' }]
              : plan.steps.map((step) => ({
                  kind: 'callout' as const,
                  title: `${step.dayLabel} • ${step.topic} (${step.durationMinutes}m • ${step.priority})`,
                  body: `${ar ? 'الفصل' : 'Ch.'} ${step.chapterNumber} • ${step.taskType}\n${step.goal}`
                }))
        }
      ],
      secretsToRedact
    };
  }
};

export function renderPrintableHtml(
  request: ExportDocumentRequest,
  signal?: AbortSignal
): string {
  if (signal?.aborted) {
    throw new DOMException('PDF export cancelled by user.', 'AbortError');
  }
  const ar = request.language === 'ar';
  const dir = ar ? 'rtl' : 'ltr';
  const secrets = request.secretsToRedact ?? [];
  const docBadge = cleanText(docTypeDisplayLabel(request.docType, request.language), secrets);
  const titleHtml = cleanText(request.title, secrets);
  const subtitleHtml = cleanText(request.subtitle, secrets);
  const studentHtml = cleanText(request.studentName || (ar ? 'طالب سُورا' : 'SŌRA Student'), secrets);
  const dateHtml = cleanText(formatDate(request.generatedAtMillis ?? Date.now(), request.language), secrets);

  const tocHtml =
    request.includeToc && request.sections.length >= 2
      ? `<nav class="toc-box">
          <h3>${ar ? 'فهرس المحتويات' : 'Table of Contents'}</h3>
          <ol>
            ${request.sections
              .map(
                (sec, idx) =>
                  `<li><a href="#sec-${idx + 1}">${idx + 1}. ${cleanText(sec.title, secrets)}</a></li>`
              )
              .join('')}
          </ol>
        </nav>`
      : '';

  const sectionsHtml = request.sections
    .map((sec, idx) => {
      if (signal?.aborted) {
        throw new DOMException('PDF export cancelled by user.', 'AbortError');
      }
      const blocksHtml = sec.blocks
        .map((blk) => {
          switch (blk.kind) {
            case 'paragraph':
              return `<p class="body-p">${cleanText(blk.text, secrets).replace(/\n/g, '<br/>')}</p>`;
            case 'bullets':
              return `<ul class="bullet-list">${blk.items
                .map((it) => `<li>${cleanText(it, secrets)}</li>`)
                .join('')}</ul>`;
            case 'kv':
              return `<div class="kv-grid">${blk.pairs
                .map(
                  ([k, v]) =>
                    `<div class="kv-item"><span class="kv-k">${cleanText(k, secrets)}</span><span class="kv-v">${cleanText(v, secrets)}</span></div>`
                )
                .join('')}</div>`;
            case 'callout':
              return `<div class="callout"><div class="callout-title">${cleanText(blk.title, secrets)}</div><div class="callout-body">${cleanText(blk.body, secrets).replace(/\n/g, '<br/>')}</div></div>`;
            case 'divider':
              return '<hr class="sep"/>';
          }
        })
        .join('\n');
      return `<section id="sec-${idx + 1}" class="doc-section">
        <h2>${idx + 1}. ${cleanText(sec.title, secrets)}</h2>
        ${blocksHtml}
      </section>`;
    })
    .join('\n');

  const pageCounterText = ar
    ? '"سُورا الأكاديمي • صفحة " counter(page) " من " counter(pages)'
    : '"SŌRA Academic Export • Page " counter(page) " of " counter(pages)';

  return `<!DOCTYPE html>
<html lang="${request.language}" dir="${dir}">
<head>
  <meta charset="UTF-8" />
  <title>${titleHtml}</title>
  <style>
    @page {
      size: A4;
      margin: 18mm 16mm 20mm 16mm;
      @bottom-center {
        content: ${pageCounterText};
        font-size: 9pt;
        color: #64748b;
      }
    }
    * { box-sizing: border-box; }
    body {
      font-family: 'Inter', 'Noto Sans Arabic', 'Segoe UI', system-ui, sans-serif;
      color: #111827;
      background: #ffffff;
      margin: 0;
      padding: 24px;
      line-height: 1.55;
      font-size: 13px;
    }
    .cover {
      background: #0f172a;
      color: #ffffff;
      border-radius: 12px;
      padding: 20px 24px;
      margin-bottom: 18px;
      border-inline-start: 6px solid #7c6cff;
    }
    .cover-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 11px;
      color: #a5b4fc;
      font-weight: 700;
      letter-spacing: 0.05em;
      margin-bottom: 8px;
    }
    .cover h1 { margin: 0 0 6px 0; font-size: 20px; }
    .cover-sub { margin: 0 0 10px 0; color: #cbd5e1; font-size: 13px; }
    .cover-meta { font-size: 11px; color: #94a3b8; }
    .toc-box {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 12px 16px;
      margin-bottom: 18px;
      page-break-inside: avoid;
    }
    .toc-box h3 { margin: 0 0 8px 0; font-size: 14px; color: #4338ca; }
    .toc-box ol { margin: 0; padding-inline-start: 20px; }
    .toc-box a { color: #1e293b; text-decoration: none; }
    .doc-section { margin-bottom: 18px; }
    .doc-section h2 {
      font-size: 15px;
      color: #3730a3;
      border-bottom: 1px solid #e2e8f0;
      padding-bottom: 4px;
      margin: 12px 0 8px 0;
      page-break-after: avoid;
    }
    .body-p { margin: 6px 0; color: #1f2937; }
    .bullet-list { margin: 6px 0; padding-inline-start: 20px; }
    .bullet-list li { margin-bottom: 4px; }
    .kv-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      gap: 8px;
      margin: 8px 0;
      page-break-inside: avoid;
    }
    .kv-item {
      background: #f1f5f9;
      border-radius: 8px;
      padding: 8px 10px;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .kv-k { font-size: 11px; color: #475569; font-weight: 600; }
    .kv-v { font-size: 13px; color: #0f172a; font-weight: 700; }
    .callout {
      background: #f8fafc;
      border-inline-start: 4px solid #6366f1;
      border-radius: 6px;
      padding: 10px 12px;
      margin: 8px 0;
      page-break-inside: avoid;
    }
    .callout-title { font-weight: 700; font-size: 13px; color: #1e1b4b; margin-bottom: 4px; }
    .callout-body { font-size: 12.5px; color: #334155; }
    .sep { border: 0; border-top: 1px solid #e2e8f0; margin: 12px 0; }
    .doc-footer {
      margin-top: 24px;
      padding-top: 10px;
      border-top: 1px solid #cbd5e1;
      font-size: 11px;
      color: #64748b;
      text-align: center;
    }
  </style>
</head>
<body>
  <header class="cover">
    <div class="cover-top"><span>SŌRA • ${ar ? 'سُورا' : 'Academic Studio'}</span><span>${docBadge}</span></div>
    <h1>${titleHtml}</h1>
    <p class="cover-sub">${subtitleHtml}</p>
    <div class="cover-meta">${studentHtml} • ${dateHtml}</div>
  </header>
  ${tocHtml}
  ${sectionsHtml}
  <footer class="doc-footer">
    ${ar ? 'تم التصدير بواسطة SŌRA — نظام الدراسة الذكي' : 'Generated by SŌRA Academic Study Engine'} • ${dateHtml}
  </footer>
</body>
</html>`;
}

export function triggerPrintHtmlAsPdf(html: string): boolean {
  if (typeof document === 'undefined') return false;
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  document.body.appendChild(iframe);
  const win = iframe.contentWindow;
  if (!win) {
    iframe.remove();
    return false;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
  setTimeout(() => {
    try {
      win.focus();
      win.print();
    } finally {
      setTimeout(() => iframe.remove(), 1500);
    }
  }, 150);
  return true;
}
