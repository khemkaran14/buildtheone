# Architecture

```
┌────────────── Browser (React SPA) ───────────────┐        ┌──────────── Server (Node/Express) ─────────────┐
│ Wizard · Editor · Library · Brand · AI settings  │  HTTPS │ /api/auth  /api/projects  /api/brands           │
│ Zustand editor store (scene + history)           │ ─────► │ /api/content (prompt, validate, generate)       │
│ TanStack Query (server state)                    │ cookie │ /api/ai (settings, usage)  /api/assets          │
│ renderSceneToSvg ◄──────┐                        │ +CSRF  │ /api/export (headless Chromium: PNG/JPEG/PDF)   │
└─────────────────────────┼────────────────────────┘        │ AI service: providers, cache, budget, retries   │
                          │                                 │ Storage driver: MongoDB | embedded JSON store   │
                 @studio/shared (one package used by both)  └─────────────────────────────────────────────────┘
  content schema · scene model · renderer · text metrics · templates · themes · prompt builder · validation · UTM
```

## Monorepo
| Package | Role |
|---|---|
| `packages/shared` (`@studio/shared`) | Pure TypeScript with no DOM or Node APIs: Zod schemas, renderer, layout engine, themes, prompt builder, design validation, seeds. Used by both web and server, so a design renders identically in the editor, the browser export and the server export. |
| `apps/server` (`@studio/server`) | Express API, auth, storage drivers, AI providers, Playwright export. Serves the built web app in production. |
| `apps/web` (`@studio/web`) | React 18 + Vite + Tailwind single-page app. |

## Key decisions
1. **A scene model instead of HTML or canvas.** Designs are JSON scenes of shapes, text, code, icons, images and connectors. A single `renderSceneToSvg` produces SVG for the editor, thumbnails and every export, so there is no drift between preview and output.
2. **Deterministic text layout.** Inter and JetBrains Mono advance widths are extracted at build time (`scripts/gen-font-metrics.mjs`) and committed. Text wrapping and fitting run the same way in Node and the browser, without a DOM. Exports embed the same fonts.
3. **Data-driven templates.** Templates are functions `(Builder, contentLimit) → bottom`. The engine tries font scales from 1.3 down to 0.64, prefers dropping optional blocks over shrinking text below a readable size, and reports overflow when nothing fits.
4. **Structured content is the source of truth.** AI or manual JSON → `ContentSchema` (Zod) → template → scene. Re-layout, theme and size changes regenerate from content. Canvas edits are separate, and the user is asked before a re-layout replaces them.
5. **Storage driver abstraction.** A small Mongo-subset interface with two implementations: Mongoose (when `MONGODB_URI` is set) and an embedded JSON file store (local development and tests, with nothing to install). Production uses MongoDB or Atlas.
6. **Provider-independent AI.** Each adapter implements `generate(system, prompt, opts)`. The service adds a provider chain with fallback, a daily budget, a 7-day SHA-256 cache, three retries with backoff, and usage records. Model ids are configuration, not code. The Anthropic adapter uses the official SDK with prompt caching on the system prompt.
7. **Two export paths.** The browser path is SVG → canvas → PNG/JPEG, which is fast and uses no server resources. The server path is headless Chromium with JavaScript disabled and the network blocked; it handles PDF and acts as a fallback. Assets are inlined as data URIs only after an ownership check.
8. **Queues later.** BullMQ/Redis is deferred to Phase 3, when bulk generation needs it. Phase 1 generation is synchronous and capped by rate limits.

## Request flow: create from a topic
1. The wizard posts `/api/content/prompt`. The server builds the prompt with the active brand.
2. Manual mode: the user pastes the response; `parseContent` validates it in the browser. AI mode: `/api/content/generate` → provider chain → `parseContent` on the server.
3. The browser lays out a preview with the shared engine. `POST /api/projects` stores the content, scene and an initial version.
4. The editor mutates the scene through the Zustand store. Changes are debounced and autosaved with `PUT /api/projects/:id`.
5. Approve: `POST /api/projects/:id/approve` (which requires acknowledging fact-check flags). Any later content or scene edit moves the project back to *Design Review*.

## Security architecture
See [SECURITY.md](SECURITY.md).
