# Reservation lifecycle

```mermaid
stateDiagram-v2
    [*] --> HOLD
    HOLD --> PENDING_PAYMENT
    HOLD --> CANCELLED
    HOLD --> EXPIRED
    PENDING_PAYMENT --> CONFIRMED
    PENDING_PAYMENT --> PAYMENT_FAILED
    PENDING_PAYMENT --> EXPIRED
    PENDING_PAYMENT --> CANCELLED
    CONFIRMED --> CANCELLED
    CONFIRMED --> REFUNDED
```

Holds last ten minutes. A payment attempt records one payment row per reservation and transitions the booking to pending. A signed event may settle pending payment before expiry. The sandbox can leave it pending or simulate timeout or failed delivery. Cancellation of a confirmed stay computes the refund from the stored charge and fee snapshot. The local refund provider settles synchronously.
