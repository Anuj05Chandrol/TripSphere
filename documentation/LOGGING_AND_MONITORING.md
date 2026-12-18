# Logging and monitoring

`/health` checks the Express process. `/ready` checks PostgreSQL and FastAPI readiness. `/metrics` exposes a Prometheus-format request counter. The administrator workspace lists background runs and system audit events. Project startup redirects service stdout and stderr under `logs/`. Express includes request IDs, status, and duration. Inspect PostgreSQL readiness through the loopback data compose stack. Redis job and worker errors appear in the worker logs.
