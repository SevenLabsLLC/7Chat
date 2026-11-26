package com.sevenlabs.chat.ui

import androidx.compose.foundation.clickable
import com.sevenlabs.chat.ChatUiState
import com.sevenlabs.chat.ChatViewModel
import com.sevenlabs.chat.CommunitySummary
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

@Composable
fun CommunitiesScreen(state: ChatUiState, model: ChatViewModel) {
    var creating by rememberSaveable { mutableStateOf(false) }
    var name by rememberSaveable { mutableStateOf("") }
    val joined = state.communities.map { it.id }.toSet()
    val open = state.discover.filter { it.id !in joined }
    Scaffold(
        topBar = {
            SevenChatTopBar(title = state.username?.let { "7Chat · $it" } ?: "7Chat", busy = state.busy) {
                TextButton(onClick = model::refreshCommunities, enabled = !state.busy) { Text("Refresh") }
                TextButton(onClick = model::logout) { Text("Sign out") }
            }
        },
    ) { padding ->
        LazyColumn(modifier = Modifier.fillMaxSize().padding(padding)) {
            item { StatusSlot(state, model) }
            item { SectionLabel("Your communities") }
            if (state.communities.isEmpty() && state.error == null && !state.busy) {
                item {
                    Text(
                        "You have not joined a community yet.",
                        modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
            items(state.communities, key = { it.id }) { community ->
                CommunityRow(community, action = null, onOpen = { model.openCommunity(community.id) })
                HorizontalDivider()
            }
            item {
                Button(
                    onClick = { creating = true },
                    enabled = !state.busy,
                    modifier = Modifier.padding(16.dp),
                ) {
                    Text("New community")
                }
            }
            item { SectionLabel("Public communities") }
            if (open.isEmpty() && !state.busy) {
                item {
                    Text(
                        "No other public communities.",
                        modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
            items(open, key = { it.id }) { community ->
                CommunityRow(
                    community,
                    action = "Join",
                    onOpen = { model.join(community.id) },
                )
                HorizontalDivider()
            }
        }
    }
    if (creating) {
        AlertDialog(
            onDismissRequest = { creating = false },
            title = { Text("New community") },
            text = {
                Column {
                    Text("This creates a public community with a general text channel.")
                    OutlinedTextField(
                        value = name,
                        onValueChange = { name = it },
                        modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
                        label = { Text("Name") },
                        singleLine = true,
                    )
                }
            },
            confirmButton = {
                TextButton(
                    onClick = {
                        creating = false
                        model.createCommunity(name)
                        name = ""
                    },
                    enabled = !state.busy,
                ) { Text("Create") }
            },
            dismissButton = {
                TextButton(onClick = { creating = false }) { Text("Cancel") }
            },
        )
    }
}

@Composable
private fun CommunityRow(community: CommunitySummary, action: String?, onOpen: () -> Unit) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onOpen)
            .padding(horizontal = 16.dp, vertical = 14.dp),
    ) {
        Text(community.name, style = MaterialTheme.typography.titleMedium)
        if (community.description.isNotBlank()) {
            Text(community.description, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 2)
        }
        val label = when {
            action != null -> action
            community.visibility == "private" -> "Private"
            else -> "Public"
        }
        Text(label, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.primary)
    }
}

@Composable
internal fun SectionLabel(text: String) {
    Text(
        text,
        modifier = Modifier.padding(start = 16.dp, top = 16.dp, end = 16.dp, bottom = 4.dp),
        style = MaterialTheme.typography.titleSmall,
        color = MaterialTheme.colorScheme.primary,
    )
}

@Composable
internal fun StatusSlot(state: ChatUiState, model: ChatViewModel) {
    when {
        state.error != null -> StatusBanner(state.error, isError = true, onDismiss = model::dismissStatus)
        state.notice != null -> StatusBanner(state.notice, isError = false, onDismiss = model::dismissStatus)
    }
}
