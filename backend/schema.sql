CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    platform TEXT NOT NULL,
    region TEXT NOT NULL,
    genre TEXT NOT NULL,
    description TEXT NOT NULL,
    cover TEXT NOT NULL,
    list_price INTEGER NOT NULL CHECK (list_price > 0),
    popularity INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sellers (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    rating INTEGER NOT NULL CHECK (rating BETWEEN 0 AND 100)
);
CREATE TABLE IF NOT EXISTS offers (
    id INTEGER PRIMARY KEY,
    product_id INTEGER NOT NULL REFERENCES products(id),
    seller_id INTEGER NOT NULL REFERENCES sellers(id),
    price INTEGER NOT NULL CHECK (price > 0),
    stock INTEGER NOT NULL CHECK (stock >= 0),
    UNIQUE (product_id, seller_id)
);
CREATE TABLE IF NOT EXISTS banners (
    id INTEGER PRIMARY KEY,
    title TEXT NOT NULL,
    subtitle TEXT NOT NULL,
    image TEXT NOT NULL,
    cta TEXT NOT NULL,
    href TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS accounts (
    id TEXT PRIMARY KEY NOT NULL,
    email TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    password_hash TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY NOT NULL,
    account_id TEXT NOT NULL REFERENCES accounts(id),
    request_key TEXT NOT NULL,
    cart_fingerprint TEXT NOT NULL,
    total INTEGER NOT NULL CHECK (total >= 0),
    status TEXT NOT NULL CHECK (status IN ('paid')),
    created_at TEXT NOT NULL,
    UNIQUE (account_id, request_key)
);
CREATE TABLE IF NOT EXISTS order_keys (
    id TEXT PRIMARY KEY NOT NULL,
    order_id TEXT NOT NULL REFERENCES orders(id),
    offer_id INTEGER NOT NULL REFERENCES offers(id),
    product_name TEXT NOT NULL,
    seller_name TEXT NOT NULL,
    unit_price INTEGER NOT NULL CHECK (unit_price > 0),
    demo_key TEXT NOT NULL UNIQUE
);
CREATE INDEX IF NOT EXISTS offers_product ON offers(product_id);
CREATE INDEX IF NOT EXISTS orders_account ON orders(account_id, created_at);
CREATE INDEX IF NOT EXISTS keys_order ON order_keys(order_id);
CREATE TABLE IF NOT EXISTS auth_attempts (
    bucket TEXT PRIMARY KEY NOT NULL,
    window_start INTEGER NOT NULL,
    attempts INTEGER NOT NULL CHECK (attempts > 0)
);
