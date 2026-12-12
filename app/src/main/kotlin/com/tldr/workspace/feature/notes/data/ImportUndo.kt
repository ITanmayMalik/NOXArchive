package com.tldr.workspace.feature.notes.data

import com.tldr.workspace.core.workspace.Transaction
import com.tldr.workspace.core.workspace.items
import com.tldr.workspace.core.workspace.objects
import com.tldr.workspace.core.workspace.value
import com.tldr.workspace.core.workspace.removeItem
import org.json.JSONObject
import java.util.UUID

internal data class ImportUndo(val key: String, val projectId: String, val notes: Map<String, String>, val tasks: Map<String, String>)

/**
 * Captures only records inserted by this import, independently of unrelated project changes.
 * @param projectId Destination project.
 * @param previousNoteIds Notes already present before import.
 * @param taskIds Work items inserted in the same import.
 * @return Reversible batch snapshot.
 */
internal fun Transaction.importUndo(projectId: String, previousNoteIds: Set<String>, taskIds: Set<String>): ImportUndo {
    val project = project(projectId)
    val notes = project.items("notes").objects().filter { it.value("id") !in previousNoteIds }.associate { it.value("id") to it.toString() }
    val tasks = project.items("tasks").objects().filter { it.value("id") in taskIds }.associate { it.value("id") to it.toString() }
    return ImportUndo(UUID.randomUUID().toString(), projectId, notes, tasks)
}

/**
 * Removes an unchanged imported batch atomically, preserving every unrelated or edited record.
 * @param batch Expected imported records.
 */
internal fun Transaction.undoImport(batch: ImportUndo) {
    val project = project(batch.projectId)
    for ((kind, expected) in listOf("notes" to batch.notes, "tasks" to batch.tasks)) {
        val records = project.items(kind).objects().associateBy { it.value("id") }
        require(expected.all { (id, snapshot) -> sameJson(records[id], JSONObject(snapshot)) }) {
            "Imported content has changed. Undo is no longer available."
        }
    }
    batch.notes.keys.forEach { project.items("notes").removeItem(it) }
    batch.tasks.keys.forEach { project.items("tasks").removeItem(it) }
}

/**
 * Compares structured records without depending on JSON object key order.
 * @param left Current value.
 * @param right Expected value.
 * @return Whether both complete values match.
 */
private fun sameJson(left: Any?, right: Any?): Boolean = when {
    left is JSONObject && right is JSONObject -> {
        val keys = left.keys().asSequence().toSet()
        keys == right.keys().asSequence().toSet() && keys.all { sameJson(left.opt(it), right.opt(it)) }
    }
    left is org.json.JSONArray && right is org.json.JSONArray ->
        left.length() == right.length() && (0 until left.length()).all { sameJson(left.opt(it), right.opt(it)) }
    else -> left == right
}
