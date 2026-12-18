# Integrations

Payment, refund, inventory supplier, and reset mail use local implementations. The destination endpoint exposes seeded coordinates for geocoding. The supplier verification endpoint compares timestamped mock inventory and rate data against PostgreSQL. It retries timeouts and outage responses three times and records the outcome. Stale responses are flagged and availability remains governed by local reservations.

The sample travel imagery was downloaded from Unsplash for offline use. Source image IDs are `1551882547-ff40c63fe5fa`, `1555881400-74d7acaacd8b`, `1493976040374-85c8e12f0c0e`, `1540541338287-41700207dee6`, and `1611892440504-42a792e24d32`. Photos are illustrative.
