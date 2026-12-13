package com.tldr.workspace.feature.account.data

import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldPath
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestoreException
import com.google.firebase.firestore.MetadataChanges
import com.tldr.workspace.core.sync.ContextFirestore
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.tasks.await

/** Keeps a private account photo and bounded, member-only copies for project conversations. */
internal class FirebaseProfilePhotoRepository(private val uid: String) : ProfilePhotoRepository {
    private val database get() = ContextFirestore.database
    private val profile get() = profilePhotoDocument(uid)

    /**
     * Observes the account's saved photo, including replacements from another installation.
     * @return Thumbnail data or an observable subscription failure.
     */
    override fun observe(): Flow<Result<String?>> = callbackFlow {
        val listener = profile.addSnapshotListener(MetadataChanges.INCLUDE) { value, error ->
            if (error != null) trySend(Result.failure(error))
            else if (value != null && !value.metadata.hasPendingWrites()) trySend(Result.success(value.getString("photo")))
        }
        awaitClose { listener.remove() }
    }

    /**
     * Saves the selected thumbnail and updates existing memberships using the newest account photo.
     * @param photo Bounded JPEG data, or null to restore initials everywhere.
     */
    override suspend fun save(photo: String?) {
        requireOwner()
        require(photo == null || (photo.length <= PROFILE_PHOTO_MAX_LENGTH && photo.startsWith("/9j/")))
        profile.set(mapOf("photo" to photo, "updatedAt" to FieldValue.serverTimestamp())).await()
        syncMemberships()
    }

    /**
     * Repairs membership copies after a partial network interruption, with one small transaction per project.
     * Each transaction reads the canonical photo so an older device never fans out its stale local copy.
     */
    override suspend fun syncMemberships() {
        requireOwner()
        val links = database.collection("contextAccounts").document(uid).collection("chatLinks")
        var after: DocumentSnapshot? = null
        do {
            val query = links.orderBy(FieldPath.documentId()).limit(100)
            val page = (after?.let { query.startAfter(it) } ?: query).get().await().documents
            for (link in page) {
                requireOwner()
                val member = database.collection("contextChatSpaces").document(link.id).collection("members").document(uid)
                try {
                    database.runTransaction { transaction ->
                        val currentPhoto = transaction.get(profile).getString("photo")
                        val membership = transaction.get(member)
                        if (membership.exists() && membership.getString("photo") != currentPhoto) {
                            transaction.update(member, "photo", currentPhoto)
                        }
                    }.await()
                } catch (error: FirebaseFirestoreException) {
                    // Closed projects and revoked memberships deliberately stop exposing photos.
                    if (error.code != FirebaseFirestoreException.Code.PERMISSION_DENIED) throw error
                }
            }
            after = page.lastOrNull()
        } while (page.size == 100)
    }

    /** Rejects uploads that outlive the account session that opened the picker. */
    private fun requireOwner() { check(FirebaseAuth.getInstance().currentUser?.uid == uid) { "Sign in again to update your photo." } }
}

/**
 * Resolves the private canonical photo shared by account devices.
 * @param uid Firebase account identity.
 * @return Canonical profile-photo document.
 */
internal fun profilePhotoDocument(uid: String) = ContextFirestore.database.collection("contextAccounts").document(uid)
    .collection("profile").document("photo")

/** Backend contract for one account's profile photo. */
internal interface ProfilePhotoRepository {
    fun observe(): Flow<Result<String?>>
    suspend fun save(photo: String?)
    suspend fun syncMemberships()
}
