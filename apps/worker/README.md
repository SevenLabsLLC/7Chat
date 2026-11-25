# @7chat/worker

Scaffold only. BullMQ and email delivery are later. Message search is Postgres full-text inside the API, not a job in this package. This package does not connect to Redis and does not start a worker process that claims jobs.

`pnpm --filter @7chat/worker dev` prints a status object and exits.
