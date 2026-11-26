package com.sevenlabs.chat

import android.app.Application

class ChatApplication : Application() {
    val sessions: SessionStore by lazy { EncryptedSessionStore(this) }
    val api: ChatApi by lazy { HttpChatApi() }
}
