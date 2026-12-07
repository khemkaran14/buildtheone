# Development Status

_Last updated: 2026-12-07 · Phase 1 complete · SaaS layer, carousel studio and content calendar added_

## Summary
The core workflow (topic → prompt → paste JSON → validated content → on-brand layout → editable canvas → approval → export) works
**without any paid API**. On top of it, the app can now run as a public SaaS (`SAAS_MODE=true`): sign-up with email verification or Google,
workspaces with roles, Free/Pro/Team plans with server-enforced limits, Stripe and Razorpay subscriptions, hosted AI credits,
multi-slide carousels, and a content calendar. Without `SAAS_MODE`, a self-hosted install behaves as before, with no limits.

## Verification
| Check | Result | How |
|---|---|---|
| Typecheck (shared, server, web) | ✅ pass | `npm run typecheck` |
| Shared unit tests | ✅ 24/24 | `npm test -w @studio/shared` |
| API tests, self-hosted mode | ✅ 13/13 | `apps/server/test/api.test.ts`: CSRF, auth, manual import, edits, versions, approval gating, unsafe images, workspace isolation, brands, mock AI, key encryption, SVG sanitizing, 2160×2700 PNG, 3-page PDF |
| API tests, SaaS mode | ✅ 12/12 | `apps/server/test/saas.test.ts`: terms + email verification gate, single-use tokens, password reset revoking sessions, no account enumeration, account export/deletion, invites (wrong-email rejection, roles: reviewer can approve but not edit or bill), workspace switching and removal, brand/export quotas (402), server watermark, carousel slide limits + versions + multi-page PDF, Stripe webhook (signature, upgrade, cancel, replay ignored), Razorpay HMAC (bad signature rejected, team plan), plan prices, hosted AI credits (blocked on Free, metered on Pro, key never returned), calendar (approval required, ICS feed, https-only publish URL), admin route guard |
| UI smoke, self-hosted | ✅ pass | `npm run test:e2e`: register → wizard → editor edits/undo → reload persists → PNG 2160×2700 → approve → other pages; no console errors |
| UI smoke, SaaS | ✅ pass | `npm run test:e2e:saas`: register with terms → verification link from the outbox → onboarding → Carousel Studio "Make carousel" → 4 slides (Free limit) → 5th slide blocked → reorder persists → 4-page PDF export → server SVG watermarked → approve → schedule in the calendar → billing/team/AI/settings pages; no console errors |
| Carousel layouts | ✅ | All 12 seeds as carousels (3–5 slides): no overflow, no design-check errors |
| Production web build | ✅ | `vite build` |
| Docker image | 🟡 | Unchanged from Phase 1: the build and container boot were verified; the Chromium apt dependencies could not be installed in this sandbox (blocked network). |
| Backup script | 🟡 | `bash -n` and the "nothing to back up" branches ran here; the `mongodump` and volume-archive branches need Docker Compose on the server. |

## Not verified here (needs real accounts)
- **Stripe and Razorpay against live/test accounts.** Checkout creation, the Stripe customer portal and Razorpay subscription creation call
  the providers' APIs and were not exercised; webhooks were verified only with locally signed test events. Test with Stripe test mode
  (`stripe listen`) and Razorpay test keys before taking payments.
- **SMTP delivery and Google sign-in** need real credentials (the flows were tested with the outbox and without Google).
- **Hosted AI** was tested with the mock provider; the real providers use the same adapters as bring-your-own keys.
- **S3/R2 storage** and **Sentry** are implemented but were not run against real services.

## Feature status
| Feature | Status | Notes |
|---|---|---|
| Auth: email/password, verification, reset, Google, Turnstile, session revocation | ✅ | Verification is required in SaaS mode only. |
| Workspaces, roles (owner/admin/editor/reviewer), invites | ✅ | Plans belong to workspaces. |
| Plans, quotas, watermark | ✅ | Exports/month, brands, members, storage, carousel slides, hosted AI credits. 402 + upgrade hints in the UI. |
| Billing: Stripe Checkout + portal, Razorpay subscriptions, webhooks | 🟡 | Implemented and webhook-tested; see "Not verified" above. |
| Hosted AI credits | ✅ | Platform key, monthly credits per plan; manual mode and own keys are never metered. |
| Carousel studio | ✅ | Generate from content (cover → section slides → closing), convert any design, slide strip (add/duplicate/delete/reorder), whole-carousel re-layout, PDF (one page per slide) and ZIP of PNGs. Undo history is per slide; slide operations are not undoable (use Versions). |
| Content calendar | ✅ | Month view, schedule approved content, re-approval warning after edits, private ICS feed, "mark published" with the live URL. The app never posts to social networks. |
| Platform admin | ✅ | Overview counts, users (disable), workspaces (manual plan grants), audit log API. |
| Account export and deletion | ✅ | |
| Object storage, logging, error reporting, render queue | ✅ / 🟡 | S3 driver and Sentry are optional (unverified, see above); pino JSON logs; in-process render concurrency limit with a bounded queue (single instance; a multi-instance job queue is not implemented). |
| Dashboard, wizard, editor, brand kit, library, exports | ✅ | As in Phase 1. |
| Templates / themes / seeds | ✅ 11 / 15 / 12 | The spec targets 40 templates and 20 seeds. |
| Architecture, cheat-sheet and interview studios | ⏳ Phase 2 | Their templates work in the Infographic Studio. |
| Ideas, bulk generation, caption generator | ⏳ Phase 3 | |
| Campaigns, UTM manager, analytics | ⏳ Phase 4 | Metrics are never fabricated. |

## Known limitations
- The embedded file store is for development and small single-user installs. Use MongoDB or Atlas in production.
- Monthly usage counters use read-then-write, so two exports finishing at the same moment can both take the last free slot.
- The watermark is enforced on server exports; the editor renders in the browser, so it is a nudge rather than DRM.
- Browser export relies on the browser applying embedded fonts inside an SVG image; it falls back to the server renderer automatically.
- Cost figures for own API keys are estimates from configurable per-token prices, not invoices.
- Sample content is demonstration copy. Review it before approving or publishing.
- Legal pages (terms, privacy) are not included; link your own with `TERMS_URL` and `PRIVACY_URL`.

## How to run
See [README.md](README.md). For SaaS setup see [docs/SAAS.md](docs/SAAS.md).
