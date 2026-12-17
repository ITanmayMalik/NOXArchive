package com.tldr.workspace.feature.sheets.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.tldr.workspace.core.design.ActionMenu
import com.tldr.workspace.core.design.MenuAction
import com.tldr.workspace.feature.sheets.data.*
import com.tldr.workspace.feature.work.ui.BoardMenu
import java.util.UUID
import kotlin.math.abs

/** The sheet's tabs along the bottom. [active] is the id of the shown tab, null for the first. */
@Composable
internal fun SheetTabs(sheet: Sheet, active: String?, onSelect: (String?) -> Unit) {
    if (sheet.others.isEmpty()) return
    Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = 12.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        FilterChip(active == null, { onSelect(null) }, { Text(sheet.name) })
        sheet.others.forEach { tab -> FilterChip(active == tab.id, { onSelect(tab.id) }, { Text(tab.name) }) }
    }
}

/** Switches values of one column on and off, like the website's column filter. */
@Composable
internal fun FilterDialog(sheet: Sheet, evaluator: Evaluator, column: Int, onApply: (SheetFilter?) -> Unit, onDismiss: () -> Unit) {
    val filter = sheet.filter?.takeIf { column in it.left..it.right } ?: sheet.wholeFilter()?.takeIf { column in it.left..it.right }
    if (filter == null) {
        AlertDialog(onDismiss, title = { Text("Filter") },
            text = { Text("Pick a column that has a heading and values under it.") },
            confirmButton = { TextButton(onDismiss) { Text("OK") } })
        return
    }
    val values = remember(sheet, column) {
        ((filter.top + 1..filter.bottom).map { sheet.shownText(evaluator, it, column) } + filter.hidden[column].orEmpty())
            .distinct().sortedWith(compareBy<String> { it.isEmpty() }.thenBy { it.toDoubleOrNull() ?: Double.MAX_VALUE }.thenBy(String.CASE_INSENSITIVE_ORDER) { it })
    }
    var off by remember(sheet, column) { mutableStateOf(filter.hidden[column].orEmpty()) }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Filter column ${columnName(column)}") },
        text = {
            Column(Modifier.heightIn(max = 360.dp).verticalScroll(rememberScrollState())) {
                values.take(200).forEach { value ->
                    Row(Modifier.fillMaxWidth().clickable { off = if (value in off) off - value else off + value },
                        verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(value !in off, null, Modifier.padding(8.dp))
                        Text(value.ifEmpty { "(Blank)" })
                    }
                }
            }
        },
        confirmButton = {
            TextButton({ onApply(filter.copy(hidden = (filter.hidden + (column to off)).filterValues { it.isNotEmpty() })); onDismiss() }) { Text("Apply") }
        },
        dismissButton = { TextButton({ onApply(null); onDismiss() }) { Text("Clear filter") } },
    )
}

/** The sheet's charts, with a form for adding one. */
@Composable
internal fun ChartsDialog(sheet: Sheet, evaluator: Evaluator, column: Int, saving: Boolean, onChange: (List<SheetChart>) -> Unit, onDismiss: () -> Unit) {
    var type by remember { mutableStateOf("column") }
    var range by remember {
        val used = sheet.wholeFilter()
        mutableStateOf(if (used == null) "" else "A1:${columnName(maxOf(used.right, column))}${used.bottom + 1}")
    }
    val parsed = parseArea(range)
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Charts") },
        text = {
            Column(Modifier.heightIn(max = 480.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                sheet.charts.forEach { chart ->
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(chart.title.ifBlank { "${chart.type.replaceFirstChar(Char::uppercase)} chart" }, Modifier.weight(1f),
                            style = MaterialTheme.typography.titleSmall)
                        ActionMenu("Chart actions", !saving, listOf(MenuAction("Remove chart") { onChange(sheet.charts - chart) }))
                    }
                    ChartView(chart.type, sheet.chartValues(evaluator, chart))
                }
                HorizontalDivider()
                val kinds = CHART_KINDS.map { it.replaceFirstChar(Char::uppercase) }
                BoardMenu(kinds[CHART_KINDS.indexOf(type)], kinds, !saving) { type = CHART_KINDS[it] }
                OutlinedTextField(range, { range = it }, singleLine = true, label = { Text("Cells, for example A1:B5") })
                Button({
                    parsed?.let { area ->
                        onChange(sheet.charts + SheetChart(UUID.randomUUID().toString(), type, "", area[0], area[1], area[2], area[3]))
                    }
                }, enabled = !saving && parsed != null && sheet.charts.size < 20) { Text("Add chart") }
            }
        },
        confirmButton = { TextButton(onDismiss) { Text("Close") } },
    )
}

private val areaText = Regex("^\\s*([A-Za-z]{1,2})(\\d{1,4})\\s*:\\s*([A-Za-z]{1,2})(\\d{1,4})\\s*$")

/** "A1:B5" as top, left, bottom, right; null when it is not a range on the sheet. */
internal fun parseArea(text: String): List<Int>? {
    val match = areaText.matchEntire(text) ?: return null
    val (a, b, c, d) = match.destructured
    fun column(letters: String) = letters.uppercase().fold(0) { n, ch -> n * 26 + (ch - 'A' + 1) } - 1
    val rows = listOf(b.toInt() - 1, d.toInt() - 1).sorted()
    val columns = listOf(column(a), column(c)).sorted()
    if (rows[0] < 0 || rows[1] >= MAX_SHEET_ROWS || columns[1] >= MAX_SHEET_COLS) return null
    return listOf(rows[0], columns[0], rows[1], columns[1])
}

@Composable
private fun ChartView(type: String, data: ChartValues) {
    val scheme = MaterialTheme.colorScheme
    val colors = listOf(scheme.primary, scheme.tertiary, scheme.secondary, scheme.error, scheme.outline)
    val axis = scheme.outlineVariant
    val numbers = data.series.flatMap { it.values }.filterNotNull()
    if (numbers.isEmpty() || data.labels.isEmpty()) { Text("No numbers in these cells."); return }
    val slices = if (type == "pie") data.series[0].values.map { maxOf(it ?: 0.0, 0.0) } else emptyList()
    val low = minOf(0.0, numbers.min())
    val span = (maxOf(0.0, numbers.max()) - low).takeIf { it > 0 } ?: 1.0
    val summary = data.series.joinToString { series ->
        series.name + ": " + data.labels.zip(series.values).take(30).joinToString { (label, value) -> "$label ${displayValue(value)}" }
    }
    Canvas(Modifier.fillMaxWidth().height(200.dp).semantics { contentDescription = summary }) {
        val count = data.labels.size
        fun up(value: Double) = (size.height * (1 - (value - low) / span)).toFloat()
        fun across(value: Double) = (size.width * (value - low) / span).toFloat()
        when (type) {
            "pie" -> {
                val total = slices.sum().takeIf { it > 0 } ?: return@Canvas
                val side = minOf(size.width, size.height)
                var start = -90f
                slices.forEachIndexed { i, value ->
                    val sweep = (value / total * 360).toFloat()
                    drawArc(colors[i % colors.size].copy(alpha = if (i / colors.size % 2 == 0) 1f else 0.55f), start, sweep, true,
                        Offset((size.width - side) / 2, 0f), Size(side, side))
                    start += sweep
                }
            }
            "bar" -> {
                val band = size.height / count
                val thick = band * 0.8f / data.series.size
                drawLine(axis, Offset(across(0.0), 0f), Offset(across(0.0), size.height), 2f)
                data.series.forEachIndexed { s, series ->
                    series.values.forEachIndexed { i, value ->
                        if (value != null) drawRect(colors[s % colors.size], Offset(minOf(across(0.0), across(value)), band * i + band * 0.1f + thick * s),
                            Size(abs(across(value) - across(0.0)), thick))
                    }
                }
            }
            "column" -> {
                val band = size.width / count
                val thick = band * 0.8f / data.series.size
                drawLine(axis, Offset(0f, up(0.0)), Offset(size.width, up(0.0)), 2f)
                data.series.forEachIndexed { s, series ->
                    series.values.forEachIndexed { i, value ->
                        if (value != null) drawRect(colors[s % colors.size], Offset(band * i + band * 0.1f + thick * s, minOf(up(0.0), up(value))),
                            Size(thick, abs(up(value) - up(0.0))))
                    }
                }
            }
            else -> {
                drawLine(axis, Offset(0f, up(0.0)), Offset(size.width, up(0.0)), 2f)
                val step = if (count > 1) size.width / (count - 1) else 0f
                data.series.forEachIndexed { s, series ->
                    val color: Color = colors[s % colors.size]
                    val points = series.values.mapIndexedNotNull { i, value -> value?.let { Offset(step * i, up(it)) } }
                    if (type == "scatter") points.forEach { drawCircle(color, 6f, it) } else if (points.isNotEmpty()) {
                        val line = Path().apply { moveTo(points[0].x, points[0].y); points.drop(1).forEach { lineTo(it.x, it.y) } }
                        drawPath(line, color, style = Stroke(4f))
                        if (type == "area") drawPath(line.apply { lineTo(points.last().x, up(0.0)); lineTo(points[0].x, up(0.0)); close() }, color.copy(alpha = 0.2f))
                        points.forEach { drawCircle(color, 4f, it) }
                    }
                }
            }
        }
    }
    val keys = if (type == "pie") data.labels else data.series.map { it.name }
    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        keys.take(30).forEachIndexed { i, key ->
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(10.dp).background(colors[i % colors.size]))
                Text(" $key", style = MaterialTheme.typography.labelSmall)
            }
        }
    }
    if (type != "pie") {
        Text("${data.labels.first()} to ${data.labels.last()} · ${displayValue(low)} to ${displayValue(low + span)}",
            style = MaterialTheme.typography.labelSmall, color = scheme.onSurfaceVariant)
    }
}
