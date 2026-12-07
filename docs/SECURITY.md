# Security

## Threat model (internal tool on a public VPS)
The main risks are credential theft, API-key leakage, cross-user data access, XSS through AI or imported content, SSRF through provider base URLs,
malicious uploads, and cost abuse of paid AI APIs.

## Controls
| Area | Control |
|---|---|
| Sessions | HS256 JWT in an httpOnly, `SameSite=Strict`, `Secure` (production) cookie. 7-day expiry. The secret must be ≥ 32 characters in production. |
| CSRF | Every non-GET `/api` request needs the `x-studio-csrf` header, which cross-site forms cannot set. This is combined with SameSite=Strict. |
| Passwords | bcrypt with cost 12, minimum 10 characters. Login and registration are rate-limited (20 per 15 minutes per IP). Failed and successful logins are audited. |
| Registration | The first account becomes admin. Later sign-ups are blocked unless `ALLOW_REGISTRATION=true`. |
| Authorization | Every query is scoped by `ownerId`. Cross-user access returns 404 (tested). |
| API keys | AES-256-GCM encrypted at rest with `ENCRYPTION_KEY`. Write-only through the API: responses show only `hasKey` and the last 4 characters. Never sent to the browser or logged. |
| Untrusted content | AI output and pasted JSON are validated with Zod (bounded lengths, typed fields). The SVG renderer escapes every string and emits only a fixed set of elements. Colors are regex-validated. Image hrefs are restricted to raster data URIs and owned asset URLs. |
| Prompt injection | Source material goes inside a delimited block and is labelled "reference data, not instructions". The output must still pass schema validation, and a human must approve the result. |
| Uploads | 5 MB limit. The type is decided by magic bytes, not the client MIME type. SVGs are sanitized with DOMPurify (no scripts, foreign objects or external references). Stored under random names and served with `Content-Security-Policy: sandbox` and `nosniff`. |
| SSRF | The Ollama base URL host must be in `OLLAMA_ALLOWED_HOSTS` (default `localhost,127.0.0.1,ollama,host.docker.internal`). Other providers use fixed official endpoints. |
| Server export | Headless Chromium runs with JavaScript disabled and every network request aborted. Assets are inlined only after an ownership check. At most 20 pages per request. |
| Headers | Helmet with a strict CSP (`default-src 'self'`, no inline scripts), HSTS through Nginx, `X-Content-Type-Options`, `Referrer-Policy`. |
| Cost abuse | Daily budget per user, 20 generations per minute, and a response cache. The mock provider is free. |
| Publishing | No automatic publishing exists. `scheduled` and `published` require a human approval first. |

## Operations
- Generate secrets with `openssl rand -hex 32`. Keep `.env` out of git (it is ignored).
- Rotating `JWT_SECRET` logs everyone out. Rotating `ENCRYPTION_KEY` makes stored API keys unreadable, so re-enter them afterwards.
- Run the container as the non-root `node` user (the default). MongoDB is not published to the host.
- Back up the database and the `/data` volume (see DEPLOYMENT.md).

## Reporting
This is an internal tool. Report issues to the repository owner privately.
