package com.example.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.TrendingDown
import androidx.compose.material.icons.automirrored.rounded.TrendingFlat
import androidx.compose.material.icons.automirrored.rounded.TrendingUp
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.core.LocalAppLanguage
import com.example.core.SoraFormatters
import com.example.domain.DailyActivityPoint
import com.example.domain.ExamPerformancePoint
import com.example.domain.PeriodComparison
import com.example.domain.TopicPerformanceMetric
import com.example.domain.WeeklyActivitySummary
import com.example.ui.theme.SoraThemeTokens
import kotlin.math.roundToInt

@Composable
fun SoraActivityTimelineCard(
    dailyActivity: List<DailyActivityPoint>,
    weeklyActivity: List<WeeklyActivitySummary>,
    hasReliableTimelineData: Boolean,
    modifier: Modifier = Modifier
) {
    var showWeekly by remember { mutableStateOf(false) }
    var selectedDailyIdx by remember { mutableStateOf<Int?>(null) }
    var selectedWeeklyIdx by remember { mutableStateOf<Int?>(null) }

    val tokens = SoraThemeTokens.colors
    val primaryColor = MaterialTheme.colorScheme.primary
    val secondaryColor = tokens.info
    val trackColor = MaterialTheme.colorScheme.surfaceContainerHigh

    SoraSurfaceCard(modifier = modifier.fillMaxWidth()) {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(stringResource(R.string.analytics_activity_title), style = MaterialTheme.typography.titleMedium)
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    FilterChip(
                        selected = !showWeekly,
                        onClick = { showWeekly = false },
                        label = { Text(stringResource(R.string.analytics_7d_label)) },
                        modifier = Modifier.heightIn(min = 48.dp).testTag("analytics_toggle_daily")
                    )
                    FilterChip(
                        selected = showWeekly,
                        onClick = { showWeekly = true },
                        label = { Text(stringResource(R.string.analytics_4w_label)) },
                        modifier = Modifier.heightIn(min = 48.dp).testTag("analytics_toggle_weekly")
                    )
                }
            }

            if (!hasReliableTimelineData) {
                SoraEmptyState(
                    icon = Icons.Rounded.Timeline,
                    title = stringResource(R.string.analytics_timeline_empty_title),
                    subtitle = stringResource(R.string.analytics_timeline_empty_sub)
                )
            } else if (!showWeekly) {
                val maxVal = dailyActivity.maxOfOrNull { maxOf(it.studyMinutes, it.totalEvents * 10) }?.coerceAtLeast(30) ?: 60
                Canvas(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(148.dp)
                        .testTag("analytics_daily_canvas")
                        .pointerInput(dailyActivity) {
                            detectTapGestures { tapOffset ->
                                if (dailyActivity.isNotEmpty() && size.width > 0) {
                                    val idx = ((tapOffset.x / size.width.toFloat()) * dailyActivity.size)
                                        .toInt()
                                        .coerceIn(0, dailyActivity.lastIndex)
                                    selectedDailyIdx = idx
                                }
                            }
                        }
                ) {
                    val count = dailyActivity.size.coerceAtLeast(1)
                    val slotW = size.width / count.toFloat()
                    val barW = (slotW * 0.56f).coerceAtLeast(12f)
                    dailyActivity.forEachIndexed { idx, pt ->
                        val rawMetric = if (pt.studyMinutes > 0) pt.studyMinutes.toFloat() else (pt.totalEvents * 8f)
                        val ratio = (rawMetric / maxVal.toFloat()).coerceIn(0f, 1f)
                        val x = idx * slotW + (slotW - barW) / 2f
                        drawRoundRect(
                            color = trackColor,
                            topLeft = Offset(x, 8f),
                            size = Size(barW, size.height - 16f),
                            cornerRadius = CornerRadius(10f, 10f)
                        )
                        if (ratio > 0f) {
                            val barH = ((size.height - 16f) * ratio).coerceAtLeast(8f)
                            drawRoundRect(
                                brush = Brush.verticalGradient(
                                    if (selectedDailyIdx == idx) {
                                        listOf(secondaryColor, primaryColor)
                                    } else {
                                        listOf(primaryColor, primaryColor.copy(alpha = 0.72f))
                                    }
                                ),
                                topLeft = Offset(x, size.height - 8f - barH),
                                size = Size(barW, barH),
                                cornerRadius = CornerRadius(10f, 10f)
                            )
                        }
                    }
                }
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceAround) {
                    dailyActivity.forEachIndexed { idx, pt ->
                        val isSel = selectedDailyIdx == idx
                        Text(
                            text = SoraFormatters.ltrIsolate(pt.label),
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = if (isSel) FontWeight.Bold else FontWeight.Medium,
                            color = if (isSel) secondaryColor else MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
                val activePoint = selectedDailyIdx?.let { dailyActivity.getOrNull(it) }
                    ?: dailyActivity.lastOrNull { it.totalEvents > 0 || it.studyMinutes > 0 }
                    ?: dailyActivity.lastOrNull()
                if (activePoint != null) {
                    Surface(
                        color = MaterialTheme.colorScheme.surfaceContainerHigh,
                        shape = MaterialTheme.shapes.small,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text(
                            text = stringResource(
                                R.string.analytics_day_detail,
                                activePoint.label,
                                activePoint.studyMinutes,
                                activePoint.examsSubmitted,
                                activePoint.flashcardsReviewed,
                                activePoint.tasksCompleted
                            ),
                            style = MaterialTheme.typography.bodySmall,
                            color = secondaryColor,
                            fontWeight = FontWeight.Medium,
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)
                        )
                    }
                }
            } else {
                val maxVal = weeklyActivity.maxOfOrNull { maxOf(it.studyMinutes, it.totalEvents * 10) }?.coerceAtLeast(45) ?: 90
                Canvas(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(148.dp)
                        .testTag("analytics_weekly_canvas")
                        .pointerInput(weeklyActivity) {
                            detectTapGestures { tapOffset ->
                                if (weeklyActivity.isNotEmpty() && size.width > 0) {
                                    val idx = ((tapOffset.x / size.width.toFloat()) * weeklyActivity.size)
                                        .toInt()
                                        .coerceIn(0, weeklyActivity.lastIndex)
                                    selectedWeeklyIdx = idx
                                }
                            }
                        }
                ) {
                    val count = weeklyActivity.size.coerceAtLeast(1)
                    val slotW = size.width / count.toFloat()
                    val barW = (slotW * 0.48f).coerceAtLeast(18f)
                    weeklyActivity.forEachIndexed { idx, pt ->
                        val rawMetric = if (pt.studyMinutes > 0) pt.studyMinutes.toFloat() else (pt.totalEvents * 8f)
                        val ratio = (rawMetric / maxVal.toFloat()).coerceIn(0f, 1f)
                        val x = idx * slotW + (slotW - barW) / 2f
                        drawRoundRect(
                            color = trackColor,
                            topLeft = Offset(x, 8f),
                            size = Size(barW, size.height - 16f),
                            cornerRadius = CornerRadius(12f, 12f)
                        )
                        if (ratio > 0f) {
                            val barH = ((size.height - 16f) * ratio).coerceAtLeast(8f)
                            drawRoundRect(
                                brush = Brush.verticalGradient(
                                    if (selectedWeeklyIdx == idx) {
                                        listOf(primaryColor, secondaryColor)
                                    } else {
                                        listOf(secondaryColor, secondaryColor.copy(alpha = 0.72f))
                                    }
                                ),
                                topLeft = Offset(x, size.height - 8f - barH),
                                size = Size(barW, barH),
                                cornerRadius = CornerRadius(12f, 12f)
                            )
                        }
                    }
                }
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceAround) {
                    weeklyActivity.forEachIndexed { idx, pt ->
                        val isSel = selectedWeeklyIdx == idx
                        Text(
                            text = SoraFormatters.ltrIsolate(pt.weekLabel),
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = if (isSel) FontWeight.Bold else FontWeight.Medium,
                            color = if (isSel) primaryColor else MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
                val activeWeek = selectedWeeklyIdx?.let { weeklyActivity.getOrNull(it) }
                    ?: weeklyActivity.lastOrNull()
                if (activeWeek != null) {
                    Surface(
                        color = MaterialTheme.colorScheme.surfaceContainerHigh,
                        shape = MaterialTheme.shapes.small,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text(
                            text = stringResource(
                                R.string.analytics_week_detail,
                                activeWeek.weekLabel,
                                activeWeek.studyMinutes,
                                activeWeek.examsSubmitted,
                                activeWeek.totalEvents
                            ),
                            style = MaterialTheme.typography.bodySmall,
                            color = primaryColor,
                            fontWeight = FontWeight.Medium,
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)
                        )
                    }
                }
            }
        }
    }
}

@Composable
fun SoraExamTrendCard(
    examHistory: List<ExamPerformancePoint>,
    modifier: Modifier = Modifier
) {
    val lang = LocalAppLanguage.current
    var selectedIdx by remember(examHistory) { mutableStateOf(examHistory.lastIndex.takeIf { it >= 0 }) }
    val lineColor = SoraThemeTokens.colors.success
    val gridColor = MaterialTheme.colorScheme.outlineVariant

    SoraSurfaceCard(modifier = modifier.fillMaxWidth()) {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(stringResource(R.string.analytics_exam_trend_title), style = MaterialTheme.typography.titleMedium)
            if (examHistory.isEmpty()) {
                SoraEmptyState(
                    icon = Icons.Rounded.Assessment,
                    title = stringResource(R.string.analytics_exam_empty_title),
                    subtitle = stringResource(R.string.analytics_exam_empty_sub)
                )
            } else {
                Canvas(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(156.dp)
                        .testTag("analytics_exam_trend_canvas")
                        .pointerInput(examHistory) {
                            detectTapGestures { tap ->
                                if (examHistory.size > 1 && size.width > 0) {
                                    val idx = ((tap.x / size.width.toFloat()) * (examHistory.size - 1))
                                        .roundToInt()
                                        .coerceIn(0, examHistory.lastIndex)
                                    selectedIdx = idx
                                } else {
                                    selectedIdx = 0
                                }
                            }
                        }
                ) {
                    val pad = 18f
                    val chartW = (size.width - pad * 2).coerceAtLeast(20f)
                    val chartH = (size.height - pad * 2).coerceAtLeast(20f)

                    listOf(0f, 0.5f, 1f).forEach { frac ->
                        val gy = pad + chartH * (1f - frac)
                        drawLine(gridColor, Offset(pad, gy), Offset(pad + chartW, gy), strokeWidth = 1.5f)
                    }

                    val points = examHistory.mapIndexed { idx, ex ->
                        val x = if (examHistory.size == 1) pad + chartW / 2f else pad + (idx.toFloat() / (examHistory.size - 1)) * chartW
                        val y = pad + chartH * (1f - (ex.percentage.toFloat() / 100f).coerceIn(0f, 1f))
                        Offset(x, y)
                    }

                    if (points.size > 1) {
                        val linePath = Path().apply {
                            moveTo(points.first().x, points.first().y)
                            points.drop(1).forEach { lineTo(it.x, it.y) }
                        }
                        val fillPath = Path().apply {
                            addPath(linePath)
                            lineTo(points.last().x, pad + chartH)
                            lineTo(points.first().x, pad + chartH)
                            close()
                        }
                        drawPath(
                            path = fillPath,
                            brush = Brush.verticalGradient(listOf(lineColor.copy(alpha = 0.28f), lineColor.copy(alpha = 0.02f)))
                        )
                        drawPath(
                            path = linePath,
                            color = lineColor,
                            style = Stroke(width = 3.5.dp.toPx(), cap = StrokeCap.Round)
                        )
                    }

                    points.forEachIndexed { idx, pt ->
                        val isSel = selectedIdx == idx
                        if (isSel) {
                            drawCircle(
                                color = lineColor.copy(alpha = 0.24f),
                                radius = 12.dp.toPx(),
                                center = pt
                            )
                        }
                        drawCircle(
                            color = if (isSel) lineColor else lineColor.copy(alpha = 0.72f),
                            radius = if (isSel) 6.5.dp.toPx() else 4.5.dp.toPx(),
                            center = pt
                        )
                    }
                }

                val selected = selectedIdx?.let { examHistory.getOrNull(it) } ?: examHistory.last()
                val dateFmt = SoraFormatters.formatDate(selected.timestampMillis, lang)
                Surface(
                    color = MaterialTheme.colorScheme.surfaceContainerHigh,
                    shape = MaterialTheme.shapes.small,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        text = stringResource(
                            R.string.analytics_exam_point_detail,
                            selected.title,
                            selected.percentage.roundToInt(),
                            selected.score,
                            selected.totalMarks,
                            dateFmt
                        ),
                        style = MaterialTheme.typography.bodySmall,
                        color = lineColor,
                        fontWeight = FontWeight.Medium,
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)
                    )
                }
            }
        }
    }
}

@Composable
fun SoraPeriodComparisonCard(
    comparison: PeriodComparison,
    modifier: Modifier = Modifier
) {
    val tokens = SoraThemeTokens.colors
    val tertiary = tokens.success
    val errorCol = tokens.danger
    val neutralCol = MaterialTheme.colorScheme.onSurfaceVariant

    SoraSurfaceCard(modifier = modifier.fillMaxWidth()) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(stringResource(R.string.analytics_period_title), style = MaterialTheme.typography.titleMedium)
            if (!comparison.hasComparableActivity && comparison.recentEventsCount == 0) {
                Text(
                    stringResource(R.string.analytics_period_insufficient),
                    style = MaterialTheme.typography.bodySmall,
                    color = neutralCol
                )
            } else {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    val studyDelta = comparison.studyMinutesDelta
                    val studyTint = when {
                        !comparison.hasComparableActivity -> neutralCol
                        studyDelta > 0 -> tertiary
                        studyDelta < 0 -> errorCol
                        else -> neutralCol
                    }
                    Surface(
                        color = MaterialTheme.colorScheme.surfaceContainerHigh,
                        shape = MaterialTheme.shapes.small,
                        modifier = Modifier.weight(1f)
                    ) {
                        Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text(stringResource(R.string.analytics_period_study), style = MaterialTheme.typography.labelMedium)
                            Text("${comparison.recentStudyMinutes}m", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                            val deltaStr = if (comparison.hasComparableActivity) {
                                val sign = if (studyDelta >= 0) "+" else ""
                                "$sign${studyDelta}m (${comparison.priorStudyMinutes}m)"
                            } else stringResource(R.string.analytics_prior_unavailable)
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                Icon(
                                    imageVector = when {
                                        !comparison.hasComparableActivity -> Icons.AutoMirrored.Rounded.TrendingFlat
                                        studyDelta > 0 -> Icons.AutoMirrored.Rounded.TrendingUp
                                        studyDelta < 0 -> Icons.AutoMirrored.Rounded.TrendingDown
                                        else -> Icons.AutoMirrored.Rounded.TrendingFlat
                                    },
                                    contentDescription = null,
                                    tint = studyTint,
                                    modifier = Modifier.size(16.dp)
                                )
                                Text(deltaStr, style = MaterialTheme.typography.labelSmall, color = studyTint)
                            }
                        }
                    }

                    Surface(
                        color = MaterialTheme.colorScheme.surfaceContainerHigh,
                        shape = MaterialTheme.shapes.small,
                        modifier = Modifier.weight(1f)
                    ) {
                        Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text(stringResource(R.string.analytics_period_exams), style = MaterialTheme.typography.labelMedium)
                            val recentExText = comparison.recentExamAvgPercent?.let { "${it.roundToInt()}%" } ?: "-"
                            Text(recentExText, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                            val examDelta = comparison.examAvgDeltaPercent
                            val examTint = when {
                                examDelta == null -> neutralCol
                                examDelta > 0.5 -> tertiary
                                examDelta < -0.5 -> errorCol
                                else -> neutralCol
                            }
                            val examDeltaStr = if (examDelta != null && comparison.priorExamAvgPercent != null) {
                                val sign = if (examDelta >= 0) "+" else ""
                                "$sign${examDelta.roundToInt()}% (${comparison.priorExamAvgPercent.roundToInt()}%)"
                            } else stringResource(R.string.analytics_prior_unavailable)
                            Text(examDeltaStr, style = MaterialTheme.typography.labelSmall, color = examTint)
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun SoraTopicsBreakdownCard(
    weakTopics: List<TopicPerformanceMetric>,
    strongTopics: List<TopicPerformanceMetric>,
    modifier: Modifier = Modifier
) {
    val tokens = SoraThemeTokens.colors
    val errCol = tokens.danger
    val okCol = tokens.success

    SoraSurfaceCard(modifier = modifier.fillMaxWidth()) {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(stringResource(R.string.analytics_topics_diag_title), style = MaterialTheme.typography.titleMedium)
            if (weakTopics.isEmpty() && strongTopics.isEmpty()) {
                Text(
                    stringResource(R.string.analytics_topics_empty),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            } else {
                if (weakTopics.isNotEmpty()) {
                    Text(stringResource(R.string.analytics_weak_heading), style = MaterialTheme.typography.labelMedium, color = errCol, fontWeight = FontWeight.SemiBold)
                    SoraBarChart(
                        entries = weakTopics.map { "${it.topic} (${it.accuracyPercent}%)" to (100 - it.accuracyPercent).coerceAtLeast(10).toFloat() },
                        maxValue = 100f,
                        barColor = errCol
                    )
                }
                if (strongTopics.isNotEmpty()) {
                    HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                    Text(stringResource(R.string.analytics_strong_heading), style = MaterialTheme.typography.labelMedium, color = okCol, fontWeight = FontWeight.SemiBold)
                    SoraBarChart(
                        entries = strongTopics.map { it.topic to it.accuracyPercent.toFloat() },
                        maxValue = 100f,
                        barColor = okCol
                    )
                }
            }
        }
    }
}
