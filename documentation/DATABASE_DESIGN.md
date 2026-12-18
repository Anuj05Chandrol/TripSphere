# Database design

```mermaid
erDiagram
    DESTINATIONS ||--o{ PROPERTIES : contains
    USERS ||--o{ PROPERTIES : manages
    PROPERTIES ||--o{ ROOM_TYPES : offers
    ROOM_TYPES ||--o{ ROOMS : groups
    ROOM_TYPES ||--o{ RATE_PLANS : prices
    ROOM_TYPES ||--o{ SEASONAL_RATES : adjusts
    USERS ||--o{ RESERVATIONS : owns
    ROOMS ||--o{ RESERVATIONS : allocates
    RATE_PLANS ||--o{ RESERVATIONS : snapshots
    RESERVATIONS ||--o| PAYMENTS : settles
    RESERVATIONS ||--o{ RESERVATION_GUESTS : names
    PAYMENTS ||--o{ PAYMENT_EVENTS : receives
    PAYMENTS ||--o| REFUNDS : reverses
    RESERVATIONS ||--o| CANCELLATIONS : releases
    RESERVATIONS ||--o{ AUDIT_LOGS : records
    USERS ||--o{ ITINERARIES : plans
    USERS ||--o{ NOTIFICATIONS : receives
```

Currency values are integer USD cents at the database boundary. Stays use half-open `daterange` values, so checkout can coincide with another stay's check-in. A partial GiST exclusion constraint covers holds, pending payments, and confirmed reservations. Expiry has a partial timestamp index. Property destination, room type, and booking audit lookup each have supporting indexes.

Migrations are applied in lexical order under an advisory lock and recorded in `schema_migrations`. Review [live schema output](../evidence/database/schema.sql) and [restore verification](../evidence/database/backup-restore.json).
