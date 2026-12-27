# StreamHub Design System

## Purpose
This file is the source of truth for visual decisions in StreamHub. Preserve the current approved design. Do not redesign pages, rearrange layouts, or recolor components as part of unrelated feature work.

## Rules
1. Reuse the tokens in `design-system.css`; do not introduce new font families, arbitrary font sizes, or new UI colors.
2. Keep the existing light interface and green StreamHub accent. Do not add Twitch purple as a general interface accent.
3. Twitch's official purple may appear only in Twitch platform identity marks or platform-specific branding. Kick's platform green may appear in Kick identity marks. These do not change the site's own UI palette.
4. Red and amber are reserved for semantic states such as destructive actions, errors, and warnings.
5. When adding a component, reuse existing button, card, input, tab, filter, modal, and status styles before creating a new variant.
6. When editing an existing component, preserve its current dimensions, spacing, hierarchy, and responsive behavior unless the task explicitly asks to change them.
7. Do not change global typography or palette while implementing an unrelated feature.
8. If a genuinely new token is required, add it here and in `design-system.css` first. Prefer an existing token whenever possible.
9. When consolidating legacy hard-coded CSS values, replace them with matching tokens without changing the rendered appearance. Do not do a broad visual cleanup in the same commit as a functional change.

## Typography
The site uses two font families with distinct roles:
- **Inter** — body copy, controls, descriptions, and standard interface text.
- **Manrope** — accent/display type for the StreamHub logo, headings, card names/titles, and large numeric indicators.

Use the existing font tokens:
- `--sh-font-body`
- `--sh-font-display`

All font sizes already used by the current stylesheet are represented by numeric tokens (for example, `--sh-font-size-10`, `--sh-font-size-14`, and `--sh-font-size-27`). Use these tokens instead of literal pixel values. Semantic aliases are available for common roles.

Approved shared size tokens:
| Token | Size | Intended use |
|---|---:|---|
| `--sh-font-size-micro` | 10px | Dense metadata and compact labels |
| `--sh-font-size-xs` | 11px | Secondary labels and compact controls |
| `--sh-font-size-sm` | 12px | Supporting text and descriptions |
| `--sh-font-size-control` | 13px | Buttons and compact interactive text |
| `--sh-font-size-base` | 14px | Default body text |
| `--sh-font-size-card-title` | 16px | Card titles and small component headings |
| `--sh-font-size-subheading` | 20px | Section subheadings |
| `--sh-font-size-page-heading` | 27px | Main section headings |

Large hero/display text and responsive exceptions should keep the existing component-specific sizing. Do not use those sizes for ordinary interface text.

## Color tokens
| Token | Value | Use |
|---|---|---|
| `--sh-bg` | `#f7f8f7` | Page background |
| `--sh-surface` | `#ffffff` | Cards and primary surfaces |
| `--sh-surface-muted` | `#f0f3f0` | Secondary surfaces |
| `--sh-border` | `#e4e9e4` | Borders and dividers |
| `--sh-text` | `#171c19` | Main text |
| `--sh-text-muted` | `#737d76` | Secondary text |
| `--sh-accent` | `#35c96b` | Main StreamHub green |
| `--sh-accent-hover` | `#28b85d` | Hover state |
| `--sh-accent-strong` | `#168642` | Strong green text/icons |
| `--sh-accent-soft` | `#eaf7ee` | Soft green surfaces |
| `--sh-danger` | `#bd4653` | Destructive/error states |
| `--sh-warning` | `#e5b65c` | Warning/pending states |

Every color currently used by `styles.css` is centralized in `design-system.css`: prefer semantic `--sh-*` tokens for the core palette and the documented `--sh-color-<hex>` tokens for existing component-specific shades, shadows, and translucent variants. Do not add raw hex colors to `styles.css`. Platform colors are exceptions for platform logos and identity only; they are not general UI colors.

## Change checklist
Before committing UI work:
- Does the change preserve the existing page design?
- Are font families and shared sizes taken from the tokens?
- Are colors taken from the approved palette or a documented semantic/platform exception?
- Are existing component styles reused?
- Has mobile/responsive behavior been preserved?
