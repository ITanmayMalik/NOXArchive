package com.tldr.workspace.feature.sheets.data

import java.util.Locale

/*
 * The website's row, column, format, sort and delimited-text operations, ported from
 * web/ui/src/pages/sheets so an edit on either app gives the same sheet. Every function is pure.
 */

internal data class CellFormat(
    val bold: Boolean = false, val italic: Boolean = false, val align: String? = null, val number: String? = null,
    /** The website's other settings for the cell (colours, dropdown, comment and so on) as JSON, so they move with it. */
    val extra: String? = null,
) {
    val isEmpty: Boolean get() = !bold && !italic && align == null && number == null && extra == null
}

/** Rows (or columns) inserted (`count` > 0) or removed (`count` < 0) at `at`, for the settings only the website draws. */
internal data class Shift(val rows: Boolean, val at: Int, val count: Int)

// Strings and references into another tab (Name!A1, web only) match without a group, so they are left as they are.
private val refScan = Regex(
    "\"[^\"]*+(?:\"\"[^\"]*+)*+\"|(?:'(?:[^']|'')++'|(?<![A-Za-z0-9_$.])[A-Za-z_][A-Za-z0-9_]*+)!\\$?[A-Za-z]{1,3}\\$?\\d{1,6}(?::\\$?[A-Za-z]{1,3}\\$?\\d{1,6})?|(?<![A-Za-z0-9_$.])(\\$?[A-Za-z]{1,3}\\$?\\d{1,6})(?::(\\$?[A-Za-z]{1,3}\\$?\\d{1,6}))?(?![A-Za-z0-9_(])",
)
private val refParts = Regex("^(\\$?)([A-Za-z]{1,3})(\\$?)(\\d+)$")

private enum class Role { Single, Start, End }

/** Rewrites every cell reference in a formula; [map] returns the new position, or null when the target is gone. */
private fun rewriteRefs(raw: String, map: (Int, Int, Role) -> Pair<Int, Int>?): String {
    if (!isFormula(raw)) return raw
    fun one(text: String, role: Role): String? {
        val match = refParts.matchEntire(text) ?: return null
        val (dollarColumn, letters, dollarRow, digits) = match.destructured
        val row = digits.toInt() - 1
        val column = letters.uppercase(Locale.ROOT).fold(0) { n, ch -> n * 26 + (ch - 'A' + 1) } - 1
        if (row !in 0 until MAX_SHEET_ROWS || column !in 0 until MAX_SHEET_COLS) return null
        val (toRow, toColumn) = map(row, column, role) ?: return null
        if (toRow !in 0 until MAX_SHEET_ROWS || toColumn !in 0 until MAX_SHEET_COLS) return null
        return "$dollarColumn${columnName(toColumn)}$dollarRow${toRow + 1}"
    }
    return refScan.replace(raw) { found ->
        if (found.groups[1] == null) return@replace found.value
        val first = found.groupValues[1]
        val second = found.groupValues[2]
        if (second.isEmpty()) return@replace one(first, Role.Single) ?: "A0"
        val start = one(first, Role.Start)
        val end = one(second, Role.End)
        if (start != null && end != null) "$start:$end" else "A0"
    }
}

private fun Sheet.remapFormats(map: (Int, Int) -> Pair<Int, Int>?): Map<String, CellFormat> = buildMap {
    formats.forEach { (key, format) ->
        val (row, column) = key.split(',').map(String::toInt)
        map(row, column)?.let { put("${it.first},${it.second}", format) }
    }
}

private fun Sheet.remapWidths(map: (Int) -> Int?): Map<Int, Int> =
    widths.entries.mapNotNull { (column, width) -> map(column)?.let { it to width } }.toMap()

private fun List<List<String>>.rewriteAll(map: (Int, Int, Role) -> Pair<Int, Int>?): List<List<String>> =
    map { row -> if (row.any(::isFormula)) row.map { rewriteRefs(it, map) } else row }

internal fun Sheet.insertRow(at: Int): Sheet {
    if (rowCount >= MAX_SHEET_ROWS || at < 0) return this
    val grown = rows.toMutableList().also { if (at < it.size) it.add(at, emptyList()) }
    val move = { r: Int, c: Int -> (if (r >= at) r + 1 else r) to c }
    return copy(rows = grown.rewriteAll { r, c, _ -> move(r, c) }, rowCount = rowCount + 1, formats = remapFormats(move),
        shifts = shifts + Shift(true, at, 1), frozenRows = if (at < frozenRows) frozenRows + 1 else frozenRows)
}

internal fun Sheet.deleteRow(at: Int): Sheet {
    if (rowCount <= 1 || at < 0) return this
    val shrunk = rows.filterIndexed { index, _ -> index != at }
    return copy(
        rows = shrunk.rewriteAll { r, c, role ->
            when {
                r > at -> r - 1 to c
                r < at -> r to c
                role == Role.Single -> null
                role == Role.Start -> at to c
                at > 0 -> at - 1 to c
                else -> null
            }
        },
        rowCount = rowCount - 1,
        shifts = shifts + Shift(true, at, -1),
        frozenRows = if (at < frozenRows) frozenRows - 1 else frozenRows,
        frozen = if (at < frozenRows) frozenRows > 1 else frozen,
        formats = remapFormats { r, c -> if (r == at) null else (if (r > at) r - 1 else r) to c },
    )
}

internal fun Sheet.insertColumn(at: Int): Sheet {
    if (columnCount >= MAX_SHEET_COLS || at < 0) return this
    val grown = rows.map { row -> if (at < row.size) row.toMutableList().also { it.add(at, "") } else row }
    val move = { r: Int, c: Int -> r to if (c >= at) c + 1 else c }
    return copy(rows = grown.rewriteAll { r, c, _ -> move(r, c) }, columnCount = columnCount + 1,
        formats = remapFormats(move), widths = remapWidths { if (it >= at) it + 1 else it }, shifts = shifts + Shift(false, at, 1))
}

internal fun Sheet.deleteColumn(at: Int): Sheet {
    if (columnCount <= 1 || at < 0) return this
    val shrunk = rows.map { row -> row.filterIndexed { index, _ -> index != at } }
    return copy(
        rows = shrunk.rewriteAll { r, c, role ->
            when {
                c > at -> r to c - 1
                c < at -> r to c
                role == Role.Single -> null
                role == Role.Start -> r to at
                at > 0 -> r to at - 1
                else -> null
            }
        },
        columnCount = columnCount - 1,
        shifts = shifts + Shift(false, at, -1),
        formats = remapFormats { r, c -> if (c == at) null else r to if (c > at) c - 1 else c },
        widths = remapWidths { if (it == at) null else if (it > at) it - 1 else it },
    )
}

/** Applies one format change to a cell. */
internal fun Sheet.restyle(row: Int, column: Int, change: (CellFormat) -> CellFormat): Sheet {
    val key = "$row,$column"
    val next = change(formats[key] ?: CellFormat())
    return copy(formats = if (next.isEmpty) formats - key else formats + (key to next))
}

private fun Sheet.lastUsedRow(): Int = rows.indexOfLast { row -> row.any(String::isNotEmpty) }

/**
 * Sorts the rows below a frozen header (or all rows) by a column's computed value. Blanks sort last.
 * A moved formula keeps pointing at cells in its own row.
 */
internal fun Sheet.sortByColumn(column: Int, descending: Boolean): Sheet {
    val start = if (frozen) frozenRows.coerceAtLeast(1) else 0
    if (mergedRows.any { it >= start }) return this
    val last = lastUsedRow()
    if (last < start + 1) return this
    val evaluator = Evaluator(rows)
    fun kind(value: Any?) = when {
        value == null || value == "" -> 3
        value is SheetError -> 2
        value is Double -> 0
        else -> 1
    }
    val sign = if (descending) -1 else 1
    val order = (start..last).map { it to evaluator.value(it, column) }.sortedWith { (rowA, a), (rowB, b) ->
        val kindA = kind(a)
        val kindB = kind(b)
        when {
            kindA == 3 || kindB == 3 -> if (kindA == kindB) rowA - rowB else if (kindA == 3) 1 else -1
            kindA != kindB -> (kindA - kindB) * sign
            else -> {
                val difference = when (kindA) {
                    0 -> (a as Double).compareTo(b as Double)
                    1 -> a.toString().compareTo(b.toString(), ignoreCase = true)
                    else -> 0
                }
                if (difference != 0) difference * sign else rowA - rowB
            }
        }
    }.map { it.first }
    val sorted = rows.toMutableList()
    val moved = HashMap<Int, Int>()
    order.forEachIndexed { index, from ->
        val to = start + index
        moved[from] = to
        val row = rows.getOrNull(from).orEmpty()
        sorted[to] = if (from == to) row else row.map { cell -> rewriteRefs(cell) { r, c, _ -> (if (r == from) to else r) to c } }
    }
    return copy(rows = sorted, formats = remapFormats { r, c -> (moved[r] ?: r) to c })
}

/** Writes a block of values with its top-left corner at the given cell; anything past the limits is dropped. */
internal fun Sheet.paste(row: Int, column: Int, block: List<List<String>>): Sheet {
    if (block.isEmpty()) return this
    val next = rows.map { it.toMutableList() }.toMutableList()
    var height = rowCount
    var width = columnCount
    block.forEachIndexed { i, values ->
        val r = row + i
        if (r >= MAX_SHEET_ROWS) return@forEachIndexed
        values.forEachIndexed inner@{ j, value ->
            val c = column + j
            if (c >= MAX_SHEET_COLS) return@inner
            while (next.size <= r) next.add(mutableListOf())
            while (next[r].size <= c) next[r].add("")
            next[r][c] = value.take(MAX_CELL_TEXT)
            height = maxOf(height, r + 1)
            width = maxOf(width, c + 1)
        }
    }
    return copy(rows = next, rowCount = height, columnCount = width)
}

/** Reads CSV or clipboard TSV leniently: quoted fields, any line ending, bounded by the sheet limits. */
internal fun parseDelimited(text: String, delimiter: Char): List<List<String>> {
    val rows = mutableListOf<List<String>>()
    var row = mutableListOf<String>()
    val field = StringBuilder()
    var quoted = false
    var started = false
    fun pushField() {
        if (row.size < MAX_SHEET_COLS) row.add(field.toString().take(MAX_CELL_TEXT))
        field.clear()
        started = false
    }
    fun pushRow() {
        pushField()
        if (rows.size < MAX_SHEET_ROWS) rows.add(row)
        row = mutableListOf()
    }
    var i = 0
    while (i < text.length && rows.size < MAX_SHEET_ROWS) {
        val ch = text[i]
        if (quoted) {
            if (ch != '"') field.append(ch)
            else if (text.getOrNull(i + 1) == '"') { field.append('"'); i++ }
            else quoted = false
        } else if (ch == '"' && !started) { quoted = true; started = true }
        else if (ch == delimiter) pushField()
        else if (ch == '\n' || ch == '\r') { pushRow(); if (ch == '\r' && text.getOrNull(i + 1) == '\n') i++ }
        else { started = true; field.append(ch) }
        i++
    }
    if (field.isNotEmpty() || row.isNotEmpty() || started) pushRow()
    while (rows.isNotEmpty() && rows.last().all(String::isEmpty)) rows.removeAt(rows.lastIndex)
    return rows
}

private val dangerous = Regex("^[=+\\-@\\t\\r]")

/** Computed values as CSV. Text that another spreadsheet would run as a formula is escaped. */
internal fun Sheet.toCsv(): String {
    val last = lastUsedRow()
    if (last < 0) return ""
    val widest = rows.take(last + 1).maxOf { row -> row.indexOfLast(String::isNotEmpty) + 1 }
    val evaluator = Evaluator(rows)
    return (0..last).joinToString("\r\n") { r ->
        (0 until widest).joinToString(",") { c ->
            val value = evaluator.value(r, c)
            var text = displayValue(value)
            if (value !is Double && dangerous.containsMatchIn(text)) text = "'$text"
            if (text.any { it == '"' || it == ',' || it == '\n' || it == '\r' }) "\"${text.replace("\"", "\"\"")}\"" else text
        }
    }
}
