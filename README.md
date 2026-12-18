# TripSphere

TripSphere is a local travel reservation application with a Next.js traveler and staff interface, an Express booking API, a FastAPI pricing and search service, PostgreSQL, and a Redis-backed BullMQ expiry worker.

## Run on Windows

Prerequisites are Node.js 24, Python 3.11, Docker Desktop with the Linux engine, and Edge for browser tests. The Windows run path uses cached `postgres:17-bookworm` and `redis:7-alpine` images and binds services to loopback. PostgreSQL files live under `database/data`.

For a fresh Docker engine, fetch the two local service images first with `docker compose -f compose.data.yml pull`.

```powershell
./scripts/install-local.ps1
./scripts/start-all.ps1
```

Open [TripSphere](http://127.0.0.1:3000), [booking Swagger UI](http://127.0.0.1:4100/api/v1/docs/), or [FastAPI Swagger UI](http://127.0.0.1:8100/docs). Use `./scripts/stop-all.ps1 -StopData` to stop the local processes and their data services. Restart preserves PostgreSQL data. Run `./scripts/build-all.ps1` followed by `./scripts/start-all.ps1 -Production` for a local production build after stopping any running instance.

### Demo credentials

All accounts use `TripSphere-Demo-2026!` unless `DEMO_PASSWORD` was set when the accounts were first seeded.

| Account | Role |
| --- | --- |
| traveler@tripsphere.test | Traveler |
| traveler2@tripsphere.test | Second traveler for the race |
| manager@tripsphere.test | Property manager |
| support@tripsphere.test | Booking support |
| admin@tripsphere.test | Administrator |

Search Lisbon, pick dates and a flexible room rate, create a hold, and run the sandbox payment. Open the confirmation to cancel and verify the refund. Managers can edit assigned properties, create rooms and rates, and review physical inventory. Support staff can investigate booking references. Administrators can inspect users, jobs, audit entries, and incidents.

### Verify

```powershell
./scripts/test-all.ps1
./scripts/demo-capstone.ps1
./scripts/ci.ps1
./scripts/generate-evidence.ps1
```

For fresh recordings, set `$env:TRIPSPHERE_RECORD='1'` before running the installer, then use `./scripts/generate-evidence.ps1 -RecordBrowser`. The encoder and recordings are project-local.

See the [project report](FINAL_PROJECT_REPORT.md), [evidence summary](FINAL_EVIDENCE_SUMMARY.md), [architecture](documentation/SYSTEM_ARCHITECTURE.md), and [rubric tracking](documentation/ASSESSMENT_TRACKER.md).
