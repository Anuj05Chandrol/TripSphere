# Python service

FastAPI exposes health, readiness, quote, refund, catalog search, destination list, and analytics endpoints. Pydantic rejects invalid schedules and amounts. SQLAlchemy executes parameterized catalog queries with a PostgreSQL driver. Ordering is chosen from a fixed allowlist.

The default recommended score is twice the synthetic rating plus 0.25 per eligible physical room, capped at five, minus the minimum nightly base rate in cents divided by 50,000. The query filters for occupancy, amenities, maximum base rate, and overlap when dates are present. A property ID breaks ties. Destination counts and confirmed revenue are computed from seeded PostgreSQL data.
