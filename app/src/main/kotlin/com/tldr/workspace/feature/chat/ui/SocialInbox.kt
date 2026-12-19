package com.tldr.workspace.feature.chat.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.tldr.workspace.feature.chat.data.ConversationInvite
import com.tldr.workspace.feature.chat.data.InviteBox

/**
 * Everything the inbox needs for invitations by username and standalone groups.
 * @property invites Pending invitations sent to and by this account.
 * @property inviteByName Sends a direct message invitation and returns what to tell the person.
 * @property createGroup Creates a group, invites the listed usernames, and returns its ID.
 * @property accept Accepts an invitation and opens the conversation.
 * @property respond Declines or cancels an invitation.
 */
internal class SocialActions(
    val invites: InviteBox,
    val inviteByName: suspend (String) -> String,
    val createGroup: suspend (String, String) -> String,
    val accept: suspend (ConversationInvite) -> Unit,
    val respond: suspend (ConversationInvite, String) -> Unit,
)

/**
 * Lists pending invitations with Accept and Decline, and the ones this account sent with Cancel.
 * @param box Pending invitations.
 * @param busy Whether another chat task is running.
 * @param run Runs a task with the screen's shared error handling.
 */
@Composable
internal fun InvitationsCard(box: InviteBox, social: SocialActions, busy: Boolean, run: (String, suspend () -> Unit) -> Unit) {
    if (box.incoming.isEmpty() && box.outgoing.isEmpty()) return
    Surface(Modifier.fillMaxWidth().padding(horizontal = 16.dp), shape = MaterialTheme.shapes.large,
        color = MaterialTheme.colorScheme.surfaceContainerLow) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text("Invitations", Modifier.semantics { heading() }, style = MaterialTheme.typography.titleMedium)
            box.incoming.forEach { invite ->
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(if (invite.kind == "direct") "@${invite.fromUsername} wants to message you"
                        else "@${invite.fromUsername} invited you to ${invite.title}", style = MaterialTheme.typography.bodyLarge)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button({ run("Could not accept. Check your plan and connection.") { social.accept(invite) } },
                            Modifier.heightIn(min = 48.dp), enabled = !busy) { Text("Accept") }
                        OutlinedButton({ run("Could not decline. Try again.") { social.respond(invite, "declined") } },
                            Modifier.heightIn(min = 48.dp), enabled = !busy) { Text("Decline") }
                    }
                }
            }
            box.outgoing.forEach { invite ->
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Text("Waiting for @${invite.toUsername}" + if (invite.kind == "group") " to join ${invite.title}" else "",
                        Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    TextButton({ run("Could not cancel. Try again.") { social.respond(invite, "cancelled") } },
                        Modifier.heightIn(min = 48.dp), enabled = !busy) { Text("Cancel") }
                }
            }
        }
    }
}

/**
 * Asks for one exact username and sends a direct message invitation.
 * @param dismiss Closes the dialog.
 * @param send Sends the invitation and returns the confirmation text.
 */
@Composable
internal fun MessageByUsernameDialog(dismiss: () -> Unit, send: suspend (String) -> String) {
    val handle = rememberTextFieldState()
    val task = rememberChatTask()
    var done by rememberSaveable { mutableStateOf<String?>(null) }
    AlertDialog(
        onDismissRequest = { if (!task.busy) dismiss() },
        title = { Text("Message by username") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(done ?: "They get an invitation and the chat opens when they accept. Both of you need Premium or above.")
                if (done == null) OutlinedTextField(handle, Modifier.fillMaxWidth(), enabled = !task.busy,
                    label = { Text("Username") }, prefix = { Text("@") }, lineLimits = TextFieldLineLimits.SingleLine)
                ChatTaskError(task)
            }
        },
        confirmButton = {
            if (done == null) TextButton(enabled = !task.busy && handle.text.isNotBlank(), onClick = {
                task.run("Could not send the invitation. Check the username, your plan and your connection.") {
                    done = send(handle.text.toString())
                }
            }) { Text("Send invitation") } else TextButton(dismiss) { Text("Done") }
        },
        dismissButton = { if (done == null) TextButton(onClick = dismiss, enabled = !task.busy) { Text("Cancel") } },
    )
}

/**
 * Creates a group that belongs to no project and invites up to 20 usernames.
 * @param dismiss Closes the dialog.
 * @param create Creates the group from a name and a pasted list of usernames.
 */
@Composable
internal fun NewGroupDialog(dismiss: () -> Unit, create: suspend (String, String) -> Unit) {
    val name = rememberTextFieldState()
    val people = rememberTextFieldState()
    val task = rememberChatTask()
    AlertDialog(
        onDismissRequest = { if (!task.busy) dismiss() },
        title = { Text("New group") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("A group chat that is not tied to a project. People you invite choose whether to join.")
                OutlinedTextField(name, Modifier.fillMaxWidth(), enabled = !task.busy, label = { Text("Group name") },
                    lineLimits = TextFieldLineLimits.SingleLine)
                OutlinedTextField(people, Modifier.fillMaxWidth(), enabled = !task.busy, label = { Text("Usernames to invite (optional)") },
                    supportingText = { Text("Separate with spaces or commas. Up to 20.") })
                ChatTaskError(task)
            }
        },
        confirmButton = {
            TextButton(enabled = !task.busy && name.text.isNotBlank(), onClick = {
                task.run("Could not create the group. Check your plan and connection.") {
                    create(name.text.toString(), people.text.toString())
                }
            }) { Text("Create group") }
        },
        dismissButton = { TextButton(onClick = dismiss, enabled = !task.busy) { Text("Cancel") } },
    )
}
