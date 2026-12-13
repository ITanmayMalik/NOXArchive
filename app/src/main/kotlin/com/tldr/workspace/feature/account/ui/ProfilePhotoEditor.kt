package com.tldr.workspace.feature.account.ui

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import com.tldr.workspace.feature.account.data.ProfilePhotoRepository

/**
 * Provides a permissionless system image picker and explicit replace/remove controls in Account.
 * @param uid Signed-in account identity, used to isolate the editor's state.
 * @param name Member display name for the avatar fallback.
 * @param enabled Whether account operations currently permit choosing an image.
 */
@Composable
internal fun ProfilePhotoEditor(uid: String, name: String, enabled: Boolean) {
    val context = LocalContext.current.applicationContext
    val model: ProfilePhotoModel = viewModel(key = "profile-photo:$uid", factory = remember(uid, context) {
        viewModelFactory { initializer { ProfilePhotoModel(com.tldr.workspace.core.backend.Backends.profilePhotos(uid), context.contentResolver) } }
    })
    val state by model.state.collectAsStateWithLifecycle()
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri -> uri?.let(model::select) }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        ProfileAvatar(name, state.photo, size = 64.dp)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            TextButton(enabled = enabled && !state.busy && !state.loading, onClick = {
                picker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
            }) { Text(if (state.photo == null) "Add photo" else "Change photo") }
            if (state.photo != null) TextButton(enabled = enabled && !state.busy, onClick = model::remove) { Text("Remove photo") }
        }
        if (state.loading || state.busy) LinearProgressIndicator(Modifier.fillMaxWidth())
        state.notice?.let { message ->
            Text(message, Modifier.semantics { liveRegion = LiveRegionMode.Polite }, style = MaterialTheme.typography.bodySmall,
                color = if (state.error) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant)
        }
        if (state.error && !state.busy) TextButton(onClick = model::retry) { Text("Retry photo sync") }
    }
}
