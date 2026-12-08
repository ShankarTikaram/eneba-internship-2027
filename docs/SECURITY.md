# Security notes for the public demo

- **HTTP handling.** Apache disables `mod_status`, returns 404 for `/server-status`, and limits request bodies to 32 KiB. PHP file uploads and automatic POST body parsing are disabled. The API reads JSON directly and caps bodies at 16 KiB. Apache can return a plain HTTP 413 response for requests that exceed its own limit.
- **Database trust.** Configure the existing Supabase Session pooler with `sslmode=verify-full` and the project's CA file in Render. This checks both the certificate chain and the server hostname. Keep the application schema out of the Supabase Data API's exposed schemas. [Deployment instructions](DEPLOYMENT.md)
- **Demo scope.** Use synthetic names, email addresses and unique demo passwords. Checkout simulates payment and creates demo keys. Account throttling uses an IP-and-email bucket, so a busy public demo can still exhaust shared capacity.

## Inherited package findings

The previous Trivy scan of the same PHP 8.4 Apache Trixie runtime found one critical and 65 high-severity Debian package entries. The high entries represent 24 distinct CVEs across 25 binary packages. The scan listed zero available fixes. The targeted changes adjust request handling and leave the PHP base image in place.

The critical finding, `CVE-2026-6653`, is a use-after-free in libxml2's XML document type parser. The API rejects XML and the image has WebDAV and Apache's XML filters disabled. The review found no public application path to the affected parser. The advisory remains open for Debian Trixie. The other findings cover local utilities, XML libraries, curl and SQLite. The production API uses PostgreSQL and has no user-directed cURL requests or archive extraction. [Debian advisory](https://security-tracker.debian.org/tracker/CVE-2026-6653)
