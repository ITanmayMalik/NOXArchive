package com.tldr.workspace.feature.projects.data

import com.tldr.workspace.feature.drafts.data.Conversation
import com.tldr.workspace.feature.notes.data.Note
import com.tldr.workspace.feature.work.data.Sprint
import com.tldr.workspace.feature.work.data.WorkActivity
import com.tldr.workspace.feature.work.data.WorkItem

internal data class Project(
    val id: String, val title: String, val notes: List<Note>, val tasks: List<WorkItem>,
    val sprints: List<Sprint>, val conversations: List<Conversation>, val hasVault: Boolean,
    val workActivity: List<WorkActivity> = emptyList(),
    val demo: Boolean = id == DEMO_ID,
    val vaultRevision: String = "",
    val kind: String = "project",
    val calendarEndpoint: String = "",
    val epics: List<com.tldr.workspace.feature.work.data.Epic> = emptyList(),
    val workTypes: List<String> = emptyList(),
    val profile: ProjectProfile = ProjectProfile(),
)

internal const val DEMO_ID = "demo-apollo"

/** @return Whether the record is personal document storage rather than a shared project. */
internal fun Project.isPersonalDocuments(): Boolean = id == PERSONAL_DOCUMENTS_ID && kind == "personal-documents"
