# Testing strategy

| Case | Automated coverage |
| --- | --- |
| Overlaps, adjacent dates, invalid same day | PostgreSQL integration |
| Simultaneous requests and exclusion constraint | PostgreSQL integration |
| Hold expiration, stock recovery, duplicate holds | PostgreSQL integration |
| Successful, declined, timed-out and duplicate payment | Supertest and browser |
| Callback signature and amount mismatch | Supertest |
| Successful cancellation, refund retry and rollback | PostgreSQL integration |
| Wrong traveler, property and staff roles | Authorization tests |
| Refresh token rotation and logout | Supertest |
| Mock supplier stale data, outage and recovery | Supertest |
| Seasonal price, occupancy, taxes, rounding | pytest |
| Responsive layout and full buyer flow | Playwright |

The suite exercises a unique single-room fixture and cleans up its booking and payment rows. The separate Redis recovery run stops and starts the project Redis container and checks catalog and worker behavior. Explicit cross-timezone browser cases remain a separate coverage item.
