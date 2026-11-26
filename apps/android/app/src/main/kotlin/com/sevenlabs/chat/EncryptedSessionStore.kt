package com.sevenlabs.chat

import android.content.Context
import android.content.SharedPreferences
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKeys

/** Bearer token in encrypted platform storage. This is not a world-readable file. */
class EncryptedSessionStore(context: Context) : SessionStore {
    private val prefs: SharedPreferences = EncryptedSharedPreferences.create(
        FILE,
        MasterKeys.getOrCreate(MasterKeys.AES256_GCM_SPEC),
        context.applicationContext,
        EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
        EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM,
    )

    override fun load(): SavedSession? {
        val baseUrl = prefs.getString(KEY_URL, null) ?: return null
        return SavedSession(
            baseUrl = baseUrl,
            token = prefs.getString(KEY_TOKEN, null),
            username = prefs.getString(KEY_USER, null),
        )
    }

    override fun save(session: SavedSession) {
        val editor = prefs.edit().putString(KEY_URL, session.baseUrl)
        if (session.token == null) editor.remove(KEY_TOKEN) else editor.putString(KEY_TOKEN, session.token)
        if (session.username == null) editor.remove(KEY_USER) else editor.putString(KEY_USER, session.username)
        editor.apply()
    }

    private companion object {
        const val FILE = "7chat.session"
        const val KEY_URL = "baseUrl"
        const val KEY_TOKEN = "token"
        const val KEY_USER = "username"
    }
}
