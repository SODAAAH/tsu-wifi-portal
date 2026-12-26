# Design System: Tarlac State University Wi-Fi Portal

## Aesthetic Direction
Calm, confident collegiate editorial interface anchored in Tarlac State University institutional identity. Built for mobile captive-portal sessions and desktop campus browsers alike, with zero SaaS card bloat, zero decorative badges, and zero external font or asset requests.

- **Mode:** Persuade / Operate hybrid (welcome entry + task-oriented CSM & access workflow)
- **Antislop Dials:** `ENERGY 2 / RHYTHM 2 / MOTION 1`
- **Identity Motif:** Deep maroon masthead (`#520000`) edged by a single 3px official TSU golden yellow structural bar (`#FFC632`), paired with serif institutional display type and full-bleed Tarlac City campus photography.

## Brand Palette
| Token | Value | Role |
|---|---|---|
| `--tsu-maroon` | `#800000` | Official primary action fill, links, active borders |
| `--tsu-maroon-deep` | `#520000` | Masthead, footer, SQD matrix header, photographic scrim base |
| `--tsu-maroon-hover` | `#660000` | Primary button hover/active state |
| `--tsu-gold` | `#FFC632` | Structural accent bar, dark-surface highlight, focus ring (never small text on white) |
| `--surface-page` | `#F6F4F0` | Warm paper stone canvas for interior pages |
| `--surface-paper` | `#FFFFFF` | Sign-in rail and document sheet surface |
| `--border` | `#D8D0C7` | Structural hairline dividers and table rules |
| `--ink` | `#1C1917` | Primary body copy (>16:1 on white) |
| `--ink-secondary` | `#4E4641` | Secondary body copy (>8.5:1 on white) |

## Typography (100% Local Stacks)
- **Display & Headings:** `"Palatino Linotype", "Book Antiqua", Georgia, serif`
- **Interface & Bilingual Body:** `"Segoe UI", system-ui, -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif`
- **Control Numbers Only:** `ui-monospace, "Cascadia Mono", Consolas, monospace`

## Key Composition Rules
- **Welcome (`/`):** Full-bleed split stage on `>= 1024px` (61% automatic three-campus photograph, 39% flush white sign-in rail); stacked vertical composition below `1024px`. Sign-in rail balances two access methods cleanly with a subtle `or` rule: **Microsoft 365 Account** (primary maroon button) and **Wi-Fi Voucher** (username, password with accessible Show/Hide toggle, outlined maroon button).
- **Three-Campus Auto-Crossfade:** Main Campus (3 slides), Lucinda Campus (3 slides), and San Isidro Campus (1 slide) in interleaved order with no consecutive duplicate campus labels. Exact `5000ms` interval, `600ms` overlapping opacity crossfade, campus-name-only label (no accent bar above the label), zero manual controls, pauses on hidden tab, freezes on `prefers-reduced-motion: reduce`.
- **Official CSM Form (`/csm`):** Single vertically scrollable institutional sheet preserving verbatim bilingual wording and conditional logic; semantic `<table>` matrix on `>= 860px`, stacked accessible radio cards on `< 860px`.
- **Interior Pages:** Single hairline-bordered document sheet on warm stone ground with concise active copy and `>= 44px` tap targets.
