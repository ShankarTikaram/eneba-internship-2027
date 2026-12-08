# Checkpoint Digital Game Marketplace

Checkpoint is an Eneba-inspired internship demo. Browse 24 games, compare three seller offers per title, add an offer to your cart, and complete a simulated checkout to receive demo keys. The storefront supports platform, region and price filters, typo-tolerant search, and private order history.

**[Live demo on Render](https://eneba-internship-2027-91kl.onrender.com/)** · [Public API health check](https://eneba-internship-2027-91kl.onrender.com/api/health)

## Run locally

Use PHP 8.4 with PDO and either SQLite or PostgreSQL, plus Node.js 22.12+ and npm. From the repository root, run these commands in two PowerShell terminals.

```powershell
php -d extension=pdo_sqlite backend/seed.php
php -d extension=pdo_sqlite -S 127.0.0.1:8000 -t backend/public backend/router.php
```

```powershell
cd frontend
npm ci
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). If SQLite is already enabled in your PHP configuration, omit `-d extension=pdo_sqlite`. If PHP cannot load that extension, enable PDO SQLite in `php.ini` or use the PostgreSQL setup below.

### Database and environment

| Variable | Purpose |
| --- | --- |
| `APP_ENV` | Defaults to development behavior. The Docker image sets `production`, which requires a TLS-enabled PostgreSQL connection and uses Secure session cookies. |
| `DATABASE_URL` | PostgreSQL connection URI. Leave unset for local SQLite. PostgreSQL defaults to `sslmode=require` and supports `verify-full` with an `sslrootcert` path. |
| `SQLITE_PATH` | Optional local SQLite path. Defaults to `backend/var/store.sqlite`. |
| `PORT` | Apache's HTTP port in Docker. The default is `10000`. Render supplies this environment variable. |

Variables are read from the process environment. `.env.example` shows their names. For local PostgreSQL, set `DATABASE_URL` in the PHP terminal, run `php backend/seed.php`, and start PHP without the SQLite flag. The role needs permission to create the `checkpoint` schema on first run and to use it on later runs. Seed reruns preserve stock, accounts, orders and issued keys.

## Architecture

- **React and TypeScript** handle the storefront, React Router handles page navigation, and ordinary CSS defines the responsive layout. Lucide supplies icons. Vite proxies `/api` in development. The production container serves the built frontend and API on one origin, so the browser can use a same-origin session cookie and the API needs no CORS grants.
- **PHP REST and PDO** handle business rules and storage. The banner, marketplace benefits, best sellers and deals each have their own provider and endpoint. The catalog and promotional records share one relational database. Search first applies structured filters, then ranks exact, prefix, substring and typo matches against this small catalog.
- **Cart and checkout** use integer euro cents. The browser stores offer IDs and quantities. The server compares the confirmed total with prices from the database, and PostgreSQL locks offer rows during checkout. Stock changes, the order and its demo keys commit together. The browser retains the original checkout request if the confirmation is interrupted, so a retry can recover a completed order.
- **Authentication** uses PHP password hashing and server-managed sessions. Sign-in rotates the session ID. Order queries always include the authenticated account ID, so knowing an order ID gives no access on its own.

### API overview

Successful requests return `{ "data": ... }`. Errors return `{ "error": { "message": "..." } }` with an HTTP status.

| Routes under `/api` | Purpose |
| --- | --- |
| `GET /health` | Returns `data.ok` and HTTP 503 when the database or catalog is unavailable |
| `GET /home/banner`, `/home/benefits`, `/home/best-sellers`, `/home/deals` | Independent homepage content |
| `GET /products`, `/products/:slug`, `/filters` | Catalog, offers and filter choices |
| `POST /cart/quote` | Current prices and stock for offer IDs and quantities |
| `POST /auth/register`, `/auth/login`, `/auth/logout`; `GET /auth/me` | Session lifecycle |
| `POST /checkout`; `GET /orders`, `/orders/:id` | Authenticated demo payment and order access |

## Deploy on Render

The live deployment serves the React build and PHP API from one Render Docker web service backed by Supabase PostgreSQL. The deployment guide explains the Free plan setup, Session pooler URI, and CA configuration for `sslmode=verify-full`. [Dashboard deployment steps](docs/DEPLOYMENT.md)

The production image disables Apache's status module and PHP uploads. Apache caps request bodies at 32 KiB, and the JSON API enforces a 16 KiB limit. [Security controls and inherited advisories](docs/SECURITY.md)

## Verify

The project owner manually verified the live homepage, product details and seller offers, cart, registration, simulated checkout, demo key delivery and order history. See the [production verification and assignment checklist](docs/TESTING.md) for the read-only public checks and isolated API, Docker and Chrome tests.

## Shortcuts and next steps

- The marketplace models fixed seller offers and a seeded stock count. Prices, seller names and ratings are fictional. All payment and key delivery are simulated.
- The guest cart is local to the browser. Sessions use the PHP container's session storage. Redeploys can require signing in again, while Supabase retains orders. A multi-instance app would share session storage and add account recovery and broader abuse controls.
- The database role initializes the schema at startup and serves API requests. A larger deployment would use a separate migration role and a narrower runtime role.
- Search runs in PHP because the catalog is small. A larger inventory would benefit from pagination and indexed search, such as PostgreSQL trigram matching.
- Game covers and the Cyberpunk 2077 banner use publisher promotional artwork from the [Steam storefront CDN](https://cdn.cloudflare.steamstatic.com/steam/apps/1091500/library_hero.jpg) for the mock catalog. Artwork belongs to its respective publishers. The UI provides fallbacks for missing images.

## AI-assisted development and submission

Codex helped interpret the brief, implement the purchase flow, reproduce failures locally, and review the deployment and security configuration. The user set scope and deployment constraints, reviewed the work, and initialized the existing Supabase database. The [transcript instructions](docs/TRANSCRIPT.md) explain how to export the original conversation after the final response.

Submit the repository URL, the verified public URL, and the complete exported Markdown conversation with the reply to the assignment email.
