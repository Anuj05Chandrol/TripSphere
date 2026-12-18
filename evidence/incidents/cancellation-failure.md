# RCA · Cancellation during refund service outage

**Initial state.** The capstone has a confirmed booking and the room is unavailable.

**Reproduction.** The integration fixture rejects the FastAPI refund request at the transport boundary during cancellation.

**Cause and impact.** A failed refund calculation prevents settlement. Releasing the room before settlement could leave a charged traveler without a room.

**Correction and verification.** The API returns 503 and rolls back. The booking remains CONFIRMED, and the room remains unavailable. After the dependency recovers, cancellation returns REFUNDED, restores inventory, and creates a single refund even on retry.

See [capstone results](../capstone/booking-race.json).
