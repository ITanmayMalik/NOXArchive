package com.tldr.workspace.feature.chat.data

import com.google.firebase.firestore.DocumentReference
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.Source
import com.tldr.workspace.core.backend.Backends
import com.tldr.workspace.core.sync.ContextFirestore
import com.tldr.workspace.feature.account.data.AccountPlanRepository
import com.tldr.workspace.feature.account.data.profilePhotoDocument
import java.util.UUID
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.tasks.await

/**
 * Consent-based direct messages and standalone groups by username, using the same protected records as the website.
 * Nothing here relaxes the server rules: each write mirrors what the rules were written to accept.
 */
internal class SocialRepository(private val plans: AccountPlanRepository = Backends.plans()) {
    private val database get() = ContextFirestore.database
    private fun request(id: String): DocumentReference = database.collection("contextConversationRequests").document(id)
    private fun space(id: String): DocumentReference = database.collection("contextChatSpaces").document(id)
    private fun link(uid: String, spaceId: String): DocumentReference =
        database.collection("contextAccounts").document(uid).collection("chatLinks").document(spaceId)

    /** Finds a registered account by exact username. */
    suspend fun lookup(uid: String, handle: String): SocialPeer {
        val name = requireNotNull(lookupUsername(handle)) { "Enter a username of 3 to 24 letters, numbers or underscores." }
        val record = database.collection("contextUsernames").document(name).get(Source.SERVER).await()
        val peer = record.getString("ownerUid") ?: throw IllegalArgumentException("No account has that username. Check the spelling and try again.")
        require(peer != uid) { "You cannot invite yourself." }
        val pairId = directChatId(uid, peer)
        val connection = database.collection("contextDirectConnections").document(pairId).get(Source.SERVER).await()
        return SocialPeer(peer, name, pairId, connection.getString("spaceId").orEmpty())
    }

    /** Asks one person to start a private conversation; nothing opens until they accept. */
    suspend fun inviteDirect(uid: String, username: String, handle: String): InviteOutcome {
        plans.requireFeature("directMessages")
        val peer = lookup(uid, handle)
        plans.requireDirectPeer(peer.uid)
        val id = UUID.randomUUID().toString()
        val index = database.collection("contextDirectConnections").document(peer.pairId)
        return database.runTransaction { transaction ->
            val current = transaction.get(index)
            val connected = current.getString("spaceId").orEmpty()
            if (connected.isNotEmpty()) return@runTransaction InviteOutcome("You are already connected with @${peer.username}.", connected, peer.pairId)
            val last = current.getString("requestId")?.let { transaction.get(request(it)) }
            if (last != null && last.exists() && last.getString("status") == "pending" &&
                (last.getTimestamp("expiresAt")?.toDate()?.time ?: 0L) > System.currentTimeMillis()) {
                val incoming = last.getString("toUid") == uid
                return@runTransaction InviteOutcome(if (incoming) "@${peer.username} already invited you. Accept it in Invitations."
                    else "You already invited @${peer.username}. Waiting for them to accept.")
            }
            val spaceId = globalDirectSpaceId(uid, peer.pairId)
            transaction.set(request(id), conversationRequestFields(uid, peer.uid, username, peer.username, "direct", spaceId, "Direct message", peer.pairId))
            transaction.set(index, mapOf("participants" to listOf(uid, peer.uid).sorted(), "requestId" to id, "spaceId" to ""))
            InviteOutcome("Invitation sent to @${peer.username}. They have 6 days to accept.")
        }.await()
    }

    /** Creates a group that belongs to no project, with only its creator as a member. */
    suspend fun createGroup(uid: String, username: String, name: String): String {
        plans.requireFeature("directMessages")
        val title = name.trim()
        require(title.isNotEmpty() && title.length <= 120) { "Enter a group name of 1 to 120 characters." }
        val spaceId = groupSpaceId(uid, UUID.randomUUID().toString())
        database.runTransaction { transaction ->
            val closed = transaction.get(database.collection("contextProjectClosures").document(spaceId))
            val photo = transaction.get(profilePhotoDocument(uid)).getString("photo")
            require(!closed.exists()) { "This group is unavailable." }
            transaction.set(space(spaceId), mapOf("title" to title, "ownerUid" to uid, "createdAt" to FieldValue.serverTimestamp(), "kind" to "group"))
            transaction.set(space(spaceId).collection("members").document(uid), mapOf(
                "name" to username, "owner" to true, "inviteCode" to null, "joinedAt" to FieldValue.serverTimestamp(), "photo" to photo))
            transaction.set(link(uid, spaceId), mapOf("title" to title, "owner" to true, "joinedAt" to FieldValue.serverTimestamp(), "kind" to "group"))
        }.await()
        return spaceId
    }

    /** Invites one registered username to a group the signed-in account owns. */
    suspend fun inviteGroup(uid: String, username: String, spaceId: String, handle: String): String {
        plans.requireFeature("directMessages")
        val peer = lookup(uid, handle)
        plans.requireDirectPeer(peer.uid)
        val snapshot = space(spaceId).get(Source.SERVER).await()
        require(snapshot.getString("kind") == "group" && snapshot.getString("ownerUid") == uid) { "Only the group owner can invite people." }
        require(!space(spaceId).collection("members").document(peer.uid).get(Source.SERVER).await().exists()) { "@${peer.username} is already in this group." }
        val id = UUID.randomUUID().toString()
        database.runTransaction { transaction ->
            transaction.set(request(id), conversationRequestFields(uid, peer.uid, username, peer.username, "group", spaceId, snapshot.getString("title").orEmpty(), ""))
        }.await()
        return "Invitation sent to @${peer.username}."
    }

    /** Accepts an invitation together with membership and navigation links; the sender cannot accept for the recipient. */
    suspend fun accept(uid: String, id: String): ConversationInvite {
        plans.requireFeature("directMessages")
        return database.runTransaction { transaction ->
            val snapshot = transaction.get(request(id))
            val invite = requireNotNull(snapshot.takeIf { it.getString("toUid") == uid }?.let { it.toInviteIgnoringExpiry() }) { "This invitation is unavailable." }
            if (snapshot.getString("status") == "accepted") return@runTransaction invite
            require(snapshot.getString("status") == "pending" && (invite.expiresAt?.toEpochMilli() ?: 0L) > System.currentTimeMillis()) {
                "This invitation has expired or is no longer pending."
            }
            val target = space(invite.spaceId)
            if (invite.kind == "direct") {
                val pointer = database.collection("contextDirectConnections").document(invite.pairId)
                val connection = transaction.get(pointer)
                require(connection.getString("requestId") == id && connection.getString("spaceId").orEmpty().isEmpty()) {
                    "This invitation has been replaced by a newer connection."
                }
                transaction.set(target, mapOf("title" to "Direct message", "ownerUid" to invite.fromUid,
                    "createdAt" to FieldValue.serverTimestamp(), "kind" to "direct", "requestId" to id))
                transaction.set(target.collection("direct").document(invite.pairId),
                    mapOf("participants" to connection.get("participants"), "createdAt" to FieldValue.serverTimestamp()))
                listOf(Triple(invite.fromUid, invite.fromUsername, true), Triple(uid, invite.toUsername, false)).forEach { (memberUid, name, owner) ->
                    transaction.set(target.collection("members").document(memberUid), mapOf(
                        "name" to name, "owner" to owner, "inviteCode" to id, "joinedAt" to FieldValue.serverTimestamp(), "photo" to null))
                    transaction.set(link(memberUid, invite.spaceId), mapOf(
                        "title" to "Direct message", "owner" to owner, "joinedAt" to FieldValue.serverTimestamp(), "kind" to "direct"))
                }
                transaction.update(pointer, "spaceId", invite.spaceId)
            } else {
                transaction.set(target.collection("members").document(uid), mapOf(
                    "name" to invite.toUsername, "owner" to false, "inviteCode" to id, "joinedAt" to FieldValue.serverTimestamp(), "photo" to null))
                transaction.set(link(uid, invite.spaceId), mapOf(
                    "title" to invite.title, "owner" to false, "joinedAt" to FieldValue.serverTimestamp(), "kind" to "group"))
            }
            transaction.update(request(id), mapOf("status" to "accepted", "respondedAt" to FieldValue.serverTimestamp()))
            invite
        }.await()
    }

    /** Declines an invitation sent to this account, or cancels one this account sent. */
    suspend fun respond(id: String, status: String) {
        require(status == "declined" || status == "cancelled") { "Invalid invitation action." }
        request(id).update(mapOf("status" to status, "respondedAt" to FieldValue.serverTimestamp())).await()
    }

    /** Watches this account's pending invitations in bounded pages of 100. */
    fun invites(uid: String): Flow<Result<InviteBox>> {
        fun query(field: String) = database.collection("contextConversationRequests")
            .whereEqualTo(field, uid).whereEqualTo("status", "pending").limit(100)
            .observe { documents -> documents.mapNotNull { it.toInvite() }.sortedByDescending { it.expiresAt } }
        return combine(query("toUid"), query("fromUid")) { incoming, outgoing ->
            val failure = incoming.exceptionOrNull() ?: outgoing.exceptionOrNull()
            if (failure != null) Result.failure(failure) else Result.success(InviteBox(incoming.getOrThrow(), outgoing.getOrThrow()))
        }
    }
}

/** Reads an invitation without dropping it for being past its expiry, so acceptance can explain why. */
private fun com.google.firebase.firestore.DocumentSnapshot.toInviteIgnoringExpiry(): ConversationInvite? =
    ConversationInvite(
        id, getString("fromUid") ?: return null, getString("toUid") ?: return null,
        getString("fromUsername") ?: return null, getString("toUsername") ?: return null,
        getString("kind") ?: return null, getString("spaceId") ?: return null, getString("title").orEmpty(),
        getString("pairId").orEmpty(), getTimestamp("expiresAt")?.toDate()?.toInstant(),
    )
