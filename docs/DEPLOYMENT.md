# Deploy Checkpoint on Render

Run one Free Docker web service against your existing Supabase PostgreSQL database. The image serves the React site and PHP API from the same origin. Apache starts after the catalog initializes and listens on Render's `PORT`, which defaults to `10000`. [Render web services](https://render.com/docs/web-services)

## Prepare the Supabase URI and CA

1. In your existing Supabase project, choose **Connect → Session pooler** and copy the PostgreSQL URI for port `5432`. Preserve its hostname. Replace the password placeholder privately and percent-encode reserved characters in the password. [Supabase connection settings](https://supabase.com/docs/guides/database/connecting-to-postgres)
2. In **Database Settings → SSL Configuration**, choose **Download certificate**. Open the downloaded **server root certificate** as text. Use the complete PEM contents, including the `BEGIN CERTIFICATE` and `END CERTIFICATE` lines. [Supabase SSL configuration](https://supabase.com/docs/guides/platform/ssl-enforcement)
3. Set the URI query parameters to `sslmode=verify-full&sslrootcert=/etc/secrets/supabase-root.crt`. Start the query with `?`, or use `&` after existing parameters. Replace any previous values for `sslmode` and `sslrootcert`. Enter the assembled URI only in Render's `DATABASE_URL` field.

## Create or configure the Render service

1. For a first deployment, open the Render Dashboard and choose **New → Web Service → Git Provider**. Connect **ShankarTikaram/eneba-internship-2027** on **main**, choose **Docker** and **Free**, leave **Root Directory** blank, and use **`./Dockerfile`** for the Dockerfile path. Leave the start-command override blank. Under **Advanced**, set **Health Check Path** to **`/api/health`**. [Render service creation](https://render.com/docs/web-services)
2. In the service form, add the assembled URI as the environment variable **`DATABASE_URL`**. In **Advanced → Secret Files**, choose **Add Secret File**, set **File name** to **`supabase-root.crt`**, paste the PEM in **Contents**, and confirm. Render makes it available at **`/etc/secrets/supabase-root.crt`**. The Docker build context excludes this file. For an existing service, including one created from the Blueprint, use **Environment → Environment Variables** and **Environment → Secret Files**. [Render secret files](https://render.com/docs/configure-environment-variables#secret-files) · [Render Docker secrets](https://render.com/docs/docker)
3. Click **Deploy Web Service** for a new service, or save both settings and choose **Save, rebuild, and deploy** for an existing service. If the creation form requires you to add the CA afterward, add it under the service's **Environment → Secret Files** before retrying. Startup with `verify-full` requires the CA to be present and trusted, and its certificate to match the pooler hostname. The checked-in Blueprint prompts for the URI on creation and keeps it out of Git.
4. Watch **Logs** for `Catalog initialized.`, then wait for **Live**. If the health check fails, verify the CA filename, the case-sensitive URI path, the Session pooler hostname and port, and whether the Supabase project is active. The app logs startup failures without printing the URI.
5. Open the assigned HTTPS `onrender.com` URL. Confirm **`/api/health`** responds with HTTP 200 and `{"data":{"ok":true}}`. Check that **`/server-status`** returns 404. Refresh **`/product/hades`**, complete a purchase with demo account details, then confirm the key under **My orders**.

## Diagnose a 503 after Apache starts

The only required database environment variable is `DATABASE_URL`. Manual and Blueprint deployments use the same settings. The Docker image sets `APP_ENV=production` and uses Render's `PORT` or defaults to `10000`.

The current startup script copies the mounted CA to a worker-readable directory outside the web root and verifies the database connection as Apache's `www-data` user before starting the server. Keep `sslrootcert=/etc/secrets/supabase-root.crt` in the URI and leave **Docker Command** blank when using that image. A connection URI validation error is logged as a fixed message without the URI. [Render runtime secret permissions](https://render.com/docs/docker-secrets#accessing-secret-files-at-runtime)

## Submission

- Include the [GitHub repository](https://github.com/ShankarTikaram/eneba-internship-2027).
- Include the [live Render HTTPS URL](https://eneba-internship-2027-91kl.onrender.com/).
- Attach `docs/AI-Conversation.md` after verifying that it includes the latest response. [Transcript instructions](TRANSCRIPT.md)
