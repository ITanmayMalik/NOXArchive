package com.tldr.workspace.feature.calendar.data

import com.tldr.workspace.core.workspace.*
import com.tldr.workspace.feature.projects.data.Project
import com.tldr.workspace.feature.work.data.*
import java.time.LocalDate
import java.time.Instant
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import org.json.JSONObject

internal data class CalendarItem(val uid: String, val title: String, val description: String, val day: LocalDate, val start: String, val end: String, val kind: String)
internal data class CalendarFile(val events: List<CalendarItem>, val warnings: List<String>)
internal data class CalendarImportResult(val added: Int, val updated: Int, val unchanged: Int, val conflicts: Int)

/** Decodes supported RFC text escapes. @param value Encoded value. @return Plain text. */
private fun decode(value: String): String = Regex("\\\\([nN,;\\\\])").replace(value) { if (it.groupValues[1].equals("n", true)) "\n" else it.groupValues[1] }

/** Parses bounded standalone events and dated to-dos without silently flattening recurrence. @param source ICS file text. @param limit Account import bytes. @return Supported records and explicit skipped-item warnings. */
internal fun parseCalendar(source: String, limit: Int): CalendarFile {
    require(source.toByteArray(Charsets.UTF_8).size <= limit) { "Calendar exceeds your per-file import limit." }
    val lines = source.removePrefix("\uFEFF").replace(Regex("\r?\n[ \t]"), "").split(Regex("\r?\n"))
    require("BEGIN:VCALENDAR" in lines && "END:VCALENDAR" in lines) { "Choose a valid .ics calendar file." }
    val events = mutableListOf<CalendarItem>(); val warnings = mutableListOf<String>(); val seen = mutableSetOf<String>()
    var props: MutableMap<String, String>? = null; var kind = ""; var depth = 0; var count = 0
    for (line in lines) {
        require(line.length <= 65_536) { "Calendar contains an oversized property." }
        if (line in listOf("BEGIN:VEVENT", "BEGIN:VTODO")) {
            require(props == null) { "Calendar contains nested events." }; props = mutableMapOf(); kind = line.substringAfter(':'); depth = 0; continue
        }
        val current = props ?: continue
        if (line.startsWith("BEGIN:")) { depth++; continue }
        if (line in listOf("END:VEVENT", "END:VTODO") && depth == 0) {
            count++; require(count <= 500) { "Import up to 500 calendar items at a time." }
            try {
                require(listOf("RRULE", "RDATE", "EXDATE", "RECURRENCE-ID").none(current::containsKey)) { "Recurring items skipped. Export individual occurrences first." }
                require(current["STATUS"]?.substringAfter(':') != "CANCELLED") { "Cancelled item skipped." }
                val start = current["DTSTART"] ?: current["DUE"] ?: error("A start or due date is required.")
                val raw = start.substringAfter(':'); require(Regex("\\d{8}(T\\d{6}Z?)?").matches(raw)) { "Invalid calendar date." }
                val day = LocalDate.parse(raw.take(8), DateTimeFormatter.BASIC_ISO_DATE)
                val uid = decode(current["UID"]?.substringAfter(':').orEmpty()).trim()
                require(uid.isNotBlank() && uid.length <= 500) { "A valid unique calendar UID is required." }
                require(seen.add(uid)) { "Duplicate UID skipped." }
                val title = decode(current["SUMMARY"]?.substringAfter(':') ?: "Untitled calendar item").trim().take(180)
                val description = decode(current["DESCRIPTION"]?.substringAfter(':').orEmpty()).take(16_000)
                events.add(CalendarItem(uid, title, description, day, start, current["DTEND"].orEmpty(), kind))
            } catch (error: Exception) { warnings.add("Item $count: ${error.message}") }
            props = null; continue
        }
        if (line.startsWith("END:")) { depth--; continue }; if (depth != 0) continue
        val index = line.indexOf(':'); if (index < 1) continue
        current.putIfAbsent(line.take(index).substringBefore(';').uppercase(java.util.Locale.ROOT), line)
    }
    require(props == null) { "Calendar contains an unfinished event." }
    return CalendarFile(events, warnings)
}

/** Captures interoperable external-event attribution. @return Portable metadata shared with web. */
internal fun CalendarItem.metadata(): JSONObject = JSONObject().put("uid", uid).put("title", title).put("description", description).put("day", day.toString()).put("start", start).put("end", end).put("kind", kind)

/** Applies reviewed external dates while retaining workflow and refusing local content conflicts. @param projectId Destination. @param events Reviewed calendar items. @param actor Attribution. @return Outcome counts. */
internal fun Transaction.importCalendar(projectId: String, events: List<CalendarItem>, actor: String): CalendarImportResult {
    val project = project(projectId); var added = 0; var updated = 0; var unchanged = 0; var conflicts = 0
    for (event in events) {
        if (project.items("sprints").objects().any { "sprint-$projectId-${it.value("id")}@noxarchive" == event.uid }) { unchanged++; continue }
        val prior = project.items("tasks").objects().firstOrNull { (it.optJSONObject("calendar").value("uid") == event.uid || "task-$projectId-${it.value("id")}@noxarchive" == event.uid) }
        if (prior != null) {
            val old = prior.optJSONObject("calendar")
            if (old == null) { unchanged++; continue }
            val closed = project.items("sprints").objects().any { it.value("id") == prior.value("sprint") && (it.value("status") == "completed" || it.optJSONObject("web").value("status") == "completed") }
            if (closed || prior.value("name") != old.value("title") || prior.value("description") != old.value("description") || prior.value("due") != old.value("day")) { conflicts++; continue }
            if (prior.value("name") == event.title && prior.value("description") == event.description && prior.value("due") == event.day.toString() && old.value("start") == event.start && old.value("end") == event.end) { unchanged++; continue }
            prior.put("name", event.title).put("description", event.description).put("due", event.day.toString()).put("calendar", event.metadata()); updated++
        } else {
            val id = saveTask(projectId, null, null, WorkType.Task, event.title, event.description, actor, null)
            project.items("tasks").requireItem(id).put("due", event.day.toString()).put("calendar", event.metadata()); added++
        }
    }
    return CalendarImportResult(added, updated, unchanged, conflicts)
}

/** Escapes property text against line injection. @param value Plain text. @return RFC text. */
private fun encode(value: String): String = value.replace("\\", "\\\\").replace("\r", "").replace("\u0000", "").replace("\n", "\\n").replace(";", "\\;").replace(",", "\\,")

/** Folds UTF-8 properties to RFC octet limits without splitting a code point. @param value One property. @return Folded property. */
private fun fold(value: String): String = buildString {
    var bytes = 0
    value.codePoints().forEach { point ->
        val char = String(Character.toChars(point)); val size = char.toByteArray(Charsets.UTF_8).size
        if (bytes + size > 75) { append("\r\n "); bytes = 1 }; append(char); bytes += size
    }
}

/** Exports dated tasks and inclusive sprint schedules as stable calendar events. @param project Snapshot. @return RFC 5545 file, excluding notes and secrets. */
internal fun exportCalendar(project: Project): String {
    val stamp = DateTimeFormatter.ofPattern("yyyyMMdd'T'HHmmss'Z'").withZone(ZoneOffset.UTC).format(Instant.now())
    val lines = mutableListOf("BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//The NOX Projects//NOX Archive//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "X-WR-CALNAME:${encode(project.title)}")
    project.tasks.filter { it.details.due != null }.forEach { task ->
        val day = requireNotNull(task.details.due); val original = task.calendar.takeIf(String::isNotEmpty)?.let(::JSONObject)
        val keep = original?.value("day") == day.toString() && safeCalendarProperty(original.value("start"), "DTSTART")
        lines.addAll(listOf("BEGIN:VEVENT", "UID:${encode(original?.value("uid")?.takeIf(String::isNotEmpty) ?: "task-${project.id}-${task.id}@noxarchive")}", "DTSTAMP:$stamp", if (keep) original.value("start") else "DTSTART;VALUE=DATE:${day.format(DateTimeFormatter.BASIC_ISO_DATE)}", "SUMMARY:${encode(task.title)}", "DESCRIPTION:${encode(task.description)}"))
        if (keep && safeCalendarProperty(original.value("end"), "DTEND")) lines.add(original.value("end"))
        lines.add("END:VEVENT")
    }
    project.sprints.forEach { sprint -> lines.addAll(listOf("BEGIN:VEVENT", "UID:sprint-${encode(project.id)}-${encode(sprint.id)}@noxarchive", "DTSTAMP:$stamp", "DTSTART;VALUE=DATE:${sprint.chart.start.format(DateTimeFormatter.BASIC_ISO_DATE)}", "DTEND;VALUE=DATE:${sprint.chart.end.plusDays(1).format(DateTimeFormatter.BASIC_ISO_DATE)}", "SUMMARY:${encode(sprint.title)}", "DESCRIPTION:NOX Archive sprint", "END:VEVENT")) }
    return (lines + "END:VCALENDAR" + "").joinToString("\r\n", transform = ::fold)
}

/** Rejects injected or unsupported date properties before emitting synced metadata. @param line Stored property. @param name Expected property. @return Whether the complete property is safe. */
internal fun safeCalendarProperty(line: String, name: String): Boolean = Regex("^$name(;VALUE=DATE|;TZID=[A-Za-z0-9_+./ -]{1,100})?:[0-9]{8}(T[0-9]{6}Z?)?$").matches(line)
