# Assessment 03 · Reservation database

Migrations, foreign keys, transactions, money storage, range constraints and synthetic catalog.

## Implementation checklist

- Review [implementation](../../database/migrations) and the setup in the [project README](../../README.md).
- Run `scripts/test-all.ps1` and compare observed success, validation, authorization, and dependency failure behavior against the applicable contract.
- Inspect the [evidence index](../EVIDENCE_INDEX.md) for captured output.

## Acceptance and evidence

Schema dump, backup and restore verification, PostgreSQL exclusion regression.

## Scope and status

Guest rosters are persisted separately. Cancellation fees remain rate-plan fields rather than policy records.

**Status** · EVIDENCE GENERATED for the documented subset. Full rubric acceptance remains open. See the [scorecard](scorecard.md).
