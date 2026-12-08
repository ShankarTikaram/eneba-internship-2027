"""Exercise an isolated Checkpoint API. Creates two test accounts and one demo order."""
import json
import os
import uuid
from concurrent.futures import ThreadPoolExecutor
from copy import copy
from http.cookiejar import CookieJar, DefaultCookiePolicy
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import HTTPCookieProcessor, ProxyHandler, Request, build_opener

base_url = urlsplit(os.environ.get("TEST_BASE_URL", "http://127.0.0.1:8000"))
if base_url.scheme not in {"http", "https"} or base_url.hostname not in {"localhost", "127.0.0.1", "::1"}:
    raise SystemExit("Run this write-producing test against an isolated loopback URL.")
BASE = base_url.geturl().rstrip("/") + "/api"


def browser(existing_cookies=()):
    # Render terminates HTTPS at its edge. Allow production Secure cookies in this loopback HTTP test.
    jar = CookieJar(DefaultCookiePolicy(secure_protocols=("https", "http")))
    for session_cookie in existing_cookies:
        jar.set_cookie(copy(session_cookie))
    return build_opener(ProxyHandler({}), HTTPCookieProcessor(jar)), jar


def request(client, path, body=None, status=200, *, headers=None, raw=None):
    headers = headers or {}
    if body is not None:
        raw = json.dumps(body).encode()
    if raw is not None:
        headers = {"Content-Type": "application/json", **headers}
    try:
        result = client.open(Request(BASE + path, data=raw, headers=headers), timeout=20)
    except HTTPError as error:
        result = error
    with result:
        assert result.headers.get_content_type() == "application/json", (path, result.code)
        assert result.headers.get_param("charset") == "utf-8"
        assert "no-store" in result.headers["Cache-Control"]
        payload = json.load(result)
        expected = status if isinstance(status, tuple) else (status,)
        assert result.code in expected, (path, result.code, payload)
        if result.code >= 400:
            assert "message" in payload["error"]
            return payload["error"]
        return payload["data"]


guest, _ = browser()
buyer, buyer_cookies = browser()
other, _ = browser()
assert request(guest, "/health")["ok"]
assert request(guest, "/home/banner")["href"].startswith("/product/")
assert len(request(guest, "/home/benefits")) == 3
for shelf in ["best-sellers", "deals"]:
    block = request(guest, f"/home/{shelf}")
    assert block["title"] and len(block["products"]) == 5

catalog = request(guest, "/products")
assert len({game["slug"] for game in catalog}) == 24
assert next(game["name"] for game in catalog if game["slug"] == "baldurs-gate-3") == "Baldur’s Gate 3"
for search in ["CYBER", "cyperpunk", "cybepurnk"]:
    assert request(guest, f"/products?q={search}")[0]["slug"] == "cyberpunk-2077"
assert not request(guest, "/products?q=qzzzqqq")
request(guest, "/products?min=-1", status=422)
request(guest, "/products/missing-game", status=404)
request(guest, "/cart/quote", status=400, raw=b"{")
request(guest, "/cart/quote", status=413, raw=b"x" * 16385)
request(guest, "/cart/quote", {}, 415, headers={"Content-Type": "text/plain"})
request(guest, "/cart/quote", status=415, headers={"Content-Type": "application/xml"}, raw=b"<cart/>")
request(guest, "/cart/quote", status=415, headers={"Content-Type": "multipart/form-data; boundary=checkpoint-test"},
        raw=b'--checkpoint-test\r\nContent-Disposition: form-data; name="file"; filename="demo.txt"\r\n\r\ndemo\r\n--checkpoint-test--\r\n')
if os.environ.get("TEST_EXPECT_PRODUCTION") == "1":
    try:
        guest.open(Request(BASE + "/cart/quote", data=b"x" * 32769,
                           headers={"Content-Type": "application/json"}), timeout=20)
    except HTTPError as error:
        with error:
            assert error.code == 413 and error.headers.get_content_type() == "text/html"
    else:
        raise AssertionError("Apache accepted a body above its request limit.")
    try:
        guest.open(BASE.removesuffix("/api") + "/server-status", timeout=20)
    except HTTPError as error:
        with error:
            assert error.code == 404
    else:
        raise AssertionError("The Apache status URL is accessible.")
request(guest, "/cart/quote", {"items": []}, 403, headers={"Sec-Fetch-Site": "cross-site"})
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
assert quote["items"][0]["seller"] == offer["seller"]
request(guest, "/cart/quote", {"items": [{"offerId": offer["id"], "quantity": 6}]}, 422)
request(guest, "/checkout", checkout, 401)
request(guest, "/orders", status=401)

credentials = {
    "name": "Test Zoë",
    "email": f"smoke-{uuid.uuid4().hex}@example.com",
    "password": "demo-test-passphrase",
}
assert request(buyer, "/auth/me")["user"] is None
before_login = next(cookie for cookie in buyer_cookies if cookie.name == "checkpoint_session")
assert before_login.has_nonstandard_attr("HttpOnly")
assert before_login.get_nonstandard_attr("SameSite") == "Lax"
if os.environ.get("TEST_EXPECT_PRODUCTION") == "1":
    assert before_login.secure
request(buyer, "/auth/register", {**credentials, "password": "short"}, 422)
user = request(buyer, "/auth/register", credentials, 201)["user"]
assert user["name"] == credentials["name"]
after_login = next(cookie for cookie in buyer_cookies if cookie.name == "checkpoint_session")
assert before_login.value != after_login.value
assert "password" not in user and "password_hash" not in user
assert request(buyer, "/auth/me")["user"] == user
request(other, "/auth/register", credentials, 409)
request(buyer, "/auth/logout", {})
assert request(buyer, "/auth/me")["user"] is None
login = {key: credentials[key] for key in ["email", "password"]}
request(buyer, "/auth/login", {**login, "password": "wrong password"}, 401)
assert request(buyer, "/auth/login", login)["user"] == user

request(buyer, "/checkout", {**checkout, "items": [{**cart["items"][0], "price": 1}]}, 422)
request(buyer, "/checkout", {**checkout, "expectedTotal": 1}, 409)
missing_cart = {"items": [{"offerId": 2147483647, "quantity": 1}]}
assert request(guest, "/cart/quote", missing_cart)["available"] is False
request(buyer, "/checkout", {**checkout, **missing_cart, "expectedTotal": 0}, 409)
assert request(buyer, "/orders") == []

duplicate_clients = [browser(buyer_cookies)[0], browser(buyer_cookies)[0]]
with ThreadPoolExecutor(2) as concurrent:
    results = list(concurrent.map(lambda client: request(client, "/checkout", checkout, (200, 201)), duplicate_clients))
assert sorted(entry["replayed"] for entry in results) == [False, True]
order_id = results[0]["orderId"]
assert results[1]["orderId"] == order_id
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
print("PASS: providers, catalog, UTF-8, offers, request guards, auth and cookie rotation, price/stock validation, concurrent retry, unique keys, and order isolation")
