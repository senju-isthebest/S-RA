package com.example.data.export

import com.example.core.AppLanguage
import com.example.data.ai.RevisionPlanResult
import com.example.data.model.Book
import com.example.data.model.Chapter
import com.example.data.model.ExamRecord
import com.example.data.model.Flashcard
import com.example.data.model.QuestionItem
import com.example.data.model.StudyNote
import com.example.domain.StudyAnalyticsReport
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

enum class ExportDocType {
    STUDY_NOTES,
    TEXTBOOK_SUMMARY,
    GENERATED_EXAM,
    EXAM_ANSWER_KEY,
    FLASHCARDS,
    STUDY_PROGRESS_REPORT,
    CHAPTER_SUMMARY,
    LEARNING_ANALYTICS,
    REVISION_PLAN
}

sealed interface ExportBlock {
    data class Paragraph(val text: String) : ExportBlock
    data class BulletList(val items: List<String>) : ExportBlock
    data class KeyValueGrid(val pairs: List<Pair<String, String>>) : ExportBlock
    data class Callout(val title: String, val body: String) : ExportBlock
    data object Divider : ExportBlock
}

data class ExportSection(
    val title: String,
    val blocks: List<ExportBlock>
)

data class ExportDocumentRequest(
    val docType: ExportDocType,
    val title: String,
    val subtitle: String,
    val studentName: String,
    val language: AppLanguage,
    val includeToc: Boolean = true,
    val sections: List<ExportSection>,
    val secretsToRedact: List<String> = emptyList(),
    val generatedAtMillis: Long = System.currentTimeMillis()
)

object ExportDocumentFactory {

    private fun isAr(language: AppLanguage): Boolean = language == AppLanguage.ARABIC

    private fun formatDate(millis: Long, language: AppLanguage): String =
        SimpleDateFormat("MMM dd, yyyy", language.locale).format(Date(millis))

    fun forStudyNotes(
        notes: List<StudyNote>,
        bookTitle: String,
        studentName: String,
        language: AppLanguage,
        secretsToRedact: List<String> = emptyList()
    ): ExportDocumentRequest {
        val ar = isAr(language)
        val sections = if (notes.isEmpty()) {
            listOf(
                ExportSection(
                    title = if (ar) "الملاحظات الدراسية" else "Study Notes",
                    blocks = listOf(ExportBlock.Paragraph(if (ar) "لا توجد ملاحظات مسجلة بعد." else "No study notes recorded yet."))
                )
            )
        } else {
            notes.map { note ->
                val meta = buildList {
                    if (note.subjectName.isNotBlank()) add((if (ar) "المادة" else "Subject") to note.subjectName)
                    if (note.chapterNumber > 0) add((if (ar) "الفصل" else "Chapter") to note.chapterNumber.toString())
                    if (note.linkedPage > 0) add((if (ar) "الصفحة" else "Page") to note.linkedPage.toString())
                    if (note.linkedConcept.isNotBlank()) add((if (ar) "المفهوم" else "Concept") to note.linkedConcept)
                }
                ExportSection(
                    title = note.title.ifBlank { if (ar) "ملاحظة بدون عنوان" else "Untitled Note" },
                    blocks = buildList {
                        if (meta.isNotEmpty()) add(ExportBlock.KeyValueGrid(meta))
                        add(ExportBlock.Paragraph(note.contentMarkdown.ifBlank { if (ar) "(محتوى فارغ)" else "(Empty content)" }))
                    }
                )
            }
        }
        return ExportDocumentRequest(
            docType = ExportDocType.STUDY_NOTES,
            title = if (ar) "ملف الملاحظات الدراسية — $bookTitle" else "Study Notes — $bookTitle",
            subtitle = if (ar) "تصدير منسق للملاحظات والملخصات" else "Structured Academic Study Notes Export",
            studentName = studentName,
            language = language,
            includeToc = sections.size >= 2,
            sections = sections,
            secretsToRedact = secretsToRedact
        )
    }

    fun forTextbookSummary(
        book: Book,
        chapters: List<Chapter>,
        studentName: String,
        language: AppLanguage,
        secretsToRedact: List<String> = emptyList()
    ): ExportDocumentRequest {
        val ar = isAr(language)
        val sections = buildList {
            add(
                ExportSection(
                    title = if (ar) "النظرة التنفيذية الشاملة" else "Executive Book Overview",
                    blocks = listOf(
                        ExportBlock.KeyValueGrid(
                            listOf(
                                (if (ar) "الكتاب" else "Book") to book.title,
                                (if (ar) "المادة" else "Subject") to book.subjectName,
                                (if (ar) "الصفحات" else "Pages") to "${book.totalPages}",
                                (if (ar) "الإتقان" else "Mastery") to "${book.masteryScore}%"
                            )
                        ),
                        ExportBlock.Paragraph(
                            book.overview.ifBlank {
                                if (ar) "لم يتم إنشاء نظرة عامة شاملة بعد." else "Full-book executive overview has not been synthesized yet."
                            }
                        )
                    )
                )
            )
            if (book.formulaSheet.isNotBlank()) {
                add(
                    ExportSection(
                        title = if (ar) "ورقة القوانين والمعادلات الرئيسية" else "Master Formula & Principle Sheet",
                        blocks = listOf(ExportBlock.Callout(if (ar) "ملخص القوانين" else "Formula Reference", book.formulaSheet))
                    )
                )
            }
            chapters.sortedBy { it.chapterNumber }.forEach { ch ->
                add(
                    ExportSection(
                        title = if (ar) "الفصل ${ch.chapterNumber}: ${ch.title}" else "Chapter ${ch.chapterNumber}: ${ch.title}",
                        blocks = buildList {
                            add(
                                ExportBlock.KeyValueGrid(
                                    listOf(
                                        (if (ar) "النطاق" else "Pages") to "${ch.startPage}–${ch.endPage}",
                                        (if (ar) "الإتقان" else "Mastery") to "${ch.masteryScore}%"
                                    )
                                )
                            )
                            val body = ch.detailedSummary.ifBlank { ch.quickSummary }
                            if (body.isNotBlank()) add(ExportBlock.Paragraph(body))
                            if (ch.keyConcepts.isNotEmpty()) {
                                add(ExportBlock.Callout(if (ar) "المفاهيم الرئيسية" else "Key Concepts", ch.keyConcepts.joinToString(" • ")))
                            }
                            if (ch.formulas.isNotEmpty()) {
                                add(ExportBlock.BulletList(ch.formulas))
                            }
                        }
                    )
                )
            }
        }
        return ExportDocumentRequest(
            docType = ExportDocType.TEXTBOOK_SUMMARY,
            title = if (ar) "ملخص الكتاب الشامل: ${book.title}" else "Textbook Summary: ${book.title}",
            subtitle = if (ar) "مرجع متكامل لفصول الكتاب ومفاهيمه" else "Complete Textbook Synthesis & Chapter Guide",
            studentName = studentName,
            language = language,
            includeToc = sections.size >= 2,
            sections = sections,
            secretsToRedact = secretsToRedact
        )
    }

    fun forChapterSummary(
        bookTitle: String,
        chapter: Chapter,
        studentName: String,
        language: AppLanguage,
        secretsToRedact: List<String> = emptyList()
    ): ExportDocumentRequest {
        val ar = isAr(language)
        val sections = buildList {
            add(
                ExportSection(
                    title = if (ar) "الملخص السريع والتفصيلي" else "Quick & Detailed Summary",
                    blocks = buildList {
                        add(
                            ExportBlock.KeyValueGrid(
                                listOf(
                                    (if (ar) "الكتاب" else "Textbook") to bookTitle,
                                    (if (ar) "الفصل" else "Chapter") to "${chapter.chapterNumber}: ${chapter.title}",
                                    (if (ar) "الصفحات" else "Pages") to "${chapter.startPage}–${chapter.endPage}",
                                    (if (ar) "درجة الإتقان" else "Mastery") to "${chapter.masteryScore}%"
                                )
                            )
                        )
                        if (chapter.quickSummary.isNotBlank()) {
                            add(ExportBlock.Callout(if (ar) "الخلاصة السريعة" else "Quick Takeaway", chapter.quickSummary))
                        }
                        val detailed = chapter.detailedSummary.ifBlank { chapter.bulletSummary }
                        if (detailed.isNotBlank()) add(ExportBlock.Paragraph(detailed))
                    }
                )
            )
            if (chapter.keyConcepts.isNotEmpty() || chapter.importantDefinitions.isNotEmpty()) {
                add(
                    ExportSection(
                        title = if (ar) "المفاهيم والتعريفات" else "Concepts & Definitions",
                        blocks = buildList {
                            if (chapter.keyConcepts.isNotEmpty()) add(ExportBlock.BulletList(chapter.keyConcepts))
                            if (chapter.importantDefinitions.isNotEmpty()) add(ExportBlock.BulletList(chapter.importantDefinitions))
                        }
                    )
                )
            }
            if (chapter.formulas.isNotEmpty() || chapter.misconceptions.isNotEmpty()) {
                add(
                    ExportSection(
                        title = if (ar) "القوانين والأخطاء الشائعة" else "Formulas & Common Misconceptions",
                        blocks = buildList {
                            if (chapter.formulas.isNotEmpty()) add(ExportBlock.Callout(if (ar) "القوانين" else "Formulas", chapter.formulas.joinToString("\n")))
                            if (chapter.misconceptions.isNotEmpty()) add(ExportBlock.BulletList(chapter.misconceptions))
                        }
                    )
                )
            }
            if (chapter.examRevisionSummary.isNotBlank()) {
                add(
                    ExportSection(
                        title = if (ar) "مراجعة ليلة الاختبار" else "Exam Revision Sheet",
                        blocks = listOf(ExportBlock.Paragraph(chapter.examRevisionSummary))
                    )
                )
            }
        }
        return ExportDocumentRequest(
            docType = ExportDocType.CHAPTER_SUMMARY,
            title = if (ar) "ملخص الفصل ${chapter.chapterNumber}: ${chapter.title}" else "Chapter ${chapter.chapterNumber} Summary: ${chapter.title}",
            subtitle = bookTitle,
            studentName = studentName,
            language = language,
            includeToc = sections.size >= 2,
            sections = sections,
            secretsToRedact = secretsToRedact
        )
    }

    fun forGeneratedExam(
        examTitle: String,
        questions: List<QuestionItem>,
        durationMinutes: Long,
        studentName: String,
        language: AppLanguage,
        secretsToRedact: List<String> = emptyList()
    ): ExportDocumentRequest {
        val ar = isAr(language)
        val sections = buildList {
            add(
                ExportSection(
                    title = if (ar) "بيانات وتعليمات الاختبار" else "Exam Information & Instructions",
                    blocks = listOf(
                        ExportBlock.KeyValueGrid(
                            listOf(
                                (if (ar) "عدد الأسئلة" else "Questions") to "${questions.size}",
                                (if (ar) "الزمن المحدد" else "Duration") to if (ar) "$durationMinutes دقيقة" else "$durationMinutes mins",
                                (if (ar) "مجموع الدرجات" else "Total Marks") to "${questions.sumOf { it.marks }}",
                                (if (ar) "التاريخ" else "Date") to formatDate(System.currentTimeMillis(), language)
                            )
                        ),
                        ExportBlock.Paragraph(
                            if (ar) "اقرأ كل سؤال بعناية واختر أو اكتب الإجابة الأدق علميًا." else "Read each question carefully and provide accurate, clear responses."
                        )
                    )
                )
            )
            add(
                ExportSection(
                    title = if (ar) "أسئلة الاختبار" else "Exam Questions",
                    blocks = questions.mapIndexed { idx, q ->
                        val header = "${idx + 1}. [${q.difficulty}] (${q.marks} ${if (ar) "درجة" else "pts"}) ${q.questionText}"
                        val body = if (q.options.isNotEmpty()) {
                            q.options.mapIndexed { oIdx, opt -> "   ${('A' + oIdx)}) $opt" }.joinToString("\n")
                        } else {
                            if (ar) "\nالإجابة: _____________________________________________" else "\nAnswer: _____________________________________________"
                        }
                        ExportBlock.Callout(header, body)
                    }
                )
            )
        }
        return ExportDocumentRequest(
            docType = ExportDocType.GENERATED_EXAM,
            title = examTitle,
            subtitle = if (ar) "ورقة أسئلة اختبار SŌRA القابل للطباعة" else "SŌRA Printable Question Paper",
            studentName = studentName,
            language = language,
            includeToc = false,
            sections = sections,
            secretsToRedact = secretsToRedact
        )
    }

    fun forExamAnswerKey(
        examTitle: String,
        questions: List<QuestionItem>,
        examRecord: ExamRecord? = null,
        studentName: String,
        language: AppLanguage,
        secretsToRedact: List<String> = emptyList()
    ): ExportDocumentRequest {
        val ar = isAr(language)
        val sections = buildList {
            if (examRecord != null && examRecord.status == "SUBMITTED") {
                add(
                    ExportSection(
                        title = if (ar) "نتيجة الطالب الملخصة" else "Submitted Result Summary",
                        blocks = listOf(
                            ExportBlock.KeyValueGrid(
                                listOf(
                                    (if (ar) "النسبة" else "Score") to "${examRecord.percentage.toInt()}% (${examRecord.score}/${examRecord.totalMarks})",
                                    (if (ar) "الصحيحة" else "Correct") to "${examRecord.correctCount}",
                                    (if (ar) "الخاطئة" else "Incorrect") to "${examRecord.incorrectCount}"
                                )
                            )
                        )
                    )
                )
            }
            add(
                ExportSection(
                    title = if (ar) "نموذج الإجابات والتفسير العلمي" else "Official Answer Key & Explanations",
                    blocks = questions.mapIndexed { idx, q ->
                        val title = "${idx + 1}. ${q.questionText}"
                        val answerLabel = if (ar) "الإجابة الصحيحة:" else "Correct Answer:"
                        val explainLabel = if (ar) "التفسير:" else "Explanation:"
                        val refLabel = if (ar) "المرجع:" else "Source:"
                        val detail = buildString {
                            append("$answerLabel ${q.correctAnswer}\n")
                            if (q.explanation.isNotBlank()) append("$explainLabel ${q.explanation}\n")
                            append("$refLabel Ch.${q.chapterNumber} • p.${q.sourcePage}")
                        }
                        ExportBlock.Callout(title, detail.trim())
                    }
                )
            )
        }
        return ExportDocumentRequest(
            docType = ExportDocType.EXAM_ANSWER_KEY,
            title = if (ar) "مفتاح الإجابات — $examTitle" else "Answer Key — $examTitle",
            subtitle = if (ar) "الإجابات النموذجية والشرح التفصيلي" else "Verified Solutions & Page Citations",
            studentName = studentName,
            language = language,
            includeToc = sections.size >= 2,
            sections = sections,
            secretsToRedact = secretsToRedact
        )
    }

    fun forFlashcards(
        deckTitle: String,
        cards: List<Flashcard>,
        studentName: String,
        language: AppLanguage,
        secretsToRedact: List<String> = emptyList()
    ): ExportDocumentRequest {
        val ar = isAr(language)
        val sections = if (cards.isEmpty()) {
            listOf(
                ExportSection(
                    title = if (ar) "بطاقات الاستذكار" else "Flashcards",
                    blocks = listOf(ExportBlock.Paragraph(if (ar) "لا توجد بطاقات متاحة في هذه المجموعة." else "No flashcards in this deck yet."))
                )
            )
        } else {
            cards.chunked(12).mapIndexed { batchIdx, batch ->
                ExportSection(
                    title = if (ar) "المجموعة ${batchIdx + 1}" else "Card Set ${batchIdx + 1}",
                    blocks = batch.mapIndexed { i, fc ->
                        val num = batchIdx * 12 + i + 1
                        val frontLabel = if (ar) "الوجه" else "Front"
                        val backLabel = if (ar) "الخلف" else "Back"
                        val pageLabel = if (ar) "ص" else "p."
                        val hintLine = if (fc.hint.isNotBlank()) "\n(${if (ar) "تلميح:" else "Hint:"} ${fc.hint})" else ""
                        ExportBlock.Callout(
                            "#$num • ${fc.deckName} • Ch.${fc.chapterNumber} $pageLabel${fc.pageReference}",
                            "$frontLabel: ${fc.front}\n$backLabel: ${fc.back}$hintLine"
                        )
                    }
                )
            }
        }
        return ExportDocumentRequest(
            docType = ExportDocType.FLASHCARDS,
            title = if (ar) "بطاقات الحفظ والتكرار: $deckTitle" else "Flashcards Deck: $deckTitle",
            subtitle = if (ar) "${cards.size} بطاقة مراجعة ذكية" else "${cards.size} Spaced-Repetition Study Cards",
            studentName = studentName,
            language = language,
            includeToc = sections.size >= 2,
            sections = sections,
            secretsToRedact = secretsToRedact
        )
    }

    fun forStudyProgressReport(
        report: StudyAnalyticsReport,
        books: List<Book>,
        studentName: String,
        language: AppLanguage,
        secretsToRedact: List<String> = emptyList()
    ): ExportDocumentRequest {
        val ar = isAr(language)
        val sections = buildList {
            add(
                ExportSection(
                    title = if (ar) "ملخص التقدم الدراسي العام" else "Overall Study Progress Overview",
                    blocks = listOf(
                        ExportBlock.KeyValueGrid(
                            listOf(
                                (if (ar) "التقدم العام" else "Overall Progress") to "${report.overallProgressPercent}%",
                                (if (ar) "إنجاز القراءة" else "Reading Completion") to "${report.readingCompletionPercent}% (${report.totalPagesRead}/${report.totalPagesCount})",
                                (if (ar) "الفصول المكتملة" else "Chapters Mastered") to "${report.chaptersCompletedCount}/${report.totalChaptersCount}",
                                (if (ar) "سلسلة الالتزام الموثقة" else "Verified Streak") to if (ar) "${report.reliableStreakDays} يوم" else "${report.reliableStreakDays} days"
                            )
                        )
                    )
                )
            )
            add(
                ExportSection(
                    title = if (ar) "تقدم المواد والكتب" else "Subject & Book Progress",
                    blocks = if (books.isEmpty()) {
                        listOf(ExportBlock.Paragraph(if (ar) "لم تتم إضافة كتب بعد." else "No textbooks registered yet."))
                    } else {
                        listOf(
                            ExportBlock.BulletList(
                                books.map { b ->
                                    "${b.title} (${b.subjectName}) — ${b.masteryScore}% | ${b.currentPage}/${b.totalPages} ${if (ar) "صفحة" else "pages"}"
                                }
                            )
                        )
                    }
                )
            )
            if (report.subjectProgress.isNotEmpty()) {
                add(
                    ExportSection(
                        title = if (ar) "تفصيل التقدم حسب المادة" else "Progress Breakdown by Subject",
                        blocks = listOf(
                            ExportBlock.BulletList(
                                report.subjectProgress.map { sp ->
                                    val accStr = sp.questionAccuracyPercent?.let { "$it%" } ?: "-"
                                    "${sp.subjectName}: ${if (ar) "الإتقان" else "Mastery"} ${sp.avgMasteryPercent}% • ${if (ar) "الدقة" else "Accuracy"} $accStr • ${sp.focusMinutes}m"
                                }
                            )
                        )
                    )
                )
            }
        }
        return ExportDocumentRequest(
            docType = ExportDocType.STUDY_PROGRESS_REPORT,
            title = if (ar) "تقرير التقدم الدراسي" else "Study Progress Report",
            subtitle = if (ar) "بيانات حقيقية موثقة من سجل التعلم" else "Verified Real-Data Learning Progress Summary",
            studentName = studentName,
            language = language,
            includeToc = sections.size >= 2,
            sections = sections,
            secretsToRedact = secretsToRedact
        )
    }

    fun forLearningAnalytics(
        report: StudyAnalyticsReport,
        studentName: String,
        language: AppLanguage,
        secretsToRedact: List<String> = emptyList()
    ): ExportDocumentRequest {
        val ar = isAr(language)
        val sections = buildList {
            add(
                ExportSection(
                    title = if (ar) "مؤشرات الأداء التحليلية" else "Core Performance Metrics",
                    blocks = listOf(
                        ExportBlock.KeyValueGrid(
                            listOf(
                                (if (ar) "دقة الأسئلة" else "Question Accuracy") to if (report.hasAttemptedQuestions) "${report.questionAccuracyPercent}%" else "-",
                                (if (ar) "معدل الاختبارات" else "Exam Average") to if (report.submittedExamsCount > 0) "${report.avgExamScorePercent}%" else "-",
                                (if (ar) "ثبات البطاقات" else "Card Retention") to if (report.hasReviewedFlashcards) "${report.flashcardRetentionPercent}%" else "-",
                                (if (ar) "وقت التركيز المسجل" else "Recorded Focus Time") to "${report.totalRecordedFocusMinutes}m"
                            )
                        )
                    )
                )
            )
            add(
                ExportSection(
                    title = if (ar) "مقارنة آخر 7 أيام بالفترة السابقة" else "Recent 7 Days vs Prior Period",
                    blocks = listOf(
                        ExportBlock.KeyValueGrid(
                            listOf(
                                (if (ar) "دقائق الدراسة الأخيرة" else "Recent 7d Study") to "${report.periodComparison.recentStudyMinutes}m",
                                (if (ar) "دقائق الفترة السابقة" else "Prior 7d Study") to "${report.periodComparison.priorStudyMinutes}m",
                                (if (ar) "الفرق" else "Delta") to "${report.periodComparison.studyMinutesDelta}m",
                                (if (ar) "متوسط الاختبار الأخير" else "Recent Exam Avg") to (report.periodComparison.recentExamAvgPercent?.let { "${it.toInt()}%" } ?: "-")
                            )
                        )
                    )
                )
            )
            if (report.weakTopics.isNotEmpty()) {
                add(
                    ExportSection(
                        title = if (ar) "المواضيع الأضعف والأولى بالمراجعة" else "Weak Topics Requiring Revision",
                        blocks = listOf(
                            ExportBlock.BulletList(
                                report.weakTopics.map {
                                    "${it.topic} — ${it.accuracyPercent}% (${it.unresolvedMistakes} ${if (ar) "خطأ غير محلول" else "unresolved mistakes"})"
                                }
                            )
                        )
                    )
                )
            }
            if (report.strongTopics.isNotEmpty()) {
                add(
                    ExportSection(
                        title = if (ar) "نقاط القوة والإتقان" else "Strong & Mastered Topics",
                        blocks = listOf(
                            ExportBlock.BulletList(
                                report.strongTopics.map {
                                    "${it.topic} — ${it.accuracyPercent}% (${it.attempts} ${if (ar) "محاولة" else "attempts"})"
                                }
                            )
                        )
                    )
                )
            }
            if (report.examHistory.isNotEmpty()) {
                add(
                    ExportSection(
                        title = if (ar) "سجل نتائج الاختبارات" else "Exam Performance History",
                        blocks = listOf(
                            ExportBlock.BulletList(
                                report.examHistory.map { ex ->
                                    "${formatDate(ex.timestampMillis, language)}: ${ex.title} — ${ex.percentage.toInt()}% (${ex.score}/${ex.totalMarks})"
                                }
                            )
                        )
                    )
                )
            }
        }
        return ExportDocumentRequest(
            docType = ExportDocType.LEARNING_ANALYTICS,
            title = if (ar) "تقرير تحليلات التعلم الشامل" else "Learning Analytics Report",
            subtitle = if (ar) "تحليل الأداء، المواضيع الضعيفة والقوية، والاتجاهات الزمنية" else "Performance Trends, Topic Diagnostics & Period Deltas",
            studentName = studentName,
            language = language,
            includeToc = sections.size >= 2,
            sections = sections,
            secretsToRedact = secretsToRedact
        )
    }

    fun forRevisionPlan(
        plan: RevisionPlanResult,
        bookTitle: String,
        studentName: String,
        language: AppLanguage,
        secretsToRedact: List<String> = emptyList()
    ): ExportDocumentRequest {
        val ar = isAr(language)
        val sections = buildList {
            add(
                ExportSection(
                    title = if (ar) "استراتيجية المراجعة المخصصة" else "Personalized Revision Strategy",
                    blocks = buildList {
                        add(ExportBlock.Paragraph(plan.summary))
                        if (plan.focusAreas.isNotEmpty()) {
                            add(ExportBlock.Callout(if (ar) "محاور التركيز" else "Priority Focus Areas", plan.focusAreas.joinToString(" • ")))
                        }
                        if (plan.studyCoachTip.isNotBlank()) {
                            add(ExportBlock.Callout(if (ar) "توجيه المدرب الذكي" else "Study Coach Note", plan.studyCoachTip))
                        }
                    }
                )
            )
            add(
                ExportSection(
                    title = if (ar) "الجدول العملي للجلسات" else "Actionable Session Schedule",
                    blocks = if (plan.steps.isEmpty()) {
                        listOf(ExportBlock.Paragraph(if (ar) "لا توجد جلسات مجدولة." else "No scheduled steps."))
                    } else {
                        plan.steps.map { step ->
                            ExportBlock.Callout(
                                "${step.dayLabel} • ${step.topic} (${step.durationMinutes}m • ${step.priority})",
                                "${if (ar) "الفصل" else "Ch."} ${step.chapterNumber} • ${step.taskType}\n${step.goal}"
                            )
                        }
                    }
                )
            )
        }
        return ExportDocumentRequest(
            docType = ExportDocType.REVISION_PLAN,
            title = if (ar) "خطة المراجعة الذكية — $bookTitle" else "Personalized Revision Plan — $bookTitle",
            subtitle = if (ar) "خطة عملية مبنية على الفجوات المعرفية والأداء" else "Targeted Revision Schedule & Coaching Plan",
            studentName = studentName,
            language = language,
            includeToc = sections.size >= 2,
            sections = sections,
            secretsToRedact = secretsToRedact
        )
    }
}
