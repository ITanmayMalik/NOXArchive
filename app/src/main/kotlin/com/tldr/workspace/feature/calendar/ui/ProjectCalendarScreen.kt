package com.tldr.workspace.feature.calendar.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.tldr.workspace.app.WorkspaceModel
import com.tldr.workspace.feature.calendar.data.calendarAgenda
import com.tldr.workspace.feature.calendar.data.calendarDays
import com.tldr.workspace.feature.projects.data.Project
import com.tldr.workspace.feature.work.data.WorkType
import com.tldr.workspace.feature.work.data.IssueDetails
import com.tldr.workspace.feature.work.data.saveTask
import com.tldr.workspace.feature.work.data.saveIssueDetails
import com.tldr.workspace.feature.work.ui.TaskDialog
import java.time.LocalDate
import java.time.YearMonth
import java.time.format.DateTimeFormatter

/**
 * Shows project due dates and sprint schedules with a day agenda and dated task creation.
 * @param project Current project snapshot.
 * @param model Atomic workspace writes.
 * @param actor Attribution name.
 * @param saving Whether editing is blocked.
 * @param openIssue Opens the task's native detail screen.
 * @param openSprint Opens the project sprint board.
 */
@Composable
internal fun ProjectCalendarPage(project: Project, model: WorkspaceModel, actor: String, saving: Boolean,
    openIssue: (String) -> Unit, openSprint: () -> Unit) {
    var monthValue by rememberSaveable(project.id) { mutableStateOf(YearMonth.now().toString()) }
    var selectedValue by rememberSaveable(project.id) { mutableStateOf(LocalDate.now().toString()) }
    var creating by rememberSaveable(project.id) { mutableStateOf(false) }
    val month = YearMonth.parse(monthValue)
    val date = LocalDate.parse(selectedValue)
    val agenda = project.calendarAgenda(date)
    val days = remember(month) { calendarDays(month) }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        item {
            Surface(shape = MaterialTheme.shapes.extraLarge, tonalElevation = 2.dp, shadowElevation = 2.dp) {
                Column(Modifier.fillMaxWidth().background(Brush.linearGradient(listOf(MaterialTheme.colorScheme.primaryContainer, MaterialTheme.colorScheme.surfaceContainerLow))).padding(20.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("NOX ARCHIVE · PROJECT RHYTHM", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
                    Text(month.format(DateTimeFormatter.ofPattern("MMMM yyyy")), style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.SemiBold)
                    Text("Your work, with a little room to plan.", style = MaterialTheme.typography.bodySmall)
                    Text("${project.tasks.count { it.details.due?.let { due -> YearMonth.from(due) == month } == true }} dated work items this month · ${agenda.tasks.size} on your selected day", style = MaterialTheme.typography.labelMedium)
                }
            }
        }
        item { CalendarTransferControls(project, model, actor, saving) }
        item {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                TextButton(onClick = { val next = month.minusMonths(1); monthValue = next.toString(); selectedValue = next.atDay(1).toString() }, enabled = month.year > 1900) { Text("Previous") }
                Text("Choose your day", style = MaterialTheme.typography.labelMedium)
                TextButton(onClick = { val next = month.plusMonths(1); monthValue = next.toString(); selectedValue = next.atDay(1).toString() }, enabled = month.year < 9999) { Text("Next") }
            }
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                TextButton(onClick = { monthValue = YearMonth.now().toString(); selectedValue = LocalDate.now().toString() }) { Text("Today") }
                Box(Modifier.weight(1f)) { com.tldr.workspace.feature.work.ui.NativeDateButton("Jump to date", date, true) { selectedValue = it.toString(); monthValue = YearMonth.from(it).toString() } }
            }
        }
        item {
            Surface(shape = MaterialTheme.shapes.extraLarge, shadowElevation = 2.dp, border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)) {
                Column(Modifier.padding(4.dp)) {
                    Row { listOf("M", "T", "W", "T", "F", "S", "S").forEach { Text(it, Modifier.weight(1f).padding(vertical = 8.dp), textAlign = androidx.compose.ui.text.style.TextAlign.Center, style = MaterialTheme.typography.labelSmall) } }
                    days.chunked(7).forEach { week ->
                        Row(Modifier.fillMaxWidth()) {
                            week.forEach { day ->
                                val entries = project.calendarAgenda(day)
                                val chosen = day == date
                                Surface(onClick = { selectedValue = day.toString(); monthValue = YearMonth.from(day).toString() },
                                    modifier = Modifier.weight(1f).heightIn(min = 56.dp).semantics {
                                        selected = chosen
                                        contentDescription = "${day.format(DateTimeFormatter.ofPattern("EEEE, MMMM d, yyyy"))}, ${entries.tasks.size} tasks due, ${entries.sprints.size} sprints"
                                    }, shape = MaterialTheme.shapes.small,
                                    color = if (chosen) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceContainerLow,
                                    border = if (day == LocalDate.now()) BorderStroke(1.dp, MaterialTheme.colorScheme.primary) else null) {
                                    Column(Modifier.padding(vertical = 5.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                                        Text(day.dayOfMonth.toString(), color = if (YearMonth.from(day) == month) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant)
                                        Text(buildString { if (entries.tasks.isNotEmpty()) append(entries.tasks.size); if (entries.sprints.isNotEmpty()) append(" •") }, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
                                    }
                                }
                            }
                        }
                    }
                }
            }
            Text("Number: work items due · Dot: scheduled sprint", Modifier.padding(top = 8.dp), style = MaterialTheme.typography.bodySmall)
        }
        item {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text(date.format(DateTimeFormatter.ofPattern("EEE, MMM d")), style = MaterialTheme.typography.titleMedium)
                FilledTonalButton(onClick = { creating = true }, enabled = !saving) { Text("Add work item") }
            }
        }
        items(agenda.tasks, key = { "task:${it.id}" }) { task ->
            Card(onClick = { openIssue(task.id) }, Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(task.title, style = MaterialTheme.typography.titleSmall)
                    Text("${task.status.storedValue} · ${task.details.assignee.ifBlank { "Unassigned" }}", style = MaterialTheme.typography.bodySmall)
                }
            }
        }
        items(agenda.sprints, key = { "sprint:${it.id}" }) { sprint ->
            Card(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(sprint.title, style = MaterialTheme.typography.titleSmall)
                    Text("${sprint.chart.start} – ${sprint.chart.end}", style = MaterialTheme.typography.bodySmall)
                    TextButton(onClick = openSprint) { Text("Open work board") }
                }
            }
        }
        if (agenda.tasks.isEmpty() && agenda.sprints.isEmpty()) item { Text("Nothing scheduled for this day.", color = MaterialTheme.colorScheme.onSurfaceVariant) }
        item { Text("${project.tasks.count { it.details.due == null }} work items have no due date. Open a work item to schedule it.", style = MaterialTheme.typography.bodySmall) }
    }
    if (creating) TaskDialog(null, saving, { creating = false }) { title, details, points, _ ->
        model.saveRecord({
            val id = saveTask(project.id, null, null, WorkType.Task, title, details, actor, points)
            saveIssueDetails(project.id, id, IssueDetails(due = date), actor)
            id
        }) { creating = false }
    }
}
