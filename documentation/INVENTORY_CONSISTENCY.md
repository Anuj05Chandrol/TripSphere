# Inventory consistency

The idempotency lock serializes requests with the same traveler and key. A SHA-256 fingerprint prevents changing the selected dates or guest details on replay. The room-type row lock serializes availability decisions while allowing different room types to proceed independently. The GiST exclusion constraint remains authoritative for writes that bypass the HTTP application. Payment, cancellation, and expiry take the booking row lock and update financial state and audit records in the same transaction. The mock inventory reconciliation path cannot overwrite booking authority.

The [race evidence](../evidence/capstone/booking-race.json) records real status codes, inventory counts, payment event and refund counts, expired and failed state, and the exclusion constraint error. Reproduce using `./scripts/demo-capstone.ps1`.
