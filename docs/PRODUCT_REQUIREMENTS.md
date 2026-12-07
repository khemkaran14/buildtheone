# Product Requirements — AIInterviewStack Content Studio

## 1. Purpose
An internal tool for [AIInterviewStack.com](https://aiinterviewstack.com/) that turns technical topics into accurate, on-brand
educational visuals (infographics, comparisons, architecture diagrams, cheat sheets, interview Q&A) and the
captions that go with them, ready for LinkedIn, Instagram, X, Facebook, Pinterest, WhatsApp and Telegram.

## 2. Users
| Role | Needs |
|---|---|
| Content creator / founder | Produce high-quality posts quickly, without a design tool. Keep the brand consistent. |
| Technical reviewer | Check the facts before anything is published. |
| Marketing (later phases) | Plan campaigns, schedule posts, track links. |

## 3. Principles (non-negotiable)
1. **Accuracy before speed.** AI output is a draft. Content moves through review states, and only a human can approve it.
2. **Works without paid APIs.** Manual mode (copy the prompt, paste the JSON) and an offline mock provider make the whole workflow usable with no API key. Chat subscriptions (Claude Pro, ChatGPT Plus, Gemini) do not include API access, and the UI says so.
3. **Editable structure, not screenshots.** Designs are stored as structured scenes. Every element stays editable.
4. **No fabrication.** There are no invented metrics on the dashboard (performance analytics stay empty until real data exists), and no invented logos, citations or statistics.
5. **Never publish automatically.** Nothing is posted anywhere without explicit human action.
6. **Sample content is labelled** until a human reviews and approves it.
7. **No dead buttons.** Features from later phases are shown as *planned*, with their phase, and are not presented as working.

## 4. Phase 1 scope (implemented)
| Area | Requirement |
|---|---|
| Auth | Email/password accounts. The first account becomes admin; later registration is controlled by configuration. httpOnly session cookies, CSRF protection, rate limits. |
| Dashboard | Real counts (total, drafts, approved, scheduled, published), recent projects, 14-day production chart, AI usage this month. |
| Creation wizard | 7 steps: category → topic details → content type → platform/size → template → generate (manual or AI provider) → review (template/theme switch, duplicate warning, fact-check warnings, design check). |
| Manual mode | Generated prompt including brand voice, quality rules and the JSON structure. The pasted response is validated against the content schema, with field-level errors. Markdown fences and surrounding prose are tolerated. |
| AI providers | Anthropic, OpenAI, Gemini, Ollama, offline mock. Configurable model ids, encrypted keys, fallback provider, daily budget, 7-day response cache, retries, per-request usage and cost estimates. |
| Templates | 11 layout templates; auto-selection from content; automatic font fitting; overflow detection. |
| Themes | 15 visual themes; brand-color theme. |
| Editor | Select, multi-select, marquee, drag, resize, snapping guides, arrow keys, inline text editing, connectors that attach to shapes, layers (hide/lock/reorder), alignment and distribution, copy/paste/duplicate, undo/redo, zoom/pan, autosave, versions with restore, captions/hashtags/alt text, UTM link builder, design and technical checks, approval. |
| Brand kit | Multiple brands, palette, uploaded logos (light/dark), handles, hashtags, CTA, footer style, voice; the active brand flows into prompts and layouts. |
| Export | PNG/JPEG at 1–4× (2160×2700 at 2× for LinkedIn portrait), transparent PNG, SVG with embedded fonts, server-rendered multi-page PDF, project JSON, ZIP bundle. Browser rendering, with a server (headless Chromium) fallback. |
| Library | Search, filters, favorites, duplicate, soft delete, project JSON export/import. |
| Seeds | 12 sample projects across the templates, labelled *Sample*. |

## 5. Later phases (planned, not implemented)
- **Phase 2:** architecture studio (React Flow), carousel studio (multi-slide editing; LinkedIn PDF carousels), cheat-sheet and interview-question studios, 29 more templates, 8 more seeds.
- **Phase 3:** idea generation, bulk generation (BullMQ/Redis queue), caption generator, repurposing.
- **Phase 4:** content calendar, campaigns, UTM manager, analytics from imported platform data. Publishing would only go through official APIs, after approval.
- **Phase 5:** production hardening: teams and roles, audit UI, backups, observability, SSO.

## 6. Acceptance criteria (Phase 1)
| Criterion | Status |
|---|---|
| Create a project from a topic without any paid API | ✅ verified (manual mode + mock, UI smoke test) |
| Schema-validated import with readable errors | ✅ verified |
| Editable canvas; edits persist after reload | ✅ verified |
| Crisp 2160×2700 PNG export | ✅ verified (browser and server paths) |
| Multi-page PDF | ✅ verified via the API (3-page test). Composing multi-slide carousels in the UI is Phase 2. |
| Human approval gate; edits after approval require re-approval | ✅ verified |
| Deployable to a VPS with Docker + Nginx | ✅ image builds and boots; see DEVELOPMENT_STATUS.md for what this sandbox could not verify |
