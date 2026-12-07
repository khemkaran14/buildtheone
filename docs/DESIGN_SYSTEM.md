# Design System

There are two layers: the **app UI** (the studio itself) and the **generated visuals** (what gets exported).

## App UI
- **Stack:** Tailwind CSS 3 with CSS-variable tokens, plus shadcn-style primitives in `apps/web/src/components/ui` (Radix Dialog, Tabs, Switch and Tooltip under the hood), and Lucide icons.
- **Themes:** light and dark, with dark as the default. A toggle in the top bar follows the system preference when set to *system*.
- **Tokens** (`apps/web/src/index.css`): `--bg`, `--panel`, `--panel2`, `--line`, `--fg`, `--muted`, `--primary` (blue #2563EB), `--accent` (orange #F97316), `--success`, `--danger`, `--warn`.
- **Type:** Inter for UI. JetBrains Mono for code and JSON.
- **Components:** Button (default / accent / success / outline / ghost / danger / subtle; sizes sm–lg, icon), Input, Textarea, Select, Field (label, hint, error), Card, Badge (tones), Dialog, Tabs, Switch, Tip, Spinner, EmptyState, PageHeader, Toaster.
- **Rules:** every interactive control has a visible label or `aria-label`. Planned features are shown with a phase badge (P2–P4) and lead to an honest "planned" page rather than a fake screen. Loading uses skeletons, and errors surface as toasts with the server message.

## Generated visuals
### Brand (default: AIInterviewStack)
| Token | Value |
|---|---|
| Dark | #0F172A |
| Primary | #2563EB |
| Accent | #F97316 |
| Success | #16A34A |
| Secondary | #7C3AED |
| Light | #F8FAFC |
| Tagline | Learn. Practice. Crack Your Next Tech Interview. |

Brands are editable in the Brand Kit. Uploaded official logos replace the text wordmark in footers; no logo is ever generated.

### Themes (15)
Clean white engineering (uses brand colors), Premium dark, Modern blue tech, Orange and navy, Purple AI education, Green developer,
Minimal monochrome, Cyberpunk developer, Blueprint architecture, Glassmorphism, Editorial magazine, Modern SaaS, Hand-drawn whiteboard,
Developer terminal, Premium gradient. Each theme defines background, surfaces, borders, heading and body colors, four accents, a code palette,
radius, shadow and title weight.

### Layout rules (enforced by the template engine and the validator)
- The canvas unit is `s = width / 1080`, and padding is 64·s. The minimum body text is 16px at 1080px (scaled to the canvas).
- Text never overflows its box. Templates measure the text with real font metrics and shrink the scale step by step (1.3 → 0.64), dropping optional blocks such as takeaways before text gets too small.
- Contrast: body text ≥ 4.5:1 and large text ≥ 3:1 (WCAG). Accent-colored text is darkened automatically on light surfaces.
- The footer carries the brand wordmark or logo and the website. Footer styles are `minimal`, `bar` or `none`.
- Code uses JetBrains Mono with ligatures disabled, so `=>` stays `=>`.

### Size presets
Instagram square 1080×1080, Instagram portrait 1080×1350, Story/Reel 1080×1920, LinkedIn portrait 1080×1350, LinkedIn landscape 1200×627,
LinkedIn carousel 1080×1350, X 1600×900, Facebook 1200×630, Pinterest 1000×1500, A4 794×1123 (export at 3–4× for print).

### Templates (Phase 1: 11)
Two-column comparison, Three/four-column comparison, Feature matrix, Concept breakdown, Cheat sheet (masonry), Architecture flow
(ranked layout, groups, elbow connectors), Interview Q&A, Step-by-step process, Do's and don'ts, Myth vs fact, Code explainer.
