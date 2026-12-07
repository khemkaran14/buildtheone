# Development Status

_Last updated: 2026-12-07 · Phase 1 complete · Phases 2–5 not started_

## Summary
Phase 1 (foundation and Infographic Studio) is implemented and verified end to end. The core workflow (topic → prompt →
paste JSON → validated content → on-brand layout → editable canvas → approval → 2160×2700 PNG) works **without any paid API**.

## Verification
| Check | Result | How |
|---|---|---|
| Typecheck (shared, server, web) | ✅ pass | `npm run typecheck` |
| Shared unit tests | ✅ 24/24 | `npm test -w @studio/shared`: schema, renderer escaping, image allowlist, text metrics, all seeds × templates × 15 themes, size presets, validator, prompt, mock content, UTM |
| API integration tests | ✅ 13/13 | `npm test -w @studio/server`: CSRF, auth, manual import → project, edits, search, duplicates, versions/restore, approval gating, unsafe images, user isolation, brand switching, mock generation and usage, failure handling, key encryption, SVG sanitizing, 2160×2700 PNG, 3-page PDF |
| UI end-to-end smoke | ✅ pass | `npm run test:e2e` (Playwright, against a running server): register → 7-step wizard (invalid JSON rejected, fenced JSON accepted) → editor (inline text edit, add icon, drag, undo) → reload persists → check/captions/versions/design tabs → browser PNG export **2160×2700** → approve → library/templates/brand/AI pages; no console errors |
| Production web build | ✅ | `vite build` |
| Docker image | 🟡 | The build stage (npm ci, compile, web bundle) succeeded in Docker. The production container booted as non-root, served the SPA and API, and passed the same UI smoke test. **Not verified here:** `playwright-core install --with-deps chromium` inside the image, because this sandbox's network policy blocks `deb.debian.org`. It is the standard Playwright install step and runs on a normal VPS. |
| Layout fit | 🟡 | Every seed fits every size preset except the 7-step "CI/CD pipeline" seed at Instagram square (1080×1080). The overflow is detected and shown in the wizard and the Check panel. |

## Feature status
| Feature | Status | Notes |
|---|---|---|
| Auth, sessions, CSRF, rate limits, audit | ✅ | First user is admin; registration is gated by configuration. |
| Dashboard | ✅ | Real counts only; performance analytics are intentionally empty (`performance: null`). |
| Creation wizard (7 steps) | ✅ | Manual mode and AI mode; duplicate detection; design and fact-check warnings. |
| Manual prompt + JSON import | ✅ | Zod validation with field-level errors. |
| AI providers | 🟡 | Anthropic (official SDK), OpenAI, Gemini and Ollama adapters are implemented with cache, budget, retries, fallback and usage. **Only the mock provider and the error paths were exercised here; no real API keys were used.** Verify with "Test" in AI Settings after adding a key. |
| Templates | ✅ 11 | The spec targets 40; Phase 1 required 10. |
| Themes | ✅ 15 | |
| Editor | ✅ | Select/marquee/drag/resize/snap, inline text, connectors that attach to shapes, layers, align/distribute, copy/paste, undo/redo, zoom/pan, autosave, versions, captions, UTM, checks, approval. Not yet: grouping, rotation handles (rotation is numeric only), rich text runs. |
| Brand kit (multi-brand, logos) | ✅ | |
| Export: PNG/JPEG/SVG/PDF/JSON/ZIP | ✅ | PDF is one page per scene. Multi-slide carousel PDFs need the Phase 2 carousel studio. |
| Library | ✅ | Search, filters, favorites, duplicate, delete, JSON import/export. |
| Seeds | ✅ 12 | The spec targets 20. All are labelled *Sample* until approved. |
| Architecture, carousel, cheat-sheet and interview studios | ⏳ Phase 2 | Shown in the navigation as planned, with no fake screens. |
| Ideas, bulk generation, captions, repurposing | ⏳ Phase 3 | |
| Calendar, campaigns, UTM manager, analytics | ⏳ Phase 4 | |
| Teams, SSO, observability | ⏳ Phase 5 | |

## Known limitations
- The embedded file store is for development and small single-user installs. Use MongoDB or Atlas in production.
- Browser export relies on the browser applying embedded fonts inside an SVG image. If that fails, the dialog falls back to the server renderer automatically, and a "Use server renderer" switch forces it.
- Cost figures are estimates from configurable per-token prices, not invoices.
- Sample content is AI-style educational copy written for demonstration. Review it before approving or publishing.

## How to run
See [README.md](README.md).
