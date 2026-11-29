package com.example.ui.components

import android.graphics.Bitmap
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.core.AppLanguage
import com.example.data.ai.RevisionPlanResult
import com.example.data.export.ExportDocType
import com.example.data.export.ExportDocumentFactory
import com.example.data.export.ExportDocumentRequest
import com.example.data.export.ExportManager
import com.example.data.model.Book
import com.example.data.model.Chapter
import com.example.data.model.ExamRecord
import com.example.data.model.Flashcard
import com.example.data.model.QuestionItem
import com.example.data.model.StudyNote
import com.example.domain.StudyAnalyticsReport
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File

@Composable
fun ExportDocType.localizedExportLabel(): String = when (this) {
    ExportDocType.STUDY_NOTES -> stringResource(R.string.export_type_notes)
    ExportDocType.TEXTBOOK_SUMMARY -> stringResource(R.string.export_type_book_summary)
    ExportDocType.GENERATED_EXAM -> stringResource(R.string.export_type_exam)
    ExportDocType.EXAM_ANSWER_KEY -> stringResource(R.string.export_type_answer_key)
    ExportDocType.FLASHCARDS -> stringResource(R.string.export_type_flashcards)
    ExportDocType.STUDY_PROGRESS_REPORT -> stringResource(R.string.export_type_progress)
    ExportDocType.CHAPTER_SUMMARY -> stringResource(R.string.export_type_chapter)
    ExportDocType.LEARNING_ANALYTICS -> stringResource(R.string.export_type_analytics)
    ExportDocType.REVISION_PLAN -> stringResource(R.string.export_type_revision_plan)
}

@Composable
fun PdfExportPreviewDialog(
    initialDocType: ExportDocType = ExportDocType.LEARNING_ANALYTICS,
    studentName: String,
    language: AppLanguage,
    books: List<Book>,
    chaptersByBook: Map<String, List<Chapter>>,
    notes: List<StudyNote>,
    questions: List<QuestionItem>,
    flashcards: List<Flashcard>,
    exams: List<ExamRecord>,
    analyticsReport: StudyAnalyticsReport,
    revisionPlan: RevisionPlanResult?,
    secretsToRedact: List<String>,
    onDismiss: () -> Unit
) {
    val context = LocalContext.current
    val exportManager = remember { ExportManager(context) }
    val scope = rememberCoroutineScope()

    var selectedType by remember(initialDocType) { mutableStateOf(initialDocType) }
    var selectedBookId by remember(books) { mutableStateOf(books.firstOrNull()?.id.orEmpty()) }
    val selectedBook = remember(books, selectedBookId) { books.firstOrNull { it.id == selectedBookId } ?: books.firstOrNull() }
    val availableChapters = remember(selectedBook, chaptersByBook) {
        selectedBook?.let { chaptersByBook[it.id].orEmpty().sortedBy { ch -> ch.chapterNumber } } ?: emptyList()
    }
    var selectedChapterNum by remember(availableChapters) {
        mutableStateOf(availableChapters.firstOrNull()?.chapterNumber ?: 1L)
    }
    var selectedExamId by remember(exams) { mutableStateOf(exams.firstOrNull()?.id.orEmpty()) }
    var includeToc by remember { mutableStateOf(true) }

    var isGenerating by remember { mutableStateOf(false) }
    var progressText by remember { mutableStateOf<String?>(null) }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    var generatedFile by remember { mutableStateOf<File?>(null) }
    var previewPages by remember { mutableStateOf<List<Bitmap>>(emptyList()) }
    var exportJob by remember { mutableStateOf<Job?>(null) }
    var activeCancelSignal by remember { mutableStateOf<java.util.concurrent.atomic.AtomicBoolean?>(null) }

    val scholarFallback = stringResource(R.string.home_scholar_fallback)
    val effectiveStudent = studentName.ifBlank { scholarFallback }

    DisposableEffect(Unit) {
        onDispose {
            activeCancelSignal?.set(true)
            exportJob?.cancel()
            previewPages.forEach { if (!it.isRecycled) it.recycle() }
        }
    }

    fun buildRequest(): ExportDocumentRequest {
        val book = selectedBook
        val chapters = availableChapters
        val chapter = chapters.firstOrNull { it.chapterNumber == selectedChapterNum }
            ?: Chapter(chapterNumber = 1L, title = book?.title ?: effectiveStudent)
        val exam = exams.firstOrNull { it.id == selectedExamId } ?: exams.firstOrNull()
        val examQuestions = if (exam != null) {
            questions.filter { it.id in exam.questionIds }.ifEmpty { questions.take(10) }
        } else {
            questions.filter { book == null || it.bookId == book.id }.take(15)
        }
        val filteredNotes = if (book != null) notes.filter { it.bookId == book.id }.ifEmpty { notes } else notes
        val filteredCards = if (book != null) flashcards.filter { it.bookId == book.id }.ifEmpty { flashcards } else flashcards

        return when (selectedType) {
            ExportDocType.STUDY_NOTES -> ExportDocumentFactory.forStudyNotes(
                notes = filteredNotes,
                bookTitle = book?.title ?: effectiveStudent,
                studentName = effectiveStudent,
                language = language,
                secretsToRedact = secretsToRedact
            )
            ExportDocType.TEXTBOOK_SUMMARY -> ExportDocumentFactory.forTextbookSummary(
                book = book ?: Book(title = effectiveStudent, subjectName = "General"),
                chapters = chapters,
                studentName = effectiveStudent,
                language = language,
                secretsToRedact = secretsToRedact
            )
            ExportDocType.GENERATED_EXAM -> ExportDocumentFactory.forGeneratedExam(
                examTitle = exam?.title ?: (book?.title ?: "Practice Exam"),
                questions = examQuestions,
                durationMinutes = exam?.durationMinutes ?: 20L,
                studentName = effectiveStudent,
                language = language,
                secretsToRedact = secretsToRedact
            )
            ExportDocType.EXAM_ANSWER_KEY -> ExportDocumentFactory.forExamAnswerKey(
                examTitle = exam?.title ?: (book?.title ?: "Practice Exam"),
                questions = examQuestions,
                examRecord = exam,
                studentName = effectiveStudent,
                language = language,
                secretsToRedact = secretsToRedact
            )
            ExportDocType.FLASHCARDS -> ExportDocumentFactory.forFlashcards(
                deckTitle = book?.title ?: "Study Deck",
                cards = filteredCards,
                studentName = effectiveStudent,
                language = language,
                secretsToRedact = secretsToRedact
            )
            ExportDocType.STUDY_PROGRESS_REPORT -> ExportDocumentFactory.forStudyProgressReport(
                report = analyticsReport,
                books = books,
                studentName = effectiveStudent,
                language = language,
                secretsToRedact = secretsToRedact
            )
            ExportDocType.CHAPTER_SUMMARY -> ExportDocumentFactory.forChapterSummary(
                bookTitle = book?.title ?: effectiveStudent,
                chapter = chapter,
                studentName = effectiveStudent,
                language = language,
                secretsToRedact = secretsToRedact
            )
            ExportDocType.LEARNING_ANALYTICS -> ExportDocumentFactory.forLearningAnalytics(
                report = analyticsReport,
                studentName = effectiveStudent,
                language = language,
                secretsToRedact = secretsToRedact
            )
            ExportDocType.REVISION_PLAN -> ExportDocumentFactory.forRevisionPlan(
                plan = revisionPlan ?: RevisionPlanResult(
                    summary = analyticsReport.recommendations.joinToString("\n") { it.primaryArg.ifBlank { it.code.name } }
                        .ifBlank { "Focused revision schedule built from your analytics metrics." },
                    focusAreas = analyticsReport.weakTopics.map { it.topic },
                    steps = emptyList(),
                    studyCoachTip = "Prioritize weak topics first and end each session with 5 recall questions."
                ),
                bookTitle = book?.title ?: effectiveStudent,
                studentName = effectiveStudent,
                language = language,
                secretsToRedact = secretsToRedact
            )
        }.copy(includeToc = includeToc)
    }

    fun generatePreview() {
        activeCancelSignal?.set(true)
        exportJob?.cancel()
        val cancelSignal = java.util.concurrent.atomic.AtomicBoolean(false)
        activeCancelSignal = cancelSignal
        errorMessage = null
        isGenerating = true
        generatedFile = null
        previewPages.forEach { if (!it.isRecycled) it.recycle() }
        previewPages = emptyList()

        val req = buildRequest()
        exportJob = scope.launch {
            val pdfRes = withContext(Dispatchers.IO) {
                exportManager.generateBrandedPdf(
                    request = req,
                    isCancelled = { cancelSignal.get() },
                    onProgress = { cur, tot -> progressText = "$cur / $tot" }
                )
            }
            pdfRes.onSuccess { file ->
                generatedFile = file
                val prevRes = withContext(Dispatchers.IO) {
                    exportManager.renderPreviewPages(file, maxPages = 8)
                }
                prevRes.onSuccess { bitmaps ->
                    previewPages = bitmaps
                }.onFailure { err ->
                    errorMessage = err.localizedMessage
                }
            }.onFailure { err ->
                if (!cancelSignal.get()) {
                    errorMessage = err.localizedMessage ?: "PDF export failed."
                }
            }
            isGenerating = false
            progressText = null
        }
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Icon(Icons.Rounded.PictureAsPdf, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                Text(stringResource(R.string.export_center_title))
            }
        },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(max = 460.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    items(ExportDocType.entries) { type ->
                        FilterChip(
                            selected = selectedType == type,
                            onClick = { selectedType = type },
                            label = { Text(type.localizedExportLabel()) },
                            modifier = Modifier.heightIn(min = 48.dp).testTag("export_type_${type.name.lowercase()}")
                        )
                    }
                }

                if (books.isNotEmpty() && selectedType in listOf(
                        ExportDocType.STUDY_NOTES,
                        ExportDocType.TEXTBOOK_SUMMARY,
                        ExportDocType.CHAPTER_SUMMARY,
                        ExportDocType.FLASHCARDS,
                        ExportDocType.REVISION_PLAN
                    )
                ) {
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        items(books, key = { it.id }) { b ->
                            FilterChip(
                                selected = b.id == selectedBookId,
                                onClick = { selectedBookId = b.id },
                                label = { Text(b.title.take(20)) },
                                modifier = Modifier.heightIn(min = 48.dp)
                            )
                        }
                    }
                }

                if (selectedType == ExportDocType.CHAPTER_SUMMARY && availableChapters.isNotEmpty()) {
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        items(availableChapters, key = { it.id }) { ch ->
                            FilterChip(
                                selected = ch.chapterNumber == selectedChapterNum,
                                onClick = { selectedChapterNum = ch.chapterNumber },
                                label = { Text("Ch.${ch.chapterNumber}") },
                                modifier = Modifier.heightIn(min = 48.dp)
                            )
                        }
                    }
                }

                if ((selectedType == ExportDocType.GENERATED_EXAM || selectedType == ExportDocType.EXAM_ANSWER_KEY) && exams.isNotEmpty()) {
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        items(exams, key = { it.id }) { ex ->
                            FilterChip(
                                selected = ex.id == selectedExamId,
                                onClick = { selectedExamId = ex.id },
                                label = { Text(ex.title.take(20)) },
                                modifier = Modifier.heightIn(min = 48.dp)
                            )
                        }
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(stringResource(R.string.export_include_toc), style = MaterialTheme.typography.bodySmall)
                    Switch(checked = includeToc, onCheckedChange = { includeToc = it })
                }

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    Button(
                        onClick = { generatePreview() },
                        enabled = !isGenerating,
                        modifier = Modifier.weight(1f).heightIn(min = 48.dp).testTag("export_generate_preview_btn")
                    ) {
                        Icon(Icons.Rounded.Preview, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(6.dp))
                        Text(stringResource(R.string.export_btn_preview))
                    }
                    if (isGenerating) {
                        OutlinedButton(
                            onClick = {
                                activeCancelSignal?.set(true)
                                exportJob?.cancel()
                                isGenerating = false
                                progressText = null
                            },
                            modifier = Modifier.heightIn(min = 48.dp).testTag("export_cancel_btn")
                        ) {
                            Text(stringResource(R.string.action_cancel))
                        }
                    }
                }

                if (isGenerating) {
                    LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
                    progressText?.let { p ->
                        Text(
                            stringResource(R.string.export_rendering_progress, p),
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.secondary
                        )
                    }
                }

                errorMessage?.let { err ->
                    Text(err, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
                }

                if (previewPages.isNotEmpty()) {
                    Text(
                        stringResource(R.string.export_preview_pages_count, previewPages.size),
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.tertiary
                    )
                    LazyColumn(
                        modifier = Modifier
                            .fillMaxWidth()
                            .weight(1f, fill = false)
                            .heightIn(max = 220.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        itemsIndexed(previewPages) { idx, bmp ->
                            Surface(
                                tonalElevation = 2.dp,
                                shape = MaterialTheme.shapes.small,
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Column(modifier = Modifier.padding(6.dp)) {
                                    Text(
                                        stringResource(R.string.export_page_label, idx + 1, previewPages.size),
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                    Image(
                                        bitmap = bmp.asImageBitmap(),
                                        contentDescription = stringResource(R.string.export_page_label, idx + 1, previewPages.size),
                                        contentScale = ContentScale.FillWidth,
                                        modifier = Modifier.fillMaxWidth()
                                    )
                                }
                            }
                        }
                    }
                }
            }
        },
        confirmButton = {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(
                    onClick = {
                        val f = generatedFile
                        if (f != null) {
                            exportManager.printPdfFile(f, selectedType.name)
                                .onFailure { errorMessage = it.localizedMessage }
                        } else {
                            scope.launch {
                                val res = withContext(Dispatchers.IO) { exportManager.generateBrandedPdf(buildRequest()) }
                                res.onSuccess { file ->
                                    generatedFile = file
                                    exportManager.printPdfFile(file, selectedType.name)
                                }.onFailure { errorMessage = it.localizedMessage }
                            }
                        }
                    },
                    modifier = Modifier.heightIn(min = 48.dp).testTag("export_print_btn")
                ) {
                    Icon(Icons.Rounded.Print, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(4.dp))
                    Text(stringResource(R.string.action_print))
                }
                Button(
                    onClick = {
                        val f = generatedFile
                        if (f != null) {
                            exportManager.sharePdfFile(f, selectedType.name)
                        } else {
                            scope.launch {
                                val res = withContext(Dispatchers.IO) { exportManager.generateBrandedPdf(buildRequest()) }
                                res.onSuccess { file ->
                                    generatedFile = file
                                    exportManager.sharePdfFile(file, selectedType.name)
                                }.onFailure { errorMessage = it.localizedMessage }
                            }
                        }
                    },
                    modifier = Modifier.heightIn(min = 48.dp).testTag("export_share_btn")
                ) {
                    Icon(Icons.Rounded.Share, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(4.dp))
                    Text(stringResource(R.string.action_export_pdf))
                }
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss, modifier = Modifier.heightIn(min = 48.dp)) {
                Text(stringResource(R.string.action_close))
            }
        }
    )
}
