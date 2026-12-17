package com.tldr.workspace.feature.chat.ui

import com.tldr.workspace.feature.account.ui.ProfileAvatar

import android.content.ClipData
import android.content.ClipboardManager
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.animation.togetherWith
import android.graphics.BitmapFactory
import android.util.Base64
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.clearText
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.hideFromAccessibility
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.tldr.workspace.core.design.ActionMenu
import com.tldr.workspace.core.design.AppIcon
import com.tldr.workspace.core.design.EmptyPanel
import com.tldr.workspace.core.design.ItemAction
import com.tldr.workspace.core.design.ItemActionsSheet
import com.tldr.workspace.core.design.MenuAction
import com.tldr.workspace.core.design.TldrIcon
import com.tldr.workspace.core.design.accessibleLabel
import com.tldr.workspace.feature.chat.data.CHAT_BODY_LIMIT
import com.tldr.workspace.feature.chat.data.ChatIdentity
import com.tldr.workspace.feature.chat.data.ChatLink
import com.tldr.workspace.feature.chat.data.ChatMessage
import com.tldr.workspace.feature.chat.data.ChatPage
import com.tldr.workspace.feature.chat.data.ChatRepository
import com.tldr.workspace.feature.chat.data.ChatVisibility
import com.tldr.workspace.feature.chat.data.MessageReceipt
import com.tldr.workspace.feature.chat.data.MessageReply
import com.tldr.workspace.feature.chat.data.activeTypers
import com.tldr.workspace.feature.chat.data.formatReceiptLabel
import com.tldr.workspace.feature.chat.data.formatTypingLabel
import com.tldr.workspace.feature.chat.data.resolveChatVisibility
import com.tldr.workspace.feature.chat.data.resolveMessageReceipt
import com.tldr.workspace.feature.chat.data.visibleAfter
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import kotlin.math.PI
import kotlin.math.sin
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * Keeps conversation identity and actions together in the thread's only navigation header.
 * @param title Conversation name.
 * @param photo Optional private conversation participant photo.
 * @param subtitle Membership or project context.
 * @param isGroup Whether to use the project conversation avatar.
 * @param busy Whether management actions are processing.
 * @param back Returns to the inbox.
 * @param openInfo Opens conversation details.
 * @param actions Available authorized conversation actions.
 */
@Composable
internal fun ThreadTopBar(
    title: String, subtitle: String, isGroup: Boolean, busy: Boolean,
    back: () -> Unit, openInfo: () -> Unit, actions: List<MenuAction>, photo: String? = null,
) {
    TopAppBar(
        windowInsets = WindowInsets(0, 0, 0, 0),
        colors = TopAppBarDefaults.topAppBarColors(containerColor = MaterialTheme.colorScheme.surface),
        navigationIcon = {
            IconButton(onClick = back, modifier = Modifier.accessibleLabel("Back")) { TldrIcon(AppIcon.Back) }
        },
        title = {
            Row(
                Modifier
                    .clip(MaterialTheme.shapes.medium)
                    .clickable(role = Role.Button, onClickLabel = "Open chat information", onClick = openInfo)
                    .testTag("open_chat_info")
                    .padding(horizontal = 4.dp, vertical = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                if (isGroup) {
                    Surface(shape = CircleShape, color = MaterialTheme.colorScheme.secondaryContainer,
                        contentColor = MaterialTheme.colorScheme.onSecondaryContainer) {
                        Box(Modifier.size(38.dp), contentAlignment = Alignment.Center) {
                            TldrIcon(AppIcon.Drafts, Modifier.size(19.dp))
                        }
                    }
                } else ProfileAvatar(title, photo, size = 38.dp)
                Column(Modifier.weight(1f, fill = false)) {
                    Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold,
                        maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(subtitle, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
        },
        actions = { ActionMenu("Chat actions", !busy, actions) },
    )
}

/**
 * Separates messages by their local calendar date.
 * @param date Date shared by the following messages.
 */
@Composable
internal fun DateDividerPill(date: LocalDate) {
    val zone = remember { ZoneId.systemDefault() }
    val today = LocalDate.now(zone)
    val label = when (date) {
        today -> "Today"
        today.minusDays(1) -> "Yesterday"
        else -> remember(date) { DateTimeFormatter.ofLocalizedDate(FormatStyle.MEDIUM).format(date) }
    }
    Box(Modifier.fillMaxWidth().padding(vertical = 8.dp), contentAlignment = Alignment.Center) {
        Surface(
            shape = CircleShape,
            color = MaterialTheme.colorScheme.surfaceContainerHighest,
            contentColor = MaterialTheme.colorScheme.onSurfaceVariant,
        ) {
            Text(label, Modifier.padding(horizontal = 12.dp, vertical = 4.dp), style = MaterialTheme.typography.labelMedium)
        }
    }
}

/**
 * Shows a compact reply context above the composer.
 * @param author Name of the person receiving the reply.
 * @param preview Plain text preview of the original message.
 * @param dismiss Clears the reply selection.
 */
@Composable
internal fun ReplyComposerBanner(author: String, preview: String, dismiss: () -> Unit) {
    Surface(
        modifier = Modifier.fillMaxWidth(),
        shape = MaterialTheme.shapes.medium,
        color = MaterialTheme.colorScheme.surfaceContainerHigh,
    ) {
        Row(
            Modifier.fillMaxWidth().padding(start = 10.dp, top = 6.dp, end = 4.dp, bottom = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Box(Modifier.width(3.dp).height(32.dp).clip(CircleShape).background(MaterialTheme.colorScheme.primary))
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text("Replying to $author", style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.primary, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(preview.trim().replace('\n', ' '), style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            IconButton(onClick = dismiss, modifier = Modifier.accessibleLabel("Cancel reply")) {
                Text("×", style = MaterialTheme.typography.titleLarge)
            }
        }
    }
}

/**
 * Announces typing activity without moving the message list.
 * @param label Names of currently typing members.
 */
@Composable
internal fun TypingIndicatorBubble(label: String) {
    val transition = rememberInfiniteTransition(label = "typing-dots")
    val phase by transition.animateFloat(
        initialValue = 0f,
        targetValue = (2.0 * PI).toFloat(),
        animationSpec = infiniteRepeatable(tween(900, easing = LinearEasing), RepeatMode.Restart),
        label = "typing-phase",
    )
    Row(
        Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Surface(
            shape = RoundedCornerShape(16.dp),
            color = MaterialTheme.colorScheme.surfaceContainerHigh,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.35f)),
        ) {
            Row(
                Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                horizontalArrangement = Arrangement.spacedBy(5.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                repeat(3) { index ->
                    val wave = sin(phase - index * 0.9f)
                    val offsetY = -wave * 2.5f
                    val alpha = 0.45f + 0.55f * ((wave + 1f) / 2f)
                    Box(
                        Modifier
                            .offset(y = offsetY.dp)
                            .size(6.dp)
                            .clip(CircleShape)
                            .background(MaterialTheme.colorScheme.primary.copy(alpha = alpha)),
                    )
                }
            }
        }
        if (label.isNotBlank()) {
            Text(
                label,
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

/**
 * Renders a grouped, readable message with reply context and delivery status.
 * @param message Message content and delivery metadata.
 * @param sender Display name for the sender.
 * @param senderPhoto Optional sender profile photo.
 * @param own Whether the current account sent this message.
 * @param isGroup Whether the conversation has a project roster.
 * @param showSenderName Whether this bubble begins a sender group.
 * @param showAvatar Whether this bubble ends a sender group.
 * @param isLastInRun Whether to draw the terminal bubble corner.
 * @param receipt Current delivery or read state.
 * @param showReceiptLabel Whether to display the detailed receipt.
 * @param receiptLabel Accessible description of receipt state.
 * @param resolveSender Resolves an account ID to a display name.
 * @param isReplyTargetUnsent Checks whether the quoted message was unsent.
 * @param onLongPress Opens authorized message actions.
 */
@Composable
internal fun SafeMessageRow(
    message: ChatMessage, sender: String, own: Boolean, isGroup: Boolean,
    showSenderName: Boolean, showAvatar: Boolean, isLastInRun: Boolean,
    receipt: MessageReceipt?, showReceiptLabel: Boolean, receiptLabel: String,
    resolveSender: (String) -> String, isReplyTargetUnsent: (String) -> Boolean,
    onLongPress: () -> Unit, senderPhoto: String? = null, onSwipeReply: (() -> Unit)? = null,
) {
    val timeFormatter = remember { DateTimeFormatter.ofLocalizedTime(FormatStyle.SHORT).withZone(ZoneId.systemDefault()) }
    val stamp = if (message.pending) "Sending…" else message.time?.let(timeFormatter::format)
    val bubbleShape = RoundedCornerShape(
        topStart = 20.dp,
        topEnd = 20.dp,
        bottomStart = if (!own && isLastInRun) 6.dp else 20.dp,
        bottomEnd = if (own && isLastInRun) 6.dp else 20.dp,
    )

    val swipe = remember { androidx.compose.animation.core.Animatable(0f) }
    val swipeScope = rememberCoroutineScope()
    val haptics = androidx.compose.ui.platform.LocalHapticFeedback.current
    val trigger = with(androidx.compose.ui.platform.LocalDensity.current) { 64.dp.toPx() }
    val canSwipe = onSwipeReply != null && !message.unsent && !message.pending
    Box(Modifier.fillMaxWidth()) {
    if (canSwipe) {
        val progress = (swipe.value / trigger).coerceIn(0f, 1f)
        Box(
            Modifier.align(Alignment.CenterStart).padding(start = 12.dp).size(30.dp)
                .graphicsLayer { alpha = progress; scaleX = 0.6f + 0.4f * progress; scaleY = 0.6f + 0.4f * progress }
                .background(MaterialTheme.colorScheme.secondaryContainer, androidx.compose.foundation.shape.CircleShape),
            contentAlignment = Alignment.Center,
        ) {
            CompositionLocalProvider(LocalContentColor provides MaterialTheme.colorScheme.onSecondaryContainer) {
                com.tldr.workspace.core.design.TldrIcon(com.tldr.workspace.core.design.AppIcon.Reply)
            }
        }
    }
    Column(
        Modifier.fillMaxWidth()
            .graphicsLayer { translationX = swipe.value }
            .pointerInput(canSwipe) {
                if (!canSwipe) return@pointerInput
                var crossed = false
                detectHorizontalDragGestures(
                    onDragStart = { crossed = false },
                    onDragEnd = {
                        if (swipe.value >= trigger) onSwipeReply?.invoke()
                        swipeScope.launch { swipe.animateTo(0f, androidx.compose.animation.core.spring(dampingRatio = 0.7f, stiffness = 500f)) }
                    },
                    onDragCancel = { swipeScope.launch { swipe.animateTo(0f) } },
                ) { change, dx ->
                    change.consume()
                    val next = (swipe.value + dx * 0.55f).coerceIn(0f, trigger * 1.5f)
                    if (!crossed && next >= trigger) { crossed = true; haptics.performHapticFeedback(androidx.compose.ui.hapticfeedback.HapticFeedbackType.LongPress) }
                    if (next < trigger) crossed = false
                    swipeScope.launch { swipe.snapTo(next) }
                }
            },
    ) {
        Row(
            Modifier.fillMaxWidth(),
            horizontalArrangement = if (own) Arrangement.End else Arrangement.Start,
            verticalAlignment = Alignment.Bottom,
        ) {
            if (isGroup && !own) {
                if (showAvatar) {
                    ProfileAvatar(sender, senderPhoto, modifier = Modifier.padding(end = 8.dp), size = 28.dp)
                } else {
                    Spacer(Modifier.width(36.dp))
                }
            }
            BoxWithConstraints(
                Modifier.weight(1f, fill = false),
                contentAlignment = if (own) Alignment.CenterEnd else Alignment.CenterStart,
            ) {
                val bubbleMax = minOf(480.dp, maxWidth * 0.88f)
                if (message.unsent) {
                    Surface(
                        Modifier.widthIn(max = bubbleMax),
                        shape = RoundedCornerShape(18.dp),
                        color = Color.Transparent,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.6f)),
                    ) {
                        Text(
                            "Message unsent",
                            Modifier.padding(horizontal = 14.dp, vertical = 9.dp),
                            style = MaterialTheme.typography.bodyMedium,
                            fontStyle = FontStyle.Italic,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                } else {
                    val container = if (own) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceContainerLow
                    val content = if (own) MaterialTheme.colorScheme.onPrimaryContainer else MaterialTheme.colorScheme.onSurface
                    val border = if (own) MaterialTheme.colorScheme.primary.copy(alpha = 0.22f)
                    else MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.35f)
                    Surface(
                        Modifier.widthIn(max = bubbleMax).clip(bubbleShape)
                            .combinedClickable(onClick = {}, onLongClick = onLongPress, onLongClickLabel = "Message actions"),
                        shape = bubbleShape,
                        color = container,
                        contentColor = content,
                        border = if (own) null else BorderStroke(1.dp, border),
                    ) {
                        Column(Modifier.padding(horizontal = 15.dp, vertical = 11.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                            if (showSenderName) {
                                Text(sender, style = MaterialTheme.typography.labelMedium,
                                    color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.SemiBold)
                            }
                            message.replyTo?.let { reply ->
                                val replySender = resolveSender(reply.sender)
                                val previewText = if (isReplyTargetUnsent(reply.messageId)) "Original message unsent" else reply.preview
                                Surface(
                                    shape = MaterialTheme.shapes.small,
                                    color = MaterialTheme.colorScheme.surface.copy(alpha = 0.55f),
                                    contentColor = MaterialTheme.colorScheme.onSurface,
                                ) {
                                    Row(
                                        Modifier.padding(horizontal = 8.dp, vertical = 6.dp),
                                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                    ) {
                                        Box(Modifier.width(3.dp).height(26.dp).clip(CircleShape).background(MaterialTheme.colorScheme.primary))
                                        Column(verticalArrangement = Arrangement.spacedBy(1.dp)) {
                                            Text(replySender, style = MaterialTheme.typography.labelSmall,
                                                color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.SemiBold,
                                                maxLines = 1, overflow = TextOverflow.Ellipsis)
                                            Text(previewText, style = MaterialTheme.typography.bodySmall,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                maxLines = 2, overflow = TextOverflow.Ellipsis)
                                        }
                                    }
                                }
                            }
                            val photo = remember(message.image) { message.image?.let(::decodePhoto) }
                            if (photo != null) {
                                Image(photo, "Photo from $sender", Modifier.widthIn(max = 260.dp).heightIn(max = 260.dp).clip(MaterialTheme.shapes.small))
                            }
                            if (photo == null || message.body != "Photo") {
                                Text(message.body, style = MaterialTheme.typography.bodyLarge)
                            }
                            if (stamp != null || receipt != null) {
                                Row(
                                    Modifier.align(Alignment.End),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                                ) {
                                    if (stamp != null) {
                                        Text(
                                            stamp,
                                            style = MaterialTheme.typography.labelSmall,
                                            color = if (own) content.copy(alpha = 0.72f) else MaterialTheme.colorScheme.onSurfaceVariant,
                                        )
                                    }
                                    if (receipt != null) {
                                        AnimatedContent(
                                            targetState = receipt,
                                            transitionSpec = { fadeIn(tween(180)) togetherWith fadeOut(tween(140)) },
                                            label = "receipt-icon",
                                        ) { current ->
                                            when (current) {
                                                MessageReceipt.Sending -> Unit
                                                MessageReceipt.Sent -> CompositionLocalProvider(
                                                    LocalContentColor provides content.copy(alpha = 0.7f),
                                                ) { TldrIcon(AppIcon.Check, Modifier.size(14.dp)) }
                                                is MessageReceipt.ReadSome, is MessageReceipt.ReadAll -> CompositionLocalProvider(
                                                    LocalContentColor provides MaterialTheme.colorScheme.primary,
                                                ) { TldrIcon(AppIcon.DoubleCheck, Modifier.size(15.dp)) }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
        if (own && showReceiptLabel && receiptLabel.isNotBlank()) {
            Box(Modifier.fillMaxWidth().padding(top = 3.dp, end = 4.dp), contentAlignment = Alignment.CenterEnd) {
                AnimatedContent(
                    targetState = receiptLabel,
                    transitionSpec = { fadeIn(tween(200)) togetherWith fadeOut(tween(150)) },
                    label = "receipt-label",
                ) { text ->
                    Text(
                        text,
                        style = MaterialTheme.typography.labelSmall,
                        color = if (receipt is MessageReceipt.ReadSome || receipt is MessageReceipt.ReadAll) {
                            MaterialTheme.colorScheme.primary
                        } else MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }
    }
    }
}

/** Decodes a chat photo's data URL; null if it is not a readable picture. */
private fun decodePhoto(dataUrl: String): ImageBitmap? = runCatching {
    val bytes = Base64.decode(dataUrl.substringAfter("base64,"), Base64.DEFAULT)
    BitmapFactory.decodeByteArray(bytes, 0, bytes.size)?.asImageBitmap()
}.getOrNull()
