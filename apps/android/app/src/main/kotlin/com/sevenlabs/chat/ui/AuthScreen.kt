package com.sevenlabs.chat.ui

import androidx.compose.foundation.Image
import com.sevenlabs.chat.ChatUiState
import com.sevenlabs.chat.ChatViewModel
import com.sevenlabs.chat.R
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp

@Composable
fun AuthScreen(state: ChatUiState, model: ChatViewModel) {
    var registering by rememberSaveable { mutableStateOf(false) }
    var email by rememberSaveable { mutableStateOf("") }
    var username by rememberSaveable { mutableStateOf("") }
    var displayName by rememberSaveable { mutableStateOf("") }
    var identifier by rememberSaveable { mutableStateOf("") }
    var password by rememberSaveable { mutableStateOf("") }
    Column(
        modifier = Modifier
            .fillMaxSize()
            .imePadding()
            .verticalScroll(rememberScrollState())
            .padding(24.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Image(
            painter = painterResource(R.drawable.ic_mark),
            contentDescription = "7Chat",
            modifier = Modifier.height(72.dp),
        )
        Text("7Chat", style = MaterialTheme.typography.headlineLarge)
        Text(
            "Sign in to an API you run. The emulator reaches this computer at 10.0.2.2.",
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        if (state.error != null) {
            StatusBanner(state.error, isError = true, onDismiss = model::dismissStatus)
        }
        OutlinedTextField(
            value = state.serverUrl,
            onValueChange = model::updateServerUrl,
            modifier = Modifier.fillMaxWidth(),
            label = { Text("Server") },
            placeholder = { Text("http://10.0.2.2:3001") },
            singleLine = true,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri),
        )
        if (registering) {
            OutlinedTextField(
                value = email,
                onValueChange = { email = it },
                modifier = Modifier.fillMaxWidth(),
                label = { Text("Email") },
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
            )
            OutlinedTextField(
                value = username,
                onValueChange = { username = it },
                modifier = Modifier.fillMaxWidth(),
                label = { Text("Username") },
                supportingText = { Text("3–32 characters, starting with a letter") },
                singleLine = true,
            )
            OutlinedTextField(
                value = displayName,
                onValueChange = { displayName = it },
                modifier = Modifier.fillMaxWidth(),
                label = { Text("Display name") },
                singleLine = true,
            )
        } else {
            OutlinedTextField(
                value = identifier,
                onValueChange = { identifier = it },
                modifier = Modifier.fillMaxWidth(),
                label = { Text("Email or username") },
                singleLine = true,
            )
        }
        OutlinedTextField(
            value = password,
            onValueChange = { password = it },
            modifier = Modifier.fillMaxWidth(),
            label = { Text("Password") },
            supportingText = {
                if (registering) Text("10 or more characters, with a letter and a number")
            },
            singleLine = true,
            visualTransformation = PasswordVisualTransformation(),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
        )
        Button(
            onClick = {
                if (registering) model.register(email, username, password, displayName)
                else model.login(identifier, password)
            },
            enabled = !state.busy,
            modifier = Modifier.fillMaxWidth(),
        ) {
            Text(if (registering) "Create account" else "Sign in")
        }
        TextButton(
            onClick = { registering = !registering },
            enabled = !state.busy,
        ) {
            Text(if (registering) "Have an account? Sign in" else "New here? Create an account")
        }
        Spacer(Modifier.height(12.dp))
    }
}
