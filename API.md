# HTTP API

Base path: `/api/v1`. OpenAPI UI: `/api/docs` when swagger is enabled. Zod is the validation source of truth. The Swagger document describes the same routes and is still a stub relative to a full public API.

Errors look like:

```json
{ "statusCode": 400, "error": "Bad Request", "message": "Validation failed", "issues": [{ "path": ["username"], "message": "..." }] }
```

## Health

`GET /api/v1/health`

```json
{ "status": "ok", "checks": { "database": "up", "redis": "up" } }
```

`503` when Postgres is unreachable. Redis being down does not fail the check; `checks.redis` is `down`.

## Auth that works

### `POST /api/v1/auth/register`

Body: `email`, `username`, `password`, optional `displayName`.

Username: 3–32 characters, starts with a letter, then letters, digits, or `_`. Stored lowercase. Password: 10–128 characters with a letter and a number.

`201` returns:

```json
{
  "user": {
    "id": "cuid",
    "email": "ada@example.com",
    "username": "ada",
    "displayName": "Ada",
    "emailVerified": false,
    "createdAt": "2026-01-01T00:00:00.000Z"
  },
  "sessionToken": "base64url",
  "expiresAt": "2026-01-15T00:00:00.000Z"
}
```

Also sets cookie `7chat_session` (name configurable). `emailVerified` is always false in Milestone 1 because verification does not send mail.

`400` validation, `409` email or username taken, `429` rate limit.

### `POST /api/v1/auth/login`

Body: `identifier` (email or username), `password`.

`200` with the same session payload as register. `401` with `Invalid email/username or password` for unknown users and bad passwords.

### `POST /api/v1/auth/logout`

Revokes the session from the cookie or `Authorization: Bearer` and clears the cookie. Idempotent. `200` `{ "ok": true }`.

### `GET /api/v1/auth/me`

Requires the cookie or bearer token. `200` `{ "user": { ... } }`. `401` if the session is missing, unknown, expired, or revoked.

The JSON body includes `sessionToken` so a non-browser client can store it. The web app ignores that field and uses the cookie.

## Auth that returns 501

These routes are registered so the contract is visible. They do not send email, change passwords, or store TOTP or WebAuthn credentials.

- `POST /api/v1/auth/email-verification/request`
- `POST /api/v1/auth/email-verification/confirm`
- `POST /api/v1/auth/password-reset/request`
- `POST /api/v1/auth/password-reset/confirm`
- `POST /api/v1/auth/totp/setup`
- `POST /api/v1/auth/webauthn/register`

Response: `501` with a message that the feature is not implemented in Milestone 1.

## Rate limit

Auth routes, including the 501s, share a per-IP limit (`AUTH_RATE_LIMIT_MAX` per `AUTH_RATE_LIMIT_WINDOW_SECONDS`, default 20 per 60 seconds). Responses include `X-RateLimit-Limit` and `X-RateLimit-Remaining`.

## Not in this API

Messages, communities, channels, voice, bots, and admin actions. There is no encryption API.
