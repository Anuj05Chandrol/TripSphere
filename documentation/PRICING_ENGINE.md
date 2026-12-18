# Pricing engine

FastAPI accepts a date range, base amount, optional per-night seasonal overrides, occupancy parameters, percentage discount, promotion, and tax fraction. Friday and Saturday receive the default weekend multiplier. The engine adds extra guest charges, rounds each night half up to USD cents, applies the rate plan and promotion to the subtotal, rounds net, and calculates tax on net. `SPHERE10` applies ten percent after the rate plan discount.

Refund calculation rounds the cancellation fee to cents and subtracts it from the original total. Python uses Decimal throughout. The booking API stores only integer cents and the applicable cancellation percentage. See the [quote fixture](../evidence/assessment-05/api-evidence/quote.json).
