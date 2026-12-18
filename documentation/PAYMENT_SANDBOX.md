# Payment sandbox

The traveler selects a simulated outcome. The server creates a pending payment, emits a signed provider event for success or decline, verifies the original payload signature, checks amount, and settles one booking. Pending, timeout, callback failure, and duplicate delivery can be reproduced from the reservation page. Webhook event UUID and payment-per-reservation constraints make duplicate delivery safe. Refunds settle once against the original payment.

The sandbox uses no real payments, payment credentials, or card data. Public or deployment configurations should disable simulator routes before using an external payment system.
