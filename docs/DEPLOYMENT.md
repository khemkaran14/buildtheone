# Deployment (Hostinger VPS or any Ubuntu server)

## 1. Requirements
- An Ubuntu 22.04/24.04 VPS with at least 2 vCPU and 4 GB RAM. Headless Chromium for server export needs about 300–500 MB while rendering.
- A domain (e.g. `studio.example.com`) with an A record pointing at the VPS.
- Docker Engine with the Compose plugin: `curl -fsSL https://get.docker.com | sh`.

## 2. Configure
```bash
git clone <your repo> content-studio && cd content-studio
cp .env.example .env
```
Edit `.env`:
```bash
JWT_SECRET=$(openssl rand -hex 32)       # paste the value
ENCRYPTION_KEY=$(openssl rand -hex 32)   # paste the value, and keep a copy somewhere safe
ALLOW_REGISTRATION=false                 # the first account becomes admin
# For MongoDB Atlas instead of the bundled database:
# MONGODB_URI=mongodb+srv://USER:PASS@cluster0.xxxxx.mongodb.net/content_studio?retryWrites=true&w=majority
```
Replace `studio.example.com` in `deploy/nginx/studio.conf` with your domain.

## 3. TLS certificates (Let's Encrypt)
Get the first certificate before starting Nginx with TLS:
```bash
sudo apt-get install -y certbot
sudo certbot certonly --standalone -d studio.example.com
mkdir -p deploy/certs
sudo cp /etc/letsencrypt/live/studio.example.com/fullchain.pem deploy/certs/
sudo cp /etc/letsencrypt/live/studio.example.com/privkey.pem deploy/certs/
```
Renewal: add a cron job that runs `certbot renew --webroot -w <certbot_www volume path>`, copies the files, and runs `docker compose exec nginx nginx -s reload`.

## 4. Start
```bash
docker compose --profile local-db up -d --build   # app + bundled MongoDB + Nginx
# With Atlas (MONGODB_URI set in .env, no local MongoDB):
docker compose up -d --build
docker compose logs -f app
```
Open `https://studio.example.com`, create the admin account, then configure **Brand Kit** and **AI Settings**.
AI is optional: manual mode works without any API key.

## 5. Update
```bash
git pull && docker compose --profile local-db up -d --build   # drop --profile local-db when using Atlas
```
Data lives in named volumes (`mongo_data`, `app_data`) and survives rebuilds.

## Backups
`scripts/backup.sh [dir]` dumps the bundled MongoDB (or `MONGODB_URI` with `mongodump`), archives the `app_data` volume and deletes
archives older than `KEEP_DAYS` (14). Schedule it with cron, for example `17 3 * * * cd /opt/content-studio && scripts/backup.sh /var/backups/content-studio`,
and copy the directory off the server. The same steps by hand:
```bash
# MongoDB (bundled)
docker compose exec -T mongo mongodump --archive --gzip --db content_studio > backup-$(date +%F).archive.gz
# Uploads and the file store (/data)
docker run --rm -v content-studio_app_data:/data -v "$PWD":/backup alpine tar czf /backup/data-$(date +%F).tgz -C /data .
```
Restore:
```bash
docker compose exec -T mongo mongorestore --archive --gzip --drop < backup-YYYY-MM-DD.archive.gz
docker run --rm -v content-studio_app_data:/data -v "$PWD":/backup alpine tar xzf /backup/data-YYYY-MM-DD.tgz -C /data
```
Atlas has its own scheduled backups; enable them in the Atlas console. Keep `ENCRYPTION_KEY` with your backups, because stored API keys cannot be decrypted without it.

## Public SaaS mode
To let anyone sign up and pay, set `SAAS_MODE=true` plus SMTP, `APP_URL` and payment keys. See [SAAS.md](SAAS.md) for the full checklist.

## Running without Docker
```bash
npm ci && npm run build
cd apps/server && NODE_ENV=production JWT_SECRET=... ENCRYPTION_KEY=... MONGODB_URI=... node dist/index.js
```
Server-side export needs Chromium: run `npx playwright-core install --with-deps chromium`, or set `CHROMIUM_PATH`. Put Nginx (`deploy/nginx/studio.conf`, with `proxy_pass http://127.0.0.1:4000`) in front, and use systemd or pm2 to keep the process running.

## Troubleshooting
| Symptom | Fix |
|---|---|
| App exits with "JWT_SECRET (>= 32 chars) is required" | Set `JWT_SECRET` and `ENCRYPTION_KEY` in `.env`. |
| Login works but the session is lost immediately | You are on plain HTTP and cookies are `Secure`. Use HTTPS, or set `COOKIE_SECURE=false` only for testing. |
| "Server export failed" or PDF export fails | Check `docker compose logs app`. Chromium needs `shm_size` (set in compose) and about 500 MB of free RAM. |
| 413 on upload | Nginx `client_max_body_size` (8m); the app limit is 5 MB. |
| AI provider test fails with 401 | Wrong key, or the account has no API credits. Chat subscriptions do not include API access. |
| "Daily AI budget reached" | Raise the budget in AI Settings, or use manual mode. |
| Cannot register a second user | Set `ALLOW_REGISTRATION=true` (or `SAAS_MODE=true`) and restart. |
| App exits with "SAAS_MODE needs SMTP_HOST" | Configure SMTP (verification emails), or set `REQUIRE_EMAIL_VERIFICATION=false`. |
| Paid but still on Free | The plan changes on the webhook, not the redirect. Check the provider's webhook log for failed deliveries (wrong URL or secret). |
| Export answers "busy" (503) | More than `RENDER_CONCURRENCY` + 50 renders queued. Raise `RENDER_CONCURRENCY` if RAM allows. |
| MongoDB connection errors with Atlas | Add the VPS IP to the Atlas network access list, and check that the URI includes the database name. |
