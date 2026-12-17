package com.tldr.workspace.feature.sheets.data

import com.tldr.workspace.core.workspace.Transaction
import com.tldr.workspace.core.workspace.item
import com.tldr.workspace.core.workspace.items
import com.tldr.workspace.core.workspace.requireItem
import com.tldr.workspace.core.workspace.value
import com.tldr.workspace.feature.work.data.web
import org.json.JSONArray
import org.json.JSONObject

/*
 * A spreadsheet is a note whose `web` object has kind "sheet", stored exactly as the website
 * stores it: `rows` of raw cell text and a `sheet` object for sizes and formats.
 */

internal const val DEFAULT_SHEET_ROWS = 1000
internal const val DEFAULT_SHEET_COLS = 26
private val cellKey = Regex("\\d{1,4},\\d{1,3}")

internal data class Sheet(
    val rows: List<List<String>>, val formats: Map<String, CellFormat>, val rowCount: Int, val columnCount: Int,
    val widths: Map<Int, Int> = emptyMap(), val frozen: Boolean = false,
    val frozenRows: Int = if (frozen) 1 else 0, val shifts: List<Shift> = emptyList(), val mergedRows: Set<Int> = emptySet(),
    val name: String = "Sheet1", val others: List<SheetTab> = emptyList(), val hiddenRows: Set<Int> = emptySet(),
    val hiddenColumns: Set<Int> = emptySet(), val filter: SheetFilter? = null, val charts: List<SheetChart> = emptyList(),
    /** Shared for editing together on the website; this app does not join, so it only shows it. */
    val live: Boolean = false,
) {
    fun raw(row: Int, column: Int): String = rows.getOrNull(row)?.getOrNull(column).orEmpty()
    fun format(row: Int, column: Int): CellFormat? = formats["$row,$column"]
}

/** @return The sheet in a note's website fields, or null for an ordinary note. Sizes are clamped. */
internal fun readSheet(web: JSONObject?): Sheet? {
    if (web?.optString("kind") != "sheet") return null
    val meta = web.optJSONObject("sheet")
    val name = meta?.optString("name")?.take(40)?.ifBlank { null } ?: "Sheet1"
    val tabs = meta?.optJSONArray("tabs") ?: JSONArray()
    val others = (0 until minOf(tabs.length(), MAX_SHEET_TABS - 1)).mapNotNull { index ->
        val tab = tabs.optJSONObject(index) ?: return@mapNotNull null
        val id = tab.optString("id").ifBlank { return@mapNotNull null }
        SheetTab(id, tab.optString("name").take(40).ifBlank { "Sheet${index + 2}" }, readGrid(tab))
    }
    return readGrid(web).copy(name = name, others = others, live = web.has("live"))
}

/** One tab: the note itself for the first, an entry of `sheet.tabs` for the others. */
private fun readGrid(holder: JSONObject): Sheet {
    val stored = holder.optJSONArray("rows") ?: JSONArray()
    val rows = (0 until minOf(stored.length(), MAX_SHEET_ROWS)).map { r ->
        val row = stored.optJSONArray(r) ?: JSONArray()
        (0 until minOf(row.length(), MAX_SHEET_COLS)).map { c ->
            if (row.isNull(c)) "" else row.optString(c).take(MAX_CELL_TEXT)
        }
    }
    val meta = holder.optJSONObject("sheet")
    val styles = meta?.optJSONObject("fmt")
    val formats = styles?.keys()?.asSequence()?.mapNotNull { key ->
        if (!cellKey.matches(key)) return@mapNotNull null
        val style = styles.optJSONObject(key) ?: return@mapNotNull null
        val rest = JSONObject(style.toString())
        listOf("b", "i", "a").forEach(rest::remove)
        val number = style.optString("n").takeIf { it in NUMBER_KINDS }
        if (number != null) rest.remove("n")
        val format = CellFormat(style.optInt("b") == 1, style.optInt("i") == 1,
            style.optString("a").takeIf { it in listOf("l", "c", "r") }, number,
            rest.toString().takeIf { rest.length() > 0 })
        if (format.isEmpty) null else key to format
    }?.toMap().orEmpty()
    val stretched = meta?.optJSONObject("widths")
    val widths = stretched?.keys()?.asSequence()?.mapNotNull { key ->
        key.toIntOrNull()?.takeIf { it in 0 until MAX_SHEET_COLS }?.let { it to stretched.optInt(key).coerceIn(40, 600) }
    }?.toMap().orEmpty()
    val rowCount = maxOf(meta?.optInt("nRows") ?: 0, rows.size + 1, DEFAULT_SHEET_ROWS).coerceAtMost(MAX_SHEET_ROWS)
    val columnCount = maxOf(meta?.optInt("nCols") ?: 0, rows.maxOfOrNull { it.size } ?: 0, DEFAULT_SHEET_COLS)
        .coerceAtMost(MAX_SHEET_COLS)
    val frozen = meta?.optBoolean("frozen") == true
    val frozenRows = if (!frozen) 0 else meta?.optInt("frozenRows", 1)?.coerceIn(1, 20) ?: 1
    val merged = meta?.optJSONArray("merges")?.let { merges ->
        (0 until merges.length()).flatMap { i -> merges.optJSONObject(i)?.let { (it.optInt("r1")..it.optInt("r2").coerceAtMost(MAX_SHEET_ROWS)).toList() }.orEmpty() }.toSet()
    }.orEmpty()
    return Sheet(rows, formats, rowCount, columnCount, widths, frozen, frozenRows, mergedRows = merged,
        hiddenRows = readIndexes(meta?.optJSONArray("hidRows")), hiddenColumns = readIndexes(meta?.optJSONArray("hidCols")),
        filter = readFilter(meta?.optJSONObject("filter")), charts = readCharts(meta?.optJSONArray("charts")))
}

private fun readIndexes(list: JSONArray?): Set<Int> =
    if (list == null) emptySet() else (0 until minOf(list.length(), MAX_SHEET_ROWS)).map(list::optInt).filter { it >= 0 }.toSet()

/** The stored object holding a tab's `rows` and `sheet`; the first tab when [tabId] is null. */
private fun Transaction.sheetHolder(projectId: String, noteId: String, tabId: String?): Pair<JSONObject, JSONObject> {
    val web = project(projectId).items("notes").requireItem(noteId).web()
    require(web.optString("kind") == "sheet")
    require(!web.has("live")) { "This sheet is edited together on the website." }
    if (tabId == null) return web to web
    val tabs = requireNotNull(web.optJSONObject("sheet")?.optJSONArray("tabs")) { "That tab is gone." }
    val tab = (0 until tabs.length()).firstNotNullOfOrNull { i -> tabs.optJSONObject(i)?.takeIf { it.optString("id") == tabId } }
    return web to requireNotNull(tab) { "That tab is gone." }
}

/** Creates an empty spreadsheet in a project. @return Its note ID. */
internal fun Transaction.createSheet(projectId: String, author: String, title: String = "Untitled sheet"): String {
    val note = item(title).put("body", "")
    if (author.isNotBlank()) note.put("addedBy", author)
    val now = System.currentTimeMillis()
    note.web().put("kind", "sheet").put("title", title).put("body", "").put("htmlBody", "").put("rows", JSONArray())
        .put("sheet", JSONObject().put("v", 1).put("nRows", DEFAULT_SHEET_ROWS).put("nCols", DEFAULT_SHEET_COLS)
            .put("widths", JSONObject()).put("fmt", JSONObject()).put("frozen", false))
        .put("createdAt", now).put("updatedAt", now)
    project(projectId).items("notes").put(note)
    return note.value("id")
}

/** Writes one cell, growing the stored rows as needed and keeping widths and formats. */
internal fun Transaction.setCell(projectId: String, noteId: String, row: Int, column: Int, text: String, tabId: String? = null) {
    require(row in 0 until MAX_SHEET_ROWS && column in 0 until MAX_SHEET_COLS)
    val (web, holder) = sheetHolder(projectId, noteId, tabId)
    val rows = holder.optJSONArray("rows") ?: JSONArray().also { holder.put("rows", it) }
    while (rows.length() <= row) rows.put(JSONArray())
    val cells = rows.getJSONArray(row)
    while (cells.length() <= column) cells.put("")
    cells.put(column, text.take(MAX_CELL_TEXT))
    web.put("updatedAt", System.currentTimeMillis())
}

internal fun Transaction.renameSheet(projectId: String, noteId: String, title: String) {
    val name = title.trim().take(120)
    require(name.isNotEmpty()) { "Enter a sheet name." }
    val note = project(projectId).items("notes").requireItem(noteId)
    note.put("name", name)
    note.web().put("title", name).put("updatedAt", System.currentTimeMillis())
}

/** Creates a spreadsheet holding imported rows. @return Its note ID. */
internal fun Transaction.importSheet(projectId: String, author: String, title: String, rows: List<List<String>>): String {
    val id = createSheet(projectId, author, title.trim().take(120).ifBlank { "Imported sheet" })
    editSheet(projectId, id) { it.paste(0, 0, rows) }
    return id
}

/** Applies a whole-sheet change to the latest stored copy and writes it back in the website's form. */
internal fun Transaction.editSheet(projectId: String, noteId: String, tabId: String? = null, change: (Sheet) -> Sheet) {
    val (web, holder) = sheetHolder(projectId, noteId, tabId)
    writeGrid(holder, change(readGrid(holder)))
    web.put("updatedAt", System.currentTimeMillis())
}

/** Writes a changed tab back in the website's form. */
internal fun writeGrid(holder: JSONObject, sheet: Sheet) {
    var last = sheet.rows.size
    while (last > 0 && sheet.rows[last - 1].all(String::isEmpty)) last--
    holder.put("rows", JSONArray(sheet.rows.take(last).map { row -> JSONArray(row.dropLastWhile(String::isEmpty)) }))
    // Charts and the website's other cell styles are kept as stored: only what Android edits is rewritten.
    val meta = holder.optJSONObject("sheet") ?: JSONObject()
    val formats = JSONObject()
    sheet.formats.forEach { (key, format) ->
        val style = format.extra?.let(::JSONObject) ?: JSONObject()
        if (format.bold) style.put("b", 1)
        if (format.italic) style.put("i", 1)
        format.align?.let { style.put("a", it) }
        format.number?.let { style.put("n", it) }
        formats.put(key, style)
    }
    val widths = JSONObject()
    sheet.widths.forEach { (column, width) -> widths.put(column.toString(), width) }
    // The website reads the number of frozen rows; keep it in step with the switch here.
    if (!sheet.frozen) meta.remove("frozenRows") else meta.put("frozenRows", sheet.frozenRows.coerceAtLeast(1))
    sheet.filter?.let { meta.put("filter", it.toJson()) } ?: meta.remove("filter")
    if (sheet.charts.isNotEmpty() || meta.has("charts")) meta.put("charts", chartsJson(sheet.charts, meta.optJSONArray("charts")))
    // Last, so the filter and charts written above move with their rows and columns too.
    sheet.shifts.forEach { meta.shiftSettings(it) }
    holder.put("sheet", meta.put("v", 1).put("nRows", sheet.rowCount).put("nCols", sheet.columnCount)
        .put("widths", widths).put("fmt", formats).put("frozen", sheet.frozen))
}
