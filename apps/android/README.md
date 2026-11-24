# 7Chat Android

This directory is a placeholder. There is no Gradle project, no Kotlin sources, and no Android client in Milestone 1.

The API already returns a `sessionToken` on register and login and accepts `Authorization: Bearer` on `GET /api/v1/auth/me` and `POST /api/v1/auth/logout`. A future Android app should store that token in platform secure storage and send it as a bearer token. The web app uses the httpOnly cookie instead and does not persist the token.

Do not add an Android app shell here until a later milestone asks for it.
