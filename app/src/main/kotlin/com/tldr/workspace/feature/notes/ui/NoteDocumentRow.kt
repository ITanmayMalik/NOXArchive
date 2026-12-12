package com.tldr.workspace.feature.notes.ui

import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp

/**
 * Presents a note as a readable document preview with clear authorship.
 * @param title First body line for written notes or the imported document title.
 * @param preview Optional excerpt for imported documents.
 * @param author Attribution preserved on the document.
 * @param folder Optional folder context when searching across folders.
 * @param commentCount Unresolved comment count.
 * @param enabled Whether opening and contextual actions are available.
 * @param actions Opens share and deletion controls on long press.
 * @param open Opens the reading page.
 */
@Composable
internal fun NoteDocumentRow(
    title: String, preview: String?, author: String, folder: String?, commentCount: Int,
    enabled: Boolean, actions: () -> Unit, open: () -> Unit,
) {
    Surface(shape = MaterialTheme.shapes.large, color = MaterialTheme.colorScheme.surfaceContainerLow) {
        Column(Modifier.fillMaxWidth().combinedClickable(enabled = enabled, role = Role.Button, onClick = open,
            onLongClick = actions, onLongClickLabel = "Share or delete note").padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold,
                maxLines = 2, overflow = TextOverflow.Ellipsis)
            preview?.takeIf { it.isNotBlank() && it != title }?.let {
                Text(it, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 3, overflow = TextOverflow.Ellipsis)
            }
            FlowRow(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(author, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                folder?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                if (commentCount > 0) Text("$commentCount ${if (commentCount == 1) "comment" else "comments"}",
                    style = MaterialTheme.typography.bodySmall.copy(fontFeatureSettings = "tnum"),
                    color = MaterialTheme.colorScheme.primary)
            }
        }
    }
}
