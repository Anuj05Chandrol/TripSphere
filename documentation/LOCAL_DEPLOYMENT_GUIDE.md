# Local deployment guide

The Windows run mode uses host Node and Python with containerized PostgreSQL and Redis. The optional full compose stack places all dependencies on its private network and exposes the Nginx reverse proxy on loopback port 8088. See [configuration](../docker-compose.yml) and [local TLS template](../infrastructure/nginx/https.conf.example). Set URL-safe project-local values for the environment placeholders before running the optional full compose configuration.

The demo constructor seeds synthetic users on migration. For a production-like evaluation, check build provenance, provision separate database principals, enable secure cookies under local TLS, mount secrets, and restrict payment simulator routes. External deployment was not performed.
