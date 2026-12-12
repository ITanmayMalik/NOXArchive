package com.tldr.workspace.feature.calendar.ui

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.initializer
import com.google.firebase.auth.FirebaseAuth
import com.tldr.workspace.app.WorkspaceModel
import com.tldr.workspace.core.design.WorkspaceSheet
import com.tldr.workspace.feature.account.data.AccountPlanRepository
import com.tldr.workspace.feature.calendar.data.*
import com.tldr.workspace.feature.projects.data.Project

/** Offers native files and private provider-independent subscriptions. @param project Project snapshot. @param model Atomic workspace writes. @param actor Attribution. @param busy Whether account saves block changes. */
@Composable
internal fun CalendarTransferControls(project: Project, model: WorkspaceModel, actor: String, busy: Boolean) {
    val context = LocalContext.current.applicationContext; val latest by rememberUpdatedState(project)
    val transfer: CalendarTransferModel = androidx.lifecycle.viewmodel.compose.viewModel(key = "calendar:${com.google.firebase.auth.FirebaseAuth.getInstance().currentUser?.uid}:${project.id}",
        factory = androidx.lifecycle.viewmodel.viewModelFactory { initializer { CalendarTransferModel(context.contentResolver, CalendarSubscription(context), AccountPlanRepository()) } })
    val transferState by transfer.state.collectAsStateWithLifecycle()
    val loading = transferState.busy
    val notice = transferState.notice
    val review = transferState.review
    var syncing by remember { mutableStateOf(false) }
    val export = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("text/calendar")) { uri -> if (uri != null) transfer.export(uri, latest) }
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri -> if (uri != null) transfer.select(uri) }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(onClick = { picker.launch(arrayOf("text/calendar", "application/ics", "application/octet-stream")) }, enabled = !busy && !loading) { Text("Import .ics") }
            OutlinedButton(onClick = { export.launch("NOX-Archive-calendar.ics") }, enabled = !busy && !loading) { Text("Export") }
            FilledTonalButton(onClick = { syncing = true }, enabled = !busy && !loading) { Text("Calendar sync") }
        }
        if (loading) LinearProgressIndicator(Modifier.fillMaxWidth())
        if (notice.isNotBlank()) Text(notice, style = MaterialTheme.typography.bodySmall)
    }
    review?.let { file -> WorkspaceSheet(dismiss = { transfer.closeReview() }) {
        Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text("Import calendar", style = MaterialTheme.typography.titleLarge)
            Text("${file.events.size} dated events / to-dos. New items start unassigned. Linked imports update dates and text; local edits and completed sprint work are protected.")
            file.events.forEach { Text("${it.day} · ${it.title}", style = MaterialTheme.typography.bodyMedium) }
            file.warnings.forEach { Text(it, style = MaterialTheme.typography.bodySmall) }
            Button(onClick = { model.saveRecord({ val result = importCalendar(project.id, file.events, actor); "${result.added} new · ${result.updated} updated · ${result.unchanged} unchanged · ${result.conflicts} protected" }) { transfer.closeReview(it) } }, enabled = !busy && file.events.isNotEmpty()) { Text("Import reviewed items") }
        }
    } }
    if (syncing) CalendarSubscriptionSheet(project, model, transfer, dismiss = { syncing = false })
}

/** Presents provider instructions and explicit device-local origin consent. @param project Calendar project. @param model Atomic preference storage. @param transfer Lifecycle-aware operations. @param dismiss Closes the sheet. */
@Composable
private fun CalendarSubscriptionSheet(project: Project, model: WorkspaceModel, transfer: CalendarTransferModel, dismiss: () -> Unit) {
    val transferState by transfer.state.collectAsStateWithLifecycle()
    val working = transferState.busy; val link = transferState.link; val message = transferState.notice
    val originState = rememberTextFieldState(project.calendarEndpoint); val origin = originState.text.toString(); var approved by remember { mutableStateOf(false) }
    var provider by remember { mutableStateOf("Google") }
    LaunchedEffect(origin) { approved = false }
    WorkspaceSheet(dismiss = dismiss, canDismiss = !working) {
        Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text("Calendar sync", style = MaterialTheme.typography.titleLarge)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) { listOf("Google", "Outlook", "Apple", "Other").forEach { name -> FilterChip(selected = provider == name, onClick = { provider = name }, label = { Text(name) }) } }
            Text(when (provider) { "Google" -> "On calendar.google.com: Other calendars → + → From URL."; "Outlook" -> "Add calendar → Subscribe from web."; "Apple" -> "Mac: File → New Calendar Subscription. iPhone: add a subscription calendar in Calendar settings."; else -> "Choose Subscribe from URL / Internet calendar in your calendar app." })
            Text("Read-only updates from NOX. Anyone with the private link can read dated work item titles, descriptions and sprint dates. Notes and vault secrets are excluded. Calendar apps control refresh timing.", style = MaterialTheme.typography.bodySmall)
            Text("Updates publish while a configured Android or web client is open and online. A stable public HTTPS website is required.", style = MaterialTheme.typography.bodySmall)
            OutlinedTextField(state = originState, label = { Text("Trusted NOX website address") }, placeholder = { Text("https://your-nox-website") }, lineLimits = TextFieldLineLimits.SingleLine, modifier = Modifier.fillMaxWidth(), enabled = !working)
            Row { Checkbox(checked = approved, onCheckedChange = { approved = it }, enabled = !working); Text("I trust this NOX website to receive my account authorization and calendar dates.", Modifier.padding(top = 10.dp), style = MaterialTheme.typography.bodySmall) }
            if (link.isNotEmpty()) SelectionContainer { Text(link, style = MaterialTheme.typography.bodySmall) }
            if (message.isNotEmpty()) Text(message, style = MaterialTheme.typography.bodySmall)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(onClick = { transfer.publish(project, origin, false) { endpoint -> model.save({ project(project.id).put("calendarEndpoint", endpoint) }) } }, enabled = approved && !working) { Text("Enable / refresh link") }
                OutlinedButton(onClick = { transfer.publish(project, origin, true) { endpoint -> model.save({ project(project.id).put("calendarEndpoint", endpoint) }) } }, enabled = !working && approved) { Text("Revoke link") }
            }
        }
    }
}
