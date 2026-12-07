# Implementation Plan

Status markers: ✅ done and verified · 🟡 partial · ⏳ planned.

## Phase 1 — Foundation + Infographic Studio ✅
| # | Work item | Status |
|---|---|---|
| 1.1 | Monorepo (npm workspaces), TypeScript strict, shared package | ✅ |
| 1.2 | Content schema v1 + JSON Schema + tolerant parser | ✅ |
| 1.3 | Scene model, SVG renderer, font metrics, icon set (Lucide subset) | ✅ |
| 1.4 | 15 themes, 11 templates, fitting engine, design validator | ✅ |
| 1.5 | Server: auth, projects, versions, brands, assets, dashboard, audit | ✅ |
| 1.6 | Storage drivers: MongoDB/Atlas and an embedded file store | ✅ |
| 1.7 | AI layer: Anthropic, OpenAI, Gemini, Ollama, mock; cache, budget, retries, fallback, usage | ✅ (real providers need user keys; tested against the mock and with error paths) |
| 1.8 | Prompt builder + manual mode | ✅ |
| 1.9 | Server export (Chromium): PNG/JPEG/PDF | ✅ |
| 1.10 | Web: layout, dashboard, wizard, library, templates, brand kit, AI settings, settings | ✅ |
| 1.11 | Editor: canvas interactions, panels, autosave, versions, captions, checks, approval, export | ✅ |
| 1.12 | 12 labelled seed projects | ✅ |
| 1.13 | Tests: shared unit (24), API integration (13), UI smoke (Playwright) | ✅ |
| 1.14 | Docker image, Compose (app/Mongo/Nginx), Nginx config, docs | ✅ (see DEVELOPMENT_STATUS for verification limits) |

## Phase 2 — Studios ⏳
- Carousel studio: a multi-slide scene document, auto-splitting long content across slides, a slide navigator, and LinkedIn PDF carousel export (the server already renders multi-page PDFs).
- Architecture studio: React Flow editing of `content.diagram`, auto-layout, then rendering through the same scene pipeline.
- Cheat-sheet and interview-question studios: focused editors over the existing templates.
- 29 more templates (roadmaps, timelines, pyramids, quote cards, stat cards, mind maps, …) and 8 more seeds (20 in total).
- Group/ungroup in the editor (a `group` field in the scene schema); rich text runs.

## Phase 3 — Content engine ⏳
- Idea generation from keywords, with duplicate detection over existing topics (topic hashing already exists).
- Bulk generation on a BullMQ + Redis queue, with per-job status, retries and budget enforcement.
- Caption generator and repurposing (one topic → infographic + carousel + captions for every platform).

## Phase 4 — Marketing ⏳
- Content calendar (timezone-aware, Asia/Kolkata default), campaigns, a UTM manager (the builder already exists in shared).
- Analytics only from real data (imported CSV or official APIs). No estimates are shown as metrics.
- Optional publishing through official platform APIs, only for approved content and with explicit confirmation.

## Phase 5 — Hardening ⏳
- Teams, roles and review assignments; an audit log UI.
- Observability (structured logs, metrics), automated backups, restore drills.
- SSO and 2FA; per-team AI budgets.
