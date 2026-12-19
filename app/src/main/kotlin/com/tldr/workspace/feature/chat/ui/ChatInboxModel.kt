package com.tldr.workspace.feature.chat.ui

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.tldr.workspace.feature.chat.data.ChatIdentity
import com.tldr.workspace.feature.chat.data.ChatLink
import com.tldr.workspace.feature.chat.data.ChatRepository
import com.tldr.workspace.feature.chat.data.ChatContact
import com.tldr.workspace.feature.chat.data.UserChatState
import com.tldr.workspace.feature.chat.data.ConversationInvite
import com.tldr.workspace.feature.chat.data.InviteBox
import com.tldr.workspace.feature.chat.data.SocialRepository
import com.tldr.workspace.feature.chat.data.lookupUsernames
import com.tldr.workspace.feature.chat.data.directDirectory
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update

/** Owns the account's chat subscriptions and invite redemption outside the UI. */
internal class ChatInboxModel(
    private val repository: ChatRepository, private val uid: String, private val username: String = "",
    private val social: SocialRepository = SocialRepository(),
) : ViewModel() {
    private val attempt = MutableStateFlow(0)
    private val showDirects = MutableStateFlow(false)
    @OptIn(ExperimentalCoroutinesApi::class)
    val links = attempt.flatMapLatest { repository.links(uid) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), null as Result<List<ChatLink>>?)

    @OptIn(ExperimentalCoroutinesApi::class)
    val directory = combine(links, showDirects, attempt) { result, active, _ -> result?.getOrNull()?.takeIf { active } }
        .flatMapLatest { spaces -> if (spaces == null) flowOf(null) else repository.directDirectory(uid, spaces) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), null)

    /** Pending invitations by username; empty while loading or when the account has none. */
    @OptIn(ExperimentalCoroutinesApi::class)
    val invites = attempt.flatMapLatest { social.invites(uid) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), null as Result<InviteBox>?)

    @OptIn(ExperimentalCoroutinesApi::class)
    val chatStates = attempt.flatMapLatest { repository.chatStates(uid) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), null as Result<Map<String, UserChatState>>?)

    /**
     * Restricts roster and DM listeners to the visible Direct Messages tab.
     * @param active Whether the DM list is visible.
     */
    fun observeDirects(active: Boolean) { showDirects.value = active }

    /**
     * Archives or unarchives a conversation on the signed-in user's account only.
     * @param spaceId Project chat space ID.
     * @param directId Direct thread ID, or null for the project group chat.
     * @param archived Whether to archive the thread.
     */
    suspend fun setArchived(spaceId: String, directId: String?, archived: Boolean) =
        repository.setArchived(uid, spaceId, directId, archived)

    /**
     * Deletes/clears a conversation on the signed-in user's account only.
     * @param spaceId Project chat space ID.
     * @param directId Direct thread ID, or null for the project group chat.
     */
    suspend fun deleteForMe(spaceId: String, directId: String?) =
        repository.deleteForMe(uid, spaceId, directId)

    /**
     * Opens or creates a private conversation between authorized project members.
     * @param identity Signed-in participant.
     * @param contact Current project member to message.
     * @return Private conversation ID.
     */
    suspend fun openDirect(identity: ChatIdentity, contact: ChatContact): String =
        contact.direct ?: repository.openDirect(contact.space, identity.uid, contact.uid)

    /**
     * Enables a shared project chat and seats the local project owner.
     * @param identity Signed-in project owner.
     * @param projectId Local project ID.
     * @param title Project title shared with members.
     * @return Shared project chat ID.
     */
    suspend fun enableProjectChat(identity: ChatIdentity, projectId: String, title: String): String =
        repository.createSpace(identity, projectId, title)

    /** Sends a direct message invitation to an exact username. */
    suspend fun inviteByName(handle: String): String = social.inviteDirect(uid, username, handle).message

    /**
     * Creates a standalone group and invites each listed username, up to 20.
     * @return Group chat ID.
     */
    suspend fun createGroup(name: String, people: String): String {
        val handles = lookupUsernames(people)
        require(handles.size <= 20) { "Send up to 20 invitations at a time." }
        val id = social.createGroup(uid, username, name)
        handles.forEach { runCatching { social.inviteGroup(uid, username, id, it) } }
        return id
    }

    /** Accepts an invitation and returns it so the caller can open the conversation. */
    suspend fun accept(invite: ConversationInvite): ConversationInvite = social.accept(uid, invite.id)

    /** Declines or cancels an invitation. */
    suspend fun respond(invite: ConversationInvite, status: String) = social.respond(invite.id, status)

    /** Reconnects the chat directory after a subscription failure. */
    fun retry() { attempt.update { it + 1 } }

    /**
     * Redeems the invitation using the current member identity.
     * @param identity Signed-in member redeeming the code.
     * @param code Project invitation code.
     * @param ownedIds Private projects already counted toward the limit.
     * @return Shared project ID opened after joining.
     */
    suspend fun join(identity: ChatIdentity, code: String, ownedIds: List<String>): String = repository.join(identity, code, ownedIds)
}
