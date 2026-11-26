package com.sevenlabs.chat

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.lifecycle.viewmodel.compose.viewModel
import com.sevenlabs.chat.ui.ChatApp
import com.sevenlabs.chat.ui.SevenChatTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(0xFF111318.toInt()),
            navigationBarStyle = SystemBarStyle.dark(0xFF111318.toInt()),
        )
        val app = application as ChatApplication
        setContent {
            SevenChatTheme {
                val model: ChatViewModel = viewModel(factory = ChatViewModel.factory(app))
                ChatApp(model)
            }
        }
    }
}
