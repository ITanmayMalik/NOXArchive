package com.tldr.workspace.feature.calendar.data

import com.tldr.workspace.core.workspace.Transaction
import com.tldr.workspace.core.workspace.toProject
import com.tldr.workspace.feature.work.data.readTasks
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

/** Exercises the portable calendar contract independently of Android UI or live providers. */
class CalendarIcalTest {
    /** Supplies an escaped, timezone-aware, folded event. @param extra Optional properties. @return Valid calendar. */
    private fun calendar(extra: String = ""): String = "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:external\r\nDTSTART;TZID=America/Edmonton:20281209T093000\r\nDTEND;TZID=America/Edmonton:20281209T103000\r\nSUMMARY:Plan\\, to\r\n gether\r\nDESCRIPTION:One\\nTwo\r\n${extra}END:VEVENT\r\nEND:VCALENDAR\r\n"
    /** Preserves civil dates and time-zone properties without UTC day shifts. */
    @Test fun timezoneAndEscapedTextAreRetained() {
        val event = parseCalendar(calendar(), 1_000_000).events.single()
        assertEquals("2028-12-09", event.day.toString()); assertEquals("Plan, together", event.title); assertEquals("One\nTwo", event.description)
        assertTrue(event.start.contains("TZID=America/Edmonton"))
    }
    /** Reports unsupported recurrence and bounds files before parsing. */
    @Test fun recurrenceAndSizeAreExplicit() {
        val result = parseCalendar(calendar("RRULE:FREQ=DAILY\r\n"), 1_000_000)
        assertTrue(result.events.isEmpty()); assertTrue(result.warnings.single().contains("Recurring"))
        assertThrows(IllegalArgumentException::class.java) { parseCalendar(calendar(), 10) }
        assertTrue(parseCalendar(calendar().replace("20281209", "20280230"), 1_000_000).events.isEmpty())
    }
    /** Reimporting does not duplicate tasks or overwrite local edits. */
    @Test fun importsAreIdempotentAndConflictAware() {
        val project = JSONObject("""{"id":"p","name":"NOX","tasks":[],"sprints":[],"notes":[]}""")
        val transaction = Transaction(JSONArray().put(project)); val events = parseCalendar(calendar(), 1_000_000).events
        assertEquals(1, transaction.importCalendar("p", events, "Writer").added)
        assertEquals(1, transaction.importCalendar("p", events, "Writer").unchanged)
        val tasks = project.getJSONArray("tasks"); tasks.getJSONObject(0).put("status", "In review").put("storyPoints", 8)
        assertEquals(1, transaction.importCalendar("p", events.map { it.copy(title = "Updated") }, "Writer").updated)
        assertEquals("In review", tasks.getJSONObject(0).getString("status")); assertEquals(8, tasks.getJSONObject(0).getInt("storyPoints"))
        tasks.getJSONObject(0).put("name", "Local change")
        assertEquals(1, transaction.importCalendar("p", events, "Writer").conflicts)
    }
    /** Emits real CRLF and folded Unicode without injected properties, and skips own exported identities on reimport. */
    @Test fun exportIsSafeAndRoundTrips() {
        val project = JSONObject("""{"id":"p","name":"NOX","tasks":[],"sprints":[],"notes":[]}""")
        val transaction = Transaction(JSONArray().put(project)); transaction.importCalendar("p", parseCalendar(calendar(), 1_000_000).events, "Writer")
        val output = exportCalendar(project.toProject()); assertTrue(output.contains("\r\n")); assertTrue(output.split("\r\n").all { it.toByteArray(Charsets.UTF_8).size <= 75 })
        assertEquals("external", parseCalendar(output, 1_000_000).events.single().uid)
        assertFalse(safeCalendarProperty("DTSTART:20281209\r\nBEGIN:VALARM", "DTSTART"))
        assertEquals(1, project.readTasks().size)
    }
}
