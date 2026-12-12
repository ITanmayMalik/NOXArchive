package com.tldr.workspace.feature.account.ui

import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.tldr.workspace.feature.account.data.decodeProfilePhoto
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/**
 * Displays a bounded member photo with a neutral, two-initial fallback while loading or on invalid data.
 * The neighboring person's name supplies accessibility context, avoiding duplicate announcements.
 * @param name Display name used for initials.
 * @param photo Normalized Base64 JPEG, or null when no custom image is set.
 * @param modifier Additional layout modifiers.
 * @param size Diameter of the circular identity badge.
 */
@Composable
internal fun ProfileAvatar(name: String, photo: String?, modifier: Modifier = Modifier, size: Dp = 40.dp) {
    val bitmap by produceState<ImageBitmap?>(null, photo) {
        value = null
        value = withContext(Dispatchers.Default) { decodeProfilePhoto(photo)?.asImageBitmap() }
    }
    Surface(modifier.size(size).clearAndSetSemantics {}, shape = CircleShape,
        color = MaterialTheme.colorScheme.secondaryContainer, contentColor = MaterialTheme.colorScheme.onSecondaryContainer) {
        Box(contentAlignment = Alignment.Center) {
            val image = bitmap
            if (image != null) Image(image, contentDescription = null, contentScale = ContentScale.Crop)
            else Text(profileInitials(name), style = MaterialTheme.typography.titleSmall)
        }
    }
}

/**
 * Builds a short fallback for people without a custom image.
 * @param name Member display name.
 * @return Up to two uppercase initials.
 */
internal fun profileInitials(name: String): String = name.trim().split(Regex("\\s+")).filter(String::isNotBlank).let {
    when (it.size) {
        0 -> "?"
        1 -> it.first().take(1).uppercase()
        else -> (it.first().take(1) + it.last().take(1)).uppercase()
    }
}
