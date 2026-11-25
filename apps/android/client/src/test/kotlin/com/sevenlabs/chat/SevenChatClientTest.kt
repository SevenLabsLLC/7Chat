package com.sevenlabs.chat

import com.sun.net.httpserver.HttpServer
import java.net.InetSocketAddress
import java.nio.file.Files
import java.nio.file.attribute.PosixFilePermission
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertTrue

class SevenChatClientTest {
    @Test
    fun `login me and logout send the bearer token and keep it off the login call`() {
        val seen = mutableListOf<Pair<String, String?>>()
        val server = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0)
        server.createContext("/") { exchange ->
            val auth = exchange.requestHeaders.getFirst("Authorization")
            seen += exchange.requestURI.path to auth
            val body = when (exchange.requestURI.path) {
                "/api/v1/auth/login" ->
                    """{"user":{"id":"u1","email":"a@example.com","username":"ada","emailVerified":false,"staff":false},"sessionToken":"secret-token","expiresAt":"2030-01-01T00:00:00.000Z"}"""
                "/api/v1/auth/me" ->
                    """{"user":{"id":"u1","email":"a@example.com","username":"ada","emailVerified":false,"staff":false}}"""
                else -> """{"ok":true}"""
            }
            val bytes = body.toByteArray()
            exchange.sendResponseHeaders(200, bytes.size.toLong())
            exchange.responseBody.use { it.write(bytes) }
        }
        server.start()
        try {
            val port = server.address.port
            val client = SevenChatClient("http://127.0.0.1:$port")
            val session = client.login("ada", "correcthorse1")
            assertEquals("secret-token", session.sessionToken)
            assertEquals("ada", session.user.username)
            assertEquals(false, session.user.staff)
            val me = client.me(session.sessionToken)
            assertEquals("u1", me.id)
            client.logout(session.sessionToken)
        } finally {
            server.stop(0)
        }
        assertEquals(null, seen[0].second)
        assertEquals("Bearer secret-token", seen[1].second)
        assertEquals("Bearer secret-token", seen[2].second)
    }

    @Test
    fun `a rejected login surfaces the status`() {
        val server = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0)
        server.createContext("/") { exchange ->
            val bytes = """{"message":"Invalid email/username or password"}""".toByteArray()
            exchange.sendResponseHeaders(401, bytes.size.toLong())
            exchange.responseBody.use { it.write(bytes) }
        }
        server.start()
        try {
            val client = SevenChatClient("http://127.0.0.1:${server.address.port}")
            val error = assertFailsWith<ApiException> { client.login("ada", "nope") }
            assertEquals(401, error.status)
        } finally {
            server.stop(0)
        }
    }

    @Test
    fun `token file is owner read write only`() {
        val path = Files.createTempDirectory("7chat-token").resolve("session")
        val store = FileTokenStore(path)
        store.save("secret-token")
        assertEquals("secret-token", store.load())
        val permissions = Files.getPosixFilePermissions(path)
        assertTrue(PosixFilePermission.OWNER_READ in permissions)
        assertTrue(PosixFilePermission.OWNER_WRITE in permissions)
        assertTrue(PosixFilePermission.GROUP_READ !in permissions)
        assertTrue(PosixFilePermission.OTHERS_READ !in permissions)
    }
}
