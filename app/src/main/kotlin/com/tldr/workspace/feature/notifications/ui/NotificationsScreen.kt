package com.tldr.workspace.feature.notifications.ui

import android.content.Context
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.core.content.edit
import com.tldr.workspace.app.WorkspaceModel
import com.tldr.workspace.feature.projects.data.Project
import com.tldr.workspace.feature.projects.data.cancelPendingInvite
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle

private const val PREFS = "notifications"
private const val SEEN_AT = "seenAt"
private const val PAGE = 20

private fun seenAt(context: Context): Long = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getLong(SEEN_AT, 0)

/** @return How many project updates arrived since they were last marked read on this device. */
internal fun unreadUpdates(context: Context, projects: List<Project>): Int {
    val seen = seenAt(context)
    return projects.sumOf { project -> project.workActivity.count { it.at.toEpochMilli() > seen } }
}

/** Work updates from every project, and the invitations still waiting to be accepted. */
@Composable
internal fun NotificationsPage(projects: List<Project>, model: WorkspaceModel, saving: Boolean, openIssue: (String, String) -> Unit) {
    val context = LocalContext.current
    var tab by rememberSaveable { mutableIntStateOf(0) }
    var unreadOnly by rememberSaveable { mutableStateOf(false) }
    var shown by rememberSaveable { mutableIntStateOf(PAGE) }
    var seen by remember { mutableLongStateOf(seenAt(context)) }
    val time = remember { DateTimeFormatter.ofLocalizedDateTime(FormatStyle.MEDIUM, FormatStyle.SHORT).withZone(ZoneId.systemDefault()) }
    val updates = remember(projects) {
        projects.flatMap { project -> project.workActivity.map { project to it } }.sortedByDescending { it.second.at }
    }
    val rows = updates.filter { !unreadOnly || it.second.at.toEpochMilli() > seen }
    val invites = projects.flatMap { project -> project.profile.invites.map { project to it } }
    Column(Modifier.fillMaxSize()) {
        SecondaryTabRow(selectedTabIndex = tab) {
            Tab(tab == 0, { tab = 0 }, text = { Text("Updates") })
            Tab(tab == 1, { tab = 1 }, text = { Text("Invitations") })
        }
        LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (tab == 0) {
                item {
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        FilterChip(unreadOnly, { unreadOnly = !unreadOnly }, { Text("Unread only") })
                        TextButton(onClick = {
                            val now = System.currentTimeMillis()
                            context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit { putLong(SEEN_AT, now) }
                            seen = now
                        }) { Text("Mark all read") }
                    }
                }
                if (rows.isEmpty()) item { Text(if (unreadOnly) "Nothing unread." else "No updates yet.") }
                items(rows.take(shown), key = { "${it.first.id}:${it.second.id}" }) { (project, activity) ->
                    val issue = project.tasks.firstOrNull { it.id == activity.issueId }
                    Card(onClick = { openIssue(project.id, activity.issueId) }, enabled = issue != null, modifier = Modifier.fillMaxWidth()) {
                        Column(Modifier.padding(14.dp)) {
                            Text("${activity.actor} ${activity.action}",
                                fontWeight = if (activity.at.toEpochMilli() > seen) FontWeight.SemiBold else FontWeight.Normal)
                            Text(listOfNotNull(issue?.title, project.title, time.format(activity.at)).joinToString(" · "),
                                style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }
                if (rows.size > shown) item { TextButton({ shown += PAGE }) { Text("Show more") } }
            } else {
                if (invites.isEmpty()) item { Text("No invitations are waiting.") }
                items(invites, key = { "${it.first.id}:${it.second.id}" }) { (project, invite) ->
                    Card(Modifier.fillMaxWidth()) {
                        Column(Modifier.padding(14.dp)) {
                            Text(invite.email)
                            Text("${project.title} · pending", style = MaterialTheme.typography.bodySmall)
                            TextButton({ model.save({ cancelPendingInvite(project.id, invite.id) }) }, enabled = !saving) { Text("Cancel invitation") }
                        }
                    }
                }
            }
        }
    }
}
