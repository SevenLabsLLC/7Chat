package com.sevenlabs.chat

import java.net.URI
import java.net.http.HttpClient
import java.net.http.HttpRequest
import java.net.http.HttpResponse
import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.attribute.PosixFilePermission

/**
 * Bearer-token client for the 7Chat HTTP API.
 * This module runs on the JVM so it can be tested without an Android SDK.
 * A device build should keep the token in encrypted platform storage. [FileTokenStore] is the tested stand-in.
 */
class SevenChatClient(
    private val baseUrl: String,
    private val http: HttpClient = HttpClient.newHttpClient(),
) {
    fun register(email: String, username: String, password: String, displayName: String? = null): AuthSession {
        val nameField = if (displayName == null) "" else ",\"displayName\":${jsonString(displayName)}"
        return parseSession(
            send(
                "/api/v1/auth/register",
                "POST",
                """{"email":${jsonString(email)},"username":${jsonString(username)},"password":${jsonString(password)}$nameField}""",
                token = null,
            ),
        )
    }

    fun login(identifier: String, password: String): AuthSession {
        return parseSession(
            send(
                "/api/v1/auth/login",
                "POST",
                """{"identifier":${jsonString(identifier)},"password":${jsonString(password)}}""",
                token = null,
            ),
        )
    }

    fun me(token: String): PublicUser {
        val body = send("/api/v1/auth/me", "GET", body = null, token = token)
        val user = sliceObject(body, "user") ?: throw ApiException(200, "Response did not include a user")
        return parseUser(user)
    }

    fun logout(token: String) {
        send("/api/v1/auth/logout", "POST", body = null, token = token)
    }

    private fun send(path: String, method: String, body: String?, token: String?): String {
        val builder = HttpRequest.newBuilder(URI.create(baseUrl.trimEnd('/') + path)).header("accept", "application/json")
        if (token != null) builder.header("authorization", "Bearer $token")
        if (body != null) {
            builder.header("content-type", "application/json")
            builder.method(method, HttpRequest.BodyPublishers.ofString(body))
        } else if (method == "GET") {
            builder.GET()
        } else {
            builder.method(method, HttpRequest.BodyPublishers.noBody())
        }
        val response = http.send(builder.build(), HttpResponse.BodyHandlers.ofString())
        if (response.statusCode() !in 200..299) {
            throw ApiException(response.statusCode(), response.body())
        }
        return response.body()
    }
}

class FileTokenStore(private val path: Path) {
    fun save(token: String) {
        val parent = path.parent
        if (parent != null) Files.createDirectories(parent)
        Files.writeString(path, token)
        Files.setPosixFilePermissions(
            path,
            setOf(PosixFilePermission.OWNER_READ, PosixFilePermission.OWNER_WRITE),
        )
    }

    fun load(): String? {
        if (!Files.exists(path)) return null
        return Files.readString(path).trim()
    }
}

data class PublicUser(
    val id: String,
    val email: String,
    val username: String,
    val emailVerified: Boolean,
    val staff: Boolean,
)

data class AuthSession(val user: PublicUser, val sessionToken: String)

class ApiException(val status: Int, message: String) : RuntimeException(message)

private fun parseSession(body: String): AuthSession {
    val user = sliceObject(body, "user") ?: throw ApiException(200, "Response did not include a user")
    return AuthSession(parseUser(user), stringField(body, "sessionToken"))
}

private fun parseUser(objectJson: String): PublicUser {
    return PublicUser(
        id = stringField(objectJson, "id"),
        email = stringField(objectJson, "email"),
        username = stringField(objectJson, "username"),
        emailVerified = booleanField(objectJson, "emailVerified"),
        staff = booleanField(objectJson, "staff"),
    )
}

private fun sliceObject(json: String, field: String): String? {
    val key = """"$field":"""
    val start = json.indexOf(key)
    if (start < 0) return null
    val brace = json.indexOf('{', start + key.length)
    if (brace < 0) return null
    var depth = 0
    for (index in brace until json.length) {
        when (json[index]) {
            '{' -> depth += 1
            '}' -> {
                depth -= 1
                if (depth == 0) return json.substring(brace, index + 1)
            }
        }
    }
    return null
}

private fun stringField(json: String, field: String): String {
    val match = Regex(""""$field"\s*:\s*"((?:\\.|[^"])*)"""").find(json) ?: throw ApiException(200, "Missing $field")
    return match.groupValues[1].replace("\\\"", "\"").replace("\\\\", "\\")
}

private fun booleanField(json: String, field: String): Boolean {
    val match = Regex(""""$field"\s*:\s*(true|false)""").find(json) ?: throw ApiException(200, "Missing $field")
    return match.groupValues[1] == "true"
}

private fun jsonString(value: String): String {
    return "\"" + value.replace("\\", "\\\\").replace("\"", "\\\"") + "\""
}
