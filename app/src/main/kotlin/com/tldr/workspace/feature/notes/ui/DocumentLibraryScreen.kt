package com.tldr.workspace.feature.notes.ui

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.material3.MaterialTheme
import com.tldr.workspace.app.AppActions
import com.tldr.workspace.app.WorkspaceModel
import com.tldr.workspace.feature.projects.data.Project
import com.tldr.workspace.feature.projects.data.PERSONAL_DOCUMENTS_ID
import com.tldr.workspace.feature.projects.data.ensurePersonalDocuments
import com.tldr.workspace.feature.projects.data.isPersonalDocuments
import com.tldr.workspace.core.design.WorkspaceSearchField
import com.tldr.workspace.feature.sheets.data.createSheet
import com.tldr.workspace.feature.sheets.data.importSheet
import com.tldr.workspace.feature.sheets.ui.readCsvFile
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.ui.platform.LocalContext
import kotlinx.coroutines.launch
import com.tldr.workspace.ui.EditorRoute
import com.tldr.workspace.ui.NoteRoute

/**
 * Lists personal and project documents without requiring a project for a new document.
 * @param projects Portable account records, including personal document storage.
 * @param model Atomic workspace operations.
 * @param actions Native navigation and import entry points.
 * @param busy Whether account operations currently block edits.
 */
@Composable
internal fun DocumentLibraryPage(projects: List<Project>, model: WorkspaceModel, actions: AppActions, busy: Boolean) {
    val query = rememberTextFieldState()
    val search = query.text.toString().trim()
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var csvProblem by remember { mutableStateOf<String?>(null) }
    val pickCsv = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) scope.launch {
            val file = readCsvFile(context, uri)
            if (file == null) csvProblem = "That file couldn't be read as a CSV under 2 MB."
            else {
                csvProblem = null
                model.saveRecord({ val project = ensurePersonalDocuments(); "$project|${importSheet(project, "", file.first, file.second)}" }) { saved ->
                    actions.open(NoteRoute(saved.substringBefore('|'), saved.substringAfter('|')))
                }
            }
        }
    }
    val notes = projects.flatMap { project -> project.notes.map { project to it } }
        .filter { (_, note) -> search.isBlank() || note.body.contains(search, true) || note.title.contains(search, true) }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item { Text("Docs", style = MaterialTheme.typography.headlineSmall) }
        item {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(onClick = { model.saveRecord({ ensurePersonalDocuments() }) { actions.open(EditorRoute(it)) } }, enabled = !busy) { Text("New document") }
                OutlinedButton(onClick = {
                    model.saveRecord({ val project = ensurePersonalDocuments(); "$project|${createSheet(project, "")}" }) { saved ->
                        actions.open(NoteRoute(saved.substringBefore('|'), saved.substringAfter('|')))
                    }
                }, enabled = !busy) { Text("New sheet") }
                OutlinedButton(onClick = { pickCsv.launch(arrayOf("text/csv", "text/comma-separated-values", "text/plain")) },
                    enabled = !busy) { Text("CSV as sheet") }
                csvProblem?.let { Text(it, color = MaterialTheme.colorScheme.error) }
                OutlinedButton(onClick = { actions.importFiles(PERSONAL_DOCUMENTS_ID) }, enabled = !busy) { Text("Import") }
            }
        }
        item { WorkspaceSearchField(query, "Find a document", Modifier.fillMaxWidth()) }
        items(notes, key = { "${it.first.id}:${it.second.id}" }) { (project, note) ->
            Card(onClick = { actions.open(NoteRoute(project.id, note.id)) }, modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(note.body.lineSequence().firstOrNull { it.isNotBlank() }?.take(120) ?: note.title,
                        style = MaterialTheme.typography.titleSmall, maxLines = 2)
                    Text(if (project.isPersonalDocuments()) "Personal docs" else project.title, style = MaterialTheme.typography.bodySmall)
                }
            }
        }
        if (notes.isEmpty()) item { Text(if (search.isBlank()) "No documents yet. Create one or import your notes." else "No matching documents.") }
    }
}
