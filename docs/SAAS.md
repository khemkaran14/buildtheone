# Running Content Studio as a public SaaS

By default the app is a **self-hosted** tool for one team: no plans, no limits, no billing.
Set `SAAS_MODE=true` to open sign-ups to anyone, with workspaces, plans, payments and quotas.
All switches are environment variables; see `.env.example` for the full list.

## What changes in SaaS mode
| Area | Self-hosted (default) | `SAAS_MODE=true` |
|---|---|---|
| Sign-up | First user, then only with `ALLOW_REGISTRATION=true` | Open. The terms checkbox is required, Turnstile is optional. |
| Email verification | Off | Required before using the app (`REQUIRE_EMAIL_VERIFICATION`). Production refuses to start without `SMTP_HOST`. |
| New workspace | AIInterviewStack brand, optional samples | Neutral brand plus a 1-minute onboarding (name, colors, website); samples are opt-in. |
| Limits | None | Plan limits (below), enforced on the server. |
| Exports | Browser or server | Free plan: server-rendered with a small "Made with …" watermark, counted per month. |
| Hosted AI | Hidden | Shown when `PLATFORM_AI_KEY` is set; metered by plan credits. |

The platform **administrator** is the first account ever created (`role: admin`). It sees **Administration** in the sidebar, with real
user/workspace counts, enable/disable accounts (disabling also signs the user out everywhere), and manual plan grants (for partners or refunds).

## Plans
Defined in `packages/shared/src/plans.ts` (limits and feature bullets). Prices shown on the plans page come from `PLAN_PRICES`; the amounts
actually charged are whatever you configure in Stripe/Razorpay, so keep the two in sync.

| | Free | Pro | Team |
|---|---|---|---|
| Exports / month | 10 (watermarked) | unlimited | unlimited |
| Hosted AI generations / month | 0 | 100 | 500 |
| Brand kits | 1 | 5 | 20 |
| Members | 1 | 1 | 10 |
| Storage | 100 MB | 2 GB | 10 GB |
| Carousel slides | 4 | 20 | 20 |

Manual mode (copy prompt → paste JSON) and bring-your-own API keys are available on every plan and never metered.
Over-limit requests get **HTTP 402** with `details: [{path: "quota", message: <what>}]`; the UI shows an upgrade hint.

## Payments
Both providers can be enabled at once; each shows its own button when its keys and plan ids are set. The app never sees card data, and
**plans change only when a signed webhook arrives**: the redirect back from checkout does not grant anything by itself.

### Stripe (international)
1. Create two recurring Prices (Pro, Team) and set `STRIPE_PRICE_PRO`, `STRIPE_PRICE_TEAM`, `STRIPE_SECRET_KEY`.
2. Add a webhook endpoint `https://<APP_URL>/api/billing/webhook/stripe` with events `checkout.session.completed`,
   `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`. Put its signing secret in `STRIPE_WEBHOOK_SECRET`.
3. Enable the Customer Portal (Billing → Customer portal) so "Manage billing" can change cards and plans, show invoices and cancel.

### Razorpay (India)
1. Create two Plans (monthly) and set `RAZORPAY_PLAN_PRO`, `RAZORPAY_PLAN_TEAM`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`.
2. Add a webhook `https://<APP_URL>/api/billing/webhook/razorpay` with the `subscription.*` events and a secret (`RAZORPAY_WEBHOOK_SECRET`).
3. Checkout opens Razorpay's hosted subscription page (UPI Autopay, cards, e-mandate). "Cancel subscription" cancels at the end of the period.

Subscription state mapping: `active`/`trialing` give the paid plan; `past_due` keeps it until the paid period ends; anything else, and
cancellation, returns the workspace to Free. Data is never deleted on downgrade. Webhook deliveries are de-duplicated by event id.

**Test before going live:** use Stripe test mode with `stripe listen --forward-to localhost:4000/api/billing/webhook/stripe`, and Razorpay test keys.
These integrations were verified here with signed test events only (`apps/server/test/saas.test.ts`), not against live provider accounts.

## Email, Google sign-in, bot protection
- **SMTP**: any provider (Resend, Postmark, SES, Brevo, Zoho). Messages: verification (24 h), password reset (1 h, single use; it signs out all other sessions), workspace invites (7 days).
  In development without SMTP, emails are written to `DATA_DIR/outbox/`.
- **Google**: create an OAuth client (Web), with authorized redirect URI `https://<APP_URL>/api/auth/google/callback`. Accounts are linked by verified email.
- **Turnstile**: set both keys. The widget appears on sign-up and forgot-password; the CSP allows `challenges.cloudflare.com` only when it is configured.

## Workspaces and roles
Every account gets a workspace; people can create more (max 10 owned) and switch from the sidebar. Plans belong to a workspace.
| Role | View | Create/edit | Approve & schedule | Brand, AI settings, members | Billing, delete workspace |
|---|---|---|---|---|---|
| Owner | ✓ | ✓ | ✓ | ✓ | ✓ |
| Admin | ✓ | ✓ | ✓ | ✓ | |
| Editor | ✓ | ✓ | ✓ | | |
| Reviewer | ✓ | | ✓ | | |

Invites are emailed links; they must be accepted by an account with the invited address. Pending invites count towards the seat limit.

## Account rights
Settings → **Download my data** exports the workspaces a user owns as JSON (API keys excluded). **Delete account** removes the user, every
workspace they own (projects, versions, brands, uploads, AI settings, usage) and cancels those subscriptions immediately.
You still need your own terms of service and privacy policy (`TERMS_URL`, `PRIVACY_URL`). This project does not provide legal text.

## Scaling notes
- **Rendering**: server exports run in headless Chromium, `RENDER_CONCURRENCY` at a time (default 2, ~250 MB each); up to 50 more wait in
  a queue, beyond that the API answers 503 "busy". For more throughput, add RAM and raise the value, or run more app containers behind Nginx.
- **Uploads**: set `S3_BUCKET` (+ endpoint/keys) to keep uploads in object storage instead of the container volume, which is required with more than one app container.
- **Database**: use MongoDB Atlas (or a replica set) in production; the embedded file store is for development only.
- **Monitoring**: `SENTRY_DSN` enables error reporting (no request bodies or cookies). Logs are JSON (pino) with secrets redacted; `GET /api/health` for uptime checks.
- **Backups**: `scripts/backup.sh` (see [DEPLOYMENT.md](DEPLOYMENT.md#backups)).

## Known gaps before a public launch
- Usage counters are incremented with a read-then-write, so two exports finishing at the same instant can both pass the last free slot. Small, but not atomic.
- Free-plan watermarking is enforced on server exports. The editor still renders designs in the browser, so a technically skilled user could capture an unwatermarked image from the page itself; the watermark is a nudge, not DRM.
- No invoices/tax handling in-app: Stripe Tax / Razorpay invoices cover this on the provider side.
- No automatic posting to social networks: the calendar plans posts and records the live URL a person pastes after posting.
