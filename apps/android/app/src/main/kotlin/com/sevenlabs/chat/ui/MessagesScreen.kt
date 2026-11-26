package com.sevenlabs.chat.ui

import androidx.compose.foundation.layout.Arrangement
import com.sevenlabs.chat.ChatMessage
import com.sevenlabs.chat.ChatUiState
import com.sevenlabs.chat.ChatViewModel
import com.sevenlabs.chat.authorLabel
import com.sevenlabs.chat.displayText
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp

@Composable
fun MessagesScreen(state: ChatUiState, model: ChatViewModel) {
    val listState = rememberLazyListState()
    val lastId = state.messages.lastOrNull()?.id
    LaunchedEffect(lastId) {
        if (lastId != null && state.messages.isNotEmpty()) {
            val header = if (state.nextCursor != null) 1 else 0
            listState.scrollToItem(header + state.messages.lastIndex)
        }
    }
    Scaffold(
        topBar = {
            SevenChatTopBar(
                title = state.channelName.ifBlank { "Channel" }.let { if (it.startsWith("#")) it else "# $it" },
                busy = state.busy,
                onBack = model::back,
            ) {
                TextButton(onClick = model::refreshMessages, enabled = !state.busy) { Text("Refresh") }
            }
        },
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .imePadding(),
        ) {
            StatusSlot(state, model)
            if (state.slowModeSeconds > 0) {
                Text(
                    "Slow mode is ${state.slowModeSeconds} seconds between your messages.",
                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodySmall,
                )
            }
            LazyColumn(state = listState, modifier = Modifier.weight(1f).fillMaxWidth()) {
                if (state.nextCursor != null) {
                    item {
                        TextButton(onClick = model::loadOlder, enabled = !state.busy, modifier = Modifier.padding(8.dp)) {
                            Text("Load older")
                        }
                    }
                }
                if (state.messages.isEmpty() && state.error == null && !state.busy) {
                    item {
                        Text(
                            "No messages yet.",
                            modifier = Modifier.padding(16.dp),
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
                items(state.messages, key = { it.id }) { message ->
                    MessageRow(message)
                    HorizontalDivider()
                }
            }
            Row(
                modifier = Modifier.fillMaxWidth().padding(8.dp),
                verticalAlignment = Alignment.Bottom,
                horizontalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                OutlinedTextField(
                    value = state.draft,
                    onValueChange = model::updateDraft,
                    modifier = Modifier.weight(1f),
                    enabled = state.canSend && !state.busy,
                    placeholder = {
                        Text(if (state.canSend) "Message" else "You cannot send in this channel")
                    },
                    maxLines = 6,
                )
                IconButton(
                    onClick = model::send,
                    enabled = state.canSend && state.draft.isNotBlank() && !state.busy,
                ) {
                    Icon(Icons.AutoMirrored.Filled.Send, contentDescription = "Send message")
                }
            }
        }
    }
}

@Composable
private fun MessageRow(message: ChatMessage) {
    Column(modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 10.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(message.authorLabel(), fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.primary)
            Text(
                formatMessageTime(message.createdAt),
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        Text(
            message.displayText(),
            color = if (message.deleted) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
        )
    }
}
