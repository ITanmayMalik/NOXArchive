package com.tldr.workspace.feature.projects.data

import com.tldr.workspace.core.workspace.Transaction
import com.tldr.workspace.core.workspace.objects
import com.tldr.workspace.core.workspace.value
import org.json.JSONArray
import org.json.JSONObject

internal const val PERSONAL_DOCUMENTS_ID = "personal-documents"

/**
 * Resolves the portable personal-document bucket without counting it as a user project.
 * @return Stable personal document identity shared with web.
 */
internal fun Transaction.ensurePersonalDocuments(): String {
    if (!hasProject(PERSONAL_DOCUMENTS_ID)) addProject(JSONObject().put("id", PERSONAL_DOCUMENTS_ID)
        .put("kind", "personal-documents").put("name", "Personal docs").put("notes", JSONArray())
        .put("tasks", JSONArray()).put("sprints", JSONArray()))
    return PERSONAL_DOCUMENTS_ID
}

/**
 * Counts quota-bearing projects, excluding the reserved personal-document container.
 * @return Number of real project records.
 */
internal fun JSONArray.userProjectCount(): Int = objects().count { it.value("id") != PERSONAL_DOCUMENTS_ID }
