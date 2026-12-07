# Database Schema

MongoDB (or Atlas) in production. Without `MONGODB_URI`, an embedded JSON file store with the same interface is used
(`DATA_DIR/db/*.json`, atomic debounced writes). It suits local development and tests. All documents have a string `_id`, `createdAt` and `updatedAt`
(ISO strings). Content belongs to a **workspace**: every content document has `workspaceId`, and every query is scoped by the caller's current workspace.
Installs created before workspaces existed are migrated on startup (`migrateToWorkspaces`, idempotent): each user gets a workspace and their `ownerId` documents are re-keyed.

| Collection | Purpose | Key fields | Indexes |
|---|---|---|---|
| `users` | Accounts | `email` (unique, lowercase), `name`, `passwordHash?` (bcrypt, cost 12; absent for Google-only), `googleId?`, `role` (`admin` = platform admin, `user`), `emailVerified`, `disabled?`, `sessionVersion` (bumped to revoke sessions), `currentWorkspaceId`, `lastLoginAt`, `settings` | `email` unique |
| `workspaces` | Tenants | `name`, `ownerUserId`, `plan` (`free`/`pro`/`team`), `activeBrandId`, `onboarded`, `billing {provider, customerId, subscriptionId, status, currentPeriodEnd, planId}`, `calendarTokenHash?` | `ownerUserId`, `billing.subscriptionId`, `calendarTokenHash` |
| `memberships` | Who is in which workspace | `workspaceId`, `userId`, `role` (`owner`/`admin`/`editor`/`reviewer`) | `workspaceId+userId` unique, `userId` |
| `invites` | Pending invitations | `workspaceId`, `email`, `role`, `tokenHash` (SHA-256), `invitedBy`, `expiresAt`, `acceptedAt?` | `tokenHash` |
| `authTokens` | Email verification / password reset | `userId`, `purpose`, `tokenHash` (SHA-256; the token itself is only emailed), `expiresAt`, `usedAt?` | `tokenHash` |
| `usageCounters` | Monthly quotas | `workspaceId`, `period` (YYYY-MM, UTC), `exports`, `generations` (hosted AI) | `workspaceId+period` unique |
| `billingEvents` | Webhook de-duplication | `provider`, `eventId`, `type`, `workspaceId` | `provider+eventId` unique |
| `brands` | Brand kits | `workspaceId`, `name`, `tagline`, `website`, `colors {dark, primary, accent, success, secondary, light, white}`, `logoLight`/`logoDark` (asset URLs), `handles`, `defaultHashtags`, `voice`, `footerStyle`, `ctaText` | `workspaceId+name` |
| `projects` | Content items | `workspaceId`, `createdBy`, `title`, `status`, `topic`, `category`, `contentType`, `platform`, `sizePresetId`, `templateId`, `themeId`, `brandId`, `content` (ContentSchema v1), `scene` (SceneSchema v1), `tags`, `favorite`, `sample`, `generationSource`, `approvedAt`, `approvedBy`, `contentHash`, `deletedAt` (soft delete), `slides?` (carousel slides 2..N), `schedule? {at, platform, note}`, `publishedUrl?`, `publishedAt?` | `workspaceId+updatedAt`, `workspaceId+status`, `workspaceId+contentHash`, `schedule.at`, text index on title/topic/tags |
| `projectVersions` | Snapshots | `projectId`, `label`, `scene`, `slides?`, `content`, `templateId`, `themeId`, `auto` | `projectId+createdAt`; newest 50 kept per project |
| `aiProviderSettings` | One per workspace | `providers.{anthropic,openai,gemini,ollama,mock}: {enabled, apiKeyEnc (AES-256-GCM), keyLast4, model, baseUrl, inputPricePerMTok, outputPricePerMTok}`, `defaultProvider`, `fallbackOrder`, `maxOutputTokens`, `effort`, `temperature`, `dailyBudgetUsd`, `cacheResponses` | `workspaceId` unique |
| `aiUsage` | One per request | `workspaceId`, `userId`, `hosted?`, `provider`, `model`, `purpose`, `inputTokens`, `outputTokens`, `costUsd` (estimate), `cached`, `ok`, `error`, `day` (YYYY-MM-DD), `topic` | `workspaceId+day` |
| `aiCache` | Response cache | `key` (SHA-256 of provider, model, system, prompt, settings), `text`, `expiresAt` (7 days) | `key` unique |
| `assets` | Uploads (local disk or S3) | `workspaceId`, `storedName` (random), `mime` (sniffed), `size`, `originalName`, `kind` (`logo`/`image`) | `workspaceId+storedName` |
| `auditLogs` | Security events | `userId`, `workspaceId`, `action` (e.g. `auth.login`, `project.approve`, `billing.checkout_started`, `admin.plan_granted`), `target`, `meta`, `ip` | `workspaceId+createdAt` |

## Project status lifecycle
`idea → draft → generating → generated → technical_review → design_review → approved → scheduled → published`, plus `archived`.
- `approved` is reachable only through `POST /projects/:id/approve`.
- `scheduled` and `published` require a prior approval. The app never posts to social networks: `published` is set only when a person records the live URL.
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
