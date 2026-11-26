package com.sevenlabs.chat

/** HTTP calls the device shell needs. Permission checks stay on the server. */
interface ChatApi {
    fun register(baseUrl: String, email: String, username: String, password: String, displayName: String?): AuthSession

    fun login(baseUrl: String, identifier: String, password: String): AuthSession

    fun logout(baseUrl: String, token: String)

    fun communities(baseUrl: String, token: String): List<CommunitySummary>

    fun discoverCommunities(baseUrl: String, token: String): List<CommunitySummary>

    fun community(baseUrl: String, token: String, communityId: String): CommunityDetail

    fun createCommunity(baseUrl: String, token: String, name: String): CommunityDetail

    fun joinCommunity(baseUrl: String, token: String, communityId: String): CommunityDetail

    fun conversation(baseUrl: String, token: String, conversationId: String): ConversationAccess

    fun messages(baseUrl: String, token: String, conversationId: String, cursor: String?): MessagePage

    fun sendMessage(baseUrl: String, token: String, conversationId: String, content: String): ChatMessage

    fun markRead(baseUrl: String, token: String, conversationId: String)
}
