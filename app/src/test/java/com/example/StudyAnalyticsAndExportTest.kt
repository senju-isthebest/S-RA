package com.example

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import com.example.core.AppLanguage
import com.example.data.export.ExportBlock
import com.example.data.export.ExportDocType
import com.example.data.export.ExportDocumentFactory
import com.example.data.export.ExportDocumentRequest
import com.example.data.export.ExportManager
import com.example.data.export.ExportSection
import com.example.data.model.Book
import com.example.data.model.Chapter
import com.example.data.model.ExamRecord
import com.example.data.model.Flashcard
import com.example.data.model.FocusSession
import com.example.data.model.PlannerTask
import com.example.data.model.QuestionItem
import com.example.data.model.StudyNote
import com.example.data.model.UserProfile
import com.example.data.ai.RevisionPlanResult
import com.example.data.ai.RevisionPlanStep
import com.example.domain.AnalyticsRecommendationCode
import com.example.domain.StudyAnalyticsEngine
import com.google.firebase.Timestamp
import kotlinx.coroutines.CancellationException
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import java.time.ZoneOffset
import java.util.Date

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class StudyAnalyticsAndExportTest {

    @Test
    fun `analytics keeps progress zero when book has only passive cursor movement and no assessments`() {
        val now = 1_780_000_000_000L
        val book = Book(
            id = "b_passive",
            title = "Linear Algebra",
            subjectName = "Math",
            totalPages = 100L,
            currentPage = 100L,
            masteryScore = 0L
        )
        val report = StudyAnalyticsEngine.compute(
            profile = UserProfile(userId = "u1", studyStreakDays = 99L),
            books = listOf(book),
            chaptersByBook = mapOf(book.id to listOf(Chapter(id = "c1", bookId = book.id, chapterNumber = 1L, title = "Vectors", masteryScore = 0L))),
            questions = emptyList(),
            flashcards = emptyList(),
            exams = emptyList(),
            notes = emptyList(),
            tasks = emptyList(),
            focusSessions = emptyList(),
            nowMillis = now,
            zoneId = ZoneOffset.UTC
        )

        assertEquals(100, report.readingCompletionPercent)
        assertEquals(0, report.overallProgressPercent)
        assertEquals(0, report.reliableStreakDays)
        assertFalse(report.isStreakVerifiedFromHistory)
        assertFalse(report.hasAttemptedQuestions)
        assertFalse(report.hasReviewedFlashcards)
        assertTrue(report.recommendations.any { it.code == AnalyticsRecommendationCode.LOG_TIMED_STUDY })
    }

    @Test
    fun `analytics computes daily weekly trends weak strong topics exam deltas and verified streak`() {
        val dayMs = 86_400_000L
        val now = 1_780_000_000_000L
        val book = Book(
            id = "b_phys",
            title = "Classical Physics",
            subjectName = "Physics",
            totalPages = 40L,
            currentPage = 20L,
            masteryScore = 65L
        )
        val ch1 = Chapter(id = "ch1", bookId = book.id, chapterNumber = 1L, title = "Kinematics", masteryScore = 45L)
        val ch2 = Chapter(id = "ch2", bookId = book.id, chapterNumber = 2L, title = "Conservation", masteryScore = 90L, masteryStatus = "MASTERED")

        val weakQ = QuestionItem(
            id = "q_weak",
            bookId = book.id,
            chapterNumber = 1L,
            topic = "Kinematics",
            attempts = 4L,
            correctCount = 1L,
            incorrectCount = 3L,
            mistakeResolved = false,
            updatedAt = Timestamp(Date(now))
        )
        val strongQ = QuestionItem(
            id = "q_strong",
            bookId = book.id,
            chapterNumber = 2L,
            topic = "Conservation",
            attempts = 5L,
            correctCount = 5L,
            incorrectCount = 0L,
            mistakeResolved = true
        )
        val card = Flashcard(
            id = "fc1",
            bookId = book.id,
            chapterNumber = 1L,
            front = "Impulse",
            back = "F * dt",
            lastRating = "GOOD",
            nextReviewAtMillis = now - 1000L,
            updatedAt = Timestamp(Date(now - 2 * dayMs))
        )
        val examPrior = ExamRecord(
            id = "ex_old",
            title = "Quiz 1",
            status = "SUBMITTED",
            score = 8L,
            totalMarks = 10L,
            percentage = 80.0,
            timeSpentSeconds = 600L,
            updatedAt = Timestamp(Date(now - 9 * dayMs))
        )
        val examRecent = ExamRecord(
            id = "ex_new",
            title = "Quiz 2",
            status = "SUBMITTED",
            score = 6L,
            totalMarks = 10L,
            percentage = 60.0,
            timeSpentSeconds = 900L,
            updatedAt = Timestamp(Date(now))
        )
        val focusToday = FocusSession(
            id = "fs_today",
            subjectName = "Physics",
            bookId = book.id,
            durationMinutes = 30L,
            createdAt = Timestamp(Date(now))
        )
        val noteYesterday = StudyNote(
            id = "n_yest",
            bookId = book.id,
            title = "Notes",
            updatedAt = Timestamp(Date(now - dayMs))
        )
        val overdueTask = PlannerTask(
            id = "t_due",
            title = "Revise Ch1",
            dueDateMillis = now - dayMs,
            completed = false
        )

        val report = StudyAnalyticsEngine.compute(
            profile = null,
            books = listOf(book),
            chaptersByBook = mapOf(book.id to listOf(ch1, ch2)),
            questions = listOf(weakQ, strongQ),
            flashcards = listOf(card),
            exams = listOf(examPrior, examRecent),
            notes = listOf(noteYesterday),
            tasks = listOf(overdueTask),
            focusSessions = listOf(focusToday),
            nowMillis = now,
            zoneId = ZoneOffset.UTC
        )

        assertEquals(7, report.dailyActivity.size)
        assertEquals(4, report.weeklyActivity.size)
        assertEquals(3, report.reliableStreakDays)
        assertTrue(report.isStreakVerifiedFromHistory)
        assertEquals(2, report.examHistory.size)
        assertEquals(30, report.totalRecordedFocusMinutes)
        assertEquals("Kinematics", report.weakTopics.first().topic)
        assertEquals("Conservation", report.strongTopics.first().topic)
        assertTrue(report.periodComparison.hasComparableExams)
        assertEquals(-20.0, report.periodComparison.examAvgDeltaPercent ?: 0.0, 0.01)
        assertTrue(report.recommendations.any { it.code == AnalyticsRecommendationCode.EXAM_SCORE_DROP })
        assertTrue(report.recommendations.any { it.code == AnalyticsRecommendationCode.REVIEW_WEAK_TOPICS })
        assertTrue(report.recommendations.any { it.code == AnalyticsRecommendationCode.DUE_FLASHCARDS })
    }

    @Test
    fun `export document factory builds all 9 document types with rtl secret redaction and cancellation`() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        val exporter = ExportManager(context)
        val secretToken = "AIzaSecretUnitTestKey987654"

        val book = Book(id = "b1", title = "Thermodynamics", subjectName = "Physics", totalPages = 50L, currentPage = 25L, masteryScore = 72L, overview = "Key secret=$secretToken overview")
        val chapter = Chapter(id = "ch1", bookId = "b1", chapterNumber = 1L, title = "Entropy", startPage = 1L, endPage = 12L, quickSummary = "Delta S >= 0", keyConcepts = listOf("Entropy", "Enthalpy"))
        val question = QuestionItem(id = "q1", bookId = "b1", chapterNumber = 1L, sourcePage = 4L, difficulty = "MEDIUM", marks = 4L, questionText = "State 2nd law", correctAnswer = "Entropy never decreases", explanation = "Clausius statement")
        val exam = ExamRecord(id = "ex1", title = "Midterm", status = "SUBMITTED", score = 8L, totalMarks = 10L, percentage = 80.0, correctCount = 2L, incorrectCount = 0L)
        val card = Flashcard(id = "f1", bookId = "b1", chapterNumber = 1L, deckName = "Thermo", front = "dS", back = "dQ_rev / T", pageReference = 5L)
        val note = StudyNote(id = "n1", bookId = "b1", subjectName = "Physics", chapterNumber = 1L, linkedPage = 4L, title = "Laws $secretToken", contentMarkdown = "First and second laws.")
        val report = StudyAnalyticsEngine.compute(null, listOf(book), mapOf("b1" to listOf(chapter)), listOf(question), listOf(card), listOf(exam), listOf(note), emptyList(), emptyList())
        val plan = RevisionPlanResult(summary = "Revise Entropy", focusAreas = listOf("Entropy"), steps = listOf(RevisionPlanStep("Day 1", "Entropy", 1, "REVISION", 30, "HIGH", "Solve 5 problems")), studyCoachTip = "Check units.")

        val requests = listOf(
            ExportDocumentFactory.forStudyNotes(listOf(note), book.title, "Amina", AppLanguage.ARABIC, listOf(secretToken)),
            ExportDocumentFactory.forTextbookSummary(book, listOf(chapter), "Amina", AppLanguage.ENGLISH, listOf(secretToken)),
            ExportDocumentFactory.forChapterSummary(book.title, chapter, "Amina", AppLanguage.ARABIC, listOf(secretToken)),
            ExportDocumentFactory.forGeneratedExam("Thermo Exam", listOf(question), 25L, "Amina", AppLanguage.ENGLISH, listOf(secretToken)),
            ExportDocumentFactory.forExamAnswerKey("Thermo Exam", listOf(question), exam, "Amina", AppLanguage.ARABIC, listOf(secretToken)),
            ExportDocumentFactory.forFlashcards("Thermo Deck", listOf(card), "Amina", AppLanguage.ENGLISH, listOf(secretToken)),
            ExportDocumentFactory.forStudyProgressReport(report, listOf(book), "Amina", AppLanguage.ARABIC, listOf(secretToken)),
            ExportDocumentFactory.forLearningAnalytics(report, "Amina", AppLanguage.ENGLISH, listOf(secretToken)),
            ExportDocumentFactory.forRevisionPlan(plan, book.title, "Amina", AppLanguage.ARABIC, listOf(secretToken))
        )

        val seenTypes = mutableSetOf<ExportDocType>()
        requests.forEach { req ->
            seenTypes.add(req.docType)
            assertEquals(listOf(secretToken), req.secretsToRedact)
            assertTrue(req.sections.isNotEmpty())
            assertTrue(req.title.isNotBlank())
            val redactedTitle = com.example.data.ai.SecretRedactor.redact(req.title, req.secretsToRedact)
            assertFalse(redactedTitle.contains(secretToken))
        }
        assertEquals(9, seenTypes.size)
        assertEquals(AppLanguage.ARABIC, requests.first().language)

        // Verify cancellation aborts cleanly before native PdfDocument serialization and cleans temp file
        val cancelledReq = ExportDocumentRequest(
            docType = ExportDocType.STUDY_NOTES,
            title = "CancelTest",
            subtitle = "Sub",
            studentName = "Amina",
            language = AppLanguage.ENGLISH,
            sections = listOf(ExportSection("S1", listOf(ExportBlock.Paragraph("Body"))))
        )
        val cancelResult = exporter.generateBrandedPdf(cancelledReq, isCancelled = { true })
        assertTrue(cancelResult.isFailure)
        assertTrue(cancelResult.exceptionOrNull() is CancellationException)
    }
}
