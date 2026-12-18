# TripSphere final project report

TripSphere is a runnable local travel reservation platform in the assessment workspace. The supplied development prompt governs the local submission boundary. The handbook was used as assessment reference.

## Application and architecture

The Next.js interface provides destination browsing, search, filters, room comparison, a nightly availability calendar, checkout, booking history, itinerary management, notifications, and role-specific workspaces. Express owns authorization and the reservation lifecycle. FastAPI provides PostgreSQL-backed search and analytics and Decimal-based pricing and refunds. PostgreSQL enforces active-stay consistency. Redis and BullMQ run expiry jobs. Docker Compose includes an isolated application network and a loopback Nginx entry point.

The demo contains 20 synthetic properties across eight destinations, 40 room types, 60 physical rooms, rate plans, seasonal pricing, seeded booking examples, and five local accounts across four roles. Imagery is stored locally and illustrates the synthetic listings.

## Startup and demo credentials

From the TripSphere directory on Windows, run `./scripts/install-local.ps1` if dependencies need to be installed, then `./scripts/start-all.ps1`. The Windows setup uses Node.js 24, Python 3.11, the existing Docker Desktop engine, cached PostgreSQL and Redis images, and the installed Microsoft Edge for browser checks. The host-mode web application is at [localhost:3000](http://127.0.0.1:3000). The [README](README.md) lists setup, service URLs, documentation, and evidence commands.

Use `traveler@tripsphere.test`, `traveler2@tripsphere.test`, `manager@tripsphere.test`, `support@tripsphere.test`, or `admin@tripsphere.test`. Each uses the synthetic demo password `TripSphere-Demo-2026!` on first setup unless a different `DEMO_PASSWORD` was supplied.

## Assessments 01–15

Each assessment has its own README, evidence links, and estimate. The [assessment tracker](documentation/ASSESSMENT_TRACKER.md) records implemented scope, test and evidence status, and remaining criteria. The [acceptance matrix](documentation/ACCEPTANCE_CRITERIA_MATRIX.md) maps the implemented subset to verification. The [scorecard](documentation/ASSESSMENT_SCORECARD.md) estimates **1,193 / 1,500**. This is a provisional self-assessment, and full acceptance of all 15 assessments remains open.

## Tests and security

The final local test set contains four frontend unit tests, eight Express/PostgreSQL integration tests, ten Python tests, and eight desktop/mobile Playwright tests. The [CI log](reports/ci.log) records linting, package graph checks, TypeScript checks and the Next.js production build. The [evidence index](evidence/EVIDENCE_INDEX.md) links JUnit reports, coverage reports, screenshots, browser recordings, API captures and benchmarks. The local test suite verifies refresh-token rotation, revocation, role access, booking ownership, payment signature and amount verification, and scoped itinerary updates. The coverage reports are scoped to the unit and API test processes and exclude browser JavaScript coverage.

Local sessions use a rotating HttpOnly cookie and a revocable access token. The seeded administrative database login remains a local simplification. A production rollout needs least-privilege database users, secure cookies behind TLS, managed secret rotation and distributed rate limiting.

## PostgreSQL, concurrency, and Redis

Four migrations were applied. The [restore report](evidence/database/backup-restore.json) verifies a separate PostgreSQL restore against the source catalog and exclusion constraint. The [capstone JSON](evidence/capstone/booking-race.json) records one successful hold and one 409 conflict from concurrent requests, with SQLSTATE 23P01 from a direct conflicting insert. It also records inventory restored after cancellation, a single refund and payment event, expiry releasing inventory, and a declined payment leaving zero confirmed reservations in the fixture.

The [Redis recovery report](evidence/assessment-12/reports/redis-recovery.json) records that catalog requests remained available while the project Redis container restarted and the expiry worker resumed. Supplier outages, stale data, mismatched callbacks and cancellation rollback are covered by [incident reports](documentation/INCIDENT_RESPONSE.md).

## Local Docker, Git and workflow verification

The [Docker build log](reports/docker-build.log) records application image builds. The full local Compose stack passed service health checks, and the [Nginx smoke test](evidence/assessment-09/proxy-smoke.json) returned the frontend and a catalog result on loopback. The temporary verification stack was stopped afterward. Docker stores its own images and container metadata in the existing Docker engine. Database files are bind-mounted under the project.

The [local Git evidence](evidence/local-git) records commits, feature branches, a resolved review-document conflict, merges and local tag information. GitHub Actions workflow files were supplied as references and local PowerShell CI was exercised. No repository or source was published and no external deployment was performed.

## Simulated integrations and remaining work

- Payment, refund, hotel inventory supplier, geocoding and reset mail are local simulations. Supplier comparison flags stale data and outages. Automatic supplier rate and inventory writes and a real external geocoder are absent.
- API documentation and request evidence cover the core booking workflow. Complete response schemas and examples for every endpoint, exhaustive role-by-operation and cross-timezone tests, and full frontend logic coverage remain open.
- The localhost proxy was smoke-tested over HTTP. The HTTPS configuration is a template. Hosted workflow evidence and public deployment were excluded by the development prompt.
- Incident summaries, regression results, logs, and dashboard screenshots exist. Dedicated before-and-after recordings and database snapshots for every incident remain incomplete.
- The evidence manifest records files that were generated. A missing assessment-specific artifact remains an open rubric item.

See the [final evidence summary](FINAL_EVIDENCE_SUMMARY.md) for recorded files by assessment.
