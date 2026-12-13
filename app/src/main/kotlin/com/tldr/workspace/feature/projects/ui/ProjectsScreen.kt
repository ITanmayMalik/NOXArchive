package com.tldr.workspace.feature.projects.ui

import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.tldr.workspace.R
import com.tldr.workspace.core.design.ActionHeading
import com.tldr.workspace.core.design.ActionMenu
import com.tldr.workspace.core.design.AppIcon
import com.tldr.workspace.core.design.EmptyPanel
import com.tldr.workspace.core.design.EntryCard
import com.tldr.workspace.core.design.MenuAction
import com.tldr.workspace.core.design.TldrIcon
import com.tldr.workspace.core.design.WorkspaceSearchField
import com.tldr.workspace.data.WorkStatus
import com.tldr.workspace.feature.projects.data.Project
import com.tldr.workspace.feature.chat.data.ChatLink
import com.tldr.workspace.feature.projects.data.openDemo
import java.time.LocalDate

/**
 * Displays project search, creation, and sprint summaries.
 * @param projects Projects available on this device.
 * @param saving Whether a workspace write is in progress.
 * @param choose Opens the selected project by ID.
 * @param openDemo Opens the seeded demo workspace.
 * @param sharedChats Projects joined by the account.
 * @param chatLinksFailed Whether the joined-chat list couldn't load.
 * @param retryChats Retries loading joined chats.
 * @param joinChat Opens the invite-code dialog.
 * @param openChat Opens an existing shared chat.
 * @param projectActions Opens actions for an owned project.
 * @param sharedActions Opens actions for a project joined by invitation.
 * @param create Saves a project with the given name.
 */
@Composable
internal fun ProjectsPage(
    projects: List<Project>,
    saving: Boolean,
    choose: (String) -> Unit,
    openDemo: () -> Unit,
    sharedChats: List<ChatLink>,
    chatLinksFailed: Boolean,
    retryChats: () -> Unit,
    joinChat: () -> Unit,
    openChat: (String) -> Unit,
    projectActions: (String) -> Unit,
    sharedActions: (ChatLink) -> Unit,
    create: (String, String, String, String) -> Unit,
) {
    var newDescription by rememberSaveable { mutableStateOf("") }
    var newIcon by rememberSaveable { mutableStateOf("folder") }
    var newColor by rememberSaveable { mutableStateOf("violet") }
    val query = rememberTextFieldState()
    var creating by rememberSaveable { mutableStateOf(false) }
    val name = rememberTextFieldState()
    val search = query.text.toString().trim()
    val matching = projects.filter { it.title.contains(search, ignoreCase = true) }
    val hasDemo = projects.any(Project::demo)
    var createAt by rememberSaveable { mutableStateOf<Int?>(null) }
    LaunchedEffect(projects.size) {
        val beforeCreate = createAt
        if (beforeCreate != null && projects.size > beforeCreate) {
            creating = false
            createAt = null
            name.setTextAndPlaceCursorAtEnd("")
            newDescription = ""
        }
    }

    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.TopCenter) {
        LazyColumn(
            modifier = Modifier.widthIn(max = 840.dp).fillMaxSize(),
            contentPadding = PaddingValues(start = 24.dp, top = 22.dp, end = 24.dp, bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            item {
                ActionHeading("Projects") {
                    Button(onClick = { creating = true }, enabled = !saving) {
                        Text("New project")
                    }
                    ActionMenu("Project list actions", !saving, buildList {
                        add(MenuAction("Join chat", joinChat))
                        if (projects.isNotEmpty() && !hasDemo) add(MenuAction("Open demo workspace", openDemo))
                    })
                }
                Text("A home for every team and every idea.", Modifier.padding(top = 6.dp),
                    style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            if (projects.isNotEmpty() || sharedChats.isNotEmpty()) item {
                WorkspaceSearchField(query, "Search projects")
            }
            val matchingChats = sharedChats.filter { it.title.contains(search, ignoreCase = true) }
            if (chatLinksFailed) item {
                EmptyPanel("Shared chats could not load", "Check your connection.", "Retry", retryChats)
            }
            if (matchingChats.isNotEmpty()) {
                item { Text("Shared with you", Modifier.padding(top = 8.dp), style = MaterialTheme.typography.titleMedium) }
                items(matchingChats, key = { "chat:${it.id}" }) { link ->
                    EntryCard(link.title, "Shared work and chat", AppIcon.Drafts,
                        longPress = { if (!saving) sharedActions(link) }) { openChat(link.id) }
                }
            }
            if (matching.isNotEmpty() && matchingChats.isNotEmpty()) item {
                Text("Your projects", Modifier.padding(top = 8.dp), style = MaterialTheme.typography.titleMedium)
            }
            when {
                projects.isEmpty() && sharedChats.isEmpty() -> item {
                    EmptyPanel("No projects yet", "Try a sample workspace to explore notes, work, chats, and the vault.",
                        "Open demo workspace") { if (!saving) openDemo() }
                }
                matching.isEmpty() && matchingChats.isEmpty() -> item {
                    EmptyPanel("No matching projects", "Try searching for another project name.", "Clear search") {
                        query.setTextAndPlaceCursorAtEnd("")
                    }
                }
                else -> items(matching, key = Project::id) { project ->
                    ProjectCard(project, !saving, { projectActions(project.id) }) { choose(project.id) }
                }
            }
        }
    }

    if (creating) {
        AlertDialog(
            onDismissRequest = { if (!saving) creating = false },
            title = { Text("New project") },
            text = {
                Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedTextField(
                        state = name, label = { Text("Project name") },
                        lineLimits = TextFieldLineLimits.SingleLine, modifier = Modifier.fillMaxWidth(), enabled = !saving,
                    )
                    OutlinedTextField(newDescription, { newDescription = it.take(240) }, label = { Text("Description (optional)") },
                        enabled = !saving, modifier = Modifier.fillMaxWidth())
                    ProjectAppearance(newIcon, newColor, !saving, { newIcon = it }) { newColor = it }
                }
            },
            confirmButton = {
                TextButton(
                    enabled = name.text.isNotBlank() && !saving,
                    onClick = {
                        createAt = projects.size
                        create(name.text.toString().trim().take(80), newDescription, newIcon, newColor)
                    },
                ) { Text("Create project") }
            },
            dismissButton = { TextButton(onClick = { creating = false }, enabled = !saving) { Text("Cancel") } },
        )
    }
}

/**
 * Shows project content counts and completion for its active sprint.
 * @param project Project displayed in the card.
 * @param enabled Whether the project can be opened.
 * @param actions Opens the project actions sheet from a long press.
 * @param open Opens the project.
 */
@Composable
private fun ProjectCard(project: Project, enabled: Boolean, actions: () -> Unit, open: () -> Unit) {
    val today = LocalDate.now()
    val sprint = project.sprints.firstOrNull { today in it.chart.start..it.chart.end }
    val sprintItems = sprint?.let { active -> project.tasks.filter { it.sprintId == active.id } }.orEmpty()
    val completed = sprintItems.count { it.status == WorkStatus.Done }

    Card(
        modifier = Modifier.fillMaxWidth(),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainerLow),
        shape = MaterialTheme.shapes.large,
    ) {
        Column(Modifier.fillMaxWidth().combinedClickable(enabled = enabled, role = Role.Button, onClick = open,
            onLongClick = actions, onLongClickLabel = "Show project actions").padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                ProjectBadge(project.profile.icon, project.profile.color)
                Column(Modifier.weight(1f)) {
                    Text(project.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold,
                        maxLines = 2, overflow = TextOverflow.Ellipsis)
                    Spacer(Modifier.height(2.dp))
                    Text(
                        pluralStringResource(R.plurals.note_count, project.notes.size, project.notes.size)
                            + " · " + pluralStringResource(R.plurals.work_item_count, project.tasks.size, project.tasks.size),
                        style = MaterialTheme.typography.bodySmall.copy(fontFeatureSettings = "tnum"),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                TldrIcon(AppIcon.Arrow)
            }
            if (sprint != null) {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(
                        "${sprint.title} · $completed of ${sprintItems.size} done",
                        style = MaterialTheme.typography.bodySmall.copy(fontFeatureSettings = "tnum"),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    LinearProgressIndicator(
                        progress = { if (sprintItems.isEmpty()) 0f else completed.toFloat() / sprintItems.size },
                        modifier = Modifier.fillMaxWidth().semantics {
                            contentDescription = "${sprint.title}: $completed of ${sprintItems.size} work items complete"
                        },
                    )
                }
            }
        }
    }
}
