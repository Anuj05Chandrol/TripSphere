# RCA · Double booking attempt

**Initial state.** The isolated capstone room has one active physical unit. Both users request the same dates with different idempotency keys.

**Reproduction.** Run `scripts/demo-capstone.ps1`. The regression issues both HTTP holds concurrently. An additional direct database write bypasses the HTTP allocator.

**Cause and impact.** Both requests compete for a single exclusive date range. Without a database invariant, two successful allocations could sell the same room.

**Correction and verification.** The room-type lock serializes selection and PostgreSQL exclusion independently rejects an overlap. The recorded HTTP results are 201 and 409, and the direct overlapping INSERT returns SQLSTATE 23P01. Availability changes from zero to one after cancellation.

See [recorded race](../capstone/booking-race.json).
