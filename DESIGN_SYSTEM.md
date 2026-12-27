# StreamHub Design System

## Purpose
This file is the source of truth for visual decisions in StreamHub. Preserve the approved design. Token cleanup must not redesign pages, rearrange layouts, or change rendered component colors.

## Rules
1. Reuse tokens from `design-system.css`; do not introduce arbitrary font families, font sizes, or UI colors.
2. Keep the existing light interface and StreamHub green accent.
3. Twitch purple and Kick green are reserved for their platform identity marks, not general interface accents.
4. Red, amber, and semantic green are reserved for status feedback, errors, warnings, and success states.
5. Preserve existing component dimensions, spacing, hierarchy, and responsive behavior.
6. When consolidating legacy values, retain exact rendered colors. Do not remove a compatibility or technical token while existing styles reference it.
7. Add genuinely new shared tokens here and in `design-system.css` before using them.

## Typography
- **Inter** (`--sh-font-body`) — body copy, controls, descriptions, and standard interface text.
- **Manrope** (`--sh-font-display`) — StreamHub logo, headings, card names/titles, and large numeric indicators.

Use the canonical `--sh-type-*` scale in `design-system.css`. It is grouped into compact UI (8–11px), supporting text and controls (12–17px), titles and section headings (19–27px), and display typography (31–58px). Prefer semantic role tokens such as `--sh-font-size-base`, `--sh-font-size-control`, `--sh-font-size-card-title`, and `--sh-font-size-page-heading` when they match the component role. Numeric `--sh-font-size-*` aliases remain only for backward compatibility. Do not introduce one-off font sizes or change established component sizes without an explicit redesign decision.

## Typography scale

| Group | Canonical tokens | Existing size range | Typical use |
|---|---|---:|---|
| Compact UI | `--sh-type-08` to `--sh-type-11` | 8–11px | Tiny metadata, labels, badges |
| Supporting text and controls | `--sh-type-12` to `--sh-type-17` | 12–17px | Body copy, controls, card names |
| Titles and section headings | `--sh-type-19` to `--sh-type-27` | 19–27px | Subheadings, modal and section titles |
| Display and hero | `--sh-type-31` to `--sh-type-58` | 31–58px | Large metrics and hero headings |

The scale preserves the current rendered sizes. The canonical `--sh-type-*` tokens are the source of truth; old numeric `--sh-font-size-*` names are compatibility aliases only. Prefer semantic role tokens for new UI instead of selecting a number without considering its role.

## Color system

### Base interface palette — 6 colors
| Token | Value | Use |
|---|---|---|
| `--sh-bg` | `#f7f8f7` | Page background |
| `--sh-surface` | `#ffffff` | Cards and primary surfaces |
| `--sh-surface-muted` | `#f0f3f0` | Secondary surfaces |
| `--sh-border` | `#e4e9e4` | Borders and dividers |
| `--sh-text` | `#171c19` | Main text |
| `--sh-text-muted` | `#737d76` | Secondary text |

### StreamHub green — 4 roles
| Token | Value | Use |
|---|---|---|
| `--sh-accent` | `#35c96b` | Main brand accent |
| `--sh-accent-hover` | `#28b85d` | Hover state |
| `--sh-accent-strong` | `#168642` | Strong green text and icons |
| `--sh-accent-soft` | `#eaf7ee` | Soft green surfaces |

### Semantic states
- `--sh-danger`, `--sh-danger-soft`, and `--sh-danger-border` — destructive and error states.
- `--sh-warning`, `--sh-warning-soft`, and `--sh-warning-border` — warning and pending states.
- `--sh-success`, `--sh-success-soft`, and `--sh-success-border` — successful status feedback.

### Platform identity
- `--sh-platform-twitch` — Twitch identity only.
- `--sh-platform-kick` — Kick identity only.
- `--sh-platform-kick-mark` — exact bright Kick mark color retained for the existing platform icon.

### Compatibility and technical tokens
Existing component-specific shades, translucent colors, shadows, and compatibility aliases remain centralized in `design-system.css` while referenced by the current styles. They are implementation details, not additional palette colors. Consolidate them only when exact visual equivalence has been verified and all references can be safely migrated.

## Change checklist
- Does the page render exactly as before?
- Are shared colors taken from the six base colors, four green roles, semantic states, or platform identity tokens?
- Are legacy/technical values retained wherever still referenced?
- Are typography, spacing, component dimensions, and responsive behavior unchanged?
