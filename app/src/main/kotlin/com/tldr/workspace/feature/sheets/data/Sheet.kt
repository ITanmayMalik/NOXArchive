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
) {
    fun raw(row: Int, column: Int): String = rows.getOrNull(row)?.getOrNull(column).orEmpty()
    fun format(row: Int, column: Int): CellFormat? = formats["$row,$column"]
}

/** @return The sheet in a note's website fields, or null for an ordinary note. Sizes are clamped. */
internal fun readSheet(web: JSONObject?): Sheet? {
    if (web?.optString("kind") != "sheet") return null
    val stored = web.optJSONArray("rows") ?: JSONArray()
    val rows = (0 until minOf(stored.length(), MAX_SHEET_ROWS)).map { r ->
        val row = stored.optJSONArray(r) ?: JSONArray()
        (0 until minOf(row.length(), MAX_SHEET_COLS)).map { c ->
            if (row.isNull(c)) "" else row.optString(c).take(MAX_CELL_TEXT)
        }
    }
    val meta = web.optJSONObject("sheet")
    val styles = meta?.optJSONObject("fmt")
    val formats = styles?.keys()?.asSequence()?.mapNotNull { key ->
        if (!cellKey.matches(key)) return@mapNotNull null
        val style = styles.optJSONObject(key) ?: return@mapNotNull null
        val format = CellFormat(style.optInt("b") == 1, style.optInt("i") == 1,
            style.optString("a").takeIf { it in listOf("l", "c", "r") },
            style.optString("n").takeIf { it in listOf("num", "cur", "pct") })
        if (format.isEmpty) null else key to format
    }?.toMap().orEmpty()
    val stretched = meta?.optJSONObject("widths")
    val widths = stretched?.keys()?.asSequence()?.mapNotNull { key ->
        key.toIntOrNull()?.takeIf { it in 0 until MAX_SHEET_COLS }?.let { it to stretched.optInt(key).coerceIn(40, 600) }
    }?.toMap().orEmpty()
    val rowCount = maxOf(meta?.optInt("nRows") ?: 0, rows.size + 1, DEFAULT_SHEET_ROWS).coerceAtMost(MAX_SHEET_ROWS)
    val columnCount = maxOf(meta?.optInt("nCols") ?: 0, rows.maxOfOrNull { it.size } ?: 0, DEFAULT_SHEET_COLS)
        .coerceAtMost(MAX_SHEET_COLS)
    return Sheet(rows, formats, rowCount, columnCount, widths, meta?.optBoolean("frozen") == true)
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
internal fun Transaction.setCell(projectId: String, noteId: String, row: Int, column: Int, text: String) {
    require(row in 0 until MAX_SHEET_ROWS && column in 0 until MAX_SHEET_COLS)
    val web = project(projectId).items("notes").requireItem(noteId).web()
    require(web.optString("kind") == "sheet")
    val rows = web.optJSONArray("rows") ?: JSONArray().also { web.put("rows", it) }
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
internal fun Transaction.editSheet(projectId: String, noteId: String, change: (Sheet) -> Sheet) {
    val web = project(projectId).items("notes").requireItem(noteId).web()
    val sheet = change(requireNotNull(readSheet(web)))
    var last = sheet.rows.size
    while (last > 0 && sheet.rows[last - 1].all(String::isEmpty)) last--
    web.put("rows", JSONArray(sheet.rows.take(last).map { row -> JSONArray(row.dropLastWhile(String::isEmpty)) }))
    // Charts and the website's other cell styles are kept as stored: only what Android edits is rewritten.
    val meta = web.optJSONObject("sheet") ?: JSONObject()
    val formats = JSONObject()
    meta.optJSONObject("fmt")?.let { stored ->
        stored.keys().forEach { key ->
            val style = JSONObject(stored.optJSONObject(key)?.toString() ?: "{}")
            listOf("b", "i", "a", "n").forEach(style::remove)
            if (style.length() > 0) formats.put(key, style)
        }
    }
    sheet.formats.forEach { (key, format) ->
        val style = formats.optJSONObject(key) ?: JSONObject()
        if (format.bold) style.put("b", 1)
        if (format.italic) style.put("i", 1)
        format.align?.let { style.put("a", it) }
        format.number?.let { style.put("n", it) }
        formats.put(key, style)
    }
    val widths = JSONObject()
    sheet.widths.forEach { (column, width) -> widths.put(column.toString(), width) }
    web.put("sheet", meta.put("v", 1).put("nRows", sheet.rowCount).put("nCols", sheet.columnCount)
        .put("widths", widths).put("fmt", formats).put("frozen", sheet.frozen))
    web.put("updatedAt", System.currentTimeMillis())
}
