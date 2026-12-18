# Assessment 07 · Reservation consistency engine

Prevent overlaps, expire holds, reconcile callbacks, restore availability through cancellations.

## Implementation checklist

- Review [implementation](../../backend/src/reservations.ts) and the setup in the [project README](../../README.md).
- Run `scripts/test-all.ps1` and compare observed success, validation, authorization, and dependency failure behavior against the applicable contract.
- Inspect the [evidence index](../EVIDENCE_INDEX.md) for captured output.

## Acceptance and evidence

Concurrent 201/409 responses, direct 23P01 regression, failure and duplicate-event checks.

## Scope and status

Refunds settle synchronously in the sandbox.

**Status** · EVIDENCE GENERATED for the documented subset. Full rubric acceptance remains open. See the [scorecard](scorecard.md).
