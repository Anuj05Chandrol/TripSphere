# RCA · Supplier outage

**Initial state.** The fixture room is available in the authoritative catalog.

**Reproduction.** Reconcile in outage or timeout mode. The simulated provider throws or exceeds the request deadline.

**Cause and impact.** A supplier can stop responding. A synchronous, unbounded retry would hold staff requests and could compromise availability refresh.

**Correction and verification.** Three attempts are made using deadlines and bounded delays. The report captures UNAVAILABLE and an auditable reconciliation result. Normal mode then returns MATCH. The authoritative catalog remains unchanged.

See [provider outage and recovery results](../capstone/booking-race.json).
