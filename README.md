# Checkpoint Digital Game Marketplace

Checkpoint is an Eneba-inspired internship demo. Browse 24 games, compare three seller offers per title, add an offer to your cart, and complete a simulated checkout to receive demo keys. The storefront supports platform, region and price filters, typo-tolerant search, and private order history.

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
| `APP_ENV` | Defaults to development behavior. `production` requires PostgreSQL and sets the session cookie's Secure flag. |
| `DATABASE_URL` | PostgreSQL connection URI. Leave unset for local SQLite. The seeded PostgreSQL tables live in the `checkpoint` schema. |
| `SQLITE_PATH` | Optional local SQLite path. Defaults to `backend/var/store.sqlite`. |

Variables are read from the process environment. `.env.example` shows their names. Set them in PowerShell or the hosting dashboard. For a local PostgreSQL connection, set `DATABASE_URL` in the PHP terminal, run `php backend/seed.php`, and start the PHP server without the SQLite flag. The database role needs permission to create the `checkpoint` schema on first run. Seed reruns preserve stock, accounts and orders.

## Architecture

- **React and TypeScript** handle the storefront, React Router handles page navigation, and ordinary CSS defines the responsive layout. Lucide supplies icons. Vite proxies `/api` in development. The production container serves the built frontend and API on one origin, so the browser can use a same-origin session cookie and the API needs no CORS grants.
- **PHP REST and PDO** handle business rules and storage. The banner, marketplace benefits, best sellers and deals each have their own provider and endpoint. The catalog and promotional records share one relational database. Search first applies structured filters, then ranks exact, prefix, substring and typo matches against this small catalog.
- **Cart and checkout** use integer euro cents. The cart stores offer IDs and quantities in the browser. The server quotes current prices and matches the confirmed total against its own calculation. PostgreSQL locks offer rows while stock and orders are updated. An order, its stock changes and all its demo keys commit together. Retrying the same checkout request returns the existing order.
- **Authentication** uses PHP password hashing and server-managed sessions. Sign-in rotates the session ID. Order queries always include the authenticated account ID, so knowing an order ID gives no access on its own.

### API overview

Successful requests return `{ "data": ... }`. Errors return `{ "error": { "message": "..." } }` with an HTTP status.

| Routes under `/api` | Purpose |
| --- | --- |
| `GET /health` | Checks the initialized database |
| `GET /home/banner`, `/home/benefits`, `/home/best-sellers`, `/home/deals` | Independent homepage content |
| `GET /products`, `/products/:slug`, `/filters` | Catalog, offers and filter choices |
| `POST /cart/quote` | Current prices and stock for offer IDs and quantities |
| `POST /auth/register`, `/auth/login`, `/auth/logout`; `GET /auth/me` | Session lifecycle |
| `POST /checkout`; `GET /orders`, `/orders/:id` | Authenticated demo payment and order access |

## Deploy on Render

[Deploy to Render](https://render.com/deploy?repo=https%3A%2F%2Fgithub.com%2FShankarTikaram%2Feneba-internship-2027)

1. Push the project to a GitHub repository accessible to reviewers.
2. In Render, choose **New → Blueprint** and connect the repo. The root `render.yaml` provisions a free Docker web service and a free PostgreSQL database. The container builds React, seeds PostgreSQL on startup and serves both parts of the app over the same HTTPS URL. [Render Blueprint guide](https://render.com/docs/infrastructure-as-code)
3. Open the Render URL and confirm that `/api/health` returns `{"data":{"ok":true}}`. Verify a direct link to a product, then run one checkout and check order history. The free web service can sleep after inactivity and the free Render PostgreSQL database expires after 30 days. [Render free-tier limits](https://render.com/docs/free)

To use **Supabase**, create a PostgreSQL project and choose **Connect → Session pooler**. Copy its connection URI, percent-encode any reserved characters in the database password, and include `?sslmode=require`. In Render, choose **New → Web Service** instead of Blueprint, select the Docker runtime and Free plan, and set `DATABASE_URL` in the service's environment. Set the health check to `/api/health`. Keep Supabase's Data API exposed schemas at their defaults so `checkpoint` stays private. [Supabase connection guide](https://supabase.com/docs/guides/database/connecting-to-postgres)

## Verify

```powershell
# With the PHP API running, from the repository root
python tests/api_smoke.py
Get-ChildItem backend -Filter *.php -Recurse | ForEach-Object { php -l $_.FullName }

cd frontend
npm run lint
npm run build
```

The smoke test creates two demo accounts and one order. Run it against a disposable database or set `TEST_BASE_URL` to an authorized demo URL. It covers the independent homepage blocks, name search and typos, catalog filtering and sorting, multiple sellers, authentication, tampered prices, a checkout retry, unique key allocation, stock changes and account isolation.

## Shortcuts and next steps

- The marketplace models fixed seller offers and a seeded stock count. Prices, seller names and ratings are fictional. All payment and key delivery are simulated.
- The guest cart is local to the browser. Sessions use the PHP container's session storage. Redeploys can require signing in again, while PostgreSQL retains orders. A multi-instance app would share session storage and add account recovery and abuse controls.
- Search runs in PHP because the catalog is small. A larger inventory would benefit from pagination and indexed search, such as PostgreSQL trigram matching.
- Game covers and the Cyberpunk 2077 banner use publisher promotional artwork from the [Steam storefront CDN](https://cdn.cloudflare.steamstatic.com/steam/apps/1091500/library_hero.jpg) for the mock catalog. Artwork belongs to its respective publishers. The UI provides fallbacks for missing images.

## AI-assisted development and submission

Codex helped interpret the brief, implement the vertical slice, test it and document its tradeoffs. The original conversation is exported from Codex's saved session. See [the transcript instructions](docs/TRANSCRIPT.md) for refreshing the export after the final response.

Submit the repository URL, the verified public URL, and the complete exported Markdown conversation with the reply to the assignment email.
