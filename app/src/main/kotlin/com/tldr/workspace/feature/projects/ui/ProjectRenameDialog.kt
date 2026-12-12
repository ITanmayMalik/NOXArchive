package com.tldr.workspace.feature.projects.ui

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Modifier

/**
 * Lets the project owner change a project's name.
 * @param currentName Existing project title.
 * @param saving Whether a save is in progress.
 * @param dismiss Closes the dialog.
 * @param confirm Receives the trimmed replacement name.
 */
@Composable
internal fun ProjectRenameDialog(currentName: String, saving: Boolean, dismiss: () -> Unit, confirm: (String) -> Unit) {
    val entered = rememberTextFieldState()
    LaunchedEffect(currentName) { entered.setTextAndPlaceCursorAtEnd(currentName) }
    val valid = entered.text.toString().trim().let { it.isNotEmpty() && it.length <= 80 }
    AlertDialog(
        onDismissRequest = { if (!saving) dismiss() },
        title = { Text("Rename project") },
        text = {
            Column {
                OutlinedTextField(state = entered, enabled = !saving, modifier = Modifier.fillMaxWidth(),
                    label = { Text("Project name") }, lineLimits = TextFieldLineLimits.SingleLine)
            }
        },
        confirmButton = { Button(onClick = { confirm(entered.text.toString().trim()) }, enabled = !saving && valid) { Text("Save") } },
        dismissButton = { TextButton(dismiss, enabled = !saving) { Text("Cancel") } },
    )
}
