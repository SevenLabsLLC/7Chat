# 7Chat Android

`client` is a JVM Kotlin library. It registers, logs in, reads the current user, logs out, lists communities, and reads and sends text-channel messages with `Authorization: Bearer`. `FileTokenStore` writes the token to a file and sets owner read/write permissions. That file is the tested stand-in. Tests cover those calls against a local HTTP server.

`app` is the device UI: Kotlin, Jetpack Compose, and Material 3. It stores the bearer token in encrypted platform storage. A person can register or sign in, open a community text channel, and send and read messages. The server still decides who can read and send. Voice, forum posts, and direct messages are not in this app. Live socket updates are not in this app. Messages are shown as the API stores them. Messages are not end-to-end encrypted. Attached files are not described as scanned.

The app needs the address of an API you run. From the emulator that is `http://10.0.2.2:3001` when the API is on port 3001. Cleartext HTTP is allowed so that local API works. This is a debug build, not a store release. No emulator system image is installed by the repo.

```bash
cd apps/android
echo "sdk.dir=$ANDROID_HOME" > local.properties
./gradlew :client:test :app:testDebugUnitTest
```

A debug APK:

```bash
./gradlew :app:assembleDebug
```
