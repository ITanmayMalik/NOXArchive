package com.tldr.workspace.feature.calendar.data

import com.tldr.workspace.feature.projects.data.Project
import com.tldr.workspace.feature.work.data.*
import com.tldr.workspace.data.WorkStatus
import org.junit.Assert.*
import org.junit.Test
import java.time.LocalDate
import java.time.YearMonth

/** Tests date boundaries shared by native and web calendars. */
class ProjectCalendarTest {
    /** Verifies leap-day and Monday-first grid behavior. */
    @Test fun monthGridIncludesLeapDayAndSixWeeks() {
        val days = calendarDays(YearMonth.of(2028, 2))
        assertEquals(42, days.size)
        assertEquals(1, days.first().dayOfWeek.value)
        assertTrue(days.contains(LocalDate.of(2028, 2, 29)))
    }
    /** Verifies that sprint ranges include their last day and undated tasks stay unscheduled. */
    @Test fun agendaIncludesOnlyRealDueDatesAndInclusiveSprints() {
        val day = LocalDate.of(2028, 2, 29)
        val chart = Burndown(day.minusDays(1), day.plusDays(1), null, emptyList(), true)
        val task = WorkItem("task", "Dated", "", WorkType.Task, WorkStatus.NotStarted, null, details = IssueDetails(due = day))
        val project = Project("p", "Project", emptyList(), listOf(task, task.copy(id = "undated", details = IssueDetails())), listOf(Sprint("s", "Sprint", chart, chart)), emptyList(), false)
        assertEquals(listOf("task"), project.calendarAgenda(day).tasks.map { it.id })
        assertEquals(1, project.calendarAgenda(day.plusDays(1)).sprints.size)
        assertTrue(project.calendarAgenda(day.plusDays(2)).sprints.isEmpty())
    }
}
