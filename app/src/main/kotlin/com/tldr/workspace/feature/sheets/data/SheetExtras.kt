package com.tldr.workspace.feature.sheets.data

import org.json.JSONArray
import org.json.JSONObject

/*
 * Tabs, filters and charts as the website stores them, and keeping its other range settings (colour rules, merged
 * cells, names, hidden and frozen rows) on the same cells when this app inserts or deletes rows and columns.
 */

internal const val MAX_SHEET_TABS = 20
internal val NUMBER_KINDS = setOf("num", "int", "cur", "eur", "gbp", "pct", "sci", "date", "mdy", "long")
internal val CHART_KINDS = listOf("column", "bar", "line", "area", "pie", "scatter")

internal data class SheetTab(val id: String, val name: String, val sheet: Sheet)

/** Row `top` is the header; `hidden` lists, per column, the shown values that are switched off. */
internal data class SheetFilter(val top: Int, val left: Int, val bottom: Int, val right: Int, val hidden: Map<Int, Set<String>> = emptyMap()) {
    fun toJson(): JSONObject {
        val hide = JSONObject()
        hidden.forEach { (column, values) -> if (values.isNotEmpty()) hide.put(column.toString(), JSONArray(values.toList())) }
        return JSONObject().put("r1", top).put("c1", left).put("r2", bottom).put("c2", right).put("hide", hide)
    }
}

internal data class SheetChart(val id: String, val type: String, val title: String, val top: Int, val left: Int, val bottom: Int, val right: Int)

internal fun readFilter(stored: JSONObject?): SheetFilter? {
    if (stored == null) return null
    val top = stored.optInt("r1", -1)
    val left = stored.optInt("c1", -1)
    val bottom = stored.optInt("r2", -1)
    val right = stored.optInt("c2", -1)
    if (top < 0 || left < 0 || bottom < top || right < left || bottom >= MAX_SHEET_ROWS || right >= MAX_SHEET_COLS) return null
    val hide = stored.optJSONObject("hide")
    val hidden = hide?.keys()?.asSequence()?.mapNotNull { key ->
        val column = key.toIntOrNull()?.takeIf { it in left..right } ?: return@mapNotNull null
        val values = hide.optJSONArray(key) ?: return@mapNotNull null
        column to (0 until minOf(values.length(), MAX_SHEET_ROWS)).map(values::optString).toSet()
    }?.toMap().orEmpty()
    return SheetFilter(top, left, bottom, right, hidden)
}

internal fun readCharts(stored: JSONArray?): List<SheetChart> = if (stored == null) emptyList() else
    (0 until minOf(stored.length(), 20)).mapNotNull { i ->
        val chart = stored.optJSONObject(i) ?: return@mapNotNull null
        val range = chart.optJSONObject("range") ?: return@mapNotNull null
        val type = chart.optString("type").takeIf { it in CHART_KINDS } ?: return@mapNotNull null
        val top = range.optInt("r1").coerceIn(0, MAX_SHEET_ROWS - 1)
        val left = range.optInt("c1").coerceIn(0, MAX_SHEET_COLS - 1)
        SheetChart(chart.optString("id").ifBlank { "chart-$i" }, type, chart.optString("title").take(80), top, left,
            range.optInt("r2").coerceIn(top, MAX_SHEET_ROWS - 1), range.optInt("c2").coerceIn(left, MAX_SHEET_COLS - 1))
    }

/** Writes the chart list, keeping each stored chart's position on the website. */
internal fun chartsJson(charts: List<SheetChart>, stored: JSONArray?): JSONArray {
    val before = (0 until (stored?.length() ?: 0)).mapNotNull { stored?.optJSONObject(it) }.associateBy { it.optString("id") }
    return JSONArray(charts.mapIndexed { index, chart ->
        val json = before[chart.id] ?: JSONObject().put("x", 40 + index * 24).put("y", 60 + index * 24)
        json.put("id", chart.id).put("type", chart.type).put("title", chart.title)
            .put("range", JSONObject().put("r1", chart.top).put("c1", chart.left).put("r2", chart.bottom).put("c2", chart.right))
    })
}

/** Where a span from `low` to `high` lands after a shift, or null when everything in it was removed. */
private fun moved(low: Int, high: Int, at: Int, count: Int): Pair<Int, Int>? {
    if (count > 0) return (if (low >= at) low + count else low) to (if (high >= at) high + count else high)
    val end = at - count
    if (low >= at && high < end) return null
    return (if (low >= end) low + count else minOf(low, at)) to (if (high >= end) high + count else minOf(high, at - 1))
}

private fun JSONObject.moveRange(shift: Shift): Boolean {
    val low = if (shift.rows) "r1" else "c1"
    val high = if (shift.rows) "r2" else "c2"
    val next = moved(optInt(low), optInt(high), shift.at, shift.count) ?: return false
    put(low, next.first).put(high, next.second)
    return true
}

private fun JSONArray.objects() = (0 until length()).mapNotNull(::optJSONObject)

/** Applies one insert or delete to a tab's stored settings. */
internal fun JSONObject.shiftSettings(shift: Shift) {
    for (key in listOf("rules", "merges", "names")) optJSONArray(key)?.let { list ->
        put(key, JSONArray(list.objects().filter { it.moveRange(shift) && !(key == "merges" && it.optInt("r1") == it.optInt("r2") && it.optInt("c1") == it.optInt("c2")) }))
    }
    optJSONArray("charts")?.let { list ->
        put("charts", JSONArray(list.objects().filter { it.optJSONObject("range")?.moveRange(shift) == true }))
    }
    optJSONObject("filter")?.let { filter ->
        val hide = filter.optJSONObject("hide") ?: JSONObject()
        if (!filter.moveRange(shift)) remove("filter") else if (!shift.rows) {
            val next = JSONObject()
            hide.keys().forEach { key ->
                val column = key.toIntOrNull() ?: return@forEach
                moved(column, column, shift.at, shift.count)?.let { next.put(it.first.toString(), hide.get(key)) }
            }
            filter.put("hide", next)
        }
    }
    val indexes = if (shift.rows) "hidRows" else "hidCols"
    optJSONArray(indexes)?.let { list ->
        put(indexes, JSONArray((0 until list.length()).map(list::optInt).mapNotNull { moved(it, it, shift.at, shift.count)?.first }))
    }
    if (!shift.rows) optInt("frozenCols").takeIf { shift.at < it }?.let { put("frozenCols", it + shift.count) }
}

/** What a cell shows, which is what filters compare against. */
internal fun Sheet.shownText(evaluator: Evaluator, row: Int, column: Int): String =
    if (raw(row, column).isEmpty()) "" else displayValue(evaluator.value(row, column), format(row, column)?.number)

/** Rows hidden by hand or by the filter. */
internal fun Sheet.hiddenByView(evaluator: Evaluator): Set<Int> {
    val filtered = filter?.takeIf { it.hidden.isNotEmpty() }?.let { f ->
        (f.top + 1..f.bottom).filter { row -> f.hidden.any { (column, off) -> shownText(evaluator, row, column) in off } }
    }.orEmpty()
    return hiddenRows + filtered
}

/** A filter over everything used, headed by the first row. */
internal fun Sheet.wholeFilter(): SheetFilter? {
    val bottom = rows.indexOfLast { row -> row.any(String::isNotEmpty) }
    if (bottom < 1) return null
    val right = rows.maxOf { row -> row.indexOfLast(String::isNotEmpty) }
    return SheetFilter(0, 0, bottom, right)
}

internal data class ChartSeries(val name: String, val values: List<Double?>)
internal data class ChartValues(val labels: List<String>, val series: List<ChartSeries>)

/** Reads a chart's cells the way the website does: a text first row names the series, a text first column the categories. */
internal fun Sheet.chartValues(evaluator: Evaluator, chart: SheetChart): ChartValues {
    val bottom = minOf(chart.bottom, chart.top + 200)
    val columns = (chart.left..chart.right).toList()
    val all = (chart.top..bottom).toList()
    fun isText(value: Any?) = value is String && value.isNotEmpty()
    val header = all.size > 1 && columns.any { isText(evaluator.value(chart.top, it)) }
    val body = if (header) all.drop(1) else all
    val labelled = columns.size > 1 && (chart.type == "scatter" || body.any { isText(evaluator.value(it, chart.left)) })
    val used = (if (labelled) columns.drop(1) else columns).take(if (chart.type == "pie") 1 else 5)
    return ChartValues(
        body.map { if (labelled) displayValue(evaluator.value(it, chart.left)) else (it + 1).toString() },
        used.map { column ->
            ChartSeries(
                (if (header) displayValue(evaluator.value(chart.top, column)) else "").ifEmpty { "Column ${columnName(column)}" },
                body.map { evaluator.value(it, column) as? Double },
            )
        },
    )
}
