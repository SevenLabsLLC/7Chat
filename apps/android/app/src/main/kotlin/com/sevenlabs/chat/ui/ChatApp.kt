package com.sevenlabs.chat.ui

import androidx.activity.compose.BackHandler
import com.sevenlabs.chat.ChatViewModel
import com.sevenlabs.chat.Screen
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.runtime.collectAsState

@Composable
fun ChatApp(model: ChatViewModel) {
    val state by model.state.collectAsState()
    BackHandler(enabled = state.screen == Screen.Channels || state.screen == Screen.Messages) {
        model.back()
    }
    Surface(modifier = Modifier.fillMaxSize()) {
        when (state.screen) {
            Screen.Auth -> AuthScreen(state, model)
            Screen.Communities -> CommunitiesScreen(state, model)
            Screen.Channels -> ChannelsScreen(state, model)
            Screen.Messages -> MessagesScreen(state, model)
        }
    }
}
