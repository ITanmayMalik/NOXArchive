package com.tldr.workspace.feature.chat.ui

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
import androidx.compose.foundation.BorderStroke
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

private enum class ThreadDialog { Members, Invite, Leave, DeleteForMe }

/**
 * Opens an authorized group or direct conversation, with a bounded live window and pageable history.
 * @param repository Chat transport.
 * @param identity Signed-in sender.
 * @param spaceId Shared chat the thread belongs to.
 * @param directId Private conversation ID, or null for the group.
 * @param title Visible group label or recipient name.
 * @param openWork Opens the shared work board for this project.
 * @param showDrafts Opens private legacy drafts when owned locally.
 * @param back Returns to the previous screen.
 */
@Composable
internal fun ChatThreadPage(
    repository: ChatRepository, identity: ChatIdentity, spaceId: String, directId: String?, title: String,
    openWork: () -> Unit, showDrafts: (() -> Unit)?, back: () -> Unit,
) {
    var accessRetry by remember(spaceId) { mutableIntStateOf(0) }
    val access by remember(identity.uid, spaceId, accessRetry) { repository.link(identity.uid, spaceId) }
        .collectAsStateWithLifecycle(null)
    val link = access?.getOrNull()
    when {
        access == null -> LinearProgressIndicator(Modifier.fillMaxWidth())
        access?.isFailure == true -> Box(Modifier.fillMaxSize().padding(20.dp)) {
            EmptyPanel("Chat is unavailable", "Check your connection and try again.", "Retry", { accessRetry++ })
        }
        link == null -> Box(Modifier.fillMaxSize().padding(20.dp)) {
            EmptyPanel("Chat access ended", "Check that you still have access to this project chat.")
        }
        else -> ChatThread(repository, identity, link, directId, title, openWork, showDrafts, back)
    }
}

/**
 * Renders a member-only messenger thread with replies, unsend, and per-user archive/delete.
 * @param repository Chat transport.
 * @param identity Signed-in sender.
 * @param link Member's chat link with project title and ownership.
 * @param directId Private conversation ID, or null for the group.
 * @param title Visible group label or recipient name.
 * @param openWork Opens the shared work board for this project.
 * @param showDrafts Opens private legacy drafts when owned locally.
 * @param back Returns to the previous screen.
 */
@Composable
private fun ChatThread(
    repository: ChatRepository, identity: ChatIdentity, link: ChatLink, directId: String?, title: String,
    openWork: () -> Unit, showDrafts: (() -> Unit)?, back: () -> Unit,
) {
    val spaceId = link.id
    val context = LocalContext.current
    var retry by remember(spaceId, directId) { mutableIntStateOf(0) }
    val result by remember(spaceId, directId, retry) { repository.messages(spaceId, directId) }
        .collectAsStateWithLifecycle(null)
    val roster by remember(spaceId, retry) { repository.members(spaceId) }.collectAsStateWithLifecycle(null)
    val threadState by remember(identity.uid, spaceId, directId, retry) {
        repository.chatState(identity.uid, spaceId, directId)
    }.collectAsStateWithLifecycle(null)
    val presenceResult by remember(spaceId, directId, retry) { repository.presence(spaceId, directId) }
        .collectAsStateWithLifecycle(null)
    val presence = presenceResult?.getOrNull().orEmpty()
    val members = roster?.getOrNull().orEmpty()
    val names = members.associate { it.uid to it.name }
    val recent = result?.getOrNull()
    var older by remember(spaceId, directId) { mutableStateOf<ChatPage?>(null) }
    var observed by remember(spaceId, directId) { mutableStateOf<List<ChatMessage>>(emptyList()) }
    LaunchedEffect(recent) {
        if (recent != null && older != null) {
            observed = (recent.messages + observed).distinctBy(ChatMessage::id).filterNot(ChatMessage::pending)
        }
    }
    val allLoaded = if (recent == null) emptyList() else {
        (recent.messages + observed + older?.messages.orEmpty()).distinctBy(ChatMessage::id).sortedBy { it.time ?: Instant.MAX }
    }
    val clearedBefore = threadState?.getOrNull()?.deletedAt
    val visible = remember(allLoaded, clearedBefore) { allLoaded.visibleAfter(clearedBefore) }
    val oldestVisibleTime = allLoaded.firstOrNull { !it.pending }?.time
    val reachedClearedCutoff = clearedBefore != null && oldestVisibleTime != null && !oldestVisibleTime.isAfter(clearedBefore)
    val isArchived = resolveChatVisibility(
        threadState?.getOrNull(), link.lastMessageAt, link.lastSender, identity.uid,
    ) == ChatVisibility.Archived

    val pagination = rememberChatTask()
    val delivery = rememberChatTask()
    val manageTask = rememberChatTask()
    val scope = rememberCoroutineScope()
    val focus = LocalFocusManager.current
    var showChatInfo by rememberSaveable(spaceId, directId) { mutableStateOf(false) }
    var dialog by rememberSaveable(spaceId, directId) { mutableStateOf<ThreadDialog?>(null) }
    var replyingTo by remember(spaceId, directId) { mutableStateOf<ChatMessage?>(null) }
    var selectedMessage by remember(spaceId, directId) { mutableStateOf<ChatMessage?>(null) }
    var unsendingMessage by remember(spaceId, directId) { mutableStateOf<ChatMessage?>(null) }
    val composer = rememberTextFieldState()
    var failedDraft by rememberSaveable(spaceId, directId) { mutableStateOf<String?>(null) }
    var isTypingSent by remember(spaceId, directId) { mutableStateOf(false) }
    var lastTypingSentAt by remember(spaceId, directId) { mutableLongStateOf(0L) }
    val hasDraft = composer.text.isNotBlank()
    val draftLength = composer.text.length

    LaunchedEffect(spaceId, directId, hasDraft, draftLength) {
        if (!hasDraft) {
            if (isTypingSent) {
                isTypingSent = false
                runCatching { repository.setTyping(spaceId, directId, identity.uid, false) }
            }
        } else {
            val currentMs = System.currentTimeMillis()
            if (!isTypingSent || currentMs - lastTypingSentAt >= 3_500L) {
                isTypingSent = true
                lastTypingSentAt = currentMs
                runCatching { repository.setTyping(spaceId, directId, identity.uid, true) }
            }
            delay(4_000L)
            isTypingSent = false
            runCatching { repository.setTyping(spaceId, directId, identity.uid, false) }
        }
    }
    DisposableEffect(spaceId, directId, identity.uid) {
        onDispose {
            if (isTypingSent) {
                scope.launch {
                    withContext(NonCancellable) {
                        runCatching { repository.setTyping(spaceId, directId, identity.uid, false) }
                    }
                }
            }
        }
    }

    var now by remember(spaceId, directId) { mutableStateOf(Instant.now()) }
    val hasPeerTyping = presence.values.any { it.uid != identity.uid && it.typingAt != null }
    LaunchedEffect(hasPeerTyping, presence) {
        now = Instant.now()
        while (hasPeerTyping) {
            delay(1_000L)
            now = Instant.now()
        }
    }
    val typers = remember(presence, identity.uid, now) { activeTypers(presence, identity.uid, now) }
    val latestMessageId = visible.lastOrNull { !it.pending }?.id
    LaunchedEffect(spaceId, directId, result?.isSuccess, latestMessageId) {
        if (result?.isSuccess == true && latestMessageId != null) {
            runCatching { repository.markRead(spaceId, directId, identity.uid) }
        }
    }

    val peerIds = remember(directId, members, identity.uid) {
        if (directId != null) directId.split('~').filter { it != identity.uid }.toSet()
        else members.map { it.uid }.filter { it != identity.uid }.toSet()
    }
    val latestOwnMessageId = remember(visible, identity.uid) {
        visible.lastOrNull { it.sender == identity.uid && !it.unsent }?.id
    }
    val oldest = older ?: recent
    val heading = if (directId == null) link.title.ifBlank { title } else title
    val subtitle = when {
        directId != null -> "Direct message · ${link.title}"
        members.isNotEmpty() -> if (members.size == 1) "1 member" else "${members.size} members"
        else -> "Project chat"
    }
    val zone = remember { ZoneId.systemDefault() }
    val openInfo = {
        focus.clearFocus()
        showChatInfo = true
    }

    Box(Modifier.fillMaxSize()) {
        Column(
            Modifier.fillMaxSize().background(MaterialTheme.colorScheme.surface).imePadding().semantics { if (showChatInfo) hideFromAccessibility() },
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            ThreadTopBar(
                title = heading,
                subtitle = subtitle,
                isGroup = directId == null,
                photo = if (directId != null) members.firstOrNull { it.uid != identity.uid && it.uid in directId.split('~') }?.photo else null,
                busy = manageTask.busy,
                back = back,
                openInfo = openInfo,
                actions = buildList {
                    add(MenuAction("Chat info", openInfo))
                    add(MenuAction("Members") { dialog = ThreadDialog.Members })
                    if (link.owner) add(MenuAction("Invite teammate") { dialog = ThreadDialog.Invite })
                    add(MenuAction("Shared work", openWork))
                    showDrafts?.let { add(MenuAction("Saved drafts", it)) }
                    add(MenuAction(if (isArchived) "Unarchive chat" else "Archive chat") {
                        manageTask.run("Could not update archive status. Try again.") {
                            repository.setArchived(identity.uid, spaceId, directId, !isArchived)
                            if (!isArchived) back()
                        }
                    })
                    add(MenuAction("Delete chat for me") { dialog = ThreadDialog.DeleteForMe })
                    if (!link.owner) add(MenuAction("Leave chat") { dialog = ThreadDialog.Leave })
                },
            )
        HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.5f))
        ChatTaskError(manageTask)
        if (result?.isFailure == true) {
            Box(Modifier.widthIn(max = 800.dp).fillMaxWidth().padding(16.dp)) {
                EmptyPanel("Messages could not load", "Check your connection or chat access.", "Retry", { retry++ })
            }
        } else {
            LazyColumn(
                Modifier.weight(1f).widthIn(max = 800.dp).fillMaxWidth(),
                reverseLayout = true,
                contentPadding = PaddingValues(horizontal = 18.dp, vertical = 18.dp),
            ) {
                items(visible.asReversed().withIndex().toList(), key = { "msg-${it.value.id}" }) { indexed ->
                    val reverseIndex = indexed.index
                    val message = indexed.value
                    val chronologicalIndex = visible.lastIndex - reverseIndex
                    val olderNeighbor = visible.getOrNull(chronologicalIndex - 1)
                    val newerNeighbor = visible.getOrNull(chronologicalIndex + 1)
                    val msgDate = message.time?.atZone(zone)?.toLocalDate()
                    val olderDate = olderNeighbor?.time?.atZone(zone)?.toLocalDate()
                    val newerDate = newerNeighbor?.time?.atZone(zone)?.toLocalDate()
                    val isFirstInRun = olderNeighbor == null || msgDate != olderDate ||
                        olderNeighbor.sender != message.sender || olderNeighbor.unsent != message.unsent
                    val isLastInRun = newerNeighbor == null || msgDate != newerDate ||
                        newerNeighbor.sender != message.sender || newerNeighbor.unsent != message.unsent
                    val own = message.sender == identity.uid
                    val senderName = if (own) "You" else names[message.sender] ?: "Project member"

                    Column(Modifier.fillMaxWidth().animateItem()) {
                        if (msgDate != null && msgDate != olderDate) DateDividerPill(msgDate)
                        Spacer(Modifier.height(if (isFirstInRun) 10.dp else 3.dp))
                        val receipt = if (own && !message.unsent) resolveMessageReceipt(message, peerIds, presence) else null
                        val receiptText = receipt?.let {
                            formatReceiptLabel(it, directId == null) { uid -> names[uid] ?: "Project member" }
                        }.orEmpty()
                        SafeMessageRow(
                            message = message,
                            sender = senderName,
                            senderPhoto = members.firstOrNull { it.uid == message.sender }?.photo,
                            own = own,
                            isGroup = directId == null,
                            showSenderName = directId == null && !own && isFirstInRun && !message.unsent,
                            showAvatar = directId == null && !own && isLastInRun && !message.unsent,
                            isLastInRun = isLastInRun,
                            receipt = receipt,
                            showReceiptLabel = message.id == latestOwnMessageId,
                            receiptLabel = receiptText,
                            resolveSender = { uid -> if (uid == identity.uid) "You" else names[uid] ?: "Project member" },
                            isReplyTargetUnsent = { id -> allLoaded.firstOrNull { it.id == id }?.unsent == true },
                            onLongPress = { if (!message.unsent && !manageTask.busy) selectedMessage = message },
                            onSwipeReply = { if (!manageTask.busy) replyingTo = message },
                        )
                    }
                }
                if (visible.isEmpty()) item(key = "empty-thread") {
                    if (result == null) LinearProgressIndicator(Modifier.fillMaxWidth())
                    else EmptyPanel(
                        "No messages yet",
                        if (clearedBefore != null) "History cleared on your device. Send a message to start fresh."
                        else "Messages are private to current members and appear here as they arrive.",
                    )
                }
                val cursor = oldest?.oldest
                if (oldest?.hasMore == true && cursor != null && !reachedClearedCutoff) item(key = "load-earlier") {
                    Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
                        TextButton(enabled = !pagination.busy, onClick = {
                            pagination.run("Could not load earlier messages. Try again.") {
                                val page = repository.older(spaceId, directId, cursor)
                                observed = (recent?.messages.orEmpty() + observed + older?.messages.orEmpty())
                                    .distinctBy(ChatMessage::id).filterNot(ChatMessage::pending)
                                older = page
                            }
                        }) { Text(if (pagination.busy) "Loading…" else "Load earlier messages") }
                        ChatTaskError(pagination)
                    }
                }
            }
            AnimatedVisibility(
                visible = typers.isNotEmpty(),
                enter = expandVertically(tween(200)) + fadeIn(tween(180)),
                exit = shrinkVertically(tween(180)) + fadeOut(tween(140)),
                modifier = Modifier.widthIn(max = 800.dp).fillMaxWidth(),
            ) {
                val typingLabel = formatTypingLabel(typers, directId == null) { uid -> names[uid] ?: "Someone" }
                TypingIndicatorBubble(typingLabel)
            }
            Surface(Modifier.fillMaxWidth(), color = MaterialTheme.colorScheme.surface) {
                Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
                    Column(
                        Modifier.widthIn(max = 800.dp).fillMaxWidth().padding(horizontal = 16.dp, vertical = 12.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        val failed = failedDraft
                        AnimatedVisibility(
                            visible = failed != null,
                            enter = expandVertically(tween(200)) + fadeIn(tween(180)),
                            exit = shrinkVertically(tween(180)) + fadeOut(tween(140)),
                        ) {
                            if (failed != null) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Box(Modifier.weight(1f)) { ChatTaskError(delivery) }
                                    TextButton(enabled = composer.text.isEmpty(), onClick = {
                                        composer.setTextAndPlaceCursorAtEnd(failed)
                                        failedDraft = null
                                    }) { Text("Restore text") }
                                    TextButton(onClick = { failedDraft = null }) { Text("Dismiss") }
                                }
                            }
                        }
                        AnimatedVisibility(
                            visible = replyingTo != null,
                            enter = expandVertically(tween(200)) + fadeIn(tween(180)),
                            exit = shrinkVertically(tween(180)) + fadeOut(tween(140)),
                        ) {
                            replyingTo?.let { target ->
                                val replyAuthor = if (target.sender == identity.uid) "yourself"
                                else names[target.sender] ?: "Project member"
                                ReplyComposerBanner(replyAuthor, target.body) { replyingTo = null }
                            }
                        }
                        Row(verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedTextField(
                                state = composer,
                                placeholder = { Text(if (directId == null) "Message the team…" else "Write a message…") },
                                modifier = Modifier.weight(1f).accessibleLabel("Message text"),
                                lineLimits = TextFieldLineLimits.MultiLine(1, 4),
                                shape = RoundedCornerShape(24.dp),
                                colors = OutlinedTextFieldDefaults.colors(
                                    focusedContainerColor = MaterialTheme.colorScheme.surface,
                                    unfocusedContainerColor = MaterialTheme.colorScheme.surface,
                                ),
                                isError = composer.text.length > CHAT_BODY_LIMIT,
                            )
                            val canSend = !delivery.busy && composer.text.isNotBlank() &&
                                composer.text.length <= CHAT_BODY_LIMIT && result?.isSuccess == true
                            val sendContainer by animateColorAsState(
                                if (canSend) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surfaceContainerHighest,
                                tween(180),
                                label = "send-bg",
                            )
                            val sendContent by animateColorAsState(
                                if (canSend) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurfaceVariant,
                                tween(180),
                                label = "send-fg",
                            )
                            FilledIconButton(
                                enabled = canSend,
                                colors = IconButtonDefaults.filledIconButtonColors(
                                    containerColor = sendContainer,
                                    contentColor = sendContent,
                                    disabledContainerColor = sendContainer,
                                    disabledContentColor = sendContent,
                                ),
                                modifier = Modifier.size(48.dp).accessibleLabel("Send message"),
                                onClick = {
                                    val text = composer.text.toString()
                                    val replyPayload = replyingTo?.let {
                                        MessageReply(it.id, it.sender, it.body.trim().replace('\n', ' ').take(160))
                                    }
                                    failedDraft = null
                                    replyingTo = null
                                    composer.clearText()
                                    delivery.run("Message could not send.") {
                                        try {
                                            repository.send(spaceId, directId, identity.uid, text, replyPayload)
                                        } catch (error: Exception) {
                                            if (error is CancellationException) throw error
                                            failedDraft = text
                                            throw error
                                        }
                                    }
                                },
                            ) { TldrIcon(AppIcon.Send) }
                        }
                        if (composer.text.length > CHAT_BODY_LIMIT) {
                            Text("Use 4,000 characters or fewer.", color = MaterialTheme.colorScheme.error,
                                style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }
            }
        }
        }

        ChatInfoSheet(
            visible = showChatInfo,
            link = link,
            directId = directId,
            title = heading,
            identity = identity,
            members = members,
            membersLoading = roster == null,
            isArchived = isArchived,
            task = manageTask,
            repository = repository,
            openWork = openWork,
            showDrafts = showDrafts,
            onToggleArchive = {
                manageTask.run("Could not update archive status. Try again.") {
                    repository.setArchived(identity.uid, spaceId, directId, !isArchived)
                    if (!isArchived) {
                        showChatInfo = false
                        back()
                    }
                }
            },
            onDeleteForMe = {
                manageTask.run("Could not delete this chat. Try again.") {
                    repository.deleteForMe(identity.uid, spaceId, directId)
                    showChatInfo = false
                    back()
                }
            },
            onLeaveChat = {
                manageTask.run("Could not leave the chat. Try again.") {
                    repository.removeMember(link.id, identity.uid)
                    showChatInfo = false
                    back()
                }
            },
            dismiss = { showChatInfo = false },
        )
    }

    selectedMessage?.let { msg ->
        val sheetTitle = if (msg.sender == identity.uid) {
            val status = formatReceiptLabel(resolveMessageReceipt(msg, peerIds, presence), directId == null) { uid ->
                names[uid] ?: "Project member"
            }
            "Message · $status"
        } else "Message"
        val actionsList = buildList {
            add(ItemAction("Reply", AppIcon.Reply) { replyingTo = msg })
            add(ItemAction("Copy text", AppIcon.Copy) {
                context.getSystemService(ClipboardManager::class.java)
                    ?.setPrimaryClip(ClipData.newPlainText("Message", msg.body))
            })
            if (msg.sender == identity.uid && !msg.pending) {
                add(ItemAction("Unsend", AppIcon.Delete, destructive = true) { unsendingMessage = msg })
            }
        }
        ItemActionsSheet(sheetTitle, actionsList) { selectedMessage = null }
    }
    unsendingMessage?.let { msg ->
        AlertDialog(
            onDismissRequest = { if (!manageTask.busy) unsendingMessage = null },
            title = { Text("Unsend message?") },
            text = { Text("This removes the message for everyone in this chat.") },
            confirmButton = {
                TextButton(enabled = !manageTask.busy, onClick = {
                    val targetId = msg.id
                    unsendingMessage = null
                    manageTask.run("Could not unsend this message. Try again.") {
                        repository.unsend(spaceId, directId, targetId)
                    }
                }) { Text("Unsend", color = MaterialTheme.colorScheme.error) }
            },
            dismissButton = {
                TextButton(enabled = !manageTask.busy, onClick = { unsendingMessage = null }) { Text("Cancel") }
            },
        )
    }

    when (dialog) {
        ThreadDialog.Members -> ChatMembersDialog(
            members, roster == null, link.owner, manageTask, { dialog = null },
        ) { uid ->
            manageTask.run("Could not remove the member. Try again.") { repository.removeMember(link.id, uid) }
        }
        ThreadDialog.Invite -> InviteChatDialog({ dialog = null }) { repository.createInvite(link.id, it) }
        ThreadDialog.Leave -> LeaveChatDialog(manageTask, { dialog = null }) {
            manageTask.run("Could not leave the chat. Try again.") {
                repository.removeMember(link.id, identity.uid)
                dialog = null
                back()
            }
        }
        ThreadDialog.DeleteForMe -> AlertDialog(
            onDismissRequest = { if (!manageTask.busy) dialog = null },
            title = { Text("Delete chat on your device?") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("This clears the chat history on your account only. Other members keep their history, and a new message will reopen the chat.")
                    ChatTaskError(manageTask)
                }
            },
            confirmButton = {
                TextButton(enabled = !manageTask.busy, onClick = {
                    manageTask.run("Could not delete this chat. Try again.") {
                        repository.deleteForMe(identity.uid, spaceId, directId)
                        dialog = null
                        back()
                    }
                }) { Text("Delete for me", color = MaterialTheme.colorScheme.error) }
            },
            dismissButton = {
                TextButton(enabled = !manageTask.busy, onClick = { dialog = null }) { Text("Cancel") }
            },
        )
        null -> Unit
    }
}
