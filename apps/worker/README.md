# @7chat/worker

BullMQ consumer for the `7chat-mail` queue. The API inserts an `OutboundEmail` row and enqueues its id. This process loads the row and hands it to the transport.

`SMTP_URL` sends through SMTP. When it is unset, the transport is the outbox itself: `sentAt` is set and no inbox is contacted. Do not describe that mode as delivered email.

Message search is Postgres full-text inside the API, not a job in this package.

```bash
pnpm --filter @7chat/worker dev
```

Requires `DATABASE_URL` and `REDIS_URL`.
