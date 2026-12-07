# Database Schema

MongoDB (or Atlas) in production. Without `MONGODB_URI`, an embedded JSON file store with the same interface is used
(`DATA_DIR/db/*.json`, atomic debounced writes). It suits local development and tests. All documents have a string `_id`, `createdAt` and `updatedAt`
(ISO strings). Every user-owned document has `ownerId`, and every query is scoped by it.

| Collection | Purpose | Key fields | Indexes |
|---|---|---|---|
| `users` | Accounts | `email` (unique, lowercase), `name`, `passwordHash` (bcrypt, cost 12), `role` (`admin`/`editor`), `activeBrandId`, `settings {themeMode, timezone, demoMode}` | `email` unique |
| `brands` | Brand kits | `ownerId`, `name`, `tagline`, `website`, `colors {dark, primary, accent, success, secondary, light, white}`, `logoLight`/`logoDark` (asset URLs), `handles`, `defaultHashtags`, `voice`, `footerStyle`, `ctaText` | `ownerId+name` |
| `projects` | Content items | `ownerId`, `title`, `status`, `topic`, `category`, `contentType`, `platform`, `sizePresetId`, `templateId`, `themeId`, `brandId`, `content` (ContentSchema v1), `scene` (SceneSchema v1), `tags`, `favorite`, `sample`, `generationSource`, `approvedAt`, `approvedBy`, `contentHash`, `deletedAt` (soft delete) | `ownerId+updatedAt`, `ownerId+status`, `ownerId+contentHash`, text index on title/topic/tags |
| `projectVersions` | Snapshots | `projectId`, `label`, `scene`, `content`, `templateId`, `themeId`, `auto` | `projectId+createdAt`; newest 50 kept per project |
| `aiProviderSettings` | One per user | `providers.{anthropic,openai,gemini,ollama,mock}: {enabled, apiKeyEnc (AES-256-GCM), keyLast4, model, baseUrl, inputPricePerMTok, outputPricePerMTok}`, `defaultProvider`, `fallbackOrder`, `maxOutputTokens`, `effort`, `temperature`, `dailyBudgetUsd`, `cacheResponses` | `ownerId` unique |
| `aiUsage` | One per request | `provider`, `model`, `purpose`, `inputTokens`, `outputTokens`, `costUsd` (estimate), `cached`, `ok`, `error`, `day` (YYYY-MM-DD), `topic` | `ownerId+day` |
| `aiCache` | Response cache | `key` (SHA-256 of provider, model, system, prompt, settings), `text`, `expiresAt` (7 days) | `key` unique |
| `assets` | Uploads | `storedName` (random), `mime` (sniffed), `size`, `originalName`, `kind` (`logo`/`image`) | `ownerId+storedName` |
| `auditLogs` | Security events | `action` (e.g. `auth.login`, `project.approve`, `ai.key.update`), `target`, `ip` | `ownerId+createdAt` |

## Project status lifecycle
`idea → draft → generating → generated → technical_review → design_review → approved → scheduled → published`, plus `archived`.
- `approved` is reachable only through `POST /projects/:id/approve`.
- `scheduled` and `published` require a prior approval. No Phase 1 code publishes anything.
- Editing the content or scene of an approved project clears the approval and sets `design_review`.

## Content schema (v1)
Defined in `packages/shared/src/content-schema.ts`. `GET /api/content/schema` returns it as JSON Schema. The main fields are
`topic`, `title`, `subtitle`, `category`, `contentType`, `difficulty`, `sections[]`, `comparison {columns[], rows[]}`, `diagram {nodes[], edges[], direction}`,
`steps[]`, `codeSnippets[]`, `interviewQuestions[]`, `cheatSheet[]`, `dos[]`/`donts[]`, `mythsFacts[]`, `keyTakeaways[]`,
`captions {linkedin, instagram, x, facebook, whatsapp, telegram}`, `hashtags[]`, `sources[]`, `altText`, `validationWarnings[]`.
Lengths are bounded, diagram edges must reference existing node ids, and node ids must be unique.

## Scene schema (v1)
Defined in `packages/shared/src/scene.ts`: `{version, width, height, background {color, gradient?, pattern}, elements[]}`, where each element is
`shape | text | code | icon | image | connector`. Colors are validated by a regex (hex, rgb/rgba, none, transparent). Image hrefs must be
raster data URIs or `/api/assets/<name>`; this is checked both on save and at render time.

## Backups
See [DEPLOYMENT.md](DEPLOYMENT.md#backups).
