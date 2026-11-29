package com.example.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.data.ai.MistakeAnalysisResult
import com.example.data.ai.RevisionPlanResult
import com.example.data.ai.StudyAssistantAction
import com.example.data.ai.SummaryDetailLevel
import com.example.data.model.Book
import com.example.data.model.Chapter
import com.example.ui.SoraViewModel
import com.example.ui.components.SoraSurfaceCard
import com.example.ui.components.localizedLabel

@Composable
fun AiStudyAssistantDialog(
    books: List<Book>,
    chaptersByBook: Map<String, List<Chapter>>,
    initialBookId: String? = null,
    initialChapterNumber: Long? = null,
    initialQuestionContext: String = "",
    aiBusyLabel: String?,
    assistantReply: String?,
    mistakeAnalysis: MistakeAnalysisResult?,
    revisionPlan: RevisionPlanResult?,
    viewModel: SoraViewModel,
    onExportRevisionPlanPdf: () -> Unit,
    onDismiss: () -> Unit
) {
    var selectedMode by remember { mutableStateOf(StudyAssistantAction.QA) }
    var selectedBookId by remember(initialBookId, books) {
        mutableStateOf(initialBookId ?: books.firstOrNull()?.id.orEmpty())
    }
    val selectedBook = remember(books, selectedBookId) { books.firstOrNull { it.id == selectedBookId } ?: books.firstOrNull() }
    val chapters = remember(selectedBook, chaptersByBook) {
        selectedBook?.let { chaptersByBook[it.id].orEmpty().sortedBy { ch -> ch.chapterNumber } } ?: emptyList()
    }
    var selectedChapterNum by remember(initialChapterNumber, chapters) {
        mutableStateOf(initialChapterNumber ?: chapters.firstOrNull()?.chapterNumber ?: 1L)
    }
    val selectedChapter = remember(chapters, selectedChapterNum) {
        chapters.firstOrNull { it.chapterNumber == selectedChapterNum }
            ?: Chapter(chapterNumber = selectedChapterNum, title = selectedBook?.title ?: "Chapter $selectedChapterNum")
    }

    var promptInput by remember { mutableStateOf("") }
    var conceptA by remember { mutableStateOf("") }
    var conceptB by remember { mutableStateOf("") }
    var detailLevel by remember { mutableStateOf(SummaryDetailLevel.STANDARD) }
    var targetDifficulty by remember { mutableStateOf("MIXED") }
    var focusTopic by remember { mutableStateOf("") }
    var examQuestionCount by remember { mutableIntStateOf(6) }
    var dailyMinutes by remember { mutableIntStateOf(60) }
    var examDaysAway by remember { mutableIntStateOf(7) }

    val assistantActions = listOf(
        StudyAssistantAction.QA,
        StudyAssistantAction.EXPLAIN_CHAPTER,
        StudyAssistantAction.SIMPLIFY_CONCEPT,
        StudyAssistantAction.CONFIGURABLE_SUMMARY,
        StudyAssistantAction.COMPARE_CONCEPTS,
        StudyAssistantAction.STEP_BY_STEP_PROBLEM,
        StudyAssistantAction.MISTAKE_ANALYSIS,
        StudyAssistantAction.REVISION_PLAN,
        StudyAssistantAction.TARGETED_EXAM,
        StudyAssistantAction.SESSION_COACHING
    )

    AlertDialog(
        onDismissRequest = onDismiss,
        title = {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Icon(Icons.Rounded.AutoAwesome, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                Text(stringResource(R.string.assistant_studio_title))
            }
        },
        text = {
            LazyColumn(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(max = 460.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                item {
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        items(assistantActions) { act ->
                            FilterChip(
                                selected = selectedMode == act,
                                onClick = { selectedMode = act },
                                label = { Text(act.localizedLabel()) },
                                modifier = Modifier.heightIn(min = 48.dp).testTag("assistant_mode_${act.name.lowercase()}")
                            )
                        }
                    }
                }

                if (books.isNotEmpty()) {
                    item {
                        LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            items(books, key = { it.id }) { b ->
                                FilterChip(
                                    selected = b.id == selectedBookId,
                                    onClick = { selectedBookId = b.id },
                                    label = { Text(b.title.take(18)) },
                                    modifier = Modifier.heightIn(min = 48.dp)
                                )
                            }
                        }
                    }
                }

                if (chapters.isNotEmpty()) {
                    item {
                        LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            items(chapters, key = { it.id }) { ch ->
                                FilterChip(
                                    selected = ch.chapterNumber == selectedChapterNum,
                                    onClick = { selectedChapterNum = ch.chapterNumber },
                                    label = { Text("Ch.${ch.chapterNumber}") },
                                    modifier = Modifier.heightIn(min = 48.dp)
                                )
                            }
                        }
                    }
                }

                when (selectedMode) {
                    StudyAssistantAction.CONFIGURABLE_SUMMARY -> {
                        item {
                            LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                items(SummaryDetailLevel.entries) { lvl ->
                                    FilterChip(
                                        selected = detailLevel == lvl,
                                        onClick = { detailLevel = lvl },
                                        label = { Text(lvl.localizedLabel()) },
                                        modifier = Modifier.heightIn(min = 48.dp)
                                    )
                                }
                            }
                        }
                    }
                    StudyAssistantAction.COMPARE_CONCEPTS -> {
                        item {
                            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                OutlinedTextField(
                                    value = conceptA,
                                    onValueChange = { conceptA = it },
                                    label = { Text(stringResource(R.string.assistant_concept_a)) },
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth()
                                )
                                OutlinedTextField(
                                    value = conceptB,
                                    onValueChange = { conceptB = it },
                                    label = { Text(stringResource(R.string.assistant_concept_b)) },
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth()
                                )
                            }
                        }
                    }
                    StudyAssistantAction.TARGETED_EXAM -> {
                        item {
                            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    items(listOf("EASY", "MEDIUM", "HARD", "MIXED")) { diff ->
                                        FilterChip(
                                            selected = targetDifficulty == diff,
                                            onClick = { targetDifficulty = diff },
                                            label = { Text(com.example.ui.components.localizedDifficulty(diff)) },
                                            modifier = Modifier.heightIn(min = 48.dp)
                                        )
                                    }
                                }
                                OutlinedTextField(
                                    value = focusTopic,
                                    onValueChange = { focusTopic = it },
                                    label = { Text(stringResource(R.string.assistant_focus_topic_hint)) },
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth()
                                )
                                Text(
                                    stringResource(R.string.assistant_question_count_label, examQuestionCount),
                                    style = MaterialTheme.typography.labelMedium
                                )
                                Slider(
                                    value = examQuestionCount.toFloat(),
                                    onValueChange = { examQuestionCount = it.toInt() },
                                    valueRange = 3f..15f
                                )
                            }
                        }
                    }
                    StudyAssistantAction.REVISION_PLAN -> {
                        item {
                            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text(
                                    stringResource(R.string.assistant_daily_budget, dailyMinutes),
                                    style = MaterialTheme.typography.labelMedium
                                )
                                Slider(
                                    value = dailyMinutes.toFloat(),
                                    onValueChange = { dailyMinutes = it.toInt() },
                                    valueRange = 20f..240f
                                )
                                Text(
                                    stringResource(R.string.assistant_days_away, examDaysAway),
                                    style = MaterialTheme.typography.labelMedium
                                )
                                Slider(
                                    value = examDaysAway.toFloat(),
                                    onValueChange = { examDaysAway = it.toInt() },
                                    valueRange = 1f..30f
                                )
                            }
                        }
                    }
                    StudyAssistantAction.MISTAKE_ANALYSIS -> Unit
                    else -> {
                        item {
                            OutlinedTextField(
                                value = promptInput,
                                onValueChange = { promptInput = it },
                                label = { Text(stringResource(R.string.assistant_prompt_hint)) },
                                minLines = 2,
                                maxLines = 4,
                                modifier = Modifier.fillMaxWidth().testTag("assistant_prompt_input")
                            )
                        }
                    }
                }

                item {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        Button(
                            onClick = {
                                when (selectedMode) {
                                    StudyAssistantAction.CONFIGURABLE_SUMMARY -> {
                                        val book = selectedBook ?: Book(title = "Study Material")
                                        viewModel.runConfigurableChapterSummary(book, selectedChapter, detailLevel)
                                    }
                                    StudyAssistantAction.COMPARE_CONCEPTS -> {
                                        viewModel.runConceptComparison(selectedBook?.id, conceptA, conceptB)
                                    }
                                    StudyAssistantAction.MISTAKE_ANALYSIS,
                                    StudyAssistantAction.WEAKNESS_IDENTIFICATION -> {
                                        viewModel.runMistakeAndWeaknessAnalysis(selectedBook?.id)
                                    }
                                    StudyAssistantAction.REVISION_PLAN -> {
                                        viewModel.generatePersonalizedRevisionPlan(selectedBook?.id, dailyMinutes, examDaysAway)
                                    }
                                    StudyAssistantAction.TARGETED_EXAM -> {
                                        val book = selectedBook ?: return@Button
                                        viewModel.generateTargetedExamQuestions(
                                            book = book,
                                            chapter = selectedChapter,
                                            difficulty = targetDifficulty,
                                            focusTopic = focusTopic,
                                            count = examQuestionCount
                                        )
                                    }
                                    else -> {
                                        viewModel.runStudyAssistant(
                                            action = selectedMode,
                                            userPrompt = promptInput,
                                            bookId = selectedBook?.id,
                                            chapterNumber = selectedChapterNum,
                                            pageNumber = selectedBook?.currentPage ?: 1L,
                                            questionContext = initialQuestionContext
                                        )
                                    }
                                }
                            },
                            enabled = aiBusyLabel == null && (selectedMode != StudyAssistantAction.COMPARE_CONCEPTS || (conceptA.isNotBlank() && conceptB.isNotBlank())),
                            modifier = Modifier.weight(1f).heightIn(min = 48.dp).testTag("assistant_run_btn")
                        ) {
                            Icon(Icons.Rounded.AutoAwesome, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text(stringResource(R.string.assistant_run_btn))
                        }

                        if (aiBusyLabel != null) {
                            OutlinedButton(
                                onClick = { viewModel.cancelActiveAiTask() },
                                modifier = Modifier.heightIn(min = 48.dp).testTag("assistant_cancel_btn")
                            ) {
                                Text(stringResource(R.string.action_cancel))
                            }
                        }
                    }
                }

                if (aiBusyLabel != null) {
                    item {
                        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
                            Text(aiBusyLabel, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.secondary)
                        }
                    }
                }

                if (selectedMode == StudyAssistantAction.MISTAKE_ANALYSIS && mistakeAnalysis != null) {
                    item {
                        SoraSurfaceCard(modifier = Modifier.fillMaxWidth()) {
                            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text(stringResource(R.string.assistant_diagnosis_heading), style = MaterialTheme.typography.titleSmall)
                                Text(mistakeAnalysis.overview, style = MaterialTheme.typography.bodySmall)
                                if (mistakeAnalysis.weakTopics.isNotEmpty()) {
                                    Text(
                                        "${stringResource(R.string.analytics_weak_heading)}: ${mistakeAnalysis.weakTopics.joinToString(", ")}",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.error
                                    )
                                }
                                mistakeAnalysis.correctiveActions.forEach { act ->
                                    Text("• $act", style = MaterialTheme.typography.bodySmall)
                                }
                            }
                        }
                    }
                } else if (selectedMode == StudyAssistantAction.REVISION_PLAN && revisionPlan != null) {
                    item {
                        SoraSurfaceCard(modifier = Modifier.fillMaxWidth()) {
                            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                Text(revisionPlan.summary, style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.Medium)
                                revisionPlan.steps.forEach { step ->
                                    Text(
                                        "${step.dayLabel} • ${step.topic} (${step.durationMinutes}m) — ${step.goal}",
                                        style = MaterialTheme.typography.bodySmall
                                    )
                                }
                                if (revisionPlan.studyCoachTip.isNotBlank()) {
                                    Text(revisionPlan.studyCoachTip, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.secondary)
                                }
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                                    Button(
                                        onClick = { viewModel.applyRevisionPlanToPlanner(revisionPlan, selectedBook?.id.orEmpty()) },
                                        modifier = Modifier.weight(1f).heightIn(min = 48.dp).testTag("assistant_apply_plan_btn")
                                    ) {
                                        Text(stringResource(R.string.assistant_apply_plan_btn))
                                    }
                                    OutlinedButton(
                                        onClick = onExportRevisionPlanPdf,
                                        modifier = Modifier.weight(1f).heightIn(min = 48.dp).testTag("assistant_export_plan_pdf_btn")
                                    ) {
                                        Text(stringResource(R.string.action_export_pdf))
                                    }
                                }
                            }
                        }
                    }
                } else if (!assistantReply.isNullOrBlank()) {
                    item {
                        SoraSurfaceCard(modifier = Modifier.fillMaxWidth()) {
                            Text(assistantReply, style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }
            }
        },
        confirmButton = {
            TextButton(onClick = onDismiss, modifier = Modifier.heightIn(min = 48.dp)) {
                Text(stringResource(R.string.action_close))
            }
        }
    )
}
