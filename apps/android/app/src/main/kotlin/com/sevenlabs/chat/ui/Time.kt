package com.sevenlabs.chat.ui

import java.time.DateTimeException
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

fun formatMessageTime(iso: String, zone: ZoneId = ZoneId.systemDefault()): String {
    return try {
        val zoned = Instant.parse(iso).atZone(zone)
        DateTimeFormatter.ofPattern("MMM d, HH:mm", Locale.US).format(zoned)
    } catch (_: DateTimeException) {
        iso
    }
}
