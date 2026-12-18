import json
import os
import statistics
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parents[1]
API = "http://127.0.0.1:4100/api/v1"
SEARCH = "http://127.0.0.1:8100"
OUT = ROOT / "evidence"
PASSWORD = os.getenv("DEMO_PASSWORD", "TripSphere-Demo-2026!")


def save(path, data):
    file = OUT / path
    file.parent.mkdir(parents=True, exist_ok=True)
    file.write_text(json.dumps(data, indent=2) + "\n", encoding="utf8")


with httpx.Client(timeout=8) as client:
    def capture(name, method, url, expected, payload=None, token=None):
        headers = {"Authorization": "Bearer " + token} if token else {}
        response = client.request(method, url, json=payload, headers=headers)
        data = response.json()
        save(name, {"capturedAt": datetime.now(timezone.utc).isoformat(),
                    "request": {"method": method, "url": url, "payload": payload},
                    "status": response.status_code, "expected": expected,
                    "response": data, "passed": response.status_code == expected})
        response.raise_for_status() if response.status_code != expected else None
        if response.status_code != expected:
            raise RuntimeError(f"Unexpected status {response.status_code} for {url}")
        return data

    spec = client.get(API + "/openapi.json")
    spec.raise_for_status()
    spec = spec.json()
    save("assessment-13/api-evidence/openapi.json", spec)
    start = (datetime.now(timezone.utc).date() + timedelta(days=10)).isoformat()
    end = (datetime.now(timezone.utc).date() + timedelta(days=12)).isoformat()
    examples = {
        "/auth/login": {"email": "traveler@tripsphere.test", "password": "{{demoPassword}}"},
        "/auth/register": {"email": "postman-demo@tripsphere.test", "name": "Postman Demo", "password": "{{demoPassword}}"},
        "/holds": {"start": start, "end": end, "planId": 1, "guests": 2, "guestName": "Sample Traveler"},
        "/bookings/{id}/payment": {"mode": "success"},
        "/itinerary": {"title": "Explore the old town", "day": start},
        "/itinerary/{id}": {"title": "Visit the city museum", "day": start},
        "/manage/reconciliation": {"roomType": 1, "mode": "normal"},
    }
    path_ids = {"/properties": "propertyId", "/bookings": "bookingId", "/itinerary": "itineraryId",
                "/manage/properties": "propertyId", "/manage/room-types": "roomTypeId",
                "/manage/inventory": "physicalRoomId", "/admin/users": "userId", "/admin/incidents": "incidentId"}
    collection = []
    for path, methods in spec["paths"].items():
        for method, operation in methods.items():
            prefix = path.split("/{id}", 1)[0]
            address = "{{baseUrl}}" + path.replace("{id}", "{{" + path_ids.get(prefix, "id") + "}}")
            entry = {"method": method.upper(), "url": address, "header": []}
            if operation.get("security"):
                entry["header"].append({"key": "Authorization", "value": "Bearer {{accessToken}}"})
            for parameter in operation.get("parameters", []):
                if parameter["in"] == "header":
                    entry["header"].append({"key": parameter["name"], "value": "{{idempotencyKey}}"})
            if operation.get("requestBody") and path in examples:
                entry["header"].append({"key": "Content-Type", "value": "application/json"})
                entry["body"] = {"mode": "raw", "raw": json.dumps(examples[path], indent=2),
                                 "options": {"raw": {"language": "json"}}}
            if path.endswith("/availability"):
                entry["url"] += f"?start={start}&end={end}"
            if path.endswith("/calendar"):
                entry["url"] += f"?start={start}&days=14"
            collection.append({"name": operation["summary"], "request": entry})
    save("assessment-13/api-evidence/tripsphere.postman_collection.json", {
        "info": {"name": "TripSphere Booking API",
                 "schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json"},
        "variable": [{"key": key, "value": value} for key, value in {
            "baseUrl": API, "accessToken": "", "demoPassword": "TripSphere-Demo-2026!",
            "propertyId": "1", "roomTypeId": "1", "physicalRoomId": "1", "bookingId": "",
            "userId": "", "incidentId": "", "itineraryId": "", "idempotencyKey": "{{$guid}}",
        }.items()],
        "item": collection,
    })
    capture("assessment-02/api-evidence/search-lisbon.json", "GET", API + "/properties?q=Lisbon", 200)
    capture("assessment-02/api-evidence/validation-error.json", "GET", API + "/properties?guests=20", 422)
    capture("assessment-02/api-evidence/availability.json", "GET",
            API + f"/properties/1/availability?start={start}&end={end}", 200)
    capture("assessment-01/api-evidence/availability-calendar.json", "GET",
            API + f"/properties/1/calendar?start={start}&days=14", 200)
    capture("assessment-04/api-evidence/unauthenticated.json", "GET", API + "/admin/users", 401)
    capture("assessment-06/api-evidence/ranked-search.json", "GET", SEARCH + "/v1/properties?limit=4", 200)
    capture("assessment-08/api-evidence/geocoding.json", "GET", API + "/destinations", 200)
    quote = {"start": "2027-01-08", "end": "2027-01-11", "base": "100", "guests": 2, "capacity": 4}
    capture("assessment-05/api-evidence/quote.json", "POST", SEARCH + "/v1/quote", 200, quote)
    capture("assessment-05/api-evidence/invalid-quote.json", "POST", SEARCH + "/v1/quote", 422, quote | {"base": "-1"})
    admin = client.post(API + "/auth/login", json={"email": "admin@tripsphere.test", "password": PASSWORD})
    admin.raise_for_status()
    token = admin.json()["accessToken"]
    capture("assessment-09/api-evidence/api-ready.json", "GET", "http://127.0.0.1:4100/ready", 200)
    capture("assessment-14/api-evidence/worker-runs.json", "GET", API + "/admin/jobs", 200, token=token)
    cases = [("pricing", "POST", SEARCH + "/v1/quote", quote),
             ("search", "GET", SEARCH + "/v1/properties?sort=recommended&limit=12", None)]
    for name, method, endpoint, payload in cases:
        samples = []
        for _ in range(50):
            start = time.perf_counter()
            client.request(method, endpoint, json=payload).raise_for_status()
            samples.append(round((time.perf_counter() - start) * 1000, 3))
        save(f"performance/{name}.json", {"requests": len(samples), "concurrency": 1, "environment": "loopback",
            "median_ms": statistics.median(samples), "p95_ms": sorted(samples)[47], "samples_ms": samples})
