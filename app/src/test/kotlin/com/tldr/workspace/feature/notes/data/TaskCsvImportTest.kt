package com.tldr.workspace.feature.notes.data

import org.junit.Assert.*
import org.junit.Test
import com.tldr.workspace.data.WorkStatus

/** Verifies portable CSV semantics and non-destructive partial failures. */
class TaskCsvImportTest {
    /** Keeps quoted commas and maps the same Jira aliases as web imports. */
    @Test fun quotedCsvAndWorkflowAliases() {
        val result = parseTaskCsv("Summary,Status,Story Points,Assignee\n\"Design, review\",In Review,5,alex", "tasks.csv")
        assertEquals(1, result.tasks.size)
        assertEquals("Design, review", result.tasks.single().title)
        assertEquals(WorkStatus.InReview, result.tasks.single().status)
        assertEquals(5, result.tasks.single().points)
        assertTrue(result.failures.isEmpty())
    }
    /** Rejects invalid records while retaining valid records. */
    @Test fun recordFailuresRemainVisible() {
        val result = parseTaskCsv("Title,Points\nGood,3\nBad,-1\nAlso good,2", "tasks.csv")
        assertEquals(listOf("Good", "Also good"), result.tasks.map { it.title })
        assertEquals(1, result.failures.size)
    }
    /** Bounds imports and reports extra rows explicitly. */
    @Test fun taskLimitIsFiveHundred() {
        val result = parseTaskCsv("Title\n" + (1..501).joinToString("\n") { "Task $it" }, "tasks.csv")
        assertEquals(500, result.tasks.size)
        assertTrue(result.failures.any { it.contains("500-task") })
    }
    /** Rejects malformed quoted input before any record is committed. */
    @Test(expected = IllegalArgumentException::class) fun rejectsUnclosedQuotes() { parseTaskCsv("Title\n\"Bad", "tasks.csv") }
}
