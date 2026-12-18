# RCA · Payment amount mismatch

**Initial state.** A sandbox timeout leaves a pending payment with the server's original amount.

**Reproduction.** The integration fixture sends a signed callback with an amount one cent higher than the pending payment. It also checks an invalid signature.

**Cause and impact.** A provider event can reference the correct payment with inconsistent financial data. Applying it could confirm an incorrectly settled booking.

**Correction and verification.** Signature verification and amount comparison happen before transition. The mismatch returns 409 and invalid signature returns 401. A later decline produces PAYMENT_FAILED and zero confirmed bookings for the fixture.

See [regression log](../../reports/ci.log) and [capstone results](../capstone/booking-race.json).
