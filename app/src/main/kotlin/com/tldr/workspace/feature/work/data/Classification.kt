package com.tldr.workspace.feature.work.data

import com.tldr.workspace.core.workspace.Transaction
import com.tldr.workspace.core.workspace.items
import com.tldr.workspace.core.workspace.objects
import com.tldr.workspace.core.workspace.requireItem
import com.tldr.workspace.core.workspace.value
import java.util.UUID
import org.json.JSONArray
import org.json.JSONObject

/*
 * Stories, epics and custom types. They live where the website keeps them: the work type in
 * the record's `type`, and everything else in the record's `web` object, so both apps and any
 * backend that stores the workspace document see the same thing.
 */

internal const val STORY_TYPE = "Story"
internal const val BUG_TYPE = "Bug"
internal const val SUBTASK_TYPE = "Task"
internal const val MAX_CUSTOM_TYPES = 12
internal const val MAX_EPICS = 50
internal val EPIC_COLORS = listOf("green", "blue", "coral", "violet")

internal data class Epic(val id: String, val name: String, val color: String)

/** What a work item is: its type, the epic it belongs to and the story it sits under. */
internal data class Classification(val kind: String = STORY_TYPE, val epic: String = "", val parent: String = "")

/** @return The website-only fields of a record, creating the object when it is missing. */
internal fun JSONObject.web(): JSONObject = optJSONObject("web") ?: JSONObject().also { put("web", it) }

internal fun JSONObject.readEpics(): List<Epic> =
    optJSONObject("web")?.optJSONArray("epics")?.objects().orEmpty()
        .map { Epic(it.value("id"), it.value("name"), it.value("color").ifBlank { EPIC_COLORS.first() }) }

internal fun JSONObject.readCustomTypes(): List<String> {
    val list = optJSONObject("web")?.optJSONArray("workTypes") ?: return emptyList()
    return (0 until list.length()).map { list.optString(it) }.filter(String::isNotBlank)
}

/** @return Types a project offers for a top-level item, keeping the item's current one selectable. */
internal fun workTypes(custom: List<String>, current: String = ""): List<String> {
    val all = listOf(STORY_TYPE, BUG_TYPE) + custom
    return if (current.isBlank() || all.any { it.equals(current, ignoreCase = true) }) all else all + current
}

private fun label(value: String) = value.trim().replace(Regex("\\s+"), " ")

/**
 * Sets a work item's type, epic and story. A task under a story is always a Task and takes the story's epic.
 * @param projectId Owning project.
 * @param taskId Item to classify.
 * @param wanted Requested classification; unknown values fall back safely.
 */
internal fun Transaction.classify(projectId: String, taskId: String, wanted: Classification) {
    val project = project(projectId)
    val tasks = project.items("tasks")
    val task = tasks.requireItem(taskId)
    val hasChildren = tasks.objects().any { it.optJSONObject("web").value("parent") == taskId }
    val story = tasks.objects().firstOrNull {
        it.value("id") == wanted.parent && wanted.parent != taskId && it.optJSONObject("web").value("parent").isEmpty()
    }.takeUnless { hasChildren }
    val web = task.web()
    if (story != null) {
        task.put("type", SUBTASK_TYPE)
        web.put("parent", wanted.parent).put("epic", story.optJSONObject("web").value("epic"))
    } else {
        val current = task.value("type")
        val allowed = workTypes(project.readCustomTypes(), current)
        task.put("type", allowed.firstOrNull { it.equals(wanted.kind, ignoreCase = true) } ?: STORY_TYPE)
        val epic = wanted.epic.takeIf { id -> project.readEpics().any { it.id == id } }.orEmpty()
        web.put("parent", "").put("epic", epic)
        tasks.objects().filter { it.optJSONObject("web").value("parent") == taskId }.forEach { it.web().put("epic", epic) }
    }
    web.put("type", task.value("type"))
}

/** Creates an epic, a named group of related work. @return Its ID. */
internal fun Transaction.createEpic(projectId: String, name: String, color: String = ""): String {
    val project = project(projectId)
    val title = label(name)
    require(title.length in 1..60) { "Enter an epic name of 1 to 60 characters." }
    val existing = project.readEpics()
    require(existing.none { it.name.equals(title, ignoreCase = true) }) { "An epic with that name already exists." }
    require(existing.size < MAX_EPICS) { "A project can have up to $MAX_EPICS epics." }
    val web = project.web()
    val epics = web.optJSONArray("epics") ?: JSONArray().also { web.put("epics", it) }
    val id = UUID.randomUUID().toString()
    epics.put(JSONObject().put("id", id).put("name", title)
        .put("color", color.takeIf { it in EPIC_COLORS } ?: EPIC_COLORS[existing.size % EPIC_COLORS.size]))
    return id
}

/** Deletes an epic; its work items stay and are unlinked. */
internal fun Transaction.deleteEpic(projectId: String, epicId: String) {
    val project = project(projectId)
    val epics = project.web().optJSONArray("epics") ?: return
    (0 until epics.length()).firstOrNull { epics.optJSONObject(it).value("id") == epicId }?.let(epics::remove)
    project.items("tasks").objects().filter { it.optJSONObject("web").value("epic") == epicId }
        .forEach { it.web().put("epic", "") }
}

internal fun Transaction.addWorkType(projectId: String, name: String) {
    val project = project(projectId)
    val title = label(name)
    require(title.length in 1..24) { "Enter a type name of 1 to 24 characters." }
    val custom = project.readCustomTypes()
    require((workTypes(custom) + SUBTASK_TYPE).none { it.equals(title, ignoreCase = true) }) { "That type already exists." }
    require(custom.size < MAX_CUSTOM_TYPES) { "A project can have up to $MAX_CUSTOM_TYPES custom types." }
    project.web().put("workTypes", JSONArray(custom + title))
}

/** Removes a custom type; its items become stories so nothing is lost. */
internal fun Transaction.removeWorkType(projectId: String, name: String) {
    val project = project(projectId)
    project.web().put("workTypes", JSONArray(project.readCustomTypes().filterNot { it.equals(name, ignoreCase = true) }))
    project.items("tasks").objects().filter { it.value("type").equals(name, ignoreCase = true) }.forEach {
        it.put("type", STORY_TYPE)
        it.web().put("type", STORY_TYPE)
    }
}
