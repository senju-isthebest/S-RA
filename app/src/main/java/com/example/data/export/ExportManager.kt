package com.example.data.export

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.ContextWrapper
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import android.graphics.pdf.PdfDocument
import android.graphics.pdf.PdfRenderer
import android.os.Bundle
import android.os.CancellationSignal
import android.os.ParcelFileDescriptor
import android.print.PageRange
import android.print.PrintAttributes
import android.print.PrintDocumentAdapter
import android.print.PrintDocumentInfo
import android.print.PrintManager
import android.text.Layout
import android.text.StaticLayout
import android.text.TextDirectionHeuristics
import android.text.TextPaint
import androidx.core.content.FileProvider
import com.example.core.AppLanguage
import com.example.data.ai.SecretRedactor
import kotlinx.coroutines.CancellationException
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.text.SimpleDateFormat
import java.util.Date

class ExportManager(private val context: Context) {

    private companion object {
        const val PAGE_WIDTH = 595 // A4 points
        const val PAGE_HEIGHT = 842
        const val MARGIN_X = 42f
        const val TOP_MARGIN = 44f
        const val BOTTOM_MARGIN = 46f
        const val CONTENT_WIDTH = (PAGE_WIDTH - MARGIN_X * 2).toInt()
    }

    private sealed interface LayoutItem {
        val height: Float
        val keepWithNext: Boolean

        data class CoverHeader(
            val title: String,
            val subtitle: String,
            val studentLine: String,
            val docTypeBadge: String,
            val isRtl: Boolean,
            override val height: Float
        ) : LayoutItem {
            override val keepWithNext: Boolean = false
        }

        data class TocBlock(
            val heading: String,
            val entries: List<Pair<String, Int>>,
            val isRtl: Boolean,
            override val height: Float
        ) : LayoutItem {
            override val keepWithNext: Boolean = false
        }

        data class SectionHeader(
            val index: Int,
            val title: String,
            val layout: StaticLayout,
            override val height: Float
        ) : LayoutItem {
            override val keepWithNext: Boolean = true
        }

        data class TextLayoutBlock(
            val layout: StaticLayout,
            val extraBottom: Float,
            override val height: Float
        ) : LayoutItem {
            override val keepWithNext: Boolean = false
        }

        data class KeyValueBlock(
            val pairs: List<Pair<String, String>>,
            val rowLayouts: List<Pair<StaticLayout, StaticLayout>>,
            val isRtl: Boolean,
            override val height: Float
        ) : LayoutItem {
            override val keepWithNext: Boolean = false
        }

        data class CalloutBox(
            val titleLayout: StaticLayout,
            val bodyLayout: StaticLayout,
            val isRtl: Boolean,
            override val height: Float
        ) : LayoutItem {
            override val keepWithNext: Boolean = false
        }

        data class DividerLine(override val height: Float = 14f) : LayoutItem {
            override val keepWithNext: Boolean = false
        }
    }

    fun generateBrandedPdf(
        request: ExportDocumentRequest,
        isCancelled: () -> Boolean = { false },
        onProgress: (current: Int, total: Int) -> Unit = { _, _ -> }
    ): Result<File> {
        val exportDir = File(context.cacheDir, "exports").apply { mkdirs() }
        val cleanTitle = redact(request.title, request.secretsToRedact)
        val cleanSubtitle = redact(request.subtitle, request.secretsToRedact)
        val cleanStudent = redact(request.studentName, request.secretsToRedact)
        val safeName = cleanTitle.replace(Regex("[^a-zA-Z0-9_\\-]"), "_").take(36).ifBlank { "sora_export" }
        val pdfFile = File(exportDir, "${safeName}_${System.currentTimeMillis()}.pdf")

        val isRtl = request.language == AppLanguage.ARABIC
        val paints = createPaints()

        return try {
            checkCancelled(isCancelled)
            val sectionItems = buildSectionItems(request, isRtl, paints, isCancelled)
            val includeToc = request.includeToc && request.sections.size >= 2

            val coverItem = buildCoverItem(
                title = cleanTitle,
                subtitle = cleanSubtitle,
                studentName = cleanStudent,
                request = request,
                isRtl = isRtl,
                paints = paints
            )

            // Pass 1: estimate ToC height, paginate sections with placeholder page numbers, then resolve real section page numbers
            val placeholderToc = if (includeToc) {
                buildTocItem(
                    heading = if (isRtl) "فهرس المحتويات" else "Table of Contents",
                    entries = request.sections.map { redact(it.title, request.secretsToRedact) to 1 },
                    isRtl = isRtl,
                    paints = paints
                )
            } else null

            val pass1Pages = paginate(coverItem, placeholderToc, sectionItems, isCancelled)
            val sectionStartPages = mutableMapOf<Int, Int>()
            pass1Pages.forEachIndexed { pageIdx, pageItems ->
                pageItems.forEach { item ->
                    if (item is LayoutItem.SectionHeader && !sectionStartPages.containsKey(item.index)) {
                        sectionStartPages[item.index] = pageIdx + 1
                    }
                }
            }

            val resolvedToc = if (includeToc) {
                buildTocItem(
                    heading = if (isRtl) "فهرس المحتويات" else "Table of Contents",
                    entries = request.sections.mapIndexed { idx, s ->
                        redact(s.title, request.secretsToRedact) to (sectionStartPages[idx] ?: 1)
                    },
                    isRtl = isRtl,
                    paints = paints
                )
            } else null

            val pages = paginate(coverItem, resolvedToc, sectionItems, isCancelled)
            val totalPages = pages.size.coerceAtLeast(1)

            val doc = PdfDocument()
            try {
                pages.forEachIndexed { idx, pageItems ->
                    checkCancelled(isCancelled)
                    val pageNum = idx + 1
                    onProgress(pageNum, totalPages)
                    val pageInfo = PdfDocument.PageInfo.Builder(PAGE_WIDTH, PAGE_HEIGHT, pageNum).create()
                    val page = doc.startPage(pageInfo)
                    drawPage(
                        canvas = page.canvas,
                        pageNum = pageNum,
                        totalPages = totalPages,
                        headerTitle = cleanTitle,
                        isRtl = isRtl,
                        items = pageItems,
                        paints = paints
                    )
                    doc.finishPage(page)
                }
                checkCancelled(isCancelled)
                FileOutputStream(pdfFile).use { doc.writeTo(it) }
            } finally {
                doc.close()
            }
            Result.success(pdfFile)
        } catch (ce: CancellationException) {
            pdfFile.delete()
            Result.failure(ce)
        } catch (t: Throwable) {
            pdfFile.delete()
            Result.failure(IllegalStateException(SecretRedactor.redact(t.message ?: "PDF generation failed", request.secretsToRedact), t))
        }
    }

    /**
     * Backward-compatible entry point preserved for legacy callers and tests.
     */
    fun generatePdfFile(title: String, subtitle: String, bodyContent: String): File {
        val isAr = title.any { it in '\u0600'..'\u06FF' } || bodyContent.any { it in '\u0600'..'\u06FF' }
        val lang = if (isAr) AppLanguage.ARABIC else AppLanguage.ENGLISH
        val blocks = bodyContent.split("\n\n").mapNotNull { chunk ->
            val trimmed = chunk.trim()
            if (trimmed.isEmpty()) null else ExportBlock.Paragraph(trimmed)
        }
        val request = ExportDocumentRequest(
            docType = ExportDocType.STUDY_NOTES,
            title = title,
            subtitle = subtitle,
            studentName = "",
            language = lang,
            includeToc = false,
            sections = listOf(ExportSection(title = if (isAr) "المحتوى" else "Study Content", blocks = blocks))
        )
        return generateBrandedPdf(request).getOrThrow()
    }

    fun renderPreviewPages(pdfFile: File, maxPages: Int = 8): Result<List<Bitmap>> {
        if (!pdfFile.exists() || pdfFile.length() <= 0L) {
            return Result.failure(IllegalStateException("PDF file does not exist or is empty."))
        }
        return try {
            val bitmaps = mutableListOf<Bitmap>()
            ParcelFileDescriptor.open(pdfFile, ParcelFileDescriptor.MODE_READ_ONLY).use { pfd ->
                PdfRenderer(pfd).use { renderer ->
                    val count = renderer.pageCount.coerceAtMost(maxPages.coerceAtLeast(1))
                    for (i in 0 until count) {
                        renderer.openPage(i).use { page ->
                            val targetW = (page.width * 1.4f).toInt().coerceIn(360, 1100)
                            val targetH = ((targetW.toFloat() / page.width.coerceAtLeast(1)) * page.height).toInt().coerceAtLeast(480)
                            val bmp = Bitmap.createBitmap(targetW, targetH, Bitmap.Config.ARGB_8888)
                            bmp.eraseColor(Color.WHITE)
                            page.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                            bitmaps.add(bmp)
                        }
                    }
                }
            }
            Result.success(bitmaps)
        } catch (t: Throwable) {
            Result.failure(t)
        }
    }

    fun sharePdfFile(file: File, subject: String): Boolean {
        val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
        val intent = Intent(Intent.ACTION_SEND).apply {
            type = "application/pdf"
            putExtra(Intent.EXTRA_STREAM, uri)
            putExtra(Intent.EXTRA_SUBJECT, subject)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        return startChooserSafely(intent, subject.ifBlank { "Export Study Material" })
    }

    fun sharePdf(title: String, subtitle: String, bodyContent: String): Boolean {
        val file = generatePdfFile(title, subtitle, bodyContent)
        return sharePdfFile(file, title)
    }

    fun shareMarkdown(title: String, bodyContent: String): Boolean {
        val intent = Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_SUBJECT, title)
            putExtra(Intent.EXTRA_TEXT, "# $title\n\n$bodyContent")
        }
        return startChooserSafely(intent, "Share Study Notes")
    }

    fun shareJsonExport(title: String, jsonContent: String): File {
        val exportDir = File(context.cacheDir, "exports").apply { mkdirs() }
        val safeName = title.replace(Regex("[^a-zA-Z0-9_\\-]"), "_").take(40).ifBlank { "sora_data_export" }
        val jsonFile = File(exportDir, "${safeName}_${System.currentTimeMillis()}.json")
        jsonFile.writeText(jsonContent, Charsets.UTF_8)
        val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", jsonFile)
        val intent = Intent(Intent.ACTION_SEND).apply {
            type = "application/json"
            putExtra(Intent.EXTRA_STREAM, uri)
            putExtra(Intent.EXTRA_SUBJECT, title)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        startChooserSafely(intent, title)
        return jsonFile
    }

    fun printStudyMaterial(title: String, subtitle: String, bodyContent: String) {
        val pdfFile = generatePdfFile(title, subtitle, bodyContent)
        printPdfFile(pdfFile, title)
    }

    fun printPdfFile(pdfFile: File, title: String): Result<Unit> {
        val printManager = context.getSystemService(Context.PRINT_SERVICE) as? PrintManager
            ?: return Result.failure(IllegalStateException("Print service unavailable."))
        val adapter = object : PrintDocumentAdapter() {
            override fun onLayout(
                oldAttributes: PrintAttributes?,
                newAttributes: PrintAttributes,
                cancellationSignal: CancellationSignal?,
                callback: LayoutResultCallback,
                extras: Bundle?
            ) {
                if (cancellationSignal?.isCanceled == true) {
                    callback.onLayoutCancelled()
                    return
                }
                val info = PrintDocumentInfo.Builder("${title.take(30)}.pdf")
                    .setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT)
                    .build()
                callback.onLayoutFinished(info, true)
            }

            override fun onWrite(
                pages: Array<out PageRange>?,
                destination: ParcelFileDescriptor,
                cancellationSignal: CancellationSignal?,
                callback: WriteResultCallback
            ) {
                try {
                    FileInputStream(pdfFile).use { input ->
                        FileOutputStream(destination.fileDescriptor).use { output ->
                            input.copyTo(output)
                        }
                    }
                    callback.onWriteFinished(arrayOf(PageRange.ALL_PAGES))
                } catch (e: Exception) {
                    callback.onWriteFailed(e.message)
                }
            }
        }
        printManager.print("SORA_$title", adapter, null)
        return Result.success(Unit)
    }

    private fun startChooserSafely(intent: Intent, chooserTitle: String): Boolean {
        val chooser = Intent.createChooser(intent, chooserTitle)
        if (unwrapActivity(context) == null) {
            chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        return try {
            context.startActivity(chooser)
            true
        } catch (_: ActivityNotFoundException) {
            false
        }
    }

    private fun unwrapActivity(ctx: Context): Activity? {
        var current: Context? = ctx
        while (current is ContextWrapper) {
            if (current is Activity) return current
            current = current.baseContext
        }
        return null
    }

    private data class ExportPaints(
        val brandBgPaint: Paint,
        val cardFillPaint: Paint,
        val calloutFillPaint: Paint,
        val calloutBorderPaint: Paint,
        val dividerPaint: Paint,
        val coverTitlePaint: TextPaint,
        val coverSubPaint: TextPaint,
        val sectionTitlePaint: TextPaint,
        val calloutTitlePaint: TextPaint,
        val bodyPaint: TextPaint,
        val headerFooterPaint: TextPaint
    )

    private fun createPaints(): ExportPaints = ExportPaints(
        brandBgPaint = Paint().apply {
            color = Color.rgb(30, 27, 75)
            style = Paint.Style.FILL
        },
        cardFillPaint = Paint().apply {
            color = Color.rgb(245, 246, 252)
            style = Paint.Style.FILL
        },
        calloutFillPaint = Paint().apply {
            color = Color.rgb(243, 241, 255)
            style = Paint.Style.FILL
        },
        calloutBorderPaint = Paint().apply {
            color = Color.rgb(91, 79, 233)
            style = Paint.Style.FILL
        },
        dividerPaint = Paint().apply {
            color = Color.rgb(214, 220, 234)
            strokeWidth = 1f
        },
        coverTitlePaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.WHITE
            textSize = 18f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
        },
        coverSubPaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(218, 223, 247)
            textSize = 10.5f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.NORMAL)
        },
        sectionTitlePaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(55, 48, 163)
            textSize = 13.5f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
        },
        calloutTitlePaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(30, 27, 75)
            textSize = 11f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
        },
        bodyPaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(24, 26, 36)
            textSize = 10.5f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.NORMAL)
        },
        headerFooterPaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(100, 108, 130)
            textSize = 9f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.NORMAL)
        }
    )

    private fun makeStaticLayout(
        text: String,
        paint: TextPaint,
        widthPx: Int,
        isRtl: Boolean,
        lineSpacingMult: Float = 1.22f
    ): StaticLayout {
        val dir = if (isRtl) TextDirectionHeuristics.FIRSTSTRONG_RTL else TextDirectionHeuristics.FIRSTSTRONG_LTR
        return StaticLayout.Builder
            .obtain(text, 0, text.length, paint, widthPx.coerceAtLeast(40))
            .setAlignment(Layout.Alignment.ALIGN_NORMAL)
            .setTextDirection(dir)
            .setLineSpacing(0f, lineSpacingMult)
            .setIncludePad(false)
            .build()
    }

    private fun buildCoverItem(
        title: String,
        subtitle: String,
        studentName: String,
        request: ExportDocumentRequest,
        isRtl: Boolean,
        paints: ExportPaints
    ): LayoutItem.CoverHeader {
        val dateStr = SimpleDateFormat("MMM dd, yyyy", request.language.locale)
            .format(Date(request.generatedAtMillis))
        val studentPart = if (studentName.isBlank()) dateStr else "$studentName • $dateStr"
        val badge = docTypeLabel(request.docType, isRtl)
        val titleLayout = makeStaticLayout(title.take(120), paints.coverTitlePaint, CONTENT_WIDTH - 24, isRtl)
        val subLayout = makeStaticLayout(subtitle.take(140), paints.coverSubPaint, CONTENT_WIDTH - 24, isRtl)
        val h = 26f + titleLayout.height + subLayout.height + 36f
        return LayoutItem.CoverHeader(
            title = title,
            subtitle = subtitle,
            studentLine = studentPart,
            docTypeBadge = badge,
            isRtl = isRtl,
            height = h.coerceAtLeast(94f)
        )
    }

    private fun buildTocItem(
        heading: String,
        entries: List<Pair<String, Int>>,
        isRtl: Boolean,
        paints: ExportPaints
    ): LayoutItem.TocBlock {
        val rowHeight = 16f
        val h = 28f + (entries.size * rowHeight) + 12f
        return LayoutItem.TocBlock(heading = heading, entries = entries, isRtl = isRtl, height = h)
    }

    private fun buildSectionItems(
        request: ExportDocumentRequest,
        isRtl: Boolean,
        paints: ExportPaints,
        isCancelled: () -> Boolean
    ): List<LayoutItem> {
        val items = mutableListOf<LayoutItem>()
        request.sections.forEachIndexed { secIdx, section ->
            checkCancelled(isCancelled)
            val cleanSectionTitle = redact(section.title, request.secretsToRedact)
            val secLayout = makeStaticLayout(cleanSectionTitle, paints.sectionTitlePaint, CONTENT_WIDTH, isRtl)
            items.add(
                LayoutItem.SectionHeader(
                    index = secIdx,
                    title = cleanSectionTitle,
                    layout = secLayout,
                    height = secLayout.height + 12f
                )
            )
            section.blocks.forEach { block ->
                checkCancelled(isCancelled)
                when (block) {
                    is ExportBlock.Paragraph -> {
                        val txt = redact(block.text, request.secretsToRedact).trim()
                        if (txt.isNotEmpty()) {
                            // Split very long paragraphs into manageable chunks so multi-page books paginate cleanly
                            val chunks = splitLongParagraph(txt, 1400)
                            chunks.forEach { ch ->
                                val l = makeStaticLayout(ch, paints.bodyPaint, CONTENT_WIDTH, isRtl)
                                items.add(LayoutItem.TextLayoutBlock(l, 8f, l.height + 8f))
                            }
                        }
                    }
                    is ExportBlock.BulletList -> {
                        block.items.forEach { bulletRaw ->
                            val cleanBullet = redact(bulletRaw, request.secretsToRedact).trim()
                            if (cleanBullet.isNotEmpty()) {
                                val text = "• $cleanBullet"
                                val l = makeStaticLayout(text, paints.bodyPaint, CONTENT_WIDTH - 12, isRtl)
                                items.add(LayoutItem.TextLayoutBlock(l, 4f, l.height + 4f))
                            }
                        }
                        items.add(LayoutItem.DividerLine(6f))
                    }
                    is ExportBlock.KeyValueGrid -> {
                        val cleanPairs = block.pairs.map { (k, v) ->
                            redact(k, request.secretsToRedact) to redact(v, request.secretsToRedact)
                        }
                        val colWidth = ((CONTENT_WIDTH - 24) / 2).coerceAtLeast(80)
                        val rowLayouts = cleanPairs.map { (k, v) ->
                            val kl = makeStaticLayout(k, paints.calloutTitlePaint, colWidth, isRtl)
                            val vl = makeStaticLayout(v, paints.bodyPaint, colWidth, isRtl)
                            kl to vl
                        }
                        val totalH = rowLayouts.sumOf { (kl, vl) -> maxOf(kl.height, vl.height) + 8 }.toFloat() + 14f
                        items.add(LayoutItem.KeyValueBlock(cleanPairs, rowLayouts, isRtl, totalH))
                    }
                    is ExportBlock.Callout -> {
                        val cTitle = redact(block.title, request.secretsToRedact)
                        val cBody = redact(block.body, request.secretsToRedact)
                        val innerWidth = CONTENT_WIDTH - 22
                        val tl = makeStaticLayout(cTitle, paints.calloutTitlePaint, innerWidth, isRtl)
                        val bl = makeStaticLayout(cBody, paints.bodyPaint, innerWidth, isRtl)
                        val h = tl.height + bl.height + 24f
                        items.add(LayoutItem.CalloutBox(tl, bl, isRtl, h))
                    }
                    ExportBlock.Divider -> items.add(LayoutItem.DividerLine())
                }
            }
        }
        return items
    }

    private fun paginate(
        cover: LayoutItem.CoverHeader,
        toc: LayoutItem.TocBlock?,
        sectionItems: List<LayoutItem>,
        isCancelled: () -> Boolean
    ): List<List<LayoutItem>> {
        val allItems = buildList {
            add(cover)
            if (toc != null) add(toc)
            addAll(sectionItems)
        }
        val maxBodyBottom = PAGE_HEIGHT - BOTTOM_MARGIN - 16f
        val pages = mutableListOf<MutableList<LayoutItem>>()
        var currentPage = mutableListOf<LayoutItem>()
        var y = TOP_MARGIN

        fun startNewPage() {
            if (currentPage.isNotEmpty()) {
                pages.add(currentPage)
                currentPage = mutableListOf()
            }
            y = TOP_MARGIN + 22f // room for running header
        }

        allItems.forEachIndexed { idx, item ->
            checkCancelled(isCancelled)
            val nextHeight = if (item.keepWithNext && idx + 1 < allItems.size) allItems[idx + 1].height else 0f
            val needed = item.height + if (item.keepWithNext) minOf(nextHeight, 80f) else 0f
            if (currentPage.isNotEmpty() && y + needed > maxBodyBottom) {
                startNewPage()
            }
            currentPage.add(item)
            y += item.height
        }
        if (currentPage.isNotEmpty()) pages.add(currentPage)
        return pages
    }

    private fun drawPage(
        canvas: Canvas,
        pageNum: Int,
        totalPages: Int,
        headerTitle: String,
        isRtl: Boolean,
        items: List<LayoutItem>,
        paints: ExportPaints
    ) {
        canvas.drawColor(Color.WHITE)
        var y = TOP_MARGIN

        if (pageNum > 1) {
            val header = "${headerTitle.take(55)}"
            canvas.drawText(header, MARGIN_X, TOP_MARGIN - 8f, paints.headerFooterPaint)
            canvas.drawLine(MARGIN_X, TOP_MARGIN - 2f, PAGE_WIDTH - MARGIN_X, TOP_MARGIN - 2f, paints.dividerPaint)
            y = TOP_MARGIN + 18f
        }

        items.forEach { item ->
            when (item) {
                is LayoutItem.CoverHeader -> {
                    val rect = RectF(MARGIN_X, y, PAGE_WIDTH - MARGIN_X, y + item.height - 8f)
                    canvas.drawRoundRect(rect, 10f, 10f, paints.brandBgPaint)
                    val titleLayout = makeStaticLayout(item.title, paints.coverTitlePaint, CONTENT_WIDTH - 24, isRtl)
                    val subLayout = makeStaticLayout(item.subtitle, paints.coverSubPaint, CONTENT_WIDTH - 24, isRtl)
                    var innerY = y + 12f
                    canvas.drawText("SŌRA • ${item.docTypeBadge}", MARGIN_X + 12f, innerY + 9f, paints.coverSubPaint)
                    innerY += 16f
                    canvas.save()
                    canvas.translate(MARGIN_X + 12f, innerY)
                    titleLayout.draw(canvas)
                    canvas.translate(0f, titleLayout.height + 4f)
                    subLayout.draw(canvas)
                    canvas.restore()
                    canvas.drawText(item.studentLine, MARGIN_X + 12f, rect.bottom - 10f, paints.coverSubPaint)
                    y += item.height
                }
                is LayoutItem.TocBlock -> {
                    val box = RectF(MARGIN_X, y, PAGE_WIDTH - MARGIN_X, y + item.height - 6f)
                    canvas.drawRoundRect(box, 8f, 8f, paints.cardFillPaint)
                    val headLayout = makeStaticLayout(item.heading, paints.calloutTitlePaint, CONTENT_WIDTH - 20, isRtl)
                    canvas.save()
                    canvas.translate(MARGIN_X + 10f, y + 8f)
                    headLayout.draw(canvas)
                    canvas.restore()
                    var rowY = y + 26f
                    val pagePrefix = if (isRtl) "ص" else "p."
                    item.entries.forEach { (secTitle, pageTarget) ->
                        val line = "${secTitle.take(54)}  —  $pagePrefix $pageTarget"
                        val lineLayout = makeStaticLayout(line, paints.bodyPaint, CONTENT_WIDTH - 20, isRtl)
                        canvas.save()
                        canvas.translate(MARGIN_X + 10f, rowY)
                        lineLayout.draw(canvas)
                        canvas.restore()
                        rowY += 16f
                    }
                    y += item.height
                }
                is LayoutItem.SectionHeader -> {
                    canvas.save()
                    canvas.translate(MARGIN_X, y)
                    item.layout.draw(canvas)
                    canvas.restore()
                    val lineY = y + item.layout.height + 3f
                    canvas.drawLine(MARGIN_X, lineY, PAGE_WIDTH - MARGIN_X, lineY, paints.dividerPaint)
                    y += item.height
                }
                is LayoutItem.TextLayoutBlock -> {
                    canvas.save()
                    canvas.translate(MARGIN_X, y)
                    item.layout.draw(canvas)
                    canvas.restore()
                    y += item.height
                }
                is LayoutItem.KeyValueBlock -> {
                    val box = RectF(MARGIN_X, y, PAGE_WIDTH - MARGIN_X, y + item.height - 6f)
                    canvas.drawRoundRect(box, 8f, 8f, paints.cardFillPaint)
                    var rowY = y + 8f
                    val colOffset = (CONTENT_WIDTH / 2f) + 6f
                    item.rowLayouts.forEach { (kl, vl) ->
                        canvas.save()
                        if (isRtl) {
                            canvas.translate(MARGIN_X + colOffset, rowY)
                            kl.draw(canvas)
                            canvas.translate(-colOffset + 10f, 0f)
                            vl.draw(canvas)
                        } else {
                            canvas.translate(MARGIN_X + 10f, rowY)
                            kl.draw(canvas)
                            canvas.translate(colOffset - 10f, 0f)
                            vl.draw(canvas)
                        }
                        canvas.restore()
                        rowY += maxOf(kl.height, vl.height) + 8f
                    }
                    y += item.height
                }
                is LayoutItem.CalloutBox -> {
                    val box = RectF(MARGIN_X, y, PAGE_WIDTH - MARGIN_X, y + item.height - 6f)
                    canvas.drawRoundRect(box, 8f, 8f, paints.calloutFillPaint)
                    val accentRect = if (isRtl) {
                        RectF(box.right - 4f, box.top, box.right, box.bottom)
                    } else {
                        RectF(box.left, box.top, box.left + 4f, box.bottom)
                    }
                    canvas.drawRect(accentRect, paints.calloutBorderPaint)
                    canvas.save()
                    canvas.translate(MARGIN_X + 11f, y + 8f)
                    item.titleLayout.draw(canvas)
                    canvas.translate(0f, item.titleLayout.height + 4f)
                    item.bodyLayout.draw(canvas)
                    canvas.restore()
                    y += item.height
                }
                is LayoutItem.DividerLine -> {
                    val midY = y + item.height / 2f
                    canvas.drawLine(MARGIN_X, midY, PAGE_WIDTH - MARGIN_X, midY, paints.dividerPaint)
                    y += item.height
                }
            }
        }

        // Running Footer with Page X of Y
        canvas.drawLine(MARGIN_X, PAGE_HEIGHT - 32f, PAGE_WIDTH - MARGIN_X, PAGE_HEIGHT - 32f, paints.dividerPaint)
        val footerText = if (isRtl) {
            "تصدير سُورا الأكاديمي  •  صفحة $pageNum من $totalPages"
        } else {
            "SŌRA Academic Export  •  Page $pageNum of $totalPages"
        }
        val footerLayout = makeStaticLayout(footerText, paints.headerFooterPaint, CONTENT_WIDTH, isRtl)
        canvas.save()
        canvas.translate(MARGIN_X, PAGE_HEIGHT - 24f)
        footerLayout.draw(canvas)
        canvas.restore()
    }

    private fun docTypeLabel(type: ExportDocType, isRtl: Boolean): String = when (type) {
        ExportDocType.STUDY_NOTES -> if (isRtl) "ملاحظات الدراسة" else "STUDY NOTES"
        ExportDocType.TEXTBOOK_SUMMARY -> if (isRtl) "ملخص الكتاب" else "TEXTBOOK SUMMARY"
        ExportDocType.GENERATED_EXAM -> if (isRtl) "نموذج اختبار" else "GENERATED EXAM"
        ExportDocType.EXAM_ANSWER_KEY -> if (isRtl) "مفتاح الإجابات" else "ANSWER KEY"
        ExportDocType.FLASHCARDS -> if (isRtl) "بطاقات المراجعة" else "FLASHCARDS"
        ExportDocType.STUDY_PROGRESS_REPORT -> if (isRtl) "تقرير التقدم" else "PROGRESS REPORT"
        ExportDocType.CHAPTER_SUMMARY -> if (isRtl) "ملخص الفصل" else "CHAPTER SUMMARY"
        ExportDocType.LEARNING_ANALYTICS -> if (isRtl) "تحليلات التعلم" else "LEARNING ANALYTICS"
        ExportDocType.REVISION_PLAN -> if (isRtl) "خطة المراجعة" else "REVISION PLAN"
    }

    private fun redact(text: String, secrets: List<String>): String =
        SecretRedactor.redact(text, secrets)

    private fun checkCancelled(isCancelled: () -> Boolean) {
        if (isCancelled()) throw CancellationException("PDF export cancelled by user.")
    }

    private fun splitLongParagraph(text: String, maxChars: Int): List<String> {
        if (text.length <= maxChars) return listOf(text)
        val parts = mutableListOf<String>()
        var idx = 0
        while (idx < text.length) {
            val end = (idx + maxChars).coerceAtMost(text.length)
            val breakIdx = if (end < text.length) {
                val spacePos = text.lastIndexOf(' ', end)
                if (spacePos > idx + 200) spacePos else end
            } else end
            parts.add(text.substring(idx, breakIdx).trim())
            idx = breakIdx
        }
        return parts.filter { it.isNotEmpty() }
    }
}
