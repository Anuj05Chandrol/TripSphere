# Incident response

| Incident | Controlled reproduction | Recovery control |
| --- | --- | --- |
| Double booking | Send concurrent holds for one room | Room type lock orders attempts and PostgreSQL exclusion rejects overlap |
| Stale inventory | Set the mock provider to return older inventory | Reconciliation records STALE and PostgreSQL stays authoritative |
| Payment mismatch | Send a signed fixture event with mismatched cents | Reject event, retain pending status, accept an authenticated valid outcome |
| Cancellation failure | Simulate refund-service failure while cancelling | Transaction rolls back and retains confirmed inventory until retry |
| Provider outage | Select mock provider outage or timeout | Three bounded attempts, auditable failure, retry against recovered provider |

The test fixture is intentionally isolated. Refer to [capstone evidence](../evidence/capstone/booking-race.json) and the [backend test](../backend/tests/booking.test.ts). Enter incident cause, corrective action, and verification in the administrator workspace. Never rewrite historical booking records to reproduce an incident.
