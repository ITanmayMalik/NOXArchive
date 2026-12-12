package com.tldr.workspace.feature.calendar.data

import com.tldr.workspace.feature.projects.data.Project
import com.tldr.workspace.feature.work.data.WorkItem
import com.tldr.workspace.feature.work.data.Sprint
import java.time.LocalDate
import java.time.YearMonth

internal data class CalendarAgenda(val tasks: List<WorkItem>, val sprints: List<Sprint>)

/**
 * Builds the same Monday-first six-week grid as the web calendar.
 * @param month Visible calendar month.
 * @return Forty-two consecutive local dates.
 */
internal fun calendarDays(month: YearMonth): List<LocalDate> {
    val first = month.atDay(1)
    val start = first.minusDays((first.dayOfWeek.value - 1).toLong())
    return List(42) { start.plusDays(it.toLong()) }
}

/**
 * Resolves real due dates and inclusive sprint ranges from one project.
 * @param date Selected date.
 * @return Dated tasks and scheduled sprints.
 */
internal fun Project.calendarAgenda(date: LocalDate): CalendarAgenda = CalendarAgenda(
    tasks.filter { it.details.due == date }, sprints.filter { date in it.chart.start..it.chart.end },
)
