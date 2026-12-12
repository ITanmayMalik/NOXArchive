package com.tldr.workspace.feature.calendar.data

import com.tldr.workspace.feature.projects.data.Project
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.isActive

/** Publishes calendar-only changes while the authenticated workspace is running, retrying failures without logging secrets. @param projects Project snapshots. @param uid Bound account. @param client Device-approved publisher. */
internal suspend fun observeCalendarFeeds(projects: Flow<List<Project>>, uid: String, client: CalendarSubscription) {
    val published = mutableMapOf<String, String>(); var prior = emptyList<Project>()
    projects.distinctUntilChanged().collectLatest { snapshot ->
        delay(1500)
        for (removed in prior.filter { old -> snapshot.none { it.id == old.id } && old.calendarEndpoint.isNotBlank() }) {
            if (client.approved(uid, removed.calendarEndpoint)) try { client.publish(removed, removed.calendarEndpoint, true, uid) } catch (error: Exception) { if (error is CancellationException) throw error }
        }
        prior = snapshot
        while (currentCoroutineContext().isActive) {
            for (project in snapshot.filter { it.calendarEndpoint.isNotBlank() && client.approved(uid, it.calendarEndpoint) }) {
                val payload = calendarPayload(project).toString()
                if (published[project.id] == payload) continue
                try { client.publish(project, project.calendarEndpoint, expectedUid = uid); published[project.id] = payload }
                catch (error: Exception) { if (error is CancellationException) throw error }
            }
            delay(60_000)
        }
    }
}
