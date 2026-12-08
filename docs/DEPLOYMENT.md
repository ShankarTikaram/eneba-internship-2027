# Deploy Checkpoint on Render

The Blueprint uses one Free Docker web service and your existing Supabase PostgreSQL database. The same Render URL serves the React site and PHP API. The PHP startup command initializes the catalog before Apache starts, then Apache listens on Render's `PORT`, which defaults to `10000`. [Render Docker and port configuration](https://render.com/docs/web-services)

## First deployment

1. In your existing Supabase project, choose **Connect** and select **Session pooler**. Use its PostgreSQL URI on port `5432`. Replace the password placeholder with the database password. Percent-encode reserved characters in the password. Set the URI's `sslmode` query parameter to `require` for the first deployment, using `?` for the first parameter or `&` after existing parameters. The app also defaults to `require` if you omit it. Paste the URI into Render only. [Supabase connection settings](https://supabase.com/docs/guides/database/connecting-to-postgres)
2. Open the [Render Dashboard](https://dashboard.render.com/) and choose **New → Blueprint**. Connect GitHub if prompted. Select **ShankarTikaram/eneba-internship-2027**, branch **main**, and Blueprint path **render.yaml**. Enter a Blueprint name such as **Checkpoint**.
3. Review the proposed resources. It should list one **Free** web service, **checkpoint-marketplace**, with the **Docker** runtime. Paste the complete Session pooler URI into the **DATABASE_URL** field. The checked-in Blueprint uses `sync: false`, so Render prompts for the value on initial creation. [Render Blueprint setup](https://render.com/docs/infrastructure-as-code)
4. Click **Deploy Blueprint**. Open the web service and watch **Logs** and **Events**. A successful startup logs `Catalog initialized.`, followed by Apache starting. Confirm the deploy becomes **Live**. If the startup fails, check the URI, SSL mode, whether the Supabase project is active, and the role's access to the seeded `checkpoint` schema. The startup error intentionally omits connection details.
5. Copy the service's actual HTTPS `onrender.com` URL. Open the homepage, then open `/api/health` and verify HTTP 200 with `{"data":{"ok":true}}`. Open `/product/hades` directly and refresh to check SPA routing. Register a demo account, buy a game with simulated payment, and confirm the demo key appears again after signing in and opening **My orders**.
6. Submit the repository URL, the live Render URL, and the [full exported AI conversation](TRANSCRIPT.md) with the assignment reply. The free Render web service can sleep after inactivity, so the first request can take longer. [Render free-tier limits](https://render.com/docs/free)

The Dockerfile builds the frontend without database settings. PHP reads the Render environment variable at startup and for API requests. Include only the repository, public application URL and conversation attachment in the submission.

## Update an existing Render service

Open the web service in Render, then choose **Environment → Environment Variables**. Add or replace `DATABASE_URL` with the Session pooler URI and choose **Save, rebuild, and deploy**. In **Settings**, confirm the connected branch is **main**, the plan is **Free**, the runtime is **Docker**, and the health check path is `/api/health`. Existing Blueprint updates do not prompt again for settings marked `sync: false`. [Render secret settings](https://render.com/docs/configure-environment-variables)

## Verify the database server's identity

`sslmode=require` encrypts the connection. For certificate and hostname verification, download the project's server root certificate from **Supabase → Database Settings → SSL Configuration**. Upload it to the Render service under **Environment → Secret Files** as `supabase-root.crt`. Change the URI query to use `sslmode=verify-full&sslrootcert=/etc/secrets/supabase-root.crt`, preserving other query parameters, and deploy the environment changes together. Confirm `/api/health` again. Keep the application schema `checkpoint` outside the exposed schemas of the Supabase Data API. [Supabase SSL modes](https://supabase.com/docs/guides/platform/ssl-enforcement) · [Render secret files](https://render.com/docs/configure-environment-variables#secret-files)
