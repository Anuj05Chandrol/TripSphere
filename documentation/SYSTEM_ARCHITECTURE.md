# System architecture

```mermaid
flowchart LR
    Browser --> Next[Next.js interface and local API rewrite]
    Next --> Express[Express booking API]
    Express --> Python[FastAPI pricing and search]
    Express --> PG[(PostgreSQL)]
    Python --> PG
    Redis[(Redis)] --> Worker[BullMQ expiry worker]
    Worker --> PG
    Express --> Mail[Local reset mail capture]
```

PostgreSQL is the authoritative store for room occupancy and payment state. Express performs database writes and checks permissions. FastAPI computes Decimal-based quotes and reads catalog data. Redis schedules recurring expiry work. Booking writes can expire stale holds transactionally even during a worker outage.

A traveler selects a rate, which identifies a room type and pricing policy. The API locks that room type, expires stale holds, checks overlapping ranges, obtains the price from FastAPI, inserts the hold, and creates an audit entry. The payment sandbox signs an event and the callback handler verifies the payment amount before atomically transitioning the booking. The traveler obtains the resulting status and audit history from Express.
