# Assessment 09 · Docker travel stack

Containerize components and configure data services, service readiness and local proxy.

## Implementation checklist

- Review [implementation](../../docker-compose.yml) and the setup in the [project README](../../README.md).
- Run `scripts/test-all.ps1` and compare observed success, validation, authorization, and dependency failure behavior against the applicable contract.
- Inspect the [evidence index](../EVIDENCE_INDEX.md) for captured output.

## Acceptance and evidence

Running cached PostgreSQL and Redis under compose, service health capture.

## Scope and status

Full local Compose build, service health and Nginx smoke check passed. TLS remains a configuration template.

**Status** · EVIDENCE GENERATED for the documented subset. Full rubric acceptance remains open. See the [scorecard](scorecard.md).
