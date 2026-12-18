from datetime import date
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from main import app
from pricing import Quote, price, refund

client = TestClient(app)
PAYLOAD = {"start": "2027-01-08", "end": "2027-01-11", "base": "100",
           "guests": 3, "capacity": 4, "discount": ".10", "promo": "SPHERE10",
           "seasonal": {"2027-01-09": "150"}}


def test_quote_applies_season_weekend_occupancy_discount_and_tax():
    response = client.post("/v1/quote", json=PAYLOAD)
    assert response.status_code == 200
    assert response.json() == {"nights": ["130.00", "187.50", "115.00"],
                               "subtotal": "432.50", "discount": "82.17",
                               "tax": "42.04", "total": "392.37", "total_cents": 39237}


@pytest.mark.parametrize("values", [
    {"promo": "NOPE"}, {"base": "-3"}, {"base": "1.001"}, {"guests": 5},
    {"end": "2027-01-08"}, {"end": "2027-02-20"}, {"discount": "1.1"},
])
def test_invalid_quotes_return_validation_error(values):
    assert client.post("/v1/quote", json=PAYLOAD | values).status_code == 422


def test_zero_and_rounding():
    free = Quote(start=date(2027, 1, 8), end=date(2027, 1, 9), base=Decimal("0"), guests=1, capacity=2)
    assert price(free)["total_cents"] == 0
    assert refund(Decimal("19.99"), Decimal(".5")) == {"fee": Decimal("10.00"), "refund": Decimal("9.99")}
    with pytest.raises(ValidationError):
        Quote.model_validate(PAYLOAD | {"guests": 0})


def test_search_validation_without_database():
    assert client.get("/v1/properties?sort=bad").status_code == 422
    assert client.get("/v1/properties?start=2027-01-08").status_code == 422
    assert client.get("/v1/properties?limit=51").status_code == 422
    assert client.get("/health").json() == {"status": "ok"}
