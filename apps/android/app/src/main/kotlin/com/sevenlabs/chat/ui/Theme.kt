package com.sevenlabs.chat.ui

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp

private val Ink = Color(0xFF111318)
private val Foreground = Color(0xFFF3EFE7)
private val Surface = Color(0xFF191D24)
private val Surface2 = Color(0xFF242932)
private val Surface3 = Color(0xFF303540)
private val Muted = Color(0xFFABB0BA)
private val Brass = Color(0xFFDAA462)
private val BrassInk = Color(0xFF211A12)
private val Danger = Color(0xFFE0857B)

private val Colors = darkColorScheme(
    primary = Brass,
    onPrimary = BrassInk,
    primaryContainer = Surface3,
    onPrimaryContainer = Foreground,
    secondary = Brass,
    onSecondary = BrassInk,
    background = Ink,
    onBackground = Foreground,
    surface = Surface,
    onSurface = Foreground,
    surfaceVariant = Surface2,
    onSurfaceVariant = Muted,
    outline = Color(0xFF6C7689),
    error = Danger,
    onError = Color.Black,
)

private val Corners = Shapes(
    small = RoundedCornerShape(6.dp),
    medium = RoundedCornerShape(10.dp),
    large = RoundedCornerShape(14.dp),
)

@Composable
fun SevenChatTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = Colors,
        typography = Typography(),
        shapes = Corners,
        content = content,
    )
}
