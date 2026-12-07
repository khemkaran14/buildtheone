# AIInterviewStack Content Studio

An internal platform for turning technical topics into accurate, on-brand educational visuals and captions for
[AIInterviewStack.com](https://aiinterviewstack.com/): infographics, comparisons, architecture diagrams, cheat sheets and interview Q&A,
exported as crisp PNG/JPEG/SVG/PDF.

It runs either as a **self-hosted tool for one team** (default, unlimited) or as a **public SaaS** where anyone can sign up, with
workspaces, roles, Free/Pro/Team plans, Stripe and Razorpay billing and hosted AI credits (`SAAS_MODE=true`, see [docs/SAAS.md](docs/SAAS.md)).

**It works without a paid AI API.** Manual mode generates a prompt you paste into Claude, ChatGPT or Gemini, then validates the JSON
you paste back. API providers (Anthropic, OpenAI, Gemini, Ollama) are optional and configured in the app.

## Quick start (development)
Requires Node.js 20+.
```bash
npm install
npm run dev
```
- Web: http://localhost:5173 (proxies `/api` to the server)
- API: http://localhost:4000

No database is needed for development: data is stored in `apps/server/data/` (an embedded JSON store). Set `MONGODB_URI` to use MongoDB.
The first account you register becomes the admin. Sample projects are added unless you switch them off at sign-up.

## Tests
```bash
npm run typecheck
npm test            # shared unit tests + API integration tests
npm run build && npm start   # production build, served on :4000
BASE_URL=http://localhost:4000 npm run test:e2e   # Playwright UI smoke test against a running server
# SaaS flow (server started with SAAS_MODE=true and no SMTP, so mail goes to DATA_DIR/outbox):
BASE_URL=http://localhost:4000 DATA_DIR=apps/server/data npm run test:e2e:saas
```
Server-side export and the UI smoke test need Chromium. Run `npx playwright-core install chromium`, or set `CHROMIUM_PATH`.

## Deploy
Docker Compose with Nginx and MongoDB (or Atlas). See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).
```bash
cp .env.example .env   # set JWT_SECRET and ENCRYPTION_KEY
docker compose --profile local-db up -d --build
```

## Documentation
| Document | |
|---|---|
| [DEVELOPMENT_STATUS.md](DEVELOPMENT_STATUS.md) | What works, how it was verified, known limitations |
| [docs/PRODUCT_REQUIREMENTS.md](docs/PRODUCT_REQUIREMENTS.md) | Scope, principles, acceptance criteria |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | System design and key decisions |
| [docs/DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md) | Collections, lifecycle, schemas |
| [docs/API_SPECIFICATION.md](docs/API_SPECIFICATION.md) | REST endpoints |
| [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md) | UI tokens, themes, layout rules |
| [docs/SECURITY.md](docs/SECURITY.md) | Threat model and controls |
| [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md) | Phases 1–5 |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | VPS, TLS, backups, troubleshooting |
| [docs/SAAS.md](docs/SAAS.md) | Public SaaS mode: plans, Stripe/Razorpay, email, Google sign-in, roles, scaling |

## Repository layout
```
packages/shared   schema, scene model, renderer, templates, themes, prompt builder, validation (used by web + server)
apps/server       Express API, storage drivers, AI providers, Chromium export
apps/web          React + Vite + Tailwind studio
deploy/nginx      reverse-proxy config
scripts           font metrics generator, seed preview renderer, UI smoke tests, backup.sh
```
