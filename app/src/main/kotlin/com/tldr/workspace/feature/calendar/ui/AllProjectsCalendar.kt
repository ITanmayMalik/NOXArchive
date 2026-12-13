package com.tldr.workspace.feature.calendar.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.tldr.workspace.core.design.EmptyPanel
import com.tldr.workspace.feature.projects.data.Project
import com.tldr.workspace.feature.work.data.WorkItem
import java.time.LocalDate
import java.time.YearMonth
import java.time.format.DateTimeFormatter

private val monthTitle = DateTimeFormatter.ofPattern("MMMM yyyy")
private val dayTitle = DateTimeFormatter.ofPattern("EEEE, d MMMM")

/** A month view of every project's due work. Tap a day to see it, then open an item. */
@Composable
internal fun AllProjectsCalendar(projects: List<Project>, open: (String, String) -> Unit) {
    val today = LocalDate.now()
    var monthText by rememberSaveable { mutableStateOf(YearMonth.from(today).toString()) }
    var day by rememberSaveable { mutableLongStateOf(today.toEpochDay()) }
    val month = YearMonth.parse(monthText)
    val due: Map<LocalDate, List<Pair<Project, WorkItem>>> = remember(projects) {
        projects.flatMap { project -> project.tasks.mapNotNull { task -> task.details.due?.let { it to (project to task) } } }
            .groupBy({ it.first }, { it.second })
    }
    val selected = LocalDate.ofEpochDay(day)
    val first = month.atDay(1)
    val start = first.minusDays((first.dayOfWeek.value - 1).toLong())
    val weeks = (first.dayOfWeek.value - 1 + month.lengthOfMonth() + 6) / 7
    val onSelected = due[selected].orEmpty()
    val show = { next: YearMonth ->
        monthText = next.toString()
        day = next.atDay(1).toEpochDay()
    }

    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                TextButton({ show(month.minusMonths(1)) }) { Text("Previous") }
                Text(month.format(monthTitle), Modifier.weight(1f), style = MaterialTheme.typography.titleMedium,
                    textAlign = androidx.compose.ui.text.style.TextAlign.Center)
                TextButton({ show(month.plusMonths(1)) }) { Text("Next") }
            }
        }
        item {
            Row { listOf("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun").forEach {
                Text(it, Modifier.weight(1f), style = MaterialTheme.typography.labelSmall,
                    textAlign = androidx.compose.ui.text.style.TextAlign.Center)
            } }
        }
        items((0 until weeks).toList()) { week ->
            Row {
                repeat(7) { column ->
                    val date = start.plusDays((week * 7 + column).toLong())
                    val count = due[date].orEmpty().size
                    Surface(
                        modifier = Modifier.weight(1f).heightIn(min = 48.dp).padding(2.dp).clickable {
                            day = date.toEpochDay()
                            monthText = YearMonth.from(date).toString()
                        },
                        shape = MaterialTheme.shapes.small,
                        color = if (date == selected) MaterialTheme.colorScheme.primaryContainer
                            else MaterialTheme.colorScheme.surfaceContainerLow,
                    ) {
                        Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                            Text("${date.dayOfMonth}",
                                color = if (YearMonth.from(date) == month) MaterialTheme.colorScheme.onSurface
                                    else MaterialTheme.colorScheme.outline,
                                fontWeight = if (date == today) FontWeight.Bold else FontWeight.Normal)
                            Text(if (count == 0) " " else "$count due", style = MaterialTheme.typography.labelSmall)
                        }
                    }
                }
            }
        }
        item { Text(selected.format(dayTitle), style = MaterialTheme.typography.titleSmall) }
        if (onSelected.isEmpty()) item { EmptyPanel("Nothing due", "Work with this due date appears here.") }
        items(onSelected, key = { "${it.first.id}:${it.second.id}" }) { (project, task) ->
            Card(onClick = { open(project.id, task.id) }, modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(14.dp)) {
                    Text(task.title, style = MaterialTheme.typography.titleSmall)
                    Text("${project.title} · ${task.status.storedValue}", style = MaterialTheme.typography.bodySmall)
                }
            }
        }
    }
}
