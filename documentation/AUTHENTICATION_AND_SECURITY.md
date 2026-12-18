# Authentication and security

| Operation | Traveler | Manager | Support | Administrator |
| --- | --- | --- | --- | --- |
| Read reservations and history | Own | Assigned property | All | All |
| Hold and sandbox payment | Own | — | — | — |
| Cancel or request refund | Own | — | All | All |
| Edit properties, inventory and rates | — | Assigned property | — | All |
| Read supplier reconciliation | — | Assigned property | — | All |
| Change roles and review platform jobs or incidents | — | — | — | Allowed |

Passwords use randomly salted scrypt. Short-lived access JWTs carry a session reference that must still exist in PostgreSQL. The rotating refresh secret is stored hashed in PostgreSQL and set as an HttpOnly SameSite cookie. Confirming a password reset removes existing sessions. Local reset mail is captured under `logs/mail` and excluded from version control.

Payment callbacks use a timing-safe HMAC comparison and only settle an existing pending payment with matching cents. Requests have body limits, validation, parameterized SQL, and safe error responses. Logs carry request IDs and status codes alongside runtime failures.

The local configuration uses a seeded PostgreSQL owner and loopback HTTP. A production evaluation needs TLS with secure cookies, independent database roles, secret rotation, and cross-instance rate limiting.
