# Background jobs

A BullMQ scheduler registers `hold-expiry` with a stable ID and a thirty-second cadence. The worker locks and expires stale holds in PostgreSQL, marks pending payments expired, writes audit rows, and records job history. Repeated work leaves already expired rows unchanged. BullMQ uses exponential retry with five attempts and bounded retained job history. Redis runs as a disposable scheduler in the Windows demo. The worker recreates a lost schedule after Redis restarts, and reservation writes also perform expiry when they find stale inventory.
