package com.tldr.workspace.feature.account.data

import android.graphics.Bitmap
import androidx.core.graphics.createBitmap
import android.graphics.Color
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestoreException
import com.google.firebase.firestore.Source
import com.tldr.workspace.core.sync.ContextFirestore
import com.tldr.workspace.feature.chat.data.ChatIdentity
import com.tldr.workspace.feature.chat.data.ChatLink
import com.tldr.workspace.feature.chat.data.ChatRepository
import com.tldr.workspace.feature.chat.data.directDirectory
import com.tldr.workspace.feature.projects.data.ProjectAccessRepository
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withTimeout
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assume.assumeTrue
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class FirebaseProfilePhotoTest {
    /** Checks account persistence, current/new memberships, DM photos, removal and unauthorized writes against deployed rules. */
    @Test
    fun photosFollowAccountsAndAuthorizedMemberships() = runBlocking {
        val args = InstrumentationRegistry.getArguments()
        val ownerEmail = args.getString("fixtureOwnerEmail").orEmpty()
        val peerEmail = args.getString("fixturePeerEmail").orEmpty()
        assumeTrue(listOf(ownerEmail, peerEmail).all { it.matches(Regex("context-auth-smoke-[a-f0-9]{16}@example[.]invalid")) })
        val auth = FirebaseAuth.getInstance()
        val chats = ChatRepository(ProjectAccessRepository())
        try {
            val owner = auth.signInWithEmailAndPassword(ownerEmail, args.getString("fixtureOwnerPassword").orEmpty()).await().user!!
            val ownerId = owner.uid
            val first = thumbnail(Color.BLUE)
            val second = thumbnail(Color.GREEN)
            ProfilePhotoRepository(ownerId).save(first)
            val space = chats.createSpace(ChatIdentity(ownerId, "Photo owner"), "profile-smoke", "Profile photo test")
            val invitation = chats.createInvite(space, peerEmail)
            auth.signOut()
            val peer = auth.signInWithEmailAndPassword(peerEmail, args.getString("fixturePeerPassword").orEmpty()).await().user!!
            chats.join(ChatIdentity(peer.uid, "Photo teammate"), invitation)
            val members = ContextFirestore.database.collection("contextChatSpaces").document(space).collection("members")
            assertEquals(first, members.document(ownerId).get(Source.SERVER).await().getString("photo"))
            denied { profilePhotoDocument(ownerId).get(Source.SERVER).await() }
            denied { profilePhotoDocument(ownerId).set(mapOf("photo" to second, "updatedAt" to FieldValue.serverTimestamp())).await() }
            denied { members.document(ownerId).update("photo", second).await() }
            ProfilePhotoRepository(peer.uid).save(second)
            assertEquals(second, members.document(peer.uid).get(Source.SERVER).await().getString("photo"))
            val dm = chats.openDirect(space, peer.uid, ownerId)
            val directory = withTimeout(30_000) {
                chats.directDirectory(peer.uid, listOf(ChatLink(space, "Profile photo test", false)))
                    .first { it.contacts.any { person -> person.direct == dm } }
            }
            assertEquals(first, directory.contacts.single().photo)
            denied { profilePhotoDocument(peer.uid).set(mapOf("photo" to "/9j/" + "a".repeat(44_001), "updatedAt" to FieldValue.serverTimestamp())).await() }
            ProfilePhotoRepository(peer.uid).save(null)
            assertNull(members.document(peer.uid).get(Source.SERVER).await().getString("photo"))
            auth.signOut()
            auth.signInWithEmailAndPassword(ownerEmail, args.getString("fixtureOwnerPassword").orEmpty()).await()
            val restored = withTimeout(30_000) { ProfilePhotoRepository(ownerId).observe().first { it.isSuccess } }.getOrThrow()
            assertEquals(first, restored)
            ProfilePhotoRepository(ownerId).save(second)
            assertEquals(second, members.document(ownerId).get(Source.SERVER).await().getString("photo"))
            val otherSpace = chats.createSpace(ChatIdentity(ownerId, "Photo owner"), "profile-second", "Second photo project")
            assertEquals(second, ContextFirestore.database.collection("contextChatSpaces").document(otherSpace)
                .collection("members").document(ownerId).get(Source.SERVER).await().getString("photo"))
            ProfilePhotoRepository(ownerId).save(null)
            assertNull(members.document(ownerId).get(Source.SERVER).await().getString("photo"))
            assertNull(ContextFirestore.database.collection("contextChatSpaces").document(otherSpace)
                .collection("members").document(ownerId).get(Source.SERVER).await().getString("photo"))
            // Leave synthetic peer content for the isolated emulator's subsequent visual checks.
            auth.signOut()
            auth.signInWithEmailAndPassword(peerEmail, args.getString("fixturePeerPassword").orEmpty()).await()
            ProfilePhotoRepository(peer.uid).save(second)
            chats.send(space, null, peer.uid, "Profile photo test message")
            chats.send(space, dm, peer.uid, "A photo for our conversation")
        } finally { auth.signOut() }
    }

    /**
     * Creates an in-memory synthetic profile photo without reading personal images.
     * @param color Solid sample color.
     * @return Small normalized JPEG thumbnail.
     */
    private fun thumbnail(color: Int): String {
        val bitmap = createBitmap(32, 32)
        return try { bitmap.eraseColor(color); encodeProfilePhoto(bitmap) } finally { bitmap.recycle() }
    }

    /**
     * Requires Firebase to reject unauthorized account or participant updates.
     * @param operation Read or write attempted without the required identity.
     */
    private suspend fun denied(operation: suspend () -> Unit) {
        val failure = runCatching { operation() }.exceptionOrNull()
        assertEquals(FirebaseFirestoreException.Code.PERMISSION_DENIED, (failure as? FirebaseFirestoreException)?.code)
    }
}
