"""Verify the purchase flow against a running demo API. Creates two demo accounts and one order."""
import json
import os
import uuid
from http.cookiejar import CookieJar
from urllib.error import HTTPError
from urllib.request import HTTPCookieProcessor, Request, build_opener

BASE = os.environ.get("TEST_BASE_URL", "http://127.0.0.1:8000").rstrip("/") + "/api"


def browser():
    return build_opener(HTTPCookieProcessor(CookieJar()))


def request(client, path, body=None, status=200):
    kwargs = {}
    if body is not None:
        kwargs = {"data": json.dumps(body).encode(), "headers": {"Content-Type": "application/json"}}
    try:
        result = client.open(Request(BASE + path, **kwargs), timeout=15)
    except HTTPError as error:
        result = error
    with result:
        payload = json.load(result)
        assert result.code == status, (path, result.code, payload)
        if status >= 400:
            assert "message" in payload["error"]
            return payload["error"]
        return payload["data"]


guest, buyer, other = browser(), browser(), browser()
assert request(guest, "/health")["ok"]
assert request(guest, "/home/banner")["href"].startswith("/product/")
assert len(request(guest, "/home/benefits")) == 3
for shelf in ["best-sellers", "deals"]:
    block = request(guest, f"/home/{shelf}")
    assert block["title"] and len(block["products"]) == 5

assert len(request(guest, "/products")) == 24
for search in ["CYBER", "cyperpunk", "cybepurnk"]:
    assert request(guest, f"/products?q={search}")[0]["slug"] == "cyberpunk-2077"
assert not request(guest, "/products?q=qzzzqqq")
filtered = request(guest, "/products?platform=Steam&region=Global&min=300&max=1500&sort=price-asc")
assert filtered and all(p["platform"] == "Steam" and p["region"] == "Global" and 300 <= p["price"] <= 1500 for p in filtered)
prices = [p["price"] for p in filtered]
assert prices == sorted(prices)
descending = request(guest, "/products?platform=Steam&region=Global&min=300&max=1500&sort=price-desc")
assert [p["price"] for p in descending] == sorted(prices, reverse=True)

game = request(guest, "/products/hades")
assert len(game["offers"]) == 3 and len({offer["seller"] for offer in game["offers"]}) == 3
offer = next(offer for offer in game["offers"] if offer["stock"] >= 2)
cart = {"items": [{"offerId": offer["id"], "quantity": 2}]}
quote = request(guest, "/cart/quote", cart)
checkout = {**cart, "requestKey": str(uuid.uuid4()), "expectedTotal": quote["total"]}
assert quote["available"] and quote["total"] == offer["price"] * 2
request(guest, "/checkout", checkout, 401)
request(guest, "/orders", status=401)

credentials = {
    "name": "Smoke Test",
    "email": f"smoke-{uuid.uuid4().hex}@example.com",
    "password": "demo-test-passphrase",
}
user = request(buyer, "/auth/register", credentials, 201)["user"]
assert "password" not in user and "password_hash" not in user
assert request(buyer, "/auth/me")["user"] == user
request(buyer, "/auth/logout", {})
assert request(buyer, "/auth/me")["user"] is None
login = {key: credentials[key] for key in ["email", "password"]}
request(buyer, "/auth/login", {**login, "password": "wrong password"}, 401)
assert request(buyer, "/auth/login", login)["user"] == user

request(buyer, "/checkout", {**checkout, "items": [{**cart["items"][0], "price": 1}]}, 422)
request(buyer, "/checkout", {**checkout, "expectedTotal": 1}, 409)
assert request(buyer, "/orders") == []
first = request(buyer, "/checkout", checkout, 201)
order_id = first["orderId"]
retry = request(buyer, "/checkout", checkout)
assert retry == {"orderId": order_id, "replayed": True}
request(buyer, "/checkout", {**checkout, "expectedTotal": 1}, 409)
order = request(buyer, f"/orders/{order_id}")
assert order["total"] == quote["total"] and order["status"] == "paid"
assert order["items"] and all(item["demo_key"].startswith("DEMO-") for item in order["items"])
assert len({item["demo_key"] for item in order["items"]}) == 2
assert [entry["id"] for entry in request(buyer, "/orders")] == [order_id]
remaining = next(line for line in request(guest, "/products/hades")["offers"] if line["id"] == offer["id"])
assert remaining["stock"] == offer["stock"] - 2

request(other, "/auth/register", {**credentials, "email": f"other-{uuid.uuid4().hex}@example.com"}, 201)
assert request(other, "/orders") == []
request(other, f"/orders/{order_id}", status=404)
request(guest, f"/orders/{order_id}", status=401)
print("PASS: homepage providers, catalog, search, filters, offers, auth, checkout, unique keys, retries and order isolation")
