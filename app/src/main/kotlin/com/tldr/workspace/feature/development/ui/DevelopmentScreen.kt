package com.tldr.workspace.feature.development.ui

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.tldr.workspace.core.backend.Backends
import com.tldr.workspace.core.design.EmptyPanel
import com.tldr.workspace.feature.development.data.Repository
import com.tldr.workspace.feature.development.data.RepositoryResult
import com.tldr.workspace.feature.projects.data.Project
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import kotlin.coroutines.cancellation.CancellationException

/** A project's linked repository: pull requests, issues, branches and commits. */
@Composable
internal fun DevelopmentPage(project: Project) {
    var attempt by remember { mutableIntStateOf(0) }
    val result by produceState<RepositoryResult?>(null, project.id, attempt) {
        value = null
        value = try { Backends.repositories().load(project) } catch (error: Exception) {
            if (error is CancellationException) throw error
            RepositoryResult.Failed("GitHub could not be reached. Try again in a moment.")
        }
    }
    when (val current = result) {
        null -> LinearProgressIndicator(Modifier.fillMaxWidth())
        is RepositoryResult.Ready -> RepositoryView(current.repository)
        RepositoryResult.NotLinked -> Column(Modifier.padding(24.dp)) {
            EmptyPanel("No repository linked", "Link one on the website to see its activity here.", "Check again") { attempt++ }
        }
        RepositoryResult.Unavailable -> Column(Modifier.padding(24.dp)) {
            EmptyPanel("GitHub isn't available yet", "This app has no GitHub service to read from yet.", "Check again") { attempt++ }
        }
        is RepositoryResult.Failed -> Column(Modifier.padding(24.dp)) {
            EmptyPanel("Could not load the repository", current.message, "Try again") { attempt++ }
        }
    }
}

@Composable
private fun RepositoryView(repository: Repository) {
    var tab by rememberSaveable { mutableIntStateOf(0) }
    val time = remember { DateTimeFormatter.ofLocalizedDate(FormatStyle.MEDIUM).withZone(ZoneId.systemDefault()) }
    val rows: List<Pair<String, String>> = when (tab) {
        0 -> repository.pulls.map {
            "#${it.number} ${it.title}" to
                "${if (it.draft) "draft" else it.state} · ${it.head} → ${it.base} · ${it.author} · checks ${it.checks}"
        }
        1 -> repository.issues.map { "#${it.number} ${it.title}" to "${it.state} · ${it.author}" }
        2 -> repository.branches.map {
            it.name to if (it.isDefault) "default branch · ${it.author}" else "${it.ahead} ahead · ${it.author}"
        }
        else -> repository.commits.map {
            it.message to "${it.sha.take(7)} · ${it.branch} · ${it.author} · ${time.format(Instant.ofEpochMilli(it.date))}"
        }
    }
    Column(Modifier.fillMaxSize()) {
        Column(Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
            Text("${repository.owner}/${repository.name}", style = MaterialTheme.typography.titleMedium)
            Text(listOfNotNull(if (repository.private) "Private" else "Public", "Sample data".takeIf { repository.sample })
                .joinToString(" · "), style = MaterialTheme.typography.bodySmall)
        }
        PrimaryScrollableTabRow(selectedTabIndex = tab, edgePadding = 16.dp) {
            listOf("Pull requests", "Issues", "Branches", "Commits").forEachIndexed { index, label ->
                Tab(tab == index, { tab = index }, text = { Text(label) })
            }
        }
        LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (rows.isEmpty()) item { Text("Nothing here yet.") }
            items(rows) { (title, detail) ->
                Card(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(14.dp)) {
                        Text(title, style = MaterialTheme.typography.titleSmall)
                        Text(detail, style = MaterialTheme.typography.bodySmall)
                    }
                }
            }
        }
    }
}
