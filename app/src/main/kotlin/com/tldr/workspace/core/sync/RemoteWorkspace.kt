package com.tldr.workspace.core.sync

import com.tldr.workspace.core.workspace.WorkspaceOwner
import kotlinx.coroutines.flow.Flow

/** Backend contract for storing one account's workspace document and its attachments. */
internal interface RemoteWorkspace {
    fun revisions(uid: String): Flow<String>
    suspend fun read(uid: String, known: ServerWorkspace?): ServerWorkspace?
    suspend fun publish(uid: String, previous: ServerWorkspace?, document: WorkspaceDocument, conflicts: Int): ServerWorkspace?
    suspend fun uploadNewAttachments(uid: String, owner: WorkspaceOwner, local: WorkspaceDocument, known: Set<String>)
    suspend fun restoreAttachments(uid: String, owner: WorkspaceOwner, document: WorkspaceDocument)
}
