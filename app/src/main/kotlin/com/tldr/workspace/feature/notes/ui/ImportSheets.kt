package com.tldr.workspace.feature.notes.ui

import android.net.Uri
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.tldr.workspace.feature.projects.data.Project
import com.tldr.workspace.feature.projects.data.PERSONAL_DOCUMENTS_ID
import com.tldr.workspace.feature.projects.data.isPersonalDocuments
import android.provider.OpenableColumns
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/**
 * Offers equivalent local and cloud source choices using Android's account-aware document providers.
 * @param dismiss Closes the source chooser.
 * @param pick Opens Android Files after an explicit source choice.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun ImportSourceSheet(dismiss: () -> Unit, pick: (String) -> Unit) {
    ModalBottomSheet(onDismissRequest = dismiss, sheetState = rememberBottomSheetState(initialValue = SheetValue.Hidden, enabledValues = setOf(SheetValue.Hidden, SheetValue.Expanded))) {
        Column(Modifier.fillMaxWidth().padding(horizontal = 24.dp).padding(bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text("Import", style = MaterialTheme.typography.headlineSmall)
            Text("Choose a source. Files are reviewed before anything is saved.", style = MaterialTheme.typography.bodyMedium)
            listOf("Device files", "Google Drive", "OneDrive").forEach { source ->
                OutlinedButton(onClick = { pick(source) }, Modifier.fillMaxWidth().heightIn(min = 48.dp)) { Text(source) }
            }
            Text("Drive and OneDrive use Android Files. Install and sign in to the provider app, then select it from the file picker's menu. TXT, Markdown, HTML, Word (.docx) and task CSV are supported.", style = MaterialTheme.typography.bodySmall)
        }
    }
}

/**
 * Reviews bounded selected files and an explicit personal/project destination before import.
 * @param files Selected provider URIs.
 * @param projects Current account projects.
 * @param initialDestination Captured destination from the initiating screen.
 * @param dismiss Cancels without saving.
 * @param confirm Starts import into the selected destination.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun ImportReviewSheet(files: List<Uri>, projects: List<Project>, initialDestination: String?, dismiss: () -> Unit, confirm: (String) -> Unit) {
    val choices = projects.filterNot(Project::isPersonalDocuments)
    var destination by rememberSaveable(initialDestination) { mutableStateOf(initialDestination ?: PERSONAL_DOCUMENTS_ID) }
    var choosing by remember { mutableStateOf(false) }
    val context = LocalContext.current
    val names by produceState<List<String>>(emptyList(), files) {
        value = withContext(Dispatchers.IO) { files.take(20).mapIndexed { index, uri ->
            runCatching { context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { if (it.moveToFirst()) it.getString(0) else null } }.getOrNull() ?: "File ${index + 1}"
        } }
    }
    ModalBottomSheet(onDismissRequest = dismiss, sheetState = rememberBottomSheetState(initialValue = SheetValue.Hidden, enabledValues = setOf(SheetValue.Hidden, SheetValue.Expanded))) {
        Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal = 24.dp).padding(bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text("Review import", style = MaterialTheme.typography.headlineSmall)
            Text("${files.size} files selected · Up to 20 files and 500 work items per batch")
            Box {
                OutlinedButton(onClick = { choosing = true }, Modifier.fillMaxWidth()) { Text("Save to: " + (choices.firstOrNull { it.id == destination }?.title ?: "Personal docs")) }
                DropdownMenu(expanded = choosing, onDismissRequest = { choosing = false }) {
                    DropdownMenuItem(text = { Text("Personal docs") }, onClick = { destination = PERSONAL_DOCUMENTS_ID; choosing = false })
                    choices.forEach { project -> DropdownMenuItem(text = { Text(project.title) }, onClick = { destination = project.id; choosing = false }) }
                }
            }
            names.forEach { Text(it, style = MaterialTheme.typography.bodyMedium) }
            if (files.size > 20) Text("Files after the first 20 will be skipped with an explanation.")
            Text("CSV work items need a project. Account file/note limits apply. Skipped files and rows are listed after import.", style = MaterialTheme.typography.bodySmall)
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                TextButton(onClick = dismiss) { Text("Cancel") }
                Button(onClick = { confirm(destination) }) { Text("Import files") }
            }
        }
    }
}
