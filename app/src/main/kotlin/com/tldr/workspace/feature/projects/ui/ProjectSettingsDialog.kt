package com.tldr.workspace.feature.projects.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathFillType
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.tldr.workspace.app.WorkspaceModel
import com.tldr.workspace.core.backend.Backends
import com.tldr.workspace.feature.account.data.planLimits
import com.tldr.workspace.feature.projects.data.*
import kotlin.coroutines.cancellation.CancellationException

private val colors = mapOf(
    "violet" to Color(0xFF7C5CD6), "indigo" to Color(0xFF4F5BD5), "blue" to Color(0xFF2F7DD1), "cyan" to Color(0xFF1596B4),
    "teal" to Color(0xFF14897A), "green" to Color(0xFF3E8E4E), "amber" to Color(0xFFB7791F), "peach" to Color(0xFFD9775B),
    "red" to Color(0xFFC94A45), "rose" to Color(0xFFC14D77), "brown" to Color(0xFF8A6248), "gray" to Color(0xFF6B7280),
)

/** A project's colored icon tile. */
@Composable
internal fun ProjectBadge(icon: String, color: String, size: Dp = 44.dp) {
    val glyph = projectIconFor(icon)
    val path = remember(glyph.id) {
        PathParser().parsePathString(glyph.path).toPath().apply {
            fillType = if (glyph.evenOdd) PathFillType.EvenOdd else PathFillType.NonZero
        }
    }
    Box(Modifier.size(size).clip(MaterialTheme.shapes.medium).background(colors[color] ?: colors.getValue("violet")),
        contentAlignment = Alignment.Center) {
        Canvas(Modifier.size(size * 0.55f)) {
            val unit = this.size.width / 24f
            scale(unit, unit, pivot = androidx.compose.ui.geometry.Offset.Zero) { drawPath(path, Color.White) }
        }
    }
}

/** Icon and color pickers shared by the create and settings dialogs. */
@Composable
internal fun ProjectAppearance(icon: String, color: String, enabled: Boolean, pickIcon: (String) -> Unit, pickColor: (String) -> Unit) {
    Text("Icon", style = MaterialTheme.typography.labelLarge)
    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        PROJECT_ICONS.forEach { option ->
            val selected = projectIconFor(icon).id == option.id
            Box(Modifier.minimumInteractiveComponentSize()
                .selectable(selected = selected, enabled = enabled, role = Role.RadioButton) { pickIcon(option.id) }
                .border(2.dp, if (selected) MaterialTheme.colorScheme.primary else Color.Transparent, MaterialTheme.shapes.medium).padding(3.dp).semantics { contentDescription = option.label }) {
                ProjectBadge(option.id, color, 36.dp)
            }
        }
    }
    Text("Color", style = MaterialTheme.typography.labelLarge)
    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        PROJECT_COLOR_NAMES.forEach { option ->
            Box(Modifier.minimumInteractiveComponentSize()
                .selectable(selected = color == option, enabled = enabled, role = Role.RadioButton) { pickColor(option) }
                .size(36.dp).border(2.dp, if (color == option) MaterialTheme.colorScheme.onSurface else Color.Transparent, CircleShape)
                .padding(4.dp).clip(CircleShape).background(colors.getValue(option))
                .semantics { contentDescription = option })
        }
    }
}

/** Name, description, appearance and team for one project. */
@Composable
internal fun ProjectSettingsDialog(project: Project, model: WorkspaceModel, uid: String, saving: Boolean, close: () -> Unit) {
    var tab by rememberSaveable { mutableIntStateOf(0) }
    var name by rememberSaveable(project.id) { mutableStateOf(project.title) }
    var description by rememberSaveable(project.id) { mutableStateOf(project.profile.description) }
    var icon by rememberSaveable(project.id) { mutableStateOf(project.profile.icon) }
    var color by rememberSaveable(project.id) { mutableStateOf(project.profile.color) }
    var email by rememberSaveable(project.id) { mutableStateOf("") }
    var problem by remember { mutableStateOf<String?>(null) }
    val tier by produceState("free", uid) {
        value = try { Backends.plans().plan(uid) } catch (error: Exception) { if (error is CancellationException) throw error; "free" }
    }
    val canInvite = tier == "premium" || tier == "business" || tier == "solo"
    AlertDialog(
        onDismissRequest = { if (!saving) close() },
        title = { Text("Project settings") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                SecondaryTabRow(selectedTabIndex = tab) {
                    Tab(tab == 0, { tab = 0 }, text = { Text("General") })
                    Tab(tab == 1, { tab = 1 }, text = { Text("Team") })
                }
                if (tab == 0) {
                    OutlinedTextField(name, { name = it.take(80) }, label = { Text("Project name") }, singleLine = true,
                        enabled = !saving, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(description, { description = it.take(240) }, label = { Text("Description") },
                        enabled = !saving, modifier = Modifier.fillMaxWidth())
                    ProjectAppearance(icon, color, !saving, { icon = it }) { color = it }
                } else {
                    project.profile.members.ifEmpty { listOf("You") }.forEachIndexed { index, member ->
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(if (index == 0) "$member · owner" else member, Modifier.weight(1f))
                            if (index > 0) TextButton({ model.save({ removeProjectMember(project.id, member) }) }, enabled = !saving) { Text("Remove") }
                        }
                    }
                    project.profile.invites.forEach { invite ->
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text("${invite.email} · pending", Modifier.weight(1f))
                            TextButton({ model.save({ cancelPendingInvite(project.id, invite.id) }) }, enabled = !saving) { Text("Cancel") }
                        }
                    }
                    if (canInvite) {
                        OutlinedTextField(email, { email = it; problem = null }, label = { Text("Email to invite") }, singleLine = true,
                            enabled = !saving, modifier = Modifier.fillMaxWidth())
                        TextButton(enabled = !saving && email.isNotBlank(), onClick = {
                            val input = email
                            problem = runCatching { inviteEmails(input) }.exceptionOrNull()?.message
                            if (problem == null) model.save({ addPendingInvites(project.id, input, planLimits(tier).members) }) { email = "" }
                        }) { Text("Add invitation") }
                    } else Text("Invitations need a paid plan.", style = MaterialTheme.typography.bodySmall)
                    problem?.let { Text(it, color = MaterialTheme.colorScheme.error) }
                }
            }
        },
        confirmButton = {
            if (tab == 0) TextButton(enabled = !saving && name.isNotBlank(), onClick = {
                model.save({ saveProjectIdentity(project.id, name, description, icon, color) }, close)
            }) { Text("Save") }
        },
        dismissButton = { TextButton(close, enabled = !saving) { Text("Close") } },
    )
}
