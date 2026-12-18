# Assessment 12 · Reservation testing

Exercise overlap, payment, hold expiry, refund, negative authorization and browser behavior.

## Implementation checklist

- Review [implementation](../../backend/tests/booking.test.ts) and the setup in the [project README](../../README.md).
- Run `scripts/test-all.ps1` and compare observed success, validation, authorization, and dependency failure behavior against the applicable contract.
- Inspect the [evidence index](../EVIDENCE_INDEX.md) for captured output.

## Acceptance and evidence

Supertest, browser reports and capstone JSON.

## Scope and status

Redis restart and refund-calculation failure were exercised. Cross-timezone coverage and standalone refund-provider failure remain incomplete.

**Status** · EVIDENCE GENERATED for the documented subset. Full rubric acceptance remains open. See the [scorecard](scorecard.md).
