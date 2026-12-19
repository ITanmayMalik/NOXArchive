package com.tldr.workspace.feature.chat.data

import com.google.firebase.Timestamp
import com.google.firebase.firestore.CollectionReference
import com.google.firebase.firestore.DocumentReference
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.MetadataChanges
import com.google.firebase.firestore.Query
import com.google.firebase.firestore.SetOptions
import com.google.firebase.firestore.Source
import com.tldr.workspace.core.sync.ContextFirestore
import com.tldr.workspace.feature.account.data.profilePhotoDocument
import java.time.Instant
import java.util.Date
import java.util.Locale
import java.util.UUID
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.emitAll
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.tasks.await
import com.tldr.workspace.core.backend.PageCursor

private const val PAGE_SIZE = 40

/** Drives project membership and real-time conversations through Firestore. */
@Singleton
internal class FirebaseChatRepository @Inject constructor(private val access: com.tldr.workspace.feature.projects.data.FirebaseProjectAccessRepository,
    private val accountPlans: com.tldr.workspace.feature.account.data.FirebaseAccountPlanRepository) : ChatRepository {
    private val database get() = ContextFirestore.database

    /**
     * Observes the current account's joined chats.
     * @param uid Signed-in Firebase ID.
     * @return Project chat links and any subscription failure.
     */
    @OptIn(ExperimentalCoroutinesApi::class)
    override fun links(uid: String): Flow<Result<List<ChatLink>>> = linksFor(uid).limit(100).observe { documents ->
        documents.mapNotNull(DocumentSnapshot::toLink).sortedBy { it.title.lowercase() }
    }.flatMapLatest { result ->
        val links = result.getOrElse { return@flatMapLatest flowOf(Result.failure(it)) }
        if (links.isEmpty()) flowOf(Result.success(emptyList()))
        else combine(links.map(::visibleLink)) { active ->
            active.firstOrNull { it.isFailure }?.exceptionOrNull()?.let { Result.failure(it) }
                ?: Result.success(active.mapNotNull { it.getOrNull() })
        }
    }

    /**
     * Observes access to one chat, including membership removal.
     * @param uid Signed-in Firebase ID.
     * @param spaceId Shared project chat ID.
     * @return The account's link, which is null before setup or after removal.
     */
    @OptIn(ExperimentalCoroutinesApi::class)
    override fun link(uid: String, spaceId: String): Flow<Result<ChatLink?>> = rawLink(uid, spaceId).flatMapLatest { result ->
        val link = result.getOrElse { return@flatMapLatest flowOf(Result.failure(it)) }
        if (link == null) flowOf(Result.success(null)) else visibleLink(link)
    }

    /**
     * Observes a private membership index entry before project closure is applied.
     * @param uid Signed-in Firebase ID.
     * @param spaceId Shared chat ID.
     * @return The link, if one is stored.
     */
    private fun rawLink(uid: String, spaceId: String): Flow<Result<ChatLink?>> = callbackFlow {
        val registration = linksFor(uid).document(spaceId).addSnapshotListener(MetadataChanges.INCLUDE) { value, error ->
            if (error != null) trySend(Result.failure(error))
            else if (value != null && (value.exists() || !value.metadata.isFromCache || value.metadata.hasPendingWrites())) {
                trySend(runCatching { value.toLink() })
            }
        }
        awaitClose { registration.remove() }
    }

    /**
     * Excludes links to closed or revoked projects and enriches accessible links with latest activity.
     * @param link Existing member link.
     * @return Visible link or null after closure/revocation.
     */
    private fun visibleLink(link: ChatLink): Flow<Result<ChatLink?>> =
        combine(access.closed(link.id), spaceActivity(link.id)) { closedResult, activityResult ->
            val closedError = closedResult.exceptionOrNull()
            val activityError = activityResult.exceptionOrNull()
            if (closedError.isPermissionDenied() || activityError.isPermissionDenied()) {
                return@combine Result.success(null)
            }
            closedError?.let { return@combine Result.failure(it) }
            activityError?.let { return@combine Result.failure(it) }
            if (closedResult.getOrThrow()) Result.success(null)
            else {
                val activity = activityResult.getOrNull()
                Result.success(link.copy(lastMessageAt = activity?.first, lastSender = activity?.second))
            }
        }

    /**
     * Observes the latest message timestamp and sender on a project chat space.
     * @param spaceId Shared chat ID.
     * @return Latest activity pair when the space exists, or null when absent.
     */
    private fun spaceActivity(spaceId: String): Flow<Result<Pair<Instant?, String?>?>> = callbackFlow {
        val registration = space(spaceId).addSnapshotListener(MetadataChanges.INCLUDE) { value, error ->
            if (error != null) trySend(Result.failure(error))
            else if (value != null && (value.exists() || !value.metadata.isFromCache)) {
                val activity = if (!value.exists()) null else {
                    val at = value.getTimestamp("lastMessageAt", DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)?.toDate()?.toInstant()
                    val sender = value.getString("lastSender")
                    at to sender
                }
                trySend(Result.success(activity))
            }
        }
        awaitClose { registration.remove() }
    }

    /**
     * Enables a project's shared chat once and seats its owner.
     * @param identity Account enabling chat.
     * @param projectId Local project this chat belongs to.
     * @param title Display title shared with members.
     * @return Shared chat ID.
     */
    override suspend fun createSpace(identity: ChatIdentity, projectId: String, title: String): String {
        val id = projectChatId(identity.uid, projectId)
        val link = linksFor(identity.uid).document(id)
        val name = title.trim().take(120)
        require(name.isNotBlank())
        database.runTransaction { transaction ->
            require(!transaction.get(access.closure(id)).exists()) { "This project was deleted." }
            if (!transaction.get(link).exists()) {
                val photo = transaction.get(profilePhotoDocument(identity.uid)).getString("photo")
                val writeSlot = accountPlans.projectSlotWrite(transaction, identity.uid, id)
                writeSlot()
                transaction.set(space(id), mapOf("title" to name, "ownerUid" to identity.uid, "createdAt" to FieldValue.serverTimestamp()))
                transaction.set(member(id, identity.uid), memberRecord(identity, true, null, photo))
                transaction.set(link, linkRecord(name, true))
            }
            id
        }.await()
        return id
    }

    /**
     * Creates an expiring invitation restricted to one verified email address.
     * @param spaceId Chat the owner is inviting someone to.
     * @param email The account address the recipient signs in with.
     * @return Single-use invite code.
     */
    override suspend fun createInvite(spaceId: String, email: String): String {
        accountPlans.requireFeature("invitations")
        val limits = com.tldr.workspace.feature.account.data.planLimits(accountPlans.plan(com.google.firebase.auth.FirebaseAuth.getInstance().currentUser?.uid))
        limits.members?.let { most ->
            val seated = space(spaceId).collection("members").limit(most + 1L).get(Source.SERVER).await().size()
            require(seated < most) { "${limits.name} allows $most people per project, including the owner." }
        }
        val address = email.trim().lowercase(Locale.ROOT)
        require(address.length in 3..254 && address.contains('@')) { "Enter the teammate's sign-in email." }
        val title = requireNotNull(space(spaceId).get(Source.SERVER).await().getString("title"))
        val code = UUID.randomUUID().toString()
        val expiry = Timestamp(Date(System.currentTimeMillis() + 6L * 24L * 60L * 60L * 1000L))
        invite(code).set(
            mapOf("spaceId" to spaceId, "title" to title, "email" to address, "expiresAt" to expiry, "usedBy" to null)
        ).await()
        return code
    }

    /**
     * Redeems a target-bound code and creates membership and the account's chat link atomically.
     * @param identity The invitee's authenticated account.
     * @param code Invitation code received from the owner.
     * @param ownedIds Private projects already owned by this account.
     * @return Joined chat ID.
     */
    override suspend fun join(identity: ChatIdentity, code: String, ownedIds: List<String>): String {
        val normalized = requireNotNull(parseInviteCode(code)) { "Enter a valid invite code or link." }
        val reference = invite(normalized)
        val target = requireNotNull(reference.get(Source.SERVER).await().getString("spaceId"))
        accountPlans.requireProjectCapacity(ownedIds, target)
        return database.runTransaction { transaction ->
            val current = transaction.get(reference)
            val id = requireNotNull(current.getString("spaceId")) { "That invitation is unavailable." }
            val link = linksFor(identity.uid).document(id)
            if (transaction.get(link).exists()) return@runTransaction id
            require(current.getString("usedBy") == null) { "That code has already been used." }
            require(current.getTimestamp("expiresAt")?.toDate()?.after(Date()) == true) { "That invitation expired." }
            val title = requireNotNull(current.getString("title"))
            val photo = transaction.get(profilePhotoDocument(identity.uid)).getString("photo")
            val writeSlot = accountPlans.projectSlotWrite(transaction, identity.uid, id)
            writeSlot()
            transaction.update(reference, "usedBy", identity.uid)
            transaction.set(member(id, identity.uid), memberRecord(identity, false, normalized, photo))
            transaction.set(link, linkRecord(title, false))
            id
        }.await()
    }

    /**
     * Observes the participant list for a project chat.
     * @param spaceId Shared chat ID.
     * @return Participants in display order.
     */
    override fun members(spaceId: String): Flow<Result<List<ChatMember>>> =
        memberPages(spaceId).map { result -> result.map { members -> members.sortedBy { it.name.lowercase() } } }

    /**
     * Follows bounded pages of a project's roster and refreshes later pages after membership changes.
     * @param spaceId Shared chat ID.
     * @param after Last member on the previous page.
     * @return Members from this page onward.
     */
    @OptIn(ExperimentalCoroutinesApi::class)
    private fun memberPages(spaceId: String, after: DocumentSnapshot? = null): Flow<Result<List<ChatMember>>> =
        space(spaceId).collection("members").limit(100).let { query ->
            if (after == null) query else query.startAfter(after)
        }.observe { it }.flatMapLatest { result ->
            val documents = result.getOrElse { return@flatMapLatest flowOf(Result.failure(it)) }
            val members = documents.mapNotNull { member ->
                member.getString("name")?.let { ChatMember(member.id, it, member.getBoolean("owner") == true, member.getString("photo")) }
            }
            if (documents.size < 100) flowOf(Result.success(members))
            else memberPages(spaceId, documents.last()).map { later -> later.map { members + it } }
        }

    /**
     * Removes a member's chat access and joined-chat entry together.
     * @param spaceId Shared chat being left or managed.
     * @param uid Member leaving or being removed by the owner.
     */
    override suspend fun removeMember(spaceId: String, uid: String) {
        val membership = member(spaceId, uid)
        database.runTransaction { transaction ->
            if (transaction.get(membership).exists()) {
                transaction.delete(membership)
                transaction.delete(linksFor(uid).document(spaceId))
            }
            Unit
        }.await()
    }

    /**
     * Lists private conversations containing the active account.
     * @param spaceId Project the conversations belong to.
     * @param uid Signed-in Firebase ID.
     * @return Direct chats visible to this member.
     */
    override fun directs(spaceId: String, uid: String): Flow<Result<List<DirectChat>>> =
        paidMessages("direct", space(spaceId).collection("direct").whereArrayContains("participants", uid).limit(100).observe { documents ->
            documents.mapNotNull { document ->
                val other = (document.get("participants") as? List<*>)?.firstOrNull { it != uid } as? String
                val at = document.getTimestamp("lastMessageAt", DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)?.toDate()?.toInstant()
                val sender = document.getString("lastSender")
                other?.let { DirectChat(document.id, it, at, sender) }
            }
        })

    /**
     * Observes per-user archive and delete-for-me timestamps across all threads.
     * @param uid Signed-in Firebase ID.
     * @return Map keyed by [chatStateId].
     */
    override fun chatStates(uid: String): Flow<Result<Map<String, UserChatState>>> =
        statesFor(uid).limit(200).observe { documents ->
            documents.mapNotNull { document -> document.toChatState()?.let { document.id to it } }.toMap()
        }

    /**
     * Observes this account's archive/delete state for one group or direct thread.
     * @param uid Signed-in Firebase ID.
     * @param spaceId Shared project chat ID.
     * @param directId Direct thread ID, or null for the project group.
     * @return Per-user thread state, or null when never archived or cleared.
     */
    override fun chatState(uid: String, spaceId: String, directId: String?): Flow<Result<UserChatState?>> = callbackFlow {
        val registration = statesFor(uid).document(chatStateId(spaceId, directId))
            .addSnapshotListener(MetadataChanges.INCLUDE) { value, error ->
                if (error != null) trySend(Result.failure(error))
                else if (value != null && (value.exists() || !value.metadata.isFromCache || value.metadata.hasPendingWrites())) {
                    trySend(runCatching { value.toChatState() })
                }
            }
        awaitClose { registration.remove() }
    }

    /**
     * Archives or unarchives a thread on the signed-in user's account only.
     * @param uid Signed-in Firebase ID.
     * @param spaceId Shared project chat ID.
     * @param directId Direct thread ID, or null for the project group.
     * @param archived Whether the thread is archived.
     */
    override suspend fun setArchived(uid: String, spaceId: String, directId: String?, archived: Boolean) {
        val reference = statesFor(uid).document(chatStateId(spaceId, directId))
        database.runTransaction { transaction ->
            val current = transaction.get(reference)
            val deletedAt = if (current.exists()) current.get("deletedAt") else null
            transaction.set(
                reference,
                mapOf(
                    "spaceId" to spaceId,
                    "directId" to directId.orEmpty(),
                    "archivedAt" to if (archived) FieldValue.serverTimestamp() else null,
                    "deletedAt" to deletedAt,
                ),
            )
            Unit
        }.await()
    }

    /**
     * Clears and hides a thread for the signed-in user only.
     * Other members retain their history, and any subsequent message reopens the thread for this user.
     * @param uid Signed-in Firebase ID.
     * @param spaceId Shared project chat ID.
     * @param directId Direct thread ID, or null for the project group.
     */
    override suspend fun deleteForMe(uid: String, spaceId: String, directId: String?) {
        statesFor(uid).document(chatStateId(spaceId, directId)).set(
            mapOf(
                "spaceId" to spaceId,
                "directId" to directId.orEmpty(),
                "archivedAt" to null,
                "deletedAt" to FieldValue.serverTimestamp(),
            ),
        ).await()
    }

    /**
     * Opens or creates the unique DM between two project members.
     * @param spaceId Shared project chat ID.
     * @param uid Signed-in participant.
     * @param peer Intended recipient.
     * @return Private conversation ID.
     */
    override suspend fun openDirect(spaceId: String, uid: String, peer: String): String {
        accountPlans.requireFeature("directMessages")
        accountPlans.requireDirectPeer(peer)
        require(uid != peer)
        val id = directChatId(uid, peer)
        val reference = space(spaceId).collection("direct").document(id)
        return database.runTransaction { transaction ->
            if (!transaction.get(reference).exists()) {
                transaction.set(reference, mapOf("participants" to listOf(uid, peer).sorted(), "createdAt" to FieldValue.serverTimestamp()))
            }
            id
        }.await()
    }

    /**
     * Observes recent messages and the delivery state of local writes.
     * @param spaceId Shared project chat ID.
     * @param directId Private conversation ID, or null for the group.
     * @return Newest page of messages in reading order.
     */
    override fun messages(spaceId: String, directId: String?): Flow<Result<ChatPage>> =
        paidMessages(directId, thread(spaceId, directId).orderBy("sentAt", Query.Direction.DESCENDING).limit(PAGE_SIZE.toLong())
            .observe { it.toPage() })

    /**
     * Loads the previous page without maintaining a listener on old messages.
     * @param spaceId Shared project chat ID.
     * @param directId Private conversation ID, or null for the group.
     * @param before Cursor of the oldest displayed message.
     * @return The previous page of messages.
     */
    override suspend fun older(spaceId: String, directId: String?, before: PageCursor): ChatPage =
        thread(spaceId, directId).orderBy("sentAt", Query.Direction.DESCENDING).startAfter(before as DocumentSnapshot)
            .limit(PAGE_SIZE.toLong()).get(Source.SERVER).await().documents.toPage()

    /**
     * Creates one text message using a unique write ID, server time, and activity metadata.
     * @param spaceId Shared project chat ID.
     * @param directId Private conversation ID, or null for the group.
     * @param uid Authenticated sender.
     * @param body Message to send.
     * @param replyTo Optional message quote being replied to.
     */
    override suspend fun send(spaceId: String, directId: String?, uid: String, body: String, replyTo: MessageReply?) {
        if (directId != null) {
            accountPlans.requireFeature("directMessages")
            directId.split("~").firstOrNull { it != uid }?.let { accountPlans.requireDirectPeer(it) }
        }
        val content = body.trim()
        require(content.isNotEmpty() && content.length <= CHAT_BODY_LIMIT)
        val payload = buildMap<String, Any> {
            put("sender", uid)
            put("body", content)
            put("sentAt", FieldValue.serverTimestamp())
            if (replyTo != null) {
                val preview = replyTo.preview.trim().take(160)
                if (replyTo.messageId.isNotBlank() && replyTo.sender.isNotBlank() && preview.isNotEmpty()) {
                    put("replyToId", replyTo.messageId)
                    put("replyToSender", replyTo.sender)
                    put("replyToPreview", preview)
                }
            }
        }
        val container = if (directId == null) space(spaceId) else space(spaceId).collection("direct").document(directId)
        database.batch().apply {
            set(thread(spaceId, directId).document(UUID.randomUUID().toString()), payload)
            update(container, mapOf("lastMessageAt" to FieldValue.serverTimestamp(), "lastSender" to uid))
        }.commit().await()
    }

    /**
     * Marks a message sent by this account as unsent and removes its text for all participants.
     * @param spaceId Shared project chat ID.
     * @param directId Private conversation ID, or null for the group.
     * @param messageId Message document ID.
     */
    override suspend fun unsend(spaceId: String, directId: String?, messageId: String) {
        thread(spaceId, directId).document(messageId).update(
            mapOf(
                "body" to "",
                "unsent" to true,
                "unsentAt" to FieldValue.serverTimestamp(),
                "image" to FieldValue.delete(),
                "replyToId" to FieldValue.delete(),
                "replyToSender" to FieldValue.delete(),
                "replyToPreview" to FieldValue.delete(),
            ),
        ).await()
    }

    /**
     * Observes typing indicators and read markers for a group or direct thread.
     * @param spaceId Shared project chat ID.
     * @param directId Private conversation ID, or null for the group.
     * @return Live map of participant UID to [ThreadPresence].
     */
    override fun presence(spaceId: String, directId: String?): Flow<Result<Map<String, ThreadPresence>>> =
        presenceCollection(spaceId, directId)
            .limit(if (directId == null) 100L else 2L)
            .observe { documents ->
                documents.associate { document ->
                    val typingAt = document.getTimestamp("typingAt", DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                        ?.toDate()?.toInstant()
                    val readAt = document.getTimestamp("readAt", DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                        ?.toDate()?.toInstant()
                    document.id to ThreadPresence(document.id, typingAt, readAt)
                }
            }

    /**
     * Publishes or clears the signed-in user's typing indicator in the active thread.
     * @param spaceId Shared project chat ID.
     * @param directId Private conversation ID, or null for the group.
     * @param uid Signed-in user UID.
     * @param typing Whether the user is actively composing.
     */
    override suspend fun setTyping(spaceId: String, directId: String?, uid: String, typing: Boolean) {
        presenceCollection(spaceId, directId).document(uid).set(
            mapOf("typingAt" to if (typing) FieldValue.serverTimestamp() else null),
            SetOptions.merge(),
        ).await()
    }

    /**
     * Records the signed-in user's latest read position in the active thread.
     * @param spaceId Shared project chat ID.
     * @param directId Private conversation ID, or null for the group.
     * @param uid Signed-in user UID.
     */
    override suspend fun markRead(spaceId: String, directId: String?, uid: String) {
        presenceCollection(spaceId, directId).document(uid).set(
            mapOf("readAt" to FieldValue.serverTimestamp()),
            SetOptions.merge(),
        ).await()
    }

    /**
     * Delivers a member's request to the project's current owner in a private conversation.
     * @param spaceId Shared project ID.
     * @param uid Signed-in member.
     * @param body Message to deliver.
     */
    override suspend fun sendToOwner(spaceId: String, uid: String, body: String) {
        if (accountPlans.plan(com.google.firebase.auth.FirebaseAuth.getInstance().currentUser?.uid) == "free") { send(spaceId, null, uid, body); return }
        val owner = checkNotNull(space(spaceId).get(Source.SERVER).await().getString("ownerUid"))
        val direct = openDirect(spaceId, uid, owner)
        send(spaceId, direct, uid, body)
    }

    /**
     * Blocks a private-message listener before cached or server content can be displayed to a Free account.
     * @param directId Non-null for a private-message stream.
     * @param source Lazy Firestore subscription.
     * @return Authorized content or the account-plan error.
     */
    private fun <T> paidMessages(directId: String?, source: Flow<Result<T>>): Flow<Result<T>> = flow {
        try {
            if (directId != null) accountPlans.requireFeature("directMessages")
            emitAll(source)
        } catch (error: Exception) {
            if (error is CancellationException) throw error
            emit(Result.failure(error))
        }
    }

    /**
     * Resolves the metadata document for a shared chat.
     * @param id Shared chat ID.
     * @return Firestore document reference.
     */
    private fun space(id: String): DocumentReference = database.collection("contextChatSpaces").document(id)

    /**
     * Resolves the membership record that grants access.
     * @param id Shared chat ID.
     * @param uid Firebase account ID.
     * @return Membership document reference.
     */
    private fun member(id: String, uid: String): DocumentReference = space(id).collection("members").document(uid)

    /**
     * Resolves an account-private index of joined chats.
     * @param uid Firebase account ID.
     * @return Collection of that account's chat links.
     */
    private fun linksFor(uid: String): CollectionReference =
        database.collection("contextAccounts").document(uid).collection("chatLinks")

    /**
     * Resolves an account-private index of archived/deleted thread states.
     * @param uid Firebase account ID.
     * @return Collection of per-thread states.
     */
    private fun statesFor(uid: String): CollectionReference =
        database.collection("contextAccounts").document(uid).collection("chatStates")

    /**
     * Resolves a single invitation by code.
     * @param code Opaque invitation code.
     * @return Invitation document reference.
     */
    private fun invite(code: String): DocumentReference = database.collection("contextChatInvites").document(code)

    /**
     * Resolves the message collection for a group or DM.
     * @param id Shared chat ID.
     * @param directId Private conversation ID, or null for the group.
     * @return The selected message collection.
     */
    private fun thread(id: String, directId: String?): CollectionReference =
        if (directId == null) space(id).collection("groupMessages")
        else space(id).collection("direct").document(directId).collection("directMessages")

    /**
     * Resolves the presence collection for a group or DM.
     * @param id Shared chat ID.
     * @param directId Private conversation ID, or null for the group.
     * @return The selected presence collection.
     */
    private fun presenceCollection(id: String, directId: String?): CollectionReference =
        if (directId == null) space(id).collection("groupPresence")
        else space(id).collection("direct").document(directId).collection("directPresence")

    /**
     * Keeps this member's stored display label in sync across active project chats after display name
     * changes or username fallback updates.
     * @param identity Signed-in user's current resolved chat identity.
     */
    override suspend fun syncMemberNames(identity: ChatIdentity) {
        val target = identity.name.trim().take(120)
        if (target.isBlank()) return
        val spaceIds = try {
            linksFor(identity.uid).limit(100).get().await().documents.map { it.id }
        } catch (error: Exception) {
            if (error is CancellationException) throw error
            return
        }
        for (spaceId in spaceIds) {
            try {
                val ref = member(spaceId, identity.uid)
                val current = ref.get().await()
                if (current.exists() && current.getString("name") != target) {
                    ref.update("name", target).await()
                }
            } catch (error: Exception) {
                if (error is CancellationException) throw error
            }
        }
    }
}

/**
 * Subscribes to a bounded query and stops the listener with the collector.
 * @param decode Converts the received documents into feature records.
 * @return Lifecycle-friendly stream of snapshots and errors.
 */
internal fun <T> Query.observe(decode: (List<DocumentSnapshot>) -> T): Flow<Result<T>> = callbackFlow {
    val registration = addSnapshotListener(MetadataChanges.INCLUDE) { value, error ->
        if (error != null) trySend(Result.failure(error))
        else if (value != null) trySend(runCatching { decode(value.documents) })
    }
    awaitClose { registration.remove() }
}

/**
 * Builds the protected participant record for a new member.
 * @param identity Member's active account.
 * @param owner Whether the account is the project chat owner.
 * @param inviteCode Code used by an invited member.
 * @param photo Current canonical profile thumbnail, if configured.
 * @return Firestore membership fields.
 */
private fun memberRecord(identity: ChatIdentity, owner: Boolean, inviteCode: String?, photo: String?): Map<String, Any?> =
    mapOf("name" to identity.name.trim().take(120).ifBlank { "NOX Archive user" }, "owner" to owner,
        "inviteCode" to inviteCode, "joinedAt" to FieldValue.serverTimestamp(), "photo" to photo)

/**
 * Builds a private navigation entry for a joined chat.
 * @param title Display title of the chat.
 * @param owner Whether the member created the chat.
 * @return Firestore link fields.
 */
private fun linkRecord(title: String, owner: Boolean): Map<String, Any> =
    mapOf("title" to title, "owner" to owner, "joinedAt" to FieldValue.serverTimestamp())

/**
 * Reads a private link from its Firestore snapshot.
 * @return Chat link, or null when absent.
 */
private fun DocumentSnapshot.toLink(): ChatLink? =
    getString("title")?.let { ChatLink(id, it, getBoolean("owner") == true, kind = getString("kind") ?: "project") }

/**
 * Reads per-user archive/delete state from its Firestore snapshot.
 * @return Thread state, or null when absent.
 */
private fun DocumentSnapshot.toChatState(): UserChatState? {
    val spaceId = getString("spaceId") ?: return null
    val directId = getString("directId")?.ifEmpty { null }
    val archivedAt = getTimestamp("archivedAt", DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)?.toDate()?.toInstant()
    val deletedAt = getTimestamp("deletedAt", DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)?.toDate()?.toInstant()
    return UserChatState(spaceId, directId, archivedAt, deletedAt)
}

/**
 * Converts documents fetched newest first into a chronological message page.
 * @return Messages and pagination cursor.
 */
private fun List<DocumentSnapshot>.toPage(): ChatPage {
    val messages = asReversed().mapNotNull { document ->
        val unsent = document.getBoolean("unsent") == true
        val body = document.getString("body") ?: if (unsent) "" else return@mapNotNull null
        val sender = document.getString("sender") ?: return@mapNotNull null
        val time = document.getTimestamp("sentAt", DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)?.toDate()?.toInstant()
        val replyTo = if (!unsent) {
            val replyId = document.getString("replyToId")
            val replySender = document.getString("replyToSender")
            val replyPreview = document.getString("replyToPreview")
            if (!replyId.isNullOrBlank() && !replySender.isNullOrBlank() && !replyPreview.isNullOrBlank()) {
                MessageReply(replyId, replySender, replyPreview)
            } else null
        } else null
        val image = document.getString("image")?.takeIf { !unsent && it.length <= 200_000 && it.startsWith("data:image/") }
        ChatMessage(document.id, sender, body, time, document.metadata.hasPendingWrites(), unsent, replyTo, image)
    }
    val oldest = lastOrNull()?.takeUnless { it.metadata.hasPendingWrites() }
    return ChatPage(messages, oldest, size == PAGE_SIZE && oldest != null)
}

/** Backend contract for project chats, direct messages, members and invitations. */
internal interface ChatRepository {
    fun links(uid: String): Flow<Result<List<ChatLink>>>
    fun link(uid: String, spaceId: String): Flow<Result<ChatLink?>>
    suspend fun createSpace(identity: ChatIdentity, projectId: String, title: String): String
    suspend fun createInvite(spaceId: String, email: String): String
    suspend fun join(identity: ChatIdentity, code: String, ownedIds: List<String>): String
    fun members(spaceId: String): Flow<Result<List<ChatMember>>>
    suspend fun removeMember(spaceId: String, uid: String)
    fun directs(spaceId: String, uid: String): Flow<Result<List<DirectChat>>>
    fun chatStates(uid: String): Flow<Result<Map<String, UserChatState>>>
    fun chatState(uid: String, spaceId: String, directId: String?): Flow<Result<UserChatState?>>
    suspend fun setArchived(uid: String, spaceId: String, directId: String?, archived: Boolean)
    suspend fun deleteForMe(uid: String, spaceId: String, directId: String?)
    suspend fun openDirect(spaceId: String, uid: String, peer: String): String
    fun messages(spaceId: String, directId: String?): Flow<Result<ChatPage>>
    suspend fun older(spaceId: String, directId: String?, before: PageCursor): ChatPage
    suspend fun send(spaceId: String, directId: String?, uid: String, body: String, replyTo: MessageReply? = null)
    suspend fun unsend(spaceId: String, directId: String?, messageId: String)
    fun presence(spaceId: String, directId: String?): Flow<Result<Map<String, ThreadPresence>>>
    suspend fun setTyping(spaceId: String, directId: String?, uid: String, typing: Boolean)
    suspend fun markRead(spaceId: String, directId: String?, uid: String)
    suspend fun sendToOwner(spaceId: String, uid: String, body: String)
    suspend fun syncMemberNames(identity: ChatIdentity)
}
