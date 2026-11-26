package com.sevenlabs.chat

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory

class ChatViewModel(
    api: ChatApi,
    sessions: SessionStore,
) : ViewModel() {
    private val controller = ChatController(api, sessions, viewModelScope)
    val state = controller.state

    init {
        controller.start()
    }

    fun updateServerUrl(value: String) = controller.updateServerUrl(value)

    fun updateDraft(value: String) = controller.updateDraft(value)

    fun dismissStatus() = controller.dismissStatus()

    fun login(identifier: String, password: String) = controller.login(identifier, password)

    fun register(email: String, username: String, password: String, displayName: String) {
        controller.register(email, username, password, displayName)
    }

    fun logout() = controller.logout()

    fun refreshCommunities() = controller.refreshCommunities()

    fun createCommunity(name: String) = controller.createCommunity(name)

    fun join(communityId: String) = controller.join(communityId)

    fun openCommunity(communityId: String) = controller.openCommunity(communityId)

    fun refreshChannels() = controller.refreshChannels()

    fun openChannel(channel: ChannelSummary) = controller.openChannel(channel)

    fun refreshMessages() = controller.refreshMessages()

    fun loadOlder() = controller.loadOlder()

    fun send() = controller.send()

    fun back() = controller.back()

    companion object {
        fun factory(application: ChatApplication): ViewModelProvider.Factory = viewModelFactory {
            initializer { ChatViewModel(application.api, application.sessions) }
        }
    }
}
