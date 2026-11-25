# 7Chat bearer client

`client` is a JVM Kotlin library. It registers, logs in, reads the current user, and logs out with `Authorization: Bearer`. `FileTokenStore` writes the token to a file and sets owner read/write permissions. Tests cover those calls against a local HTTP server and the file mode.

This is not an Android application. There is no manifest, no device UI, and no APK. A later device shell should keep the token in encrypted platform storage and call this same HTTP API.

```bash
cd apps/android
./gradlew test
```
