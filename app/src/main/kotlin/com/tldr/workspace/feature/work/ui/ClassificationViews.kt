package com.tldr.workspace.feature.work.ui

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.input.clearText
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.tldr.workspace.app.WorkspaceModel
import com.tldr.workspace.feature.projects.data.Project
import com.tldr.workspace.feature.work.data.*

/** @return "Story · Checkout" style line naming an item's type and epic. */
internal fun Project.classificationLabel(item: WorkItem): String =
    listOfNotNull(item.kind, epics.firstOrNull { it.id == item.epic }?.name).joinToString(" · ")

/** Type, story and epic pickers shared by the create and edit dialogs. */
@Composable
internal fun ClassificationFields(
    project: Project, value: Classification, enabled: Boolean, itemId: String = "", change: (Classification) -> Unit,
) {
    val hasChildren = itemId.isNotEmpty() && project.tasks.any { it.parent == itemId }
    val stories = project.tasks.filter { it.parent.isEmpty() && it.id != itemId }
    val story = stories.firstOrNull { it.id == value.parent }
    if (!hasChildren && stories.isNotEmpty()) {
        BoardMenu("Under: ${story?.title ?: "Nothing"}", listOf("Nothing") + stories.map { it.title }, enabled) { index ->
            change(value.copy(parent = stories.getOrNull(index - 1)?.id.orEmpty()))
        }
    }
    if (story == null) {
        val types = workTypes(project.workTypes, value.kind.takeUnless { it == SUBTASK_TYPE }.orEmpty())
        BoardMenu("Type: ${value.kind}", types, enabled) { change(value.copy(kind = types[it])) }
        if (project.epics.isNotEmpty()) {
            val epic = project.epics.firstOrNull { it.id == value.epic }
            BoardMenu("Epic: ${epic?.name ?: "None"}", listOf("None") + project.epics.map { it.name }, enabled) { index ->
                change(value.copy(epic = project.epics.getOrNull(index - 1)?.id.orEmpty()))
            }
        }
    }
}

@Composable
internal fun ClassificationDialog(
    project: Project, item: WorkItem, saving: Boolean, close: () -> Unit, save: (Classification) -> Unit,
) {
    var value by remember(item.id) { mutableStateOf(Classification(item.kind, item.epic, item.parent)) }
    AlertDialog(
        onDismissRequest = { if (!saving) close() },
        title = { Text("Type and epic") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                ClassificationFields(project, value, !saving, item.id) { value = it }
            }
        },
        confirmButton = { TextButton({ save(value) }, enabled = !saving) { Text("Save") } },
        dismissButton = { TextButton(close, enabled = !saving) { Text("Cancel") } },
    )
}

/** Manages a project's epics and custom work types, with progress for each epic. */
@Composable
internal fun EpicsDialog(project: Project, model: WorkspaceModel, saving: Boolean, close: () -> Unit) {
    val epicName = rememberTextFieldState()
    val typeName = rememberTextFieldState()
    AlertDialog(
        onDismissRequest = close,
        title = { Text("Epics and types") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Epics", style = MaterialTheme.typography.titleSmall)
                if (project.epics.isEmpty()) Text("No epics yet.", style = MaterialTheme.typography.bodySmall)
                project.epics.forEach { epic ->
                    val work = project.tasks.filter { it.epic == epic.id }
                    val done = work.count { it.status == com.tldr.workspace.data.WorkStatus.Done }
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(epic.name)
                            Text("$done of ${work.size} done", style = MaterialTheme.typography.labelMedium)
                        }
                        TextButton({ model.save({ deleteEpic(project.id, epic.id) }) }, enabled = !saving) { Text("Delete") }
                    }
                }
                BoardField("New epic", epicName, saving, singleLine = true)
                TextButton(enabled = !saving && epicName.text.isNotBlank(), onClick = {
                    val name = epicName.text.toString()
                    model.save({ createEpic(project.id, name) }) { epicName.clearText() }
                }) { Text("Add epic") }
                HorizontalDivider()
                Text("Types", style = MaterialTheme.typography.titleSmall)
                Text("Story and Bug are built in.", style = MaterialTheme.typography.bodySmall)
                project.workTypes.forEach { type ->
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(type, Modifier.weight(1f))
                        TextButton({ model.save({ removeWorkType(project.id, type) }) }, enabled = !saving) { Text("Remove") }
                    }
                }
                BoardField("New type", typeName, saving, singleLine = true)
                TextButton(enabled = !saving && typeName.text.isNotBlank(), onClick = {
                    val name = typeName.text.toString()
                    model.save({ addWorkType(project.id, name) }) { typeName.clearText() }
                }) { Text("Add type") }
            }
        },
        confirmButton = { TextButton(close) { Text("Done") } },
    )
}
