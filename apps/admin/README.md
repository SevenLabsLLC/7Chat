# @7chat/admin

Staff UI. It signs in with the same session cookie as the main app and calls the staff routes.

A normal member can sign in and sees that the account is not staff. The API still returns 403 if those routes are called. `staff` is a database flag. `STAFF_EMAILS` promotes matching accounts when the API process starts.

```bash
pnpm --filter @7chat/admin dev
```

The dev server listens on port 5174 and proxies `/api` to the API. This is not a moderation product: it lists recent accounts and communities and can revoke sessions.
