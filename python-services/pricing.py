from datetime import date, timedelta
from decimal import Decimal, ROUND_HALF_UP
from typing import Annotated

from pydantic import BaseModel, Field, model_validator

Money = Annotated[Decimal, Field(ge=0, le=100000, decimal_places=2)]
Fraction = Annotated[Decimal, Field(ge=0, le=1)]


class Quote(BaseModel):
    start: date
    end: date
    base: Money
    seasonal: dict[date, Money] = Field(default_factory=dict)
    guests: int = Field(ge=1, le=12)
    capacity: int = Field(ge=1, le=12)
    included_guests: int = Field(default=2, ge=1, le=12)
    extra_guest: Money = Decimal("15")
    weekend: Fraction = Decimal(".15")
    discount: Fraction = Decimal("0")
    tax: Fraction = Decimal(".12")
    promo: str | None = None

    @model_validator(mode="after")
    def check_stay(self):
        if not 1 <= (self.end - self.start).days <= 30:
            raise ValueError("Stay must be between 1 and 30 nights")
        if self.guests > self.capacity:
            raise ValueError("Room capacity exceeded")
        if self.promo not in (None, "SPHERE10"):
            raise ValueError("Unknown promotion")
        return self


def rounded(value):
    return value.quantize(Decimal(".01"), rounding=ROUND_HALF_UP)


def price(quote: Quote):
    nights = []
    day = quote.start
    while day < quote.end:
        nightly = quote.seasonal.get(day, quote.base)
        if day.weekday() >= 4 and day.weekday() <= 5:
            nightly *= 1 + quote.weekend
        nightly += max(0, quote.guests - quote.included_guests) * quote.extra_guest
        nights.append(rounded(nightly))
        day += timedelta(days=1)
    subtotal = sum(nights, Decimal("0"))
    after_discount = subtotal * (1 - quote.discount)
    if quote.promo:
        after_discount *= Decimal(".90")
    net = rounded(after_discount)
    tax = rounded(net * quote.tax)
    return {"nights": nights, "subtotal": subtotal, "discount": subtotal - net,
            "tax": tax, "total": net + tax, "total_cents": int((net + tax) * 100)}


def refund(total: Money, fee: Fraction):
    charged = rounded(total * fee)
    return {"fee": charged, "refund": total - charged}
