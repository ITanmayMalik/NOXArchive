package com.tldr.workspace.feature.chat.ui

import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import com.tldr.workspace.feature.chat.data.ChatIdentity
import com.tldr.workspace.feature.chat.data.ChatRepository
import kotlinx.coroutines.CancellationException

/**
 * Redeems a clicked invitation after the user completes sign-in with its target address.
 * @param code Pending invitation ID.
 * @param identity Signed-in, verified account.
 * @param repository Firebase invitation redemption.
 * @param ownedIds Existing private projects counted toward the account limit.
 * @param dismiss Clears this pending link.
 * @param joined Opens the joined project.
 */
@Composable
internal fun IncomingInvite(code: String, identity: ChatIdentity, repository: ChatRepository, ownedIds: List<String>, dismiss: () -> Unit, joined: (String) -> Unit) {
    var retry by remember(code) { mutableIntStateOf(0) }
    var failed by remember(code) { mutableStateOf(false) }
    var failureMessage by remember(code) { mutableStateOf("") }
    LaunchedEffect(code, identity.uid, retry) {
        failed = false
        try {
            val space = repository.join(identity, code, ownedIds)
            dismiss()
            joined(space)
        } catch (error: Exception) {
            if (error is CancellationException) throw error
            failureMessage = error.message.orEmpty().take(240)
            failed = true
        }
    }
    AlertDialog(
        onDismissRequest = { if (failed) dismiss() },
        title = { Text(if (failed) "Could not join project" else "Joining your project") },
        text = { Text(if (failed) failureMessage.ifBlank { "Check your account, project limit, connection and invitation validity." }
            else "Checking your invitation and project access.") },
        confirmButton = { if (failed) TextButton({ retry++ }) { Text("Retry") } },
        dismissButton = { if (failed) TextButton(dismiss) { Text("Cancel") } },
    )
}
