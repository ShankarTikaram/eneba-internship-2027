# Verify Checkpoint

Run the automated purchase tests against isolated local data. They create demo accounts and orders, use inventory, and require a seeded catalog with in-stock offers. Both runners accept a loopback `TEST_BASE_URL`.

## Static checks

From the project root in PowerShell, run PHP syntax checks and install the locked frontend dependencies.

```powershell
Get-ChildItem backend -Filter *.php -Recurse | ForEach-Object {
    php -l $_.FullName
    if ($LASTEXITCODE) { throw 'PHP syntax check failed.' }
}
cd frontend
npm ci
npm run lint
npm run build
npm audit
```

## API tests on local SQLite

Use a test-only terminal from the project root. `.local-tools` is ignored by Git.

```powershell
Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
$env:APP_ENV = 'development'
$env:SQLITE_PATH = Join-Path (Get-Location) ".local-tools/checkpoint-qa-$([guid]::NewGuid()).sqlite"
php -d extension=pdo_sqlite backend/seed.php
php -d extension=pdo_sqlite -S 127.0.0.1:8005 -t backend/public backend/router.php
```

Run the API smoke test from another terminal at the project root.

```powershell
$env:TEST_BASE_URL = 'http://127.0.0.1:8005'
python tests/api_smoke.py
```

## Production Docker and browser tests

Use an existing isolated PostgreSQL QA instance with SSL enabled and reachable on a local Docker network. Put its test connection string in an ignored file such as `.local-tools/container-qa.env` under the key `DATABASE_URL`. From the project root, substitute the name of the existing QA network and start the image on loopback.

```powershell
docker build --tag checkpoint-marketplace:release-qa .
$qaNetwork = 'checkpoint-qa'
docker run --rm --name checkpoint-container-qa --network $qaNetwork --publish 127.0.0.1:8084:10000 --env-file .local-tools/container-qa.env checkpoint-marketplace:release-qa
```

From another terminal, confirm the home page and `/api/health` load on port `8084`. Run the following against that same origin. The browser runner uses installed Chrome by default. You can set `TEST_BROWSER_EXECUTABLE` to a local Chromium executable.

```powershell
$env:TEST_BASE_URL = 'http://127.0.0.1:8084'
$env:TEST_EXPECT_PRODUCTION = '1'
python tests/api_smoke.py
cd frontend
npm run test:browser
```

For SSL verification on a test PostgreSQL server, a PDO connection's own `pg_stat_ssl` row should report `ssl = true`. Test `verify-full` with a trusted CA file mounted read-only and a URI host matching the server certificate. The Supabase Session pooler terminates TLS separately, so its backend `pg_stat_ssl` does not independently prove whether the app-to-pooler connection used TLS. [Supabase pooler SSL behavior](https://supabase.com/kb/troubleshooting/pg_stat_ssl-shows-ssl-false-when-connecting-via-the-connection-pooler-59edc3)

## Local release verification

- PHP lint, TypeScript production build, ESLint, and both SQLite and PostgreSQL API smoke tests passed. The PostgreSQL test checked concurrent delivery of the same checkout request and confirmed one order, one stock decrement and unique keys.
- The production image served the React build, direct product routes and the PHP API on the default port and with a custom port. PostgreSQL negotiated TLS 1.3 in both test cases. The tests covered hostname verification, startup rejection for invalid settings, HTTP 503 when database TLS became unavailable, and re-seeding without changes to existing orders, keys, accounts or stock.
- Chrome completed purchases at 1440 px and 390 px. All 24 covers and the hero image decoded, and an unavailable image used the fallback. The desktop test recovered an order whose original response was lost even when the next quote showed unavailable inventory.
- The source and history audit found no tracked assignment PDF, personal Word files, credential patterns, local databases, conversation exports or temporary data. Text files and a catalog name containing a curly apostrophe passed UTF-8 checks.
- npm reported zero known dependency vulnerabilities. Trivy 0.77.0 reported one critical and 65 high Debian package entries on the updated runtime image, with no fixes listed in the scan. The critical entry was `CVE-2026-6653` in libxml2, which concerns processing crafted XML. The PHP API accepts JSON for mutations and rejects XML bodies, and Apache's XML filters are disabled. The Debian advisory remains open for this base. [Debian advisory](https://security-tracker.debian.org/tracker/CVE-2026-6653)

The focused hardening regression passed on the rebuilt Docker image. It verified that `mod_status` was disabled, `/server-status` returned 404, Apache rejected bodies above 32 KiB, and the API continued to enforce its 16 KiB JSON limit and reject multipart bodies. PHP uploads and automatic POST parsing were off. The container used the Render-style CA mount with a local test certificate, established TLS 1.3, and rejected a hostname mismatch. The API smoke suite and the desktop and mobile Chrome purchase suite passed.

The automated purchase and database tests above used isolated local data.

## Production verification

The Render deployment of `0b044f8` succeeded. The project owner confirmed that the public health endpoint returned `{"data":{"ok":true}}` and manually verified the live homepage, product details, multiple seller offers, cart, account registration, simulated checkout, demo key delivery and order history. [Live storefront](https://eneba-internship-2027-91kl.onrender.com/) · [Health endpoint](https://eneba-internship-2027-91kl.onrender.com/api/health)

The submission audit independently checked the public homepage, a direct product route, all four homepage providers, the API health response, catalog filters and sort order, partial and typo-tolerant search, multiple seller offers, banner artwork and anonymous order-history denial. It also confirmed that `/server-status` returns 404.

## Assignment acceptance

| Requirement from the PDF | Verification |
| --- | --- |
| React storefront and PHP API with a database | TypeScript production build, PHP syntax checks, local SQLite and Docker PostgreSQL purchase tests |
| Eneba-inspired visual style | Purple and yellow interface with publisher artwork, checked in Chrome at desktop and mobile widths |
| Server-driven homepage blocks | Separate banner, benefits, best-seller and deals endpoint checks |
| Store browsing, filters, sorting and global typo-tolerant search | API catalog tests and browser search, filter and product navigation |
| Product details and competing seller offers | Multiple sellers and offer-specific cart totals |
| Checkout, simulated payment and digital keys | Price and stock rejection, real transaction on isolated data, duplicate-request recovery and unique keys |
| Accounts, protected checkout and private order history | Cookie rotation and flags, sign-in/sign-out, anonymous denial and cross-account isolation |
| GitHub link | [Public repository](https://github.com/ShankarTikaram/eneba-internship-2027) |
| Public application URL on a free-tier service | [Live Render storefront](https://eneba-internship-2027-91kl.onrender.com/). The Blueprint specifies Render's Free plan. |
| Full agent chat history | Attach the [original conversation export](TRANSCRIPT.md) with both prompts and responses to the registration-email reply. |
