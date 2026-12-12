package com.tldr.workspace.feature.account.ui

import android.content.ContentResolver
import android.net.Uri
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.tldr.workspace.feature.account.data.ProfilePhotoRepository
import com.tldr.workspace.feature.account.data.prepareProfilePhoto
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import java.io.IOException

internal data class ProfilePhotoState(
    val photo: String? = null, val loading: Boolean = true, val busy: Boolean = false,
    val notice: String? = null, val error: Boolean = false,
)

/** Owns selected-image processing, account-photo observation and membership synchronization. */
internal class ProfilePhotoModel(private val repository: ProfilePhotoRepository, private val resolver: ContentResolver) : ViewModel() {
    private val mutable = MutableStateFlow(ProfilePhotoState())
    val state = mutable.asStateFlow()
    private var retryAction: (suspend () -> String)? = null

    init {
        viewModelScope.launch {
            repository.observe().collect { result ->
                mutable.update { previous ->
                    if (result.isSuccess) previous.copy(photo = result.getOrNull(), loading = false)
                    else previous.copy(loading = false, error = true, notice = "Could not load your photo. Check your connection.")
                }
            }
        }
    }

    /**
     * Processes and uploads the image selected through Android's picker.
     * @param uri Temporarily authorized image URI.
     */
    fun select(uri: Uri) = perform {
        val photo = prepareProfilePhoto(resolver, uri)
        repository.save(photo)
        "Profile photo updated."
    }

    /** Restores initials on the account and in existing project memberships. */
    fun remove() = perform { repository.save(null); "Profile photo removed." }

    /** Repairs project copies using the saved account photo after a connection interruption. */
    fun retry() = perform(retryAction ?: { repository.syncMemberships(); "Profile photo synced to your chats." })

    /**
     * Serializes form operations and reports recoverable processing or network failures.
     * @param action The image operation and its successful status message.
     */
    private fun perform(action: suspend () -> String) {
        if (mutable.value.busy) return
        retryAction = action
        mutable.update { it.copy(busy = true, notice = null, error = false) }
        viewModelScope.launch {
            try {
                val message = withTimeoutOrNull(45_000) { action() } ?: throw IOException("Photo sync timed out.")
                retryAction = null
                mutable.update { it.copy(notice = message, error = false) }
            } catch (error: Exception) {
                if (error is CancellationException) throw error
                mutable.update { it.copy(error = true, notice = if (error is IllegalArgumentException) error.message
                    else "Photo could not finish syncing. Check your connection and retry, or choose the image again.") }
            } finally { mutable.update { it.copy(busy = false) } }
        }
    }
}
