# API design

All application routes are under `/api/v1`. Express mounts OpenAPI and Swagger from the same route declarations. Bearer JWTs authorize protected operations. Holds require an `Idempotency-Key`; reuse the same key and payload when retrying. A different payload under that key returns 409. Foreign bookings return 404 to callers outside their scope. Public property results accept filters and pagination. Booking lists accept an offset.

`scripts/collect-api.py` exports the running contract and a Postman collection derived from it. Set `accessToken` in Postman after login. For state-changing calls use a real database ID and fill the documented request body.
