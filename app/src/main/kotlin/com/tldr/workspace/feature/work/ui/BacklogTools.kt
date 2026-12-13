package com.tldr.workspace.feature.work.ui

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.tldr.workspace.core.workspace.Transaction
import com.tldr.workspace.data.WorkStatus
import com.tldr.workspace.feature.projects.data.Project
import com.tldr.workspace.feature.work.data.WorkItem
import com.tldr.workspace.feature.work.data.move
import com.tldr.workspace.feature.work.data.saveIssueDetails
import com.tldr.workspace.feature.work.data.setStatus

/** The website's sortable backlog columns. */
internal enum class WorkSort(val label: String) {
    Manual("Grouped by status"), Key("Key"), Summary("Summary"), Status("Status"), Assignee("Assignee"), Points("Points"), Type("Type")
}

/** @return A sorted copy; stored order is never changed. */
internal fun List<WorkItem>.sortedForBacklog(sort: WorkSort, descending: Boolean): List<WorkItem> {
    val order: Comparator<WorkItem> = when (sort) {
        WorkSort.Manual -> return this
        WorkSort.Key -> compareBy { it.issueNumber }
        WorkSort.Summary -> compareBy(String.CASE_INSENSITIVE_ORDER) { it.title }
        WorkSort.Status -> compareBy { it.status.ordinal }
        WorkSort.Assignee -> compareBy(String.CASE_INSENSITIVE_ORDER) { it.details.assignee.ifBlank { "Unassigned" } }
        WorkSort.Points -> compareBy { it.storyPoints ?: 0 }
        WorkSort.Type -> compareBy(String.CASE_INSENSITIVE_ORDER) { it.kind }
    }
    return sortedWith(if (descending) order.reversed() else order)
}

/** @return People work in this project can be assigned to. */
internal fun Project.assignees(): List<String> =
    (profile.members + tasks.map { it.details.assignee }).filter(String::isNotBlank).distinct()

internal sealed interface BulkChange {
    data class Status(val value: WorkStatus) : BulkChange
    data class Assign(val name: String) : BulkChange
    data class Sprint(val id: String?) : BulkChange
}

/** Applies one change to every selected item in a single save. */
internal fun Transaction.applyBulk(project: Project, ids: Set<String>, change: BulkChange, actor: String) {
    project.tasks.filter { it.id in ids }.forEach { item ->
        when (change) {
            is BulkChange.Status -> setStatus(project.id, item.id, change.value, actor)
            is BulkChange.Sprint -> move(project.id, item.id, change.id, actor)
            is BulkChange.Assign -> if (change.name != item.details.assignee) {
                saveIssueDetails(project.id, item.id, item.details.copy(assignee = change.name, assigneeUid = ""), actor)
            }
        }
    }
}

/** Sorting and selection controls above the backlog, with the bulk actions once items are selected. */
@Composable
internal fun BacklogControls(
    project: Project, sort: WorkSort, descending: Boolean, selecting: Boolean, selected: Int, saving: Boolean,
    pickSort: (WorkSort) -> Unit, flip: () -> Unit, toggleSelecting: () -> Unit, apply: (BulkChange) -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.Center) {
            BoardMenu("Sort: ${sort.label}", WorkSort.entries.map { it.label }, !saving) { pickSort(WorkSort.entries[it]) }
            if (sort != WorkSort.Manual) TextButton(flip) { Text(if (descending) "Descending" else "Ascending") }
            TextButton(toggleSelecting) { Text(if (selecting) "Done selecting" else "Select") }
        }
        if (selecting) FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.Center) {
            Text("$selected selected", Modifier.align(Alignment.CenterVertically))
            val enabled = !saving && selected > 0
            BoardMenu("Status", WorkStatus.entries.map { it.storedValue }, enabled) { apply(BulkChange.Status(WorkStatus.entries[it])) }
            val people = project.assignees()
            BoardMenu("Assign", listOf("Unassigned") + people, enabled) { apply(BulkChange.Assign(people.getOrNull(it - 1).orEmpty())) }
            BoardMenu("Sprint", listOf("Backlog") + project.sprints.map { it.title }, enabled) {
                apply(BulkChange.Sprint(project.sprints.getOrNull(it - 1)?.id))
            }
        }
    }
}
