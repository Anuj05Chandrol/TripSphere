# RCA · Stale supplier inventory

**Initial state.** PostgreSQL owns availability for the demo room. The supplier fixture deliberately returns a snapshot that is one hour old.

**Reproduction.** Run the provider reconciliation regression in `backend/tests/booking.test.ts` or choose "stale" in the manager workspace reconciliation view.

**Cause and impact.** Provider data can arrive late. Overwriting live allocations with it could reopen occupied stock.

**Correction and verification.** The adapter classifies observations more than five minutes old as STALE. It records the reconciliation and leaves the reservation write path untouched. A fresh snapshot then returns MATCH.

See [provider test results](../capstone/booking-race.json).
