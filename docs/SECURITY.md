# Security

## Threat model (internal tool or public SaaS on a VPS)
The main risks are credential theft, account takeover, API-key leakage, cross-tenant data access, payment fraud through forged webhooks, XSS through AI or imported content, SSRF through provider base URLs,
malicious uploads, and cost abuse of paid AI APIs.

## Controls
| Area | Control |
|---|---|
| Sessions | HS256 JWT in an httpOnly, `SameSite=Strict`, `Secure` (production) cookie. 7-day expiry. The secret must be ≥ 32 characters in production. Tokens carry a `sessionVersion`: password change/reset and admin disable revoke every other session. |
| Email tokens | Verification (24 h), reset (1 h) and invite (7 d) tokens are 32 random bytes; only their SHA-256 is stored; single use. Forgot-password always answers 200. |
| Google sign-in | Authorization-code flow with a random `state` in a short-lived cookie (compared in constant time); the ID token comes from Google's token endpoint over TLS and its `aud`, `iss`, `exp` and `email_verified` are checked. |
| Bots | Optional Cloudflare Turnstile on sign-up and forgot-password, verified server-side. Mail-sending endpoints are limited to 5 per hour per IP. |
| CSRF | Every non-GET `/api` request needs the `x-studio-csrf` header, which cross-site forms cannot set. This is combined with SameSite=Strict. |
| Passwords | bcrypt with cost 12, minimum 10 characters. Login and registration are rate-limited (20 per 15 minutes per IP). Failed and successful logins are audited. |
| Registration | The first account becomes platform admin. Later sign-ups are blocked unless `ALLOW_REGISTRATION=true` or `SAAS_MODE=true`. |
| Authorization | Every query is scoped by the current `workspaceId`, and membership is checked on each request. Roles map to permissions (`view/edit/approve/manage/billing`) enforced by middleware. Cross-workspace access returns 404 (tested). Admin routes require the platform `admin` role. |
| Payments | Plans change only from webhooks whose signature is verified on the raw body (Stripe `constructEvent`, Razorpay HMAC-SHA256 compared in constant time). Event ids are stored with a unique index so replays are ignored (tested). No card data touches the app. |
| Quotas | Plan limits are checked on the server (402). Free-plan exports are rendered and watermarked on the server. |
| API keys | AES-256-GCM encrypted at rest with `ENCRYPTION_KEY`. Write-only through the API: responses show only `hasKey` and the last 4 characters. Never sent to the browser or logged. |
| Untrusted content | AI output and pasted JSON are validated with Zod (bounded lengths, typed fields). The SVG renderer escapes every string and emits only a fixed set of elements. Colors are regex-validated. Image hrefs are restricted to raster data URIs and owned asset URLs. |
| Prompt injection | Source material goes inside a delimited block and is labelled "reference data, not instructions". The output must still pass schema validation, and a human must approve the result. |
| Uploads | 5 MB limit. The type is decided by magic bytes, not the client MIME type. SVGs are sanitized with DOMPurify (no scripts, foreign objects or external references). Stored under random names and served with `Content-Security-Policy: sandbox` and `nosniff`. |
| SSRF | The Ollama base URL host must be in `OLLAMA_ALLOWED_HOSTS` (default `localhost,127.0.0.1,ollama,host.docker.internal`). Other providers use fixed official endpoints. |
| Server export | Headless Chromium runs with JavaScript disabled and every network request aborted. Assets are inlined only after an ownership check. At most 20 pages per request. |
| Headers | Helmet with a strict CSP (`default-src 'self'`, no inline scripts; `challenges.cloudflare.com` only when Turnstile is configured), HSTS through Nginx, `X-Content-Type-Options`, `Referrer-Policy`. |
| Calendar feed | The ICS URL contains a 24-byte random token; only its hash is stored; rotating it invalidates old subscriptions. |
| Logging | Structured JSON logs (pino) with passwords, tokens, cookies and keys redacted. Optional Sentry without request bodies or cookies. |
| Cost abuse | Daily budget per workspace for its own keys, monthly credits for the hosted key, 20 generations per minute, and a response cache. Server renders are capped by `RENDER_CONCURRENCY` with a bounded queue. |
| Publishing | No automatic publishing exists. `scheduled` and `published` require a human approval first. |

## Operations
- Generate secrets with `openssl rand -hex 32`. Keep `.env` out of git (it is ignored).
- Rotating `JWT_SECRET` logs everyone out. Rotating `ENCRYPTION_KEY` makes stored API keys unreadable, so re-enter them afterwards.
- Run the container as the non-root `node` user (the default). MongoDB is not published to the host.
- Back up the database and the `/data` volume (`scripts/backup.sh`, see DEPLOYMENT.md).
- Account deletion removes owned workspaces and their uploads, and cancels their subscriptions.

## Reporting
Report issues to the repository owner privately.
