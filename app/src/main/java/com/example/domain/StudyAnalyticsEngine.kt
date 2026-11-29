package com.example.domain

import com.example.data.model.Book
import com.example.data.model.Chapter
import com.example.data.model.ExamRecord
import com.example.data.model.Flashcard
import com.example.data.model.FocusSession
import com.example.data.model.PlannerTask
import com.example.data.model.QuestionItem
import com.example.data.model.StudyNote
import com.example.data.model.UserProfile
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlin.math.roundToInt

enum class AnalyticsRecommendationCode {
    START_FIRST_BOOK,
    LOG_TIMED_STUDY,
    REVIEW_WEAK_TOPICS,
    DUE_FLASHCARDS,
    OVERDUE_TASKS,
    INCOMPLETE_CHAPTERS,
    EXAM_SCORE_DROP,
    MAINTAIN_MOMENTUM
}

data class DailyActivityPoint(
    val dateKey: String,
    val label: String,
    val epochDay: Long,
    val studyMinutes: Int,
    val examsSubmitted: Int,
    val avgExamPercent: Double?,
    val flashcardsReviewed: Int,
    val tasksCompleted: Int,
    val notesUpdated: Int,
    val totalEvents: Int
)

data class WeeklyActivitySummary(
    val weekLabel: String,
    val startDateKey: String,
    val endDateKey: String,
    val studyMinutes: Int,
    val examsSubmitted: Int,
    val avgExamPercent: Double?,
    val totalEvents: Int
)

data class ExamPerformancePoint(
    val examId: String,
    val title: String,
    val timestampMillis: Long,
    val percentage: Double,
    val score: Long,
    val totalMarks: Long,
    val timeSpentSeconds: Long
)

data class PeriodComparison(
    val recentStudyMinutes: Int,
    val priorStudyMinutes: Int,
    val studyMinutesDelta: Int,
    val recentExamAvgPercent: Double?,
    val priorExamAvgPercent: Double?,
    val examAvgDeltaPercent: Double?,
    val recentEventsCount: Int,
    val priorEventsCount: Int,
    val hasComparableActivity: Boolean,
    val hasComparableExams: Boolean
)

data class SubjectProgressMetric(
    val subjectName: String,
    val bookCount: Int,
    val avgMasteryPercent: Int,
    val readingProgressPercent: Int,
    val focusMinutes: Int,
    val questionAccuracyPercent: Int?,
    val attemptedQuestions: Int
)

data class ChapterProgressMetric(
    val bookId: String,
    val bookTitle: String,
    val chapterNumber: Long,
    val chapterTitle: String,
    val masteryScore: Int,
    val masteryStatus: String,
    val questionAccuracyPercent: Int?,
    val unresolvedMistakes: Int
)

data class TopicPerformanceMetric(
    val topic: String,
    val bookId: String,
    val chapterNumber: Long,
    val attempts: Int,
    val correctCount: Int,
    val incorrectCount: Int,
    val unresolvedMistakes: Int,
    val accuracyPercent: Int
)

data class AnalyticsRecommendation(
    val code: AnalyticsRecommendationCode,
    val primaryArg: String = "",
    val secondaryCount: Int = 0
)

data class StudyAnalyticsReport(
    val generatedAtMillis: Long,
    val hasAnyActivityData: Boolean,
    val hasReliableTimelineData: Boolean,
    val overallProgressPercent: Int,
    val readingCompletionPercent: Int,
    val totalPagesRead: Long,
    val totalPagesCount: Long,
    val chaptersCompletedCount: Int,
    val totalChaptersCount: Int,
    val questionAccuracyPercent: Int,
    val hasAttemptedQuestions: Boolean,
    val attemptedQuestionsCount: Int,
    val flashcardRetentionPercent: Int,
    val hasReviewedFlashcards: Boolean,
    val reviewedFlashcardsCount: Int,
    val dueFlashcardsCount: Int,
    val submittedExamsCount: Int,
    val avgExamScorePercent: Int,
    val totalRecordedFocusMinutes: Int,
    val focusSessionsCount: Int,
    val tasksCompletedCount: Int,
    val totalTasksCount: Int,
    val overdueTasksCount: Int,
    val notesCount: Int,
    val reliableStreakDays: Int,
    val isStreakVerifiedFromHistory: Boolean,
    val dailyActivity: List<DailyActivityPoint>,
    val weeklyActivity: List<WeeklyActivitySummary>,
    val examHistory: List<ExamPerformancePoint>,
    val periodComparison: PeriodComparison,
    val subjectProgress: List<SubjectProgressMetric>,
    val chapterProgress: List<ChapterProgressMetric>,
    val weakTopics: List<TopicPerformanceMetric>,
    val strongTopics: List<TopicPerformanceMetric>,
    val recommendations: List<AnalyticsRecommendation>
)

object StudyAnalyticsEngine {

    private const val DAY_MILLIS = 86_400_000L

    private data class TimedEvent(
        val epochMillis: Long,
        val studyMinutes: Int = 0,
        val examPercent: Double? = null,
        val flashcardReviewed: Boolean = false,
        val taskCompleted: Boolean = false,
        val noteUpdated: Boolean = false
    )

    fun compute(
        profile: UserProfile?,
        books: List<Book>,
        chaptersByBook: Map<String, List<Chapter>>,
        questions: List<QuestionItem>,
        flashcards: List<Flashcard>,
        exams: List<ExamRecord>,
        notes: List<StudyNote>,
        tasks: List<PlannerTask>,
        focusSessions: List<FocusSession>,
        nowMillis: Long = System.currentTimeMillis(),
        zoneId: ZoneId = ZoneId.systemDefault()
    ): StudyAnalyticsReport {
        val activeBooks = books.filter { !it.archived }
        val activeQuestions = questions.filter { !it.hidden }

        // Reading & chapter completion strictly from persisted book/chapter counts
        val totalPagesCount = activeBooks.sumOf { it.totalPages.coerceAtLeast(0L) }
        val totalPagesRead = activeBooks.sumOf {
            if (it.totalPages <= 0L) 0L else it.currentPage.coerceIn(1L, it.totalPages)
        }
        val readingCompletionPercent = if (totalPagesCount > 0L) {
            ((totalPagesRead.toDouble() / totalPagesCount.toDouble()) * 100.0).roundToInt().coerceIn(0, 100)
        } else 0

        val allChapters = activeBooks.flatMap { book ->
            (chaptersByBook[book.id].orEmpty()).map { book to it }
        }
        val totalChaptersCount = allChapters.size
        val chaptersCompletedCount = allChapters.count { (_, ch) ->
            ch.masteryStatus == "MASTERED" || ch.masteryScore >= 80L
        }

        // Questions accuracy
        val attemptedQuestions = activeQuestions.filter { it.attempts > 0L }
        val totalAttempts = attemptedQuestions.sumOf { it.attempts }
        val totalCorrect = attemptedQuestions.sumOf { it.correctCount.coerceAtMost(it.attempts) }
        val questionAccuracyPercent = if (totalAttempts > 0L) {
            ((totalCorrect.toDouble() / totalAttempts.toDouble()) * 100.0).roundToInt().coerceIn(0, 100)
        } else 0

        // Flashcards retention & due count
        val reviewedCards = flashcards.filter { it.lastRating != "UNSEEN" }
        val retainedCardsCount = reviewedCards.count { it.lastRating != "HARD" }
        val flashcardRetentionPercent = if (reviewedCards.isNotEmpty()) {
            ((retainedCardsCount.toDouble() / reviewedCards.size.toDouble()) * 100.0).roundToInt().coerceIn(0, 100)
        } else 0
        val dueFlashcardsCount = flashcards.count { it.nextReviewAtMillis <= nowMillis }

        // Exams submitted
        val submittedExams = exams.filter { it.status == "SUBMITTED" }
        val avgExamScorePercent = if (submittedExams.isNotEmpty()) {
            submittedExams.map { it.percentage }.average().roundToInt().coerceIn(0, 100)
        } else 0

        // Tasks
        val tasksCompletedCount = tasks.count { it.completed }
        val overdueTasksCount = tasks.count { !it.completed && it.dueDateMillis < nowMillis }

        // Recorded focus minutes (never fabricate from missing sessions)
        val totalRecordedFocusMinutes = focusSessions.sumOf { it.durationMinutes.toInt().coerceAtLeast(0) }

        // Overall learning progress composite only over metrics that actually exist
        val progressSignals = mutableListOf<Double>()
        if (activeBooks.isNotEmpty()) {
            val masteryAvg = activeBooks.map { it.masteryScore.coerceIn(0L, 100L).toDouble() }.average()
            if (masteryAvg > 0.0 || readingCompletionPercent > 0) {
                progressSignals.add(if (masteryAvg > 0.0) masteryAvg else readingCompletionPercent.toDouble())
            }
        }
        if (totalChaptersCount > 0) {
            val chAvg = allChapters.map { it.second.masteryScore.coerceIn(0L, 100L).toDouble() }.average()
            if (chAvg > 0.0) progressSignals.add(chAvg)
        }
        if (totalAttempts > 0L) progressSignals.add(questionAccuracyPercent.toDouble())
        if (submittedExams.isNotEmpty()) progressSignals.add(avgExamScorePercent.toDouble())
        if (reviewedCards.isNotEmpty()) progressSignals.add(flashcardRetentionPercent.toDouble())
        val overallProgressPercent = if (progressSignals.isEmpty()) 0 else {
            progressSignals.average().roundToInt().coerceIn(0, 100)
        }

        // Collect strictly recorded timestamps
        val timedEvents = mutableListOf<TimedEvent>()
        focusSessions.forEach { fs ->
            val ts = fs.createdAt?.toDate()?.time ?: fs.updatedAt?.toDate()?.time
            if (ts != null && ts > 0L) {
                timedEvents.add(TimedEvent(epochMillis = ts, studyMinutes = fs.durationMinutes.toInt().coerceAtLeast(0)))
            }
        }
        submittedExams.forEach { ex ->
            val ts = ex.updatedAt?.toDate()?.time ?: ex.createdAt?.toDate()?.time
            if (ts != null && ts > 0L) {
                timedEvents.add(
                    TimedEvent(
                        epochMillis = ts,
                        studyMinutes = (ex.timeSpentSeconds / 60L).toInt().coerceAtLeast(0),
                        examPercent = ex.percentage
                    )
                )
            }
        }
        notes.forEach { n ->
            val ts = n.updatedAt?.toDate()?.time ?: n.createdAt?.toDate()?.time
            if (ts != null && ts > 0L) {
                timedEvents.add(TimedEvent(epochMillis = ts, noteUpdated = true))
            }
        }
        reviewedCards.forEach { fc ->
            val ts = fc.updatedAt?.toDate()?.time
            if (ts != null && ts > 0L) {
                timedEvents.add(TimedEvent(epochMillis = ts, flashcardReviewed = true))
            }
        }
        tasks.filter { it.completed }.forEach { t ->
            val ts = t.updatedAt?.toDate()?.time
            if (ts != null && ts > 0L) {
                timedEvents.add(TimedEvent(epochMillis = ts, taskCompleted = true))
            }
        }

        val todayDate = Instant.ofEpochMilli(nowMillis).atZone(zoneId).toLocalDate()
        val keyFmt = DateTimeFormatter.ISO_LOCAL_DATE
        val shortFmt = DateTimeFormatter.ofPattern("MM/dd", Locale.US)

        val eventsByDate = timedEvents.groupBy { ev ->
            Instant.ofEpochMilli(ev.epochMillis).atZone(zoneId).toLocalDate()
        }

        // Daily activity for last 7 days
        val dailyActivity = (6 downTo 0).map { offset ->
            val date = todayDate.minusDays(offset.toLong())
            val evs = eventsByDate[date].orEmpty()
            val examScores = evs.mapNotNull { it.examPercent }
            DailyActivityPoint(
                dateKey = date.format(keyFmt),
                label = date.format(shortFmt),
                epochDay = date.toEpochDay(),
                studyMinutes = evs.sumOf { it.studyMinutes },
                examsSubmitted = examScores.size,
                avgExamPercent = if (examScores.isEmpty()) null else examScores.average(),
                flashcardsReviewed = evs.count { it.flashcardReviewed },
                tasksCompleted = evs.count { it.taskCompleted },
                notesUpdated = evs.count { it.noteUpdated },
                totalEvents = evs.size
            )
        }

        // Weekly summary for last 4 weeks
        val weeklyActivity = (3 downTo 0).map { weekOffset ->
            val endDay = todayDate.minusDays(weekOffset * 7L)
            val startDay = endDay.minusDays(6L)
            val evs = timedEvents.filter { ev ->
                val d = Instant.ofEpochMilli(ev.epochMillis).atZone(zoneId).toLocalDate()
                !d.isBefore(startDay) && !d.isAfter(endDay)
            }
            val examScores = evs.mapNotNull { it.examPercent }
            WeeklyActivitySummary(
                weekLabel = startDay.format(shortFmt),
                startDateKey = startDay.format(keyFmt),
                endDateKey = endDay.format(keyFmt),
                studyMinutes = evs.sumOf { it.studyMinutes },
                examsSubmitted = examScores.size,
                avgExamPercent = if (examScores.isEmpty()) null else examScores.average(),
                totalEvents = evs.size
            )
        }

        // Exam history timeline
        val examHistory = submittedExams.mapNotNull { ex ->
            val ts = ex.updatedAt?.toDate()?.time ?: ex.createdAt?.toDate()?.time ?: return@mapNotNull null
            ExamPerformancePoint(
                examId = ex.id,
                title = ex.title.ifBlank { ex.preset },
                timestampMillis = ts,
                percentage = ex.percentage.coerceIn(0.0, 100.0),
                score = ex.score,
                totalMarks = ex.totalMarks,
                timeSpentSeconds = ex.timeSpentSeconds
            )
        }.sortedBy { it.timestampMillis }

        // Period comparison: recent 7d [now - 7d, now] vs prior 7d [now - 14d, now - 7d)
        val recentCutoff = nowMillis - 7L * DAY_MILLIS
        val priorCutoff = nowMillis - 14L * DAY_MILLIS
        val recentEvents = timedEvents.filter { it.epochMillis in recentCutoff..nowMillis }
        val priorEvents = timedEvents.filter { it.epochMillis in priorCutoff until recentCutoff }

        val recentStudyMinutes = recentEvents.sumOf { it.studyMinutes }
        val priorStudyMinutes = priorEvents.sumOf { it.studyMinutes }
        val recentExamScores = recentEvents.mapNotNull { it.examPercent }
        val priorExamScores = priorEvents.mapNotNull { it.examPercent }
        val recentExamAvg = if (recentExamScores.isEmpty()) null else recentExamScores.average()
        val priorExamAvg = if (priorExamScores.isEmpty()) null else priorExamScores.average()
        val examDelta = if (recentExamAvg != null && priorExamAvg != null) recentExamAvg - priorExamAvg else null

        val periodComparison = PeriodComparison(
            recentStudyMinutes = recentStudyMinutes,
            priorStudyMinutes = priorStudyMinutes,
            studyMinutesDelta = recentStudyMinutes - priorStudyMinutes,
            recentExamAvgPercent = recentExamAvg,
            priorExamAvgPercent = priorExamAvg,
            examAvgDeltaPercent = examDelta,
            recentEventsCount = recentEvents.size,
            priorEventsCount = priorEvents.size,
            hasComparableActivity = recentEvents.isNotEmpty() && priorEvents.isNotEmpty(),
            hasComparableExams = recentExamAvg != null && priorExamAvg != null
        )

        // Reliable streak verification strictly from recorded event dates
        val activeDates = eventsByDate.keys
        val verifiedStreak = computeStreakFromDates(activeDates, todayDate)
        val reliableStreakDays = if (timedEvents.isNotEmpty()) {
            verifiedStreak
        } else {
            0
        }

        // Subject progress
        val subjectNames = (activeBooks.map { it.subjectName.ifBlank { "General" } } +
            focusSessions.map { it.subjectName.ifBlank { "General" } }).distinct()
        val bookMap = activeBooks.associateBy { it.id }

        val subjectProgress = subjectNames.map { subj ->
            val subjBooks = activeBooks.filter { it.subjectName.ifBlank { "General" } == subj }
            val subjBookIds = subjBooks.map { it.id }.toSet()
            val subjQuestions = attemptedQuestions.filter { it.bookId in subjBookIds }
            val subjAttempts = subjQuestions.sumOf { it.attempts }
            val subjCorrect = subjQuestions.sumOf { it.correctCount.coerceAtMost(it.attempts) }
            val subjFocus = focusSessions.filter { it.subjectName.ifBlank { "General" } == subj }
                .sumOf { it.durationMinutes.toInt().coerceAtLeast(0) }
            val subjPagesTotal = subjBooks.sumOf { it.totalPages.coerceAtLeast(0L) }
            val subjPagesRead = subjBooks.sumOf {
                if (it.totalPages <= 0L) 0L else it.currentPage.coerceIn(1L, it.totalPages)
            }
            val readingPct = if (subjPagesTotal > 0L) {
                ((subjPagesRead.toDouble() / subjPagesTotal.toDouble()) * 100.0).roundToInt().coerceIn(0, 100)
            } else 0
            val masteryAvg = if (subjBooks.isNotEmpty()) {
                subjBooks.map { it.masteryScore.coerceIn(0L, 100L) }.average().roundToInt().coerceIn(0, 100)
            } else 0

            SubjectProgressMetric(
                subjectName = subj,
                bookCount = subjBooks.size,
                avgMasteryPercent = masteryAvg,
                readingProgressPercent = readingPct,
                focusMinutes = subjFocus,
                questionAccuracyPercent = if (subjAttempts > 0L) {
                    ((subjCorrect.toDouble() / subjAttempts.toDouble()) * 100.0).roundToInt().coerceIn(0, 100)
                } else null,
                attemptedQuestions = subjQuestions.size
            )
        }.sortedByDescending { it.bookCount * 100 + it.focusMinutes }

        // Chapter progress
        val chapterProgress = allChapters.map { (book, ch) ->
            val chQuestions = activeQuestions.filter { it.bookId == book.id && it.chapterNumber == ch.chapterNumber }
            val chAttempted = chQuestions.filter { it.attempts > 0L }
            val chAttempts = chAttempted.sumOf { it.attempts }
            val chCorrect = chAttempted.sumOf { it.correctCount.coerceAtMost(it.attempts) }
            val chAcc = if (chAttempts > 0L) {
                ((chCorrect.toDouble() / chAttempts.toDouble()) * 100.0).roundToInt().coerceIn(0, 100)
            } else null
            val unresolved = chQuestions.count { it.incorrectCount > 0L && !it.mistakeResolved }
            ChapterProgressMetric(
                bookId = book.id,
                bookTitle = book.title,
                chapterNumber = ch.chapterNumber,
                chapterTitle = ch.title,
                masteryScore = ch.masteryScore.toInt().coerceIn(0, 100),
                masteryStatus = ch.masteryStatus,
                questionAccuracyPercent = chAcc,
                unresolvedMistakes = unresolved
            )
        }

        // Weak & strong topics from real attempt/mistake stats
        val topicMetrics = activeQuestions
            .filter { it.attempts > 0L || it.incorrectCount > 0L }
            .groupBy { q ->
                val topicName = q.topic.ifBlank {
                    chaptersByBook[q.bookId]?.firstOrNull { it.chapterNumber == q.chapterNumber }?.title
                        ?.ifBlank { "Ch.${q.chapterNumber}" }
                        ?: "Ch.${q.chapterNumber}"
                }
                Triple(topicName, q.bookId, q.chapterNumber)
            }
            .map { (key, qs) ->
                val (topic, bookId, chNum) = key
                val att = qs.sumOf { it.attempts }.toInt()
                val cor = qs.sumOf { it.correctCount.coerceAtMost(it.attempts) }.toInt()
                val inc = qs.sumOf { it.incorrectCount }.toInt()
                val unres = qs.count { it.incorrectCount > 0L && !it.mistakeResolved }
                val acc = if (att > 0) ((cor.toDouble() / att.toDouble()) * 100.0).roundToInt().coerceIn(0, 100) else 0
                TopicPerformanceMetric(
                    topic = topic,
                    bookId = bookId,
                    chapterNumber = chNum,
                    attempts = att,
                    correctCount = cor,
                    incorrectCount = inc,
                    unresolvedMistakes = unres,
                    accuracyPercent = acc
                )
            }

        val weakTopics = topicMetrics
            .filter { it.unresolvedMistakes > 0 || (it.attempts > 0 && it.accuracyPercent < 70) }
            .sortedWith(compareByDescending<TopicPerformanceMetric> { it.unresolvedMistakes }.thenBy { it.accuracyPercent })
            .take(8)

        val strongTopics = topicMetrics
            .filter { it.attempts > 0 && it.accuracyPercent >= 80 && it.unresolvedMistakes == 0 }
            .sortedWith(compareByDescending<TopicPerformanceMetric> { it.accuracyPercent }.thenByDescending { it.attempts })
            .take(8)

        // Personalized recommendations derived strictly from observed gaps
        val recommendations = buildList {
            if (activeBooks.isEmpty()) {
                add(AnalyticsRecommendation(AnalyticsRecommendationCode.START_FIRST_BOOK))
            }
            if (weakTopics.isNotEmpty()) {
                add(
                    AnalyticsRecommendation(
                        code = AnalyticsRecommendationCode.REVIEW_WEAK_TOPICS,
                        primaryArg = weakTopics.first().topic,
                        secondaryCount = weakTopics.sumOf { it.unresolvedMistakes }.coerceAtLeast(weakTopics.size)
                    )
                )
            }
            if (dueFlashcardsCount > 0) {
                add(
                    AnalyticsRecommendation(
                        code = AnalyticsRecommendationCode.DUE_FLASHCARDS,
                        secondaryCount = dueFlashcardsCount
                    )
                )
            }
            if (overdueTasksCount > 0) {
                add(
                    AnalyticsRecommendation(
                        code = AnalyticsRecommendationCode.OVERDUE_TASKS,
                        secondaryCount = overdueTasksCount
                    )
                )
            }
            if (examDelta != null && examDelta <= -5.0) {
                add(
                    AnalyticsRecommendation(
                        code = AnalyticsRecommendationCode.EXAM_SCORE_DROP,
                        secondaryCount = (-examDelta).roundToInt()
                    )
                )
            }
            val incompleteChapters = allChapters.count { it.second.masteryScore < 60L }
            if (incompleteChapters > 0 && activeBooks.isNotEmpty()) {
                val target = allChapters.firstOrNull { it.second.masteryScore < 60L }?.second?.title.orEmpty()
                add(
                    AnalyticsRecommendation(
                        code = AnalyticsRecommendationCode.INCOMPLETE_CHAPTERS,
                        primaryArg = target,
                        secondaryCount = incompleteChapters
                    )
                )
            }
            if (timedEvents.isEmpty() && activeBooks.isNotEmpty()) {
                add(AnalyticsRecommendation(AnalyticsRecommendationCode.LOG_TIMED_STUDY))
            }
            if (isEmpty() && activeBooks.isNotEmpty()) {
                add(
                    AnalyticsRecommendation(
                        code = AnalyticsRecommendationCode.MAINTAIN_MOMENTUM,
                        secondaryCount = overallProgressPercent
                    )
                )
            }
        }

        val hasAnyActivityData = activeBooks.isNotEmpty() ||
            attemptedQuestions.isNotEmpty() ||
            reviewedCards.isNotEmpty() ||
            submittedExams.isNotEmpty() ||
            focusSessions.isNotEmpty() ||
            notes.isNotEmpty() ||
            tasksCompletedCount > 0

        return StudyAnalyticsReport(
            generatedAtMillis = nowMillis,
            hasAnyActivityData = hasAnyActivityData,
            hasReliableTimelineData = timedEvents.isNotEmpty(),
            overallProgressPercent = overallProgressPercent,
            readingCompletionPercent = readingCompletionPercent,
            totalPagesRead = totalPagesRead,
            totalPagesCount = totalPagesCount,
            chaptersCompletedCount = chaptersCompletedCount,
            totalChaptersCount = totalChaptersCount,
            questionAccuracyPercent = questionAccuracyPercent,
            hasAttemptedQuestions = attemptedQuestions.isNotEmpty(),
            attemptedQuestionsCount = attemptedQuestions.size,
            flashcardRetentionPercent = flashcardRetentionPercent,
            hasReviewedFlashcards = reviewedCards.isNotEmpty(),
            reviewedFlashcardsCount = reviewedCards.size,
            dueFlashcardsCount = dueFlashcardsCount,
            submittedExamsCount = submittedExams.size,
            avgExamScorePercent = avgExamScorePercent,
            totalRecordedFocusMinutes = totalRecordedFocusMinutes,
            focusSessionsCount = focusSessions.size,
            tasksCompletedCount = tasksCompletedCount,
            totalTasksCount = tasks.size,
            overdueTasksCount = overdueTasksCount,
            notesCount = notes.size,
            reliableStreakDays = reliableStreakDays,
            isStreakVerifiedFromHistory = timedEvents.isNotEmpty() && reliableStreakDays > 0,
            dailyActivity = dailyActivity,
            weeklyActivity = weeklyActivity,
            examHistory = examHistory,
            periodComparison = periodComparison,
            subjectProgress = subjectProgress,
            chapterProgress = chapterProgress,
            weakTopics = weakTopics,
            strongTopics = strongTopics,
            recommendations = recommendations
        )
    }

    private fun computeStreakFromDates(activeDates: Set<LocalDate>, today: LocalDate): Int {
        if (activeDates.isEmpty()) return 0
        val start = when {
            today in activeDates -> today
            today.minusDays(1) in activeDates -> today.minusDays(1)
            else -> return 0
        }
        var count = 0
        var cursor = start
        while (cursor in activeDates) {
            count++
            cursor = cursor.minusDays(1)
        }
        return count
    }
}
