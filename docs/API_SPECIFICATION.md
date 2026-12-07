# API Specification

The base path is `/api`. All bodies are JSON. Sessions use the httpOnly cookie `studio_session` (HS256 JWT, 7 days, `SameSite=Strict`, `Secure` in production).
Every non-GET request must send the header `x-studio-csrf: 1`; requests without it get **403**. Errors look like `{ "error": string, "details"?: [{path, message}] }`.
Rate limits: 1200 requests/min per IP overall, 20 per 15 min on login/register, and 20 per minute on AI generation.

## Auth
| Method | Path | Body | Notes |
|---|---|---|---|
| GET | `/auth/status` | – | `{needsSetup, registrationOpen, storage}` |
| POST | `/auth/register` | `{email, name, password (≥10), seedSamples?}` | The first user becomes admin. After that, requires `ALLOW_REGISTRATION=true`. |
| POST | `/auth/login` | `{email, password}` | Sets the cookie. |
| POST | `/auth/logout` | – | Clears the cookie. |
| GET/PUT | `/auth/me` | `{name?, settings?}` | Current user. |
| POST | `/auth/password` | `{currentPassword, newPassword}` | |

## Projects
| Method | Path | Notes |
|---|---|---|
| GET | `/projects?q&status&category&platform&favorite&archived&sort=updated\|created\|title&page&limit&withScene=1` | Paginated summaries; the scene is included only with `withScene=1`. |
| GET | `/projects/check-duplicate?topic=` | Projects with the same normalised topic. |
| GET | `/projects/:id` | Full project. |
| POST | `/projects` | `{content, scene?, templateId?, themeId?, platform, sizePresetId?, tags, generationSource}`. Lays out the scene when it is omitted. Returns `{project, duplicateCount}`. |
| PUT | `/projects/:id` | Partial update `{title, content, scene, templateId, themeId, sizePresetId, tags, favorite, status}`. Cannot set `approved`. `scheduled`/`published` need a prior approval. |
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
| POST | `/content/generate` | Prompt request plus `{provider?}` → `{content, provider, model, cached, costUsd, warnings}`. 422 with `details` if the AI output fails validation. 429 if the daily budget is exhausted. |
| GET/PUT | `/ai/settings` | Keys are write-only: responses contain `hasKey` and `keyLast4`, never the key. `{providers: {id: {enabled, apiKey?, removeKey?, model, baseUrl, prices}}, defaultProvider, fallbackOrder, …}` |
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
| POST | `/export/render` | `{scenes[1..20], format: png\|jpeg\|pdf, scale 1–4, transparent}` → binary. A PDF has one page per scene. |
| GET | `/dashboard` | Real counts, recent projects, production by day, AI usage. `performance: null` until analytics exist. |
| GET | `/health` | `{ok, storage, time}` |
