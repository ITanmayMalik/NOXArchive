package com.tldr.workspace.feature.account.data

import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.Source
import com.tldr.workspace.core.sync.ContextFirestore
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.tasks.await

/** Resolves the user's own server-owned plan, independently of project ownership. */
@Singleton
internal class AccountPlanRepository @Inject constructor() {
    /**
     * Reads current paid eligibility without trusting local profile data.
     * @param uid Account to check; defaults to the signed-in account.
     * @return Published plan or Free when no active grant exists.
     */
    suspend fun plan(uid: String? = FirebaseAuth.getInstance().currentUser?.uid): String {
        if (uid == null) return "guest"
        val record = ContextFirestore.database.collection("billingAccounts").document(uid).get(Source.SERVER).await()
        return record.getString("plan")?.takeIf {
            record.getString("status") in listOf("active", "trialing") && it in listOf("premium", "business", "solo")
        } ?: "free"
    }

    /**
     * Rejects an account feature without inheriting a host project's subscription.
     * @param feature Vault, invitations, or direct messages.
     */
    suspend fun requireFeature(feature: String) {
        val tier = plan()
        val allowed = if (feature == "invitations") tier in listOf("premium", "business")
            else tier in listOf("premium", "business", "solo")
        require(allowed) { if (feature == "directMessages") "Your plan does not support direct messages. Free accounts can use project chats."
            else "Your plan does not support $feature. Upgrade to a supported paid plan." }
    }

    /**
     * Checks another person's public capability without accessing their private billing data.
     * @param uid Target account.
     */
    suspend fun requireDirectPeer(uid: String) {
        val record = ContextFirestore.database.collection("contextMessagingAccess").document(uid).get(Source.SERVER).await()
        require(record.getBoolean("directMessages") == true) { "The other user's plan does not support direct messages. Free accounts can use project chats." }
    }

    /**
     * Counts owned local projects and joined project links once before adding a project.
     * @param ownedIds Local project identifiers.
     * @param joining Shared project ID being accepted, if any.
     */
    suspend fun requireProjectCapacity(ownedIds: List<String>, joining: String? = null) {
        val user = FirebaseAuth.getInstance().currentUser
        val tier = plan(user?.uid)
        val limit = when (tier) { "guest" -> 1; "free" -> 3; "premium" -> 10; else -> return }
        val ids = ownedIds.filter { it != "personal-documents" }.map { if (user == null) it else "${user.uid}_$it" }.toMutableSet()
        if (user != null) {
            val links = ContextFirestore.database.collection("contextAccounts").document(user.uid)
                .collection("chatLinks").limit(100).get(Source.SERVER).await()
            ids.addAll(links.documents.filter { it.getString("kind") !in listOf("direct", "group") }.map { it.id })
        }
        if (joining != null) ids.add(joining)
        require(ids.size <= limit) { "Your plan allows $limit projects total, including owned and joined projects. Leave a project or upgrade before adding another." }
    }
    /**
     * Selects a server-enforced Free membership slot within the join transaction.
     * @param transaction Firestore transaction before any writes.
     * @param uid Project member.
     * @param spaceId Shared project ID.
     * @return Deferred mutation executed after all reads.
     */
    fun projectSlotWrite(transaction: com.google.firebase.firestore.Transaction, uid: String, spaceId: String): () -> Unit {
        val db = ContextFirestore.database
        val grant = transaction.get(db.collection("billingAccounts").document(uid))
        if (grant.getString("status") in listOf("active", "trialing") && grant.getString("plan") in listOf("premium", "business", "solo")) return {}
        val slots = (0..2).map { index -> db.collection("contextAccounts").document(uid).collection("projectSlots").document(index.toString()) }
            .map { ref -> ref to transaction.get(ref) }
        var chosen = slots.firstOrNull { it.second.getString("spaceId") == spaceId || !it.second.exists() }
        if (chosen == null) for (slot in slots) {
            val old = requireNotNull(slot.second.getString("spaceId"))
            val link = transaction.get(db.collection("contextAccounts").document(uid).collection("chatLinks").document(old))
            val closed = if (link.exists()) transaction.get(db.collection("contextProjectClosures").document(old)) else null
            if (!link.exists() || closed?.exists() == true) { chosen = slot; break }
        }
        val target = requireNotNull(chosen) { "Free allows 3 projects total, including owned and joined projects. Leave a project or upgrade." }.first
        return { transaction.set(target, mapOf("spaceId" to spaceId)) }
    }

}
