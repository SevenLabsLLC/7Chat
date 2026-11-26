package com.sevenlabs.chat

import java.util.concurrent.TimeUnit
import okhttp3.OkHttpClient

class HttpChatApi(
    private val http: OkHttpClient = OkHttpClient.Builder()
        .followRedirects(false)
        .followSslRedirects(false)
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(30, TimeUnit.SECONDS)
        .writeTimeout(30, TimeUnit.SECONDS)
        .build(),
) : ChatApi {
    private fun client(baseUrl: String) = SevenChatClient(baseUrl, http)

    override fun register(baseUrl: String, email: String, username: String, password: String, displayName: String?): AuthSession {
        return client(baseUrl).register(email, username, password, displayName)
    }

    override fun login(baseUrl: String, identifier: String, password: String): AuthSession {
        return client(baseUrl).login(identifier, password)
    }

    override fun logout(baseUrl: String, token: String) {
        client(baseUrl).logout(token)
    }

    override fun communities(baseUrl: String, token: String): List<CommunitySummary> {
        return client(baseUrl).communities(token)
    }

    override fun discoverCommunities(baseUrl: String, token: String): List<CommunitySummary> {
        return client(baseUrl).discoverCommunities(token)
    }

    override fun community(baseUrl: String, token: String, communityId: String): CommunityDetail {
        return client(baseUrl).community(token, communityId)
    }

    override fun createCommunity(baseUrl: String, token: String, name: String): CommunityDetail {
        return client(baseUrl).createCommunity(token, name)
    }

    override fun joinCommunity(baseUrl: String, token: String, communityId: String): CommunityDetail {
        return client(baseUrl).joinCommunity(token, communityId)
    }

    override fun conversation(baseUrl: String, token: String, conversationId: String): ConversationAccess {
        return client(baseUrl).conversation(token, conversationId)
    }

    override fun messages(baseUrl: String, token: String, conversationId: String, cursor: String?): MessagePage {
        return client(baseUrl).messages(token, conversationId, cursor)
    }

    override fun sendMessage(baseUrl: String, token: String, conversationId: String, content: String): ChatMessage {
        return client(baseUrl).sendMessage(token, conversationId, content)
    }

    override fun markRead(baseUrl: String, token: String, conversationId: String) {
        client(baseUrl).markRead(token, conversationId)
    }
}
