# SlotMatch — production deployment (Lightsail / Docker)

Production uses **Docker Compose** for the app and PostgreSQL, a separate Compose file for **nginx + certbot**, and **Makefile** targets for operations. The **app image is built in GitHub Actions** and pulled from **GHCR** on the server.

## Architecture

- **Nginx** (ports **80** / **443**): TLS termination and reverse proxy to the Next.js container.
- **Next.js** (`app` service, internal port **3000**): image from **`ghcr.io/<owner>/slotmatch-app`** (standalone build).
- **PostgreSQL** (`postgres` service): data directory mounted at **`/mnt/postgres-data`** on the host.
- **Certbot**: Let’s Encrypt certificates in Docker volumes; renewal loop in the certbot container.

All containers attach to the external bridge network **`slotmatch-network`**. Only the nginx container publishes **80** and **443** to the host. Do **not** expose **3000** or **5432** on the Lightsail firewall.

## GitHub Actions and GHCR

On every push to **`main`** (and via **workflow dispatch**), [`.github/workflows/build-and-publish.yml`](.github/workflows/build-and-publish.yml) runs tests then builds and pushes **`ghcr.io/<github-owner-lowercase>/slotmatch-app`** with tags:

- **`latest`** on the default branch
- **`<branch>`** name for branch builds
- **`sha-<full-sha>`**

Configure these **repository secrets** (Settings → Secrets and variables → Actions):

| Secret | Required | Purpose |
|--------|----------|---------|
| `NEXT_PUBLIC_APP_URL` | Yes | Baked into the client bundle at image build time (`https://your-domain`, no trailing slash). |
| `NEXT_PUBLIC_UMAMI_URL` | No | Umami script origin (build-time). |
| `NEXT_PUBLIC_UMAMI_WEBSITE_ID` | No | Umami site id (build-time). |

`GITHUB_TOKEN` is used to push packages; the workflow sets **`permissions: packages: write`**.

**Private packages:** on the Lightsail host, log in once:

```bash
echo "$GHCR_TOKEN" | docker login ghcr.io -u YOUR_GITHUB_USER --password-stdin
```

Use a classic PAT with **`read:packages`** (and **`write:packages`** if you push from that machine).

**CI on pull requests and feature branches:** [`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs the same tests via [`.github/workflows/_tests.yml`](.github/workflows/_tests.yml).

## Prerequisites

On the Lightsail instance (Ubuntu):

1. **Docker** and **`docker compose`** (see [`scripts/setup-server.sh`](scripts/setup-server.sh)).
2. **DNS** A/AAAA record for your domain pointing at the instance public IP.
3. **Firewall**: **22** (SSH, restricted), **80**, **443** only.

## Environment file

From the repo root:

```bash
cp .env.production.example .env
```

Edit **`.env`** (never commit it).

| Variable | Purpose |
|----------|---------|
| `APP_IMAGE` | **Required.** e.g. `ghcr.io/myorg/slotmatch-app` (owner must be lowercase). |
| `IMAGE_TAG` | Image tag to run (`latest`, branch name, or `sha-…`). |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | Postgres container; `DATABASE_URL` for `app` is derived from these. |
| `NEXT_PUBLIC_APP_URL` | Only needed for **`make prod-build-local`**; the GHCR image already embeds the URL from CI secrets. |

**Passwords in URLs:** URL-encode special characters in `POSTGRES_PASSWORD` when they would break the connection string.

## Postgres data directory

```bash
sudo mkdir -p /mnt/postgres-data
sudo chown -R "$USER:$USER" /mnt/postgres-data
```

## Nginx: set your domain

Replace every **`slotmatch.example.com`** in:

- [`nginx/conf.d/default.conf`](nginx/conf.d/default.conf)
- [`nginx/conf.d/ssl.conf`](nginx/conf.d/ssl.conf) (`server_name` and `ssl_certificate` paths)

Use the **same** hostname for `make ssl-init DOMAIN=...` and for the **`NEXT_PUBLIC_APP_URL`** GitHub secret (so the built app matches the public URL).

## Initial TLS (first deploy)

`ssl.conf` references certificate files that do not exist until **certbot** runs. On a **fresh** server:

1. **Temporarily disable HTTPS config** so nginx can start and serve ACME HTTP challenges:

   ```bash
   mv nginx/conf.d/ssl.conf nginx/conf.d/ssl.conf.off
   ```

2. **Create network, start app stack, start nginx:**

   ```bash
   make prod-setup
   ```

   If you skipped renaming `ssl.conf`, `nginx-up` will fail until certificates exist.

3. **Obtain certificates** (set email and domain):

   ```bash
   make ssl-init DOMAIN=your.domain SSL_EMAIL=you@example.com
   ```

4. **Re-enable HTTPS** and reload nginx:

   ```bash
   mv nginx/conf.d/ssl.conf.off nginx/conf.d/ssl.conf
   make nginx-restart
   ```

After this, HTTP traffic redirects to HTTPS per `default.conf`.

## Makefile reference

| Target | Description |
|--------|-------------|
| `make help` | List targets. |
| `make prod-build` | **`docker compose pull app`** — fetch image from GHCR. |
| `make prod-build-local` | Build the app image on this machine (uses [`docker-compose.build.yml`](docker-compose.build.yml) and `NEXT_PUBLIC_*` in `.env`). |
| `make prod-up` / `prod-down` / `prod-restart` | App stack lifecycle. |
| `make prod-logs` | Logs; optional `SERVICE=app` or `SERVICE=postgres`. |
| `make prod-migrate` | `prisma migrate deploy` inside **running** `app` (also runs at container start). |
| `make prod-status` | App stack + nginx + network. |
| `make prod-setup` | Create `slotmatch-network`, `prod-up`, wait, `prod-migrate`, `nginx-up`. |
| `make prod-deploy` | `git pull`, `prod-build` (pull image), restart app stack and nginx. |
| `make nginx-up` / `nginx-down` / `nginx-restart` / `nginx-logs` | Nginx + certbot stack. |
| `make ssl-init` | `DOMAIN` and `SSL_EMAIL` (see Makefile defaults). |
| `make ssl-renew` | Manual renewal; certbot container also renews on a schedule. |

## Server bootstrap

```bash
./scripts/setup-server.sh
```

Then clone the repo, configure `.env` (especially **`APP_IMAGE`**), nginx `server_name`, Postgres path, and follow **Initial TLS** if needed.

## Deploy updates

After CI has pushed a new image:

```bash
cd /path/to/slotmatch
git pull
# optional: set IMAGE_TAG=sha-abc123 in .env to pin a commit
make prod-deploy
```

## Local image build (no GHCR)

```bash
docker compose -f docker-compose.prod.yml -f docker-compose.build.yml build
docker compose -f docker-compose.prod.yml -f docker-compose.build.yml up -d
```

Or **`make prod-build-local`** then **`make prod-up`** (ensure `APP_IMAGE` matches the tag Compose assigns, usually `IMAGE_TAG=latest` and image name from the build).

## Database backup

```bash
docker compose -f docker-compose.prod.yml --env-file .env exec -T postgres \
  pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB" > "backup-$(date +%Y%m%d-%H%M%S).sql"
```

Restore (destructive — test on a copy first):

```bash
cat backup-....sql | docker compose -f docker-compose.prod.yml --env-file .env exec -T postgres \
  psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"
```

## Troubleshooting

**Nginx exits / cannot load certificate**

- Certificates missing: follow **Initial TLS** (disable `ssl.conf` until after `ssl-init`).
- Wrong path: `ssl_certificate` paths must match `DOMAIN` in Let’s Encrypt (`/etc/letsencrypt/live/<domain>/`).

**502 from nginx**

- `make prod-status` — ensure `app` is healthy.
- `make prod-logs SERVICE=app`
- From nginx container: `docker compose -f nginx/docker-compose.nginx.yml exec nginx wget -qO- http://app:3000/` (expect HTML).

**Cannot pull image**

- Check `APP_IMAGE` (lowercase org/user) and `IMAGE_TAG`.
- For private packages, `docker login ghcr.io`.

**Migrations**

- Logs: `make prod-logs SERVICE=app`
- Manual: `make prod-migrate`

**SSL issuance fails**

- DNS must resolve to this host.
- Port **80** reachable from the internet for `http-01` / webroot.

## Layout

```text
slotmatch/
├── Dockerfile
├── docker-compose.prod.yml
├── docker-compose.build.yml   # optional local build
├── Makefile
├── nginx/
├── scripts/
│   └── setup-server.sh
├── .github/workflows/
│   ├── ci.yml
│   ├── build-and-publish.yml
│   ├── _tests.yml
│   └── _build-and-publish-images.yml
├── .env.production.example
└── DEPLOYMENT.md
```
