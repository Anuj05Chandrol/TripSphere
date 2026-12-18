import os
from datetime import date
from typing import Annotated

from fastapi import FastAPI, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import create_engine, text
from sqlalchemy.exc import SQLAlchemyError

from pricing import Fraction, Money, Quote, price, refund

app = FastAPI(title="TripSphere Search and Pricing", version="1.0.0")
engine = create_engine(
    os.getenv("DATABASE_URL", "postgresql://tripsphere:tripsphere@127.0.0.1:55432/tripsphere")
    .replace("postgresql://", "postgresql+psycopg://", 1), pool_pre_ping=True,
)


def query(statement, parameters=None):
    try:
        with engine.connect() as connection:
            return [dict(row) for row in connection.execute(text(statement), parameters or {}).mappings()]
    except SQLAlchemyError:
        raise HTTPException(503, "Catalog database is unavailable") from None


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/ready")
def ready():
    query("SELECT 1")
    return {"status": "ready"}


@app.post("/v1/quote")
def quote(payload: Quote):
    result = price(payload)
    return {**result, "nights": [str(value) for value in result["nights"]],
            **{key: str(result[key]) for key in ("subtotal", "discount", "tax", "total")}}


class RefundInput(BaseModel):
    total: Money
    fee: Fraction


@app.post("/v1/refund")
def refund_quote(payload: RefundInput):
    return {key: str(value) for key, value in refund(payload.total, payload.fee).items()}


@app.get("/v1/destinations")
def destinations():
    return query("""SELECT d.*, count(p.id) AS property_count FROM destinations d
        LEFT JOIN properties p ON p.destination_id=d.id GROUP BY d.id ORDER BY d.name""")


@app.get("/v1/properties")
def properties(q: Annotated[str, Query(max_length=100)] = "",
               limit: Annotated[int, Query(ge=1, le=50)] = 12,
               offset: Annotated[int, Query(ge=0)] = 0, sort: str = "recommended",
               max_price: Annotated[int, Query(ge=1)] = 10000,
               amenity: Annotated[str, Query(max_length=80)] = "",
               guests: Annotated[int, Query(ge=1, le=12)] = 1,
               start: date | None = None, end: date | None = None):
    ordering = {"recommended": "score DESC", "price": "nightly_cents",
                "rating": "rating DESC NULLS LAST"}.get(sort)
    if ordering is None:
        raise HTTPException(422, "Invalid sort")
    if bool(start) != bool(end) or (start and end and not 1 <= (end-start).days <= 30):
        raise HTTPException(422, "Provide a stay of 1 to 30 nights")
    return query(f"""WITH catalog AS (
        SELECT p.id,p.name,p.description,p.rating,p.amenities,d.name destination,d.country,
               min(t.base_cents) nightly_cents,count(r.id) available_rooms
        FROM properties p JOIN destinations d ON d.id=p.destination_id
        JOIN room_types t ON t.property_id=p.id AND t.capacity>=:guests
        JOIN rooms r ON r.room_type_id=t.id AND r.active
        WHERE concat(p.name,' ',d.name,' ',d.country) ILIKE :q
          AND (:amenity='' OR :amenity=ANY(p.amenities))
          AND (CAST(:start AS date) IS NULL OR NOT EXISTS (
             SELECT 1 FROM reservations b WHERE b.room_id=r.id AND
             b.stay && daterange(CAST(:start AS date),CAST(:end AS date),'[)') AND
             (b.state='CONFIRMED' OR (b.state IN ('HOLD','PENDING_PAYMENT') AND b.expires_at>now()))
          ))
        GROUP BY p.id,d.id HAVING min(t.base_cents)<=:max_cents)
        SELECT *, coalesce(rating,0)*2+least(available_rooms,5)*.25-nightly_cents/50000.0 AS score
        FROM catalog ORDER BY {ordering}, id LIMIT :limit OFFSET :offset""",
        {"q": f"%{q}%", "limit": limit, "offset": offset, "max_cents": max_price * 100,
         "amenity": amenity, "guests": guests, "start": start, "end": end})


@app.get("/v1/analytics")
def analytics():
    return query("""SELECT d.name, count(DISTINCT p.id) properties, count(b.id) confirmed,
        coalesce(sum(b.amount_cents),0) revenue_cents FROM destinations d
        LEFT JOIN properties p ON p.destination_id=d.id LEFT JOIN room_types t ON t.property_id=p.id
        LEFT JOIN rooms r ON r.room_type_id=t.id
        LEFT JOIN reservations b ON b.room_id=r.id AND b.state='CONFIRMED'
        GROUP BY d.id ORDER BY confirmed DESC,d.name""")
