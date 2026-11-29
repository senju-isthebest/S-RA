import React, { useRef, useState } from 'react';
import type { RevisionPlanResult } from '../ai/studyAssistant';
import type { StudyAnalyticsReport } from '../engine/analyticsEngine';
import {
  docTypeDisplayLabel,
  renderPrintableHtml,
  triggerPrintHtmlAsPdf,
  WebExportFactory,
  type ExportDocType
} from '../engine/pdfExporter';
import { t } from '../i18n/translations';
import type { AppLanguage, Book, SoraWorkspaceState } from '../types/sora';

const ALL_DOC_TYPES: ExportDocType[] = [
  'STUDY_NOTES',
  'TEXTBOOK_SUMMARY',
  'CHAPTER_SUMMARY',
  'GENERATED_EXAM',
  'EXAM_ANSWER_KEY',
  'FLASHCARDS',
  'STUDY_PROGRESS_REPORT',
  'LEARNING_ANALYTICS',
  'REVISION_PLAN'
];

interface ExportPreviewModalProps {
  open: boolean;
  onClose: () => void;
  workspace: SoraWorkspaceState;
  analyticsReport: StudyAnalyticsReport;
  selectedBook?: Book;
  studentName: string;
  secretsToRedact: string[];
  latestRevisionPlan: RevisionPlanResult | null;
  initialDocType?: ExportDocType;
}

export const ExportPreviewModal: React.FC<ExportPreviewModalProps> = ({
  open,
  onClose,
  workspace,
  analyticsReport,
  selectedBook,
  studentName,
  secretsToRedact,
  latestRevisionPlan,
  initialDocType = 'STUDY_PROGRESS_REPORT'
}) => {
  const lang: AppLanguage = workspace.settings.language;
  const [docType, setDocType] = useState<ExportDocType>(initialDocType);
  const [includeToc, setIncludeToc] = useState(true);
  const [previewHtml, setPreviewHtml] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [generating, setGenerating] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  if (!open) return null;

  const generatePreview = () => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setGenerating(true);
    setErrorMsg('');
    try {
      const book = selectedBook ?? workspace.books[0];
      const baseBookTitle = book?.title ?? 'SŌRA Study Workspace';
      const fallbackPlan: RevisionPlanResult = latestRevisionPlan ?? {
        summary: analyticsReport.weakTopics.length
          ? `Prioritize reviewing ${analyticsReport.weakTopics.map((w) => w.topic).join(', ')}.`
          : 'Continue scheduled active recall and spaced repetition.',
        focusAreas: analyticsReport.weakTopics.map((w) => w.topic),
        steps: (workspace.tasks ?? []).slice(0, 5).map((task, idx) => ({
          dayLabel: `Day ${idx + 1}`,
          topic: task.title,
          chapterNumber: task.chapterNumber ?? 1,
          taskType: task.taskType,
          durationMinutes: task.estimatedMinutes,
          priority: task.priority,
          goal: `Target subject: ${task.subjectName}`
        })),
        studyCoachTip: 'Test yourself under timed conditions after reviewing notes.'
      };

      let req = (() => {
        switch (docType) {
          case 'STUDY_NOTES':
            return WebExportFactory.forStudyNotes(
              workspace.notes.filter((n) => !book || n.bookId === book.id),
              baseBookTitle,
              studentName,
              lang,
              secretsToRedact
            );
          case 'TEXTBOOK_SUMMARY':
            return book
              ? WebExportFactory.forTextbookSummary(book, studentName, lang, secretsToRedact)
              : WebExportFactory.forStudyProgressReport(analyticsReport, workspace.books, studentName, lang, secretsToRedact);
          case 'CHAPTER_SUMMARY': {
            const ch = book?.chapters[0];
            return book && ch
              ? WebExportFactory.forChapterSummary(
                  book.title,
                  ch,
                  book.pages
                    .filter((p) => p.pageNumber >= ch.startPage && p.pageNumber <= ch.endPage)
                    .map((p) => p.text)
                    .join('\n'),
                  studentName,
                  lang,
                  secretsToRedact
                )
              : WebExportFactory.forStudyProgressReport(analyticsReport, workspace.books, studentName, lang, secretsToRedact);
          }
          case 'GENERATED_EXAM': {
            const qs = workspace.questions.filter((q) => !book || q.bookId === book.id);
            return WebExportFactory.forGeneratedExam(`${baseBookTitle} Exam`, qs, studentName, lang, secretsToRedact);
          }
          case 'EXAM_ANSWER_KEY': {
            const qs = workspace.questions.filter((q) => !book || q.bookId === book.id);
            const latestExam = workspace.exams[0];
            return WebExportFactory.forExamAnswerKey(
              latestExam?.title ?? `${baseBookTitle} Exam`,
              qs,
              latestExam,
              studentName,
              lang,
              secretsToRedact
            );
          }
          case 'FLASHCARDS':
            return WebExportFactory.forFlashcards(
              baseBookTitle,
              workspace.flashcards.filter((f) => !book || f.bookId === book.id),
              studentName,
              lang,
              secretsToRedact
            );
          case 'STUDY_PROGRESS_REPORT':
            return WebExportFactory.forStudyProgressReport(analyticsReport, workspace.books, studentName, lang, secretsToRedact);
          case 'LEARNING_ANALYTICS':
            return WebExportFactory.forLearningAnalytics(analyticsReport, studentName, lang, secretsToRedact);
          case 'REVISION_PLAN':
            return WebExportFactory.forRevisionPlan(fallbackPlan, baseBookTitle, studentName, lang, secretsToRedact);
        }
      })();

      req = { ...req, includeToc };
      const html = renderPrintableHtml(req, ctrl.signal);
      setPreviewHtml(html);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'PDF preview failed');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={t(lang, 'exportModalTitle')}>
      <div className="modal-card">
        <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
          <h3 style={{ margin: 0 }}>{t(lang, 'exportModalTitle')}</h3>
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

        <label>{t(lang, 'exportDocTypeLabel')}</label>
        <select value={docType} onChange={(e) => setDocType(e.target.value as ExportDocType)}>
          {ALL_DOC_TYPES.map((dt) => (
            <option key={dt} value={dt}>
              {docTypeDisplayLabel(dt, lang)}
            </option>
          ))}
        </select>

        <label className="row-wrap">
          <input
            type="checkbox"
            style={{ width: 'auto' }}
            checked={includeToc}
            onChange={(e) => setIncludeToc(e.target.checked)}
          />
          <span>{t(lang, 'exportIncludeToc')}</span>
        </label>

        <div className="row-wrap">
          <button type="button" className="btn" disabled={generating} onClick={generatePreview}>
            {t(lang, 'exportGenerateBtn')}
          </button>
          {generating && (
            <button type="button" className="btn danger" onClick={() => abortRef.current?.abort()}>
              {t(lang, 'exportCancelBtn')}
            </button>
          )}
          {previewHtml && (
            <>
              <button type="button" className="btn secondary" onClick={() => triggerPrintHtmlAsPdf(previewHtml)}>
                {t(lang, 'exportPrintPdfBtn')}
              </button>
              <button
                type="button"
                className="btn secondary"
                onClick={() => {
                  const blob = new Blob([previewHtml], { type: 'text/html;charset=utf-8' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `sora_${docType.toLowerCase()}.html`;
                  a.click();
                  URL.revokeObjectURL(url);
                }}
              >
                {t(lang, 'exportDownloadHtmlBtn')}
              </button>
            </>
          )}
        </div>

        {errorMsg && <p className="badge warn">{errorMsg}</p>}

        {previewHtml && (
          <iframe
            title="SŌRA PDF Preview"
            sandbox=""
            srcDoc={previewHtml}
            className="preview-frame"
          />
        )}
      </div>
    </div>
  );
};
