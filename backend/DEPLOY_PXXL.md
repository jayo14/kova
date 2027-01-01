# Deploy the API and worker on Pxxl

`pxxl.toml` describes four things: the API, the worker, a private Postgres and a
private Redis. Both services are built from `backend/Dockerfile`; `KOVA_ROLE`
decides which one a container becomes.

## Before you start

- A paid Pxxl plan. Free apps get 0.5 GB of memory, and the worker runs Chromium.
- The Pxxl GitHub App, with access to this repository.
- The CLI: `npm install -g @pxxlapp/pxxl`, then sign in.

## 1. Make the two secrets

```bash
openssl rand -hex 32                                            # JWT_SECRET_KEY
openssl rand -base64 32 | tr '+/' '-_'                          # CREDENTIAL_ENCRYPTION_KEY
```

Moving an existing Kova? Reuse its keys. With new ones, everyone is signed out
and saved test logins cannot be read.

## 2. Create everything

```bash
pxxl blueprint plan
pxxl blueprint apply
```

The first deploy of both services fails, because Kova will not start in
production without its secrets. That is expected.

## 3. Add the secrets

In the **Secrets** tab of **both** `kova-api` and `kova-worker`, with the same
values in each:

| Name | Needed for |
| - | - |
| `JWT_SECRET_KEY` | Starting at all |
| `CREDENTIAL_ENCRYPTION_KEY` | Starting at all |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `SES_FROM_EMAIL` | Emails: daily alerts and password resets |
| `AWS_REGION`, `SES_CONFIGURATION_SET` | Emails, if yours differ from `eu-central-1` and `production-ses` |

## 4. Size the worker

`kova-worker` → **Compute & Scaling**: 2 GB of memory or more, 1 vCPU or more.
One check runs at a time. For more at once, raise `WORKER_CONCURRENCY` and allow
about 1 GB for each.

## 5. Deploy and check

Redeploy both, then open `https://<api address>/ready`. It should say `"status":"ok"`
with Postgres, Redis and the worker all well. If the worker shows as missing,
read its log first.

Set the API's health check to the path `/health`. Do not use `/ready`: it fails
while the worker is restarting, and would block the API's own deploy.

## 6. Point the web app at it

In the web app's settings (Vercel), set `NEXT_PUBLIC_API_URL` to the API's
address and redeploy; the value is fixed when the site is built. If the web app
has another address than `https://kova-x.vercel.app`, change `FRONTEND_URL` in
`pxxl.toml` and add it to `CORS_ORIGINS`.

Then check an app from the home page.

## Good to know

- The new Postgres starts empty. To keep existing data, restore a dump into it
  before step 5.
- `RUN_MIGRATIONS` belongs on the API only, so two containers never migrate at once.
- Checks are limited per visitor address. If visitors are told they have run too
  many checks when they have not, `TRUSTED_PROXY_HOPS` is wrong for your setup.
