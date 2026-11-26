package com.sevenlabs.chat.ui

import androidx.compose.foundation.clickable
import com.sevenlabs.chat.ChannelSummary
import com.sevenlabs.chat.ChatUiState
import com.sevenlabs.chat.ChatViewModel
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

@Composable
fun ChannelsScreen(state: ChatUiState, model: ChatViewModel) {
    Scaffold(
        topBar = {
            SevenChatTopBar(
                title = state.communityName.ifBlank { "Community" },
                busy = state.busy,
                onBack = model::back,
            ) {
                TextButton(onClick = model::refreshChannels, enabled = !state.busy) { Text("Refresh") }
            }
        },
    ) { padding ->
        LazyColumn(modifier = Modifier.fillMaxSize().padding(padding)) {
            item { StatusSlot(state, model) }
            if (state.channels.isEmpty() && state.error == null && !state.busy) {
                item {
                    Text(
                        "No channels you can view.",
                        modifier = Modifier.padding(16.dp),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
            items(state.channels, key = { it.id }) { channel ->
                ChannelRow(channel, onOpen = { model.openChannel(channel) })
                HorizontalDivider()
            }
        }
    }
}

@Composable
private fun ChannelRow(channel: ChannelSummary, onOpen: () -> Unit) {
    val kind = when (channel.type) {
        "text" -> "Text"
        "voice" -> "Voice"
        "forum" -> "Forum"
        else -> channel.type
    }
    val title = if (channel.type == "text") "# ${channel.name}" else channel.name
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onOpen)
            .padding(horizontal = 16.dp, vertical = 14.dp),
    ) {
        Text(title, style = MaterialTheme.typography.titleMedium)
        val detail = buildString {
            append(kind)
            if (channel.topic.isNotBlank()) append(" · ").append(channel.topic)
            if (channel.unreadCount > 0) append(" · ").append(channel.unreadCount).append(" unread")
        }
        Text(detail, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}
