# API Specification

The base path is `/api`. All bodies are JSON. Sessions use the httpOnly cookie `studio_session` (HS256 JWT, 7 days, `SameSite=Strict`, `Secure` in production).
Every non-GET request must send the header `x-studio-csrf: 1`; requests without it get **403**. Errors look like `{ "error": string, "details"?: [{path, message}] }`.
Rate limits: 1200 requests/min per IP overall, 20 per 15 min on login/register, 5 per hour on emails, 20 per minute on AI generation, 30 per minute on exports.
All data routes act on the caller's **current workspace** (see Workspaces). `403` means the role lacks the permission; `402` means a plan limit
was reached (`details: [{path: "quota", message}]`); `403` with `details: [{path: "email", message: "email_unverified"}]` means verification is pending.

## Auth
| Method | Path | Body | Notes |
|---|---|---|---|
| GET | `/auth/status` | – | `{needsSetup, registrationOpen, storage, saas, appName, google, turnstileSiteKey, requireEmailVerification, termsUrl, privacyUrl}` |
| POST | `/auth/register` | `{email, name, password (≥10), seedSamples?, workspaceName?, acceptTerms?, captchaToken?}` | The first user becomes platform admin. Creates a workspace. `acceptTerms` is required in SaaS mode. |
| POST | `/auth/login` | `{email, password}` | Sets the cookie. Disabled accounts get 403. |
| POST | `/auth/logout` | – | Clears the cookie. |
| POST | `/auth/verify-email` | `{token}` | Single-use, 24 h. |
| POST | `/auth/resend-verification` | – | Signed in, unverified. |
| POST | `/auth/forgot-password` | `{email, captchaToken?}` | Always 200 (no account enumeration). |
| POST | `/auth/reset-password` | `{token, password}` | Single-use, 1 h. Ends all other sessions; marks the email verified. |
| GET | `/auth/google`, `/auth/google/callback` | – | OAuth 2.0 code flow with a `state` cookie. |
| GET | `/auth/me` | – | `{user, workspace {id, name, role, plan, planName, limits, usage, billingStatus, billingProvider, currentPeriodEnd, onboarded, activeBrandId}, workspaces[], saas}` |
| PUT | `/auth/me` | `{name?, themeMode?, timezone?, demoMode?}` | |
| POST | `/auth/password` | `{currentPassword?, newPassword}` | Current password optional only for Google-only accounts. Ends other sessions. |
| GET | `/auth/export` | – | JSON export of the account and owned workspaces (no secrets). |
| DELETE | `/auth/me` | `{confirmEmail, password?}` | Deletes the account and owned workspaces; cancels their subscriptions. |

## Workspaces
| Method | Path | Permission | Notes |
|---|---|---|---|
| POST | `/workspaces` | signed in | `{name}`; max 10 owned. |
| POST | `/workspaces/switch` | member | `{workspaceId}` |
| PUT | `/workspaces/current` | manage | `{name?, onboarded?}` |
| DELETE | `/workspaces/current` | billing (owner) | `{confirmName}`; not the user's only workspace. |
| GET | `/workspaces/current/members` | view | `{members[], invites[], limit}` |
| POST | `/workspaces/current/invites` | manage | `{email, role: admin\|editor\|reviewer}`; emails a 7-day link. Seats include pending invites. |
| DELETE | `/workspaces/current/invites/:id` | manage | |
| POST | `/workspaces/invites/accept` | signed in | `{token}`; the account email must match. |
| PUT/DELETE | `/workspaces/current/members/:userId` | manage (or self to leave) | Change role / remove. The owner cannot be changed or removed. |

## Billing
| Method | Path | Notes |
|---|---|---|
| GET | `/billing/plans` | Public. `{saas, plans[{id, name, tagline, limits, features, prices}], providers {stripe, razorpay}}` |
| POST | `/billing/checkout` | Owner. `{plan: pro\|team, provider: stripe\|razorpay}` → `{url}` (hosted payment page). 409 if a subscription is live. |
| POST | `/billing/portal` | Owner, Stripe only → `{url}`. |
| POST | `/billing/cancel` | Owner. Cancels at period end. |
| POST | `/billing/webhook/stripe`, `/billing/webhook/razorpay` | Raw body; signature-verified (`Stripe-Signature`, `X-Razorpay-Signature`), de-duplicated by event id. Exempt from the CSRF header. |

## Calendar
| Method | Path | Permission | Notes |
|---|---|---|---|
| GET | `/calendar?from&to` | view | `{items (scheduled in range), ready (approved, unscheduled), feed}` |
| PUT | `/calendar/:id/schedule` | approve | `{at (ISO), platform, note?}`; approved content only. |
| DELETE | `/calendar/:id/schedule` | approve | |
| POST | `/calendar/:id/published` | approve | `{url (https)}`: records that a person posted it. Nothing is posted by the app. |
| POST/DELETE | `/calendar/feed` | manage | Create/rotate (→ `{url}`, shown once) or disable the private ICS feed. |
| GET | `/calendar/feed/:token.ics` | token | iCalendar feed of scheduled posts (last 30 days onwards). |

## Administration (platform admin only)
`GET /admin/overview`, `GET /admin/users?q&page`, `PUT /admin/users/:id {disabled?, role?}`, `GET /admin/workspaces?page`, `PUT /admin/workspaces/:id/plan {plan}` (refused while a paid subscription is live), `GET /admin/audit`.

## Projects
| Method | Path | Notes |
|---|---|---|
| GET | `/projects?q&status&category&platform&templateId&notTemplateId&favorite&archived&sort=updated\|created\|title&page&limit&withScene=1` | Paginated summaries (with `slideCount`); the first slide's scene is included only with `withScene=1`. |
| GET | `/projects/check-duplicate?topic=` | Projects with the same normalised topic. |
| GET | `/projects/:id` | Full project. |
| POST | `/projects` | `{content, scene?, slides?, carousel?, templateId?, themeId?, platform, sizePresetId?, tags, generationSource}`. Lays out the scene when it is omitted; `carousel: true` lays out a cover, section slides and a closing slide (templateId `carousel`). `scene` is slide 1 and `slides` holds slides 2..N, within the plan's slide limit. Returns `{project, duplicateCount}`. |
| PUT | `/projects/:id` | Partial update `{title, content, scene, slides, templateId, themeId, sizePresetId, tags, favorite, status}`. `slides: []` makes it a single design. Cannot set `approved`. `scheduled`/`published` need a prior approval. Edits clear an approval. |
| POST | `/projects/:id/approve` | `{acknowledgeWarnings}`, which is required when the content has `validationWarnings`. |
| POST | `/projects/:id/duplicate` | Creates a copy with status `draft`. |
| DELETE | `/projects/:id` | Soft delete. |
| GET/POST | `/projects/:id/versions` | List versions, or save `{label}`. |
| POST | `/projects/:id/versions/:vid/restore` | Saves the current state as a version, then restores. |

## Content & AI
| Method | Path | Notes |
|---|---|---|
| POST | `/content/prompt` | Prompt request `{topic, category, description, contentType, difficulty, audience, language, learningObjective, keywords[], referenceUrls[], sourceMaterial, platforms[], templateId}` → `{prompt}` |
| POST | `/content/validate` | `{raw}` → `{ok, content, warnings}` or `{ok:false, issues}` |
| GET | `/content/schema` | JSON Schema plus examples. |
| POST | `/content/generate` | Prompt request plus `{provider?}` → `{content, provider, model, cached, costUsd, warnings}`. 422 with `details` if the AI output fails validation. 429 if the daily budget is exhausted. `provider: "hosted"` uses the platform key and plan credits (402 when used up). |
| GET/PUT | `/ai/settings` | GET also returns `hosted {available, granted, used, period}`. Keys are write-only: responses contain `hasKey` and `keyLast4`, never the key. `{providers: {id: {enabled, apiKey?, removeKey?, model, baseUrl, prices}}, defaultProvider, fallbackOrder, …}` |
| POST | `/ai/test` | `{provider}`. Sends a tiny request and returns latency or an error. |
| GET | `/ai/usage?days=30` | Totals, plus usage by day and by provider. |

## Brands, assets, export, dashboard
| Method | Path | Notes |
|---|---|---|
| GET/POST | `/brands` | List (with `activeBrandId`) or create. |
| PUT/DELETE | `/brands/:id` | The last remaining brand cannot be deleted. |
| POST | `/brands/:id/activate` | |
| POST | `/assets` | multipart `file` (≤5 MB) plus `kind`. The type is sniffed from magic bytes (PNG/JPEG/WebP/SVG); SVGs are sanitized. → `{asset: {url}}` |
| GET | `/assets`, `/assets/:name` | Owner only. Served with a `sandbox` CSP and `nosniff`. |
| POST | `/export/render` | `{scenes[1..20], format: png\|jpeg\|svg\|pdf\|png-zip, scale 1–4, transparent, filename}` → binary. A PDF has one page per scene; `png-zip` is one PNG per scene in a ZIP. Counts as one export; the free plan adds a watermark. 503 when the render queue is full. |
| GET | `/dashboard` | Real counts, recent projects, production by day, AI usage. `performance: null` until analytics exist. |
| GET | `/health` | `{ok, storage, time}` |
