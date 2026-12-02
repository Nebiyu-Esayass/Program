# Contact form

The form accepts only a name, email address, and message. Submissions are
emailed to `SMTP_USER` and are not written to a database or file. The SMTP
credentials are read only by the Python server; never put them in the webpage
or commit them to the repository.

## Run locally

Use a Gmail account with 2-Step Verification enabled and create a Gmail app
password. Set the account address and app password in the server environment,
then start the server from the repository root:

```sh
export SMTP_USER="your-gmail-address@gmail.com"
export SMTP_PASSWORD="your-gmail-app-password"
python work/script/server.py --test-smtp
python work/script/server.py
```

The SMTP test sends a fixed, non-contact test message to `SMTP_USER`. It does
not include form data or save anything locally. After it succeeds, open
`http://localhost:8000`. The Gmail app password is a server secret; do not share
it or check it into source control.

## Hosting

The GitHub Pages workflow publishes only static files and cannot run the Python
SMTP endpoint. To use the form publicly, host `work/script/server.py` on a
Python-capable service behind HTTPS, configure `SMTP_USER` and `SMTP_PASSWORD`
as server-side secrets there, and serve the page and `/api/contact` from the
same origin. For production, run the WSGI `server.application` with a
production-grade WSGI server rather than exposing the development server, and
add rate limiting and abuse controls. The application does not persist
submissions locally.

## Supabase production security

The form retains all fields but is paused by default. It does not write
application data to the browser, Supabase, Gmail, or Resend until protections
are tested and collection is authorized.

When enabled, the intended route is GitHub Pages → `submit-application` Edge
Function → private Supabase database/storage → Resend notification. The
function validates fields and image signatures, verifies Cloudflare
Turnstile, applies an atomic limit of 5 submissions per IP hash per hour, and
sends only a random submission ID and timestamp by email.

### Configure

1. In Cloudflare Turnstile, register the hostname
   `nebiyu-esayass.github.io` (no path). The public site key is configured in
   `work/index.html`. Keep the Turnstile secret key private.
2. Verify a sender domain in Resend. `RESEND_FROM` must use that verified
   domain.
3. From the `work` directory, link the Supabase project and apply all
   migrations:

   ```sh
   npx supabase login
   npx supabase link --project-ref nqlviedjctqgidbgehcn
   npx supabase db push
   npx supabase functions deploy submit-application
   npx supabase functions deploy send-application-email
   ```

4. Configure Edge Function secrets in Supabase; do not put secret values in
   GitHub Pages files or GitHub repository variables:

   ```sh
   npx supabase secrets set \
     PUBLIC_SUBMISSIONS_ENABLED=false \
     TURNSTILE_SECRET_KEY="your-turnstile-secret" \
     RATE_LIMIT_HMAC_KEY="a-random-secret-of-at-least-32-bytes" \
     RESEND_API_KEY="your-resend-api-key" \
     RESEND_FROM="Applications <forms@your-verified-domain.example>" \
     NOTIFY_EMAIL="nebiyuesa17@gmail.com"
   ```

   Generate the HMAC secret locally with `openssl rand -hex 32`. Supabase
   provides `SUPABASE_URL` to Edge Functions automatically.

5. Keep `publicSubmissionsEnabled` set to `false` in
   `work/Javascript/script.js` and keep
   `PUBLIC_SUBMISSIONS_ENABLED=false` in Supabase. Publish the paused page to
   GitHub Pages. The migrations remove public database writes and photo
   uploads, keep the bucket private, and do not delete existing records.

### Test before enabling

Use a separate staging Supabase project and dummy data. Replace the Turnstile
site key with the staging key and enable the server/client flags only in that
staging project/branch. Verify that:

- Invalid fields, invalid Turnstile tokens, wrong origins, and invalid image
  signatures are rejected.
- A sixth submission from the same IP within an hour is rate-limited.
- Anonymous direct REST inserts and Storage uploads are denied.
- Database and photo writes happen only through the Edge Function.
- Resend messages contain only the random submission ID and timestamp.
- Email failure does not expose form contents or credentials.

Do not enable the production flags until these checks pass and collection has
been authorized. The browser only contains the public Turnstile site key and
Supabase publishable key; never expose the service-role, Turnstile secret,
HMAC, or Resend API keys.
