package com.tldr.workspace.feature.notes.data

import com.tldr.workspace.data.WorkStatus
import java.util.Locale

internal data class CsvTask(val title: String, val status: WorkStatus, val points: Int?, val assignee: String)
internal data class CsvImport(val tasks: List<CsvTask>, val failures: List<String>)

/**
 * Parses bounded quoted CSV, retaining valid records and reporting rejected records individually.
 * @param text Decoded file text.
 * @param source Source file name used in failure descriptions.
 * @return Valid task drafts and actionable record failures.
 */
internal fun parseTaskCsv(text: String, source: String): CsvImport {
    val failures = mutableListOf<String>()
    val rows = csvRows(text.removePrefix("\uFEFF"))
    require(rows.isNotEmpty()) { "CSV contains no header or task records." }
    val headers = rows.first().map { it.lowercase(Locale.ROOT).replace(Regex("[^a-z0-9]"), "") }
    require(headers.filter(String::isNotEmpty).distinct().size == headers.count(String::isNotEmpty)) { "CSV has duplicate column names." }
    /** Resolves a supported header alias. @param names Header aliases. @return Column index or -1. */
    fun column(vararg names: String): Int = names.firstNotNullOfOrNull { name -> headers.indexOf(name).takeIf { it >= 0 } } ?: -1
    val titleIndex = column("summary", "title", "task", "taskname", "name")
    require(titleIndex >= 0) { "CSV requires a Summary or Title column." }
    val statusIndex = column("status", "workflowstatus")
    val pointsIndex = column("storypoints", "storypointestimate", "customfieldstorypoints", "customfieldstorypointestimate", "points", "estimate")
    val assigneeIndex = column("assignee", "assignedto", "assigneename")
    val tasks = rows.drop(1).take(500).mapIndexedNotNull { index, row ->
        try {
            require(row.size <= headers.size) { "Record has more fields than the header." }
            val title = row.getOrNull(titleIndex).orEmpty().trim().replace(Regex("[\r\n]+"), " ")
            require(title.isNotBlank() && title.length <= 180) { "Summary must contain 1–180 characters." }
            val statusText = row.getOrNull(statusIndex).orEmpty().trim().lowercase(Locale.ROOT).filterNot { it.isWhitespace() || it == '_' || it == '-' }
            val status = when (statusText) {
                "", "notstarted", "todo", "open", "backlog", "new" -> WorkStatus.NotStarted
                "inprogress", "doing", "started" -> WorkStatus.InProgress
                "inreview", "review", "reviewing" -> WorkStatus.InReview
                "done", "complete", "completed", "closed", "resolved" -> WorkStatus.Done
                else -> error("Unsupported workflow status.")
            }
            val value = row.getOrNull(pointsIndex).orEmpty().trim()
            require(value.all { it in '0'..'9' }) { "Story points must be a whole number from 0 to 999." }
            val points = value.takeIf(String::isNotEmpty)?.toIntOrNull()
            require(value.isEmpty() || points != null && points in 0..999) { "Story points must be a whole number from 0 to 999." }
            CsvTask(title, status, points, row.getOrNull(assigneeIndex).orEmpty().trim().take(120))
        } catch (error: IllegalArgumentException) { failures.add("$source, row ${index + 2}: ${error.message}"); null }
        catch (error: IllegalStateException) { failures.add("$source, row ${index + 2}: ${error.message}"); null }
    }
    if (rows.size > 501) failures.add("$source: records beyond the 500-task limit were skipped.")
    return CsvImport(tasks, failures)
}

/**
 * Reads CSV records without interpreting formulas or silently truncating malformed input.
 * @param text Complete decoded input.
 * @return Bounded records; additional records are counted with one overflow marker.
 */
private fun csvRows(text: String): List<List<String>> {
    val rows = mutableListOf<List<String>>()
    val row = mutableListOf<String>()
    val field = StringBuilder()
    var quoted = false
    var closed = false
    var index = 0
    /** Finishes the current bounded field. */
    fun fieldDone() { require(row.size < 128) { "CSV has more than 128 columns." }; row.add(field.toString()); field.setLength(0); closed = false }
    /** Finishes a nonempty record while bounding retained input. */
    fun rowDone() { fieldDone(); if (row.any { it.isNotBlank() } && rows.size < 502) rows.add(row.toList()); row.clear() }
    while (index < text.length) {
        val char = text[index]
        if (quoted) {
            if (char == '"' && text.getOrNull(index + 1) == '"') { field.append('"'); index++ }
            else if (char == '"') { quoted = false; closed = true }
            else if (char == '\r') { field.append('\n'); if (text.getOrNull(index + 1) == '\n') index++ }
            else field.append(char)
        } else when (char) {
            ',' -> fieldDone()
            '\r', '\n' -> { rowDone(); if (char == '\r' && text.getOrNull(index + 1) == '\n') index++ }
            '"' -> { require(!closed && field.isBlank()) { "CSV contains an unexpected quote." }; field.setLength(0); quoted = true }
            else -> if (closed) require(char == ' ' || char == '\t') { "CSV contains text after a closing quote." } else field.append(char)
        }
        require(field.length <= 65_536) { "A CSV cell exceeds 65,536 characters." }
        index++
    }
    require(!quoted) { "CSV has an unclosed quoted field." }
    if (field.isNotEmpty() || row.isNotEmpty() || closed) rowDone()
    return rows
}
