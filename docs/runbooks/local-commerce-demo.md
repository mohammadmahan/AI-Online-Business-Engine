# Local commerce demo — start, sign in, and safe restart

Development-only runbook for the existing local commerce demo. It uses the
`commerce-dev` stack, the intended `commerce-dev-postgres` database, mock
payment and mock SMS. It never contacts WooCommerce, ZarinPal, Kavenegar or any
other external service, and it does not use the Gate A harness.

Run the commands below from the repository root (`AI-Online-Business-Engine`) in Git Bash.

## 1. Set or rotate the local admin password

The admin password is entered interactively and never passed as a command-line
argument, echoed, or written to the repository. Only its scrypt hash and a
session secret go into the gitignored `.env`.

```bash
cd AI-Online-Business-Engine/commerce
bash scripts/setup-demo-admin.sh
```

- Accept the default username `owner` or enter your own (1–64 safe characters).
- Enter a password of at least 12 characters, then repeat it.
- For a temporary loopback-only demo, `bash scripts/setup-demo-admin.sh --local-demo`
  permits a short throwaway password. That explicit path prints a warning and is
  refused when `NODE_ENV=production`; it does not change shared password
  verification. Never use it outside this local demo.
- The script writes `commerce/.env` with owner-only permissions where supported.
- It prints no credential value.

Rotating the password or session secret signs out existing browser sessions.

## 2. Start the demo stack

```bash
cd AI-Online-Business-Engine/commerce
docker compose -f docker-compose.yml -f docker-compose.demo.yml up -d --wait postgres commerce-web
```

Expected state: `commerce-dev-postgres` healthy on `127.0.0.1:55433` and
`commerce-dev-web` healthy on `127.0.0.1:13001`. The overlay pins
`PAYMENT_MODE=mock` and `SMS_LIVE_ENABLED=false`; the base file keeps every
published port bound to `127.0.0.1` and points the app at `commerce-dev-postgres`.

Do not start the scheduler for this demo and do not use
`docker-compose.db.yml` (that is the separate Gate A harness).

## 3. Health check

```bash
curl -fsS http://127.0.0.1:13001/healthz
```

Expected: `{"status":"ok"}`.

## 4. Sign in from your own browser

Open:

- Storefront: <http://127.0.0.1:13001/>
- Admin: <http://127.0.0.1:13001/admin/login>

Sign in with the username and password you chose in step 1. Then open
<http://127.0.0.1:13001/admin/orders>. The existing paid demo order should still
be listed.

Use a private/incognito window if you want to verify a fresh session.

## 5. Safe restart

Restart the two development services without deleting data:

```bash
cd AI-Online-Business-Engine/commerce
docker compose -f docker-compose.yml -f docker-compose.demo.yml restart postgres commerce-web
```

## 6. Recreate only the web service after credential changes

```bash
cd AI-Online-Business-Engine/commerce
docker compose -f docker-compose.yml -f docker-compose.demo.yml up -d --no-deps --force-recreate --wait commerce-web
```

This recreates only `commerce-dev-web`, leaves `commerce-dev-postgres` and its
volume untouched, and preserves orders, products and media.

If you need to stop the demo, use `docker compose -f docker-compose.yml -f docker-compose.demo.yml stop`.
Never use `docker compose down -v`: it removes the database volume.

## 7. Local fixtures and the B7 copy preview

Append-only note added 2026-11-29 after a verification pass (D-181). Both steps
run on the developer machine in Git Bash, with the demo stack from §2 already
started and healthy.

### 7.1 Load the demo catalog into the demo database

Prerequisites: `commerce-dev-postgres` running; the schema already migrated
(the §2 stack applies `npm run db:migrate` when `commerce-web` boots). Working
directory: the repository root.

```bash
cd AI-Online-Business-Engine
docker exec -i commerce-dev-postgres \
  psql -U commerce_local -d commerce_local -v ON_ERROR_STOP=1 -f - \
  < commerce/scripts/seed-catalog.sql
```

`seed-catalog.sql` is committed, **insert-only** (keyed by category slug, product
slug and variant SKU) and runs in one transaction: a second run inserts nothing
and cannot rewrite a price, stock or description. It creates the demo catalog
(3 categories, 3 products, 15 variants) — not orders, accounts or media.

**Do not use `npm run db:seed` for this database.** That runner validates its
target before it connects and refuses anything that is not the disposable Gate A
harness on `127.0.0.1:55431` (an unset `COMMERCE_DATABASE_URL` is also a refusal).
The compose demo database is a different instance on `127.0.0.1:55433`, so the
runner refuses it **on purpose**: that guard is what keeps a demo seed from ever
writing into a real catalog, and it must not be loosened for convenience.

### 7.2 B7 copy preview needs a process that can run Python

The B7 preview (`پیش‌نمایش کپی محصول`) on a product edit page spawns `python3` on a
fixed absolute script path under `local/scripts/`. Served from
`commerce-dev-web`, that spawn fails and the panel answers
`PREVIEW_UNAVAILABLE` («پل محلی در دسترس نیست»), because the dev image is
`node:20-alpine` and carries no Python interpreter. That is fail-closed, not a
silent empty preview.

To exercise the panel, run the app from the host instead. Prerequisites: the demo
database populated (§7.1), a host `python3`, Node 20 with `commerce/node_modules`
installed, and a free loopback port (13002 below — 13001 belongs to the
container). Working directory: `commerce/`.

```bash
cd AI-Online-Business-Engine/commerce
DATABASE_URL='postgresql://commerce_local:<compose-literal>@127.0.0.1:55433/commerce_local' \
  SMS_LIVE_ENABLED=false PAYMENT_MODE=mock \
  npx next dev -H 127.0.0.1 -p 13002
```

- `<compose-literal>` is the disposable password `docker-compose.yml` already
declares for its own loopback `postgres` service; it is not a secret and must
never be reused outside this machine. Never paste any other credential here.
- `-H 127.0.0.1` keeps the server on loopback; do not publish it.
- Stop it with `Ctrl+C` in that terminal when finished.

This host-run mode is **the only configuration in which the B7 preview has been
verified** (2026-11-29, D-181). Existing documentation does not establish it as a
supported long-term configuration: D-178 records the bridge's absolute script
path as machine-specific, and §2's `commerce-dev` stack remains the documented
demo runtime. Running the app this way changes no container, volume or database.

### 7.3 The container image that carries Python (B7 in `commerce-dev-web`)

`commerce-web` now runs a **locally built** tag, `commerce-dev-web:node20-python3`,
because this container has no egress and no registry access (`apk add python3`
and `docker pull python:3-alpine` both fail). The image is the already-present
`node:20-alpine` plus a vendored musl/aarch64 CPython tree; **the build uses no
network**. The compose file also mounts the repository's `local/` tree read-only
at a **stable container path**, `/opt/b7/local`, and tells the bridge where the
script is with `COMMERCE_COPY_PREVIEW_SCRIPT`
(`/opt/b7/local/scripts/fashion_copy_preview.py`). Because the volume SOURCE is
relative (`../local`), the checkout can live anywhere on the host — no
machine-specific path appears in the compose file or the container. The bridge
accepts only an absolute path ending in `fashion_copy_preview.py`; anything else
falls back to the checkout-path default in
`commerce/src/server/ai/copy-preview.ts`, which is what a **host-run** dev server
(§7.2) still uses.

Rebuild recipe. Prerequisites: the `node:20-alpine` image already present, a
host with Docker, and network **on the host only** for step 1. No fixed working
directory — the paths below are absolute.

```bash
# 1. vendor the interpreter once (host-side; the container never fetches)
CACHE="$HOME/Library/Caches/aobe/b7-python"; mkdir -p "$CACHE/dl"
curl -sSL -o "$CACHE/dl/py.tgz" \
  https://registry.npmjs.org/@rowstile/cli-linux-arm64-musl/-/cli-linux-arm64-musl-0.1.0-beta.5.tgz
rm -rf "$CACHE/python" "$CACHE/x"; mkdir -p "$CACHE/x"
tar -xzf "$CACHE/dl/py.tgz" -C "$CACHE/x"
mv "$CACHE/x/package/python" "$CACHE/python"; rm -rf "$CACHE/x"

# 2. write the build context Dockerfile
cat > "$CACHE/Dockerfile" <<'EOF'
FROM node:20-alpine
COPY python /opt/python
ENV PATH="/opt/python/bin:${PATH}"
RUN real_bin="$(ls /opt/python/bin/python3.* | head -1)" \
 && printf '#!/bin/sh\nexec "%s" "$@"\n' "$real_bin" > /usr/local/bin/python3 \
 && chmod 0755 /usr/local/bin/python3 \
 && python3 -V
EOF

# 3. build the local image, then recreate only the web service
docker build -t commerce-dev-web:node20-python3 "$CACHE"
cd AI-Online-Business-Engine/commerce
docker compose -f docker-compose.yml -f docker-compose.demo.yml up -d --no-deps commerce-web
```

Check it: `docker exec commerce-dev-web python3 -V` (expect 3.13.x) and

```bash
docker exec commerce-dev-web sh -lc 'echo "$COMMERCE_COPY_PREVIEW_SCRIPT"'
printf '%s' '{"title":"t","fabric_type":"f","season":"s"}' \
  | docker exec -i commerce-dev-web sh -lc 'cd /opt/b7/local/scripts && python3 ./fashion_copy_preview.py'
```

Expect the path `/opt/b7/local/scripts/fashion_copy_preview.py` and
`"mode": "dry-run"` / `"persisted": false` in the JSON. The panel itself is the
real check: open a product edit page on <http://127.0.0.1:13001> and press
«ساخت پیش‌نمایش سه کانال» — the state must be `ready` with
«پل تأیید شد · mock · شبکه بسته · بدون نوشتن» and no `PREVIEW_UNAVAILABLE`.

Provenance caveat, stated rather than implied: the vendored tree is a third-party
npm repackaging of `python-build-standalone` 3.13.18 (trimmed) because the
upstream release assets were unreachable on this network. It is a **local
development** image only — never a deployment image — and the tag is local, so a
`docker image prune` requires this rebuild.
