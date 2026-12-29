# StreamNotify Design System

## Purpose
This file is the source of truth for visual decisions in StreamNotify. Preserve the approved design. Token cleanup must not redesign pages, rearrange layouts, or change rendered component colors.

## Rules
1. Reuse tokens from `design-system.css`; do not introduce arbitrary font families, font sizes, or UI colors.
2. Keep the existing light interface and StreamNotify green accent.
3. Twitch purple and Kick green are reserved for their platform identity marks, not general interface accents.
4. Red, amber, and semantic green are reserved for status feedback, errors, warnings, and success states.
5. Preserve existing component dimensions, spacing, and hierarchy. The site uses a fixed desktop layout at every viewport width; do not add viewport-width breakpoints or mobile rearrangements.
6. When consolidating legacy values, retain exact rendered colors. Do not remove a compatibility or technical token while existing styles reference it.
7. Add genuinely new shared tokens here and in `design-system.css` before using them.

## Logo — mandatory `notify` cut-out treatment

- The `notify` lettering in the StreamNotify logo must reveal the actual background directly behind the logo (a transparent/cut-out effect).
- `notify` must never be rendered as black, gray, white, or any other fixed foreground color. Do not assign it a fixed color or a fixed brand/background color as a substitute for transparency.
- The cut-out must adapt to the actual background wherever the logo appears: header, loading screen, footer, and responsive/mobile layouts.
- Preserve the approved `stream` lettering and green brand mark styling; do not alter their colors or appearance as part of the cut-out treatment.
- All three current logo instances (header, loading screen, and footer) must use the same visual treatment. Use unique SVG mask IDs for each inline SVG instance to avoid ID collisions.
- Any logo markup or CSS change must preserve this cut-out behavior. Never replace `notify` with ordinary colored text or a simulated fixed-color fill.

## Kick authentication button logo

- The **“Войти через Kick”** authentication button must use the original, official full Kick wordmark asset from Kick's official static asset host: `https://static.kick.com/kick-logo.svg`.
- Do not redraw, approximate, trace, or replace the official wordmark with a hand-written SVG path or a text substitute. Do not use the standalone Kick “K” mark where the full wordmark is required.
- Render the official wordmark in **white** (`currentColor` inherited from the button's white foreground). The logo must remain fully visible, preserve its aspect ratio, and not be clipped or distorted.
- Keep the existing StreamNotify green button background and established button dimensions, spacing, and typography. Do not introduce a separate Kick-colored background for this authentication button.
- If the official asset URL or format changes, verify the replacement against Kick's official brand resources before updating the implementation and this rule.

## Keyboard focus

- Keep the green `:focus-visible` outline for buttons, links, selects, textareas, and other keyboard-operable controls so keyboard navigation remains clear.
- **Exception — streamer search field:** suppress only the rectangular `:focus-visible` outline on the search input. Preserve the search container's existing green focus border and soft green focus glow from `.searchbox:focus-within`.
- Keep this exception scoped to `.searchbox`; do not weaken keyboard-focus visibility for other inputs or controls.

## Statistics text selection

- The three interactive statistics counters in `.view-tabs` (total streamers, Twitch live, and Kick live) must allow mouse text selection and copying, including both numeric values and labels.
- Keep the counters clickable as platform filters; enabling `user-select: text` must not change their button behavior or layout.
- Scope this rule to `.view-tabs .stat-filter`. Do not change text-selection behavior for other buttons or controls.

## Statistics filter appearance

- Clicking a statistics counter applies its filter but must not change the text color or visual emphasis of the selected counter. Keep all three counters' number and label colors constant in both active and inactive states.
- Within each counter, the numeric value and label must use the same `--sh-text-label` color.
- Do not place dots or other separator marks between the statistics counters. Create separation with spacing only: use a fixed `30px` gap at every viewport width. Keep the counters centered and preserve their existing colors and typography.
- Preserve the existing keyboard `:focus-visible` outline; it is separate from the selected-filter appearance.

## Statistics typography

- In the `.view-tabs` statistics row, each counter's number and label (total streamers, Twitch live, and Kick live) must use the same font size. Use `--sh-type-17` at every viewport width; keep all three counters visually consistent.
- Preserve the existing font families, weights, spacing, colors, alignment, selection, and clickable filter behavior when changing these sizes.

## Language switch typography

- The RU/EN language switch uses the same typography as neighboring header action buttons (`.button`): Inter, `--sh-type-13` (13px), and `--sh-weight-bold` (700).
- Do not assign the language switch a separate display-size font or line-height. Keep its existing minimum width, padding, position, and button dimensions unchanged.

## Typography
- **Inter** (`--sh-font-body`) — body copy, controls, descriptions, and standard interface text.
- **Manrope** (`--sh-font-display`) — StreamNotify logo, headings, card names/titles, and large numeric indicators.

Use the canonical `--sh-type-*` scale and shared `--sh-weight-*` tokens in `design-system.css`. It is grouped into compact UI (8–11px), supporting text and controls (12–17px), titles and section headings (19–27px), and display typography (31–58px). Prefer semantic role tokens such as `--sh-font-size-base`, `--sh-font-size-control`, `--sh-font-size-card-title`, and `--sh-font-size-page-heading` when they match the component role. Numeric `--sh-font-size-*` aliases remain only for backward compatibility. Use `--sh-weight-regular` (400), `--sh-weight-medium` (500), `--sh-weight-semibold` (600), `--sh-weight-bold` (700), `--sh-weight-strong` (750), and `--sh-weight-extrabold` (800) instead of hardcoded weights. Both font families are loaded as variable fonts over the 400–800 range, which includes the existing 750 weight without requesting an unsupported discrete style. Do not introduce one-off font sizes or hardcoded font weights, or change established component sizes without an explicit redesign decision.

## Typography scale

| Group | Canonical tokens | Existing size range | Typical use |
|---|---|---:|---|
| Compact UI | `--sh-type-08` to `--sh-type-11` | 8–11px | Tiny metadata, labels, badges |
| Supporting text and controls | `--sh-type-12` to `--sh-type-17` | 12–17px | Body copy, controls, card names |
| Titles and section headings | `--sh-type-19` to `--sh-type-27` | 19–27px | Subheadings, modal and section titles |
| Display and hero | `--sh-type-31` to `--sh-type-58` | 31–58px | Large metrics and hero headings |

The scale preserves the current rendered sizes. Font weights are also centralized: regular (400), medium (500), semibold (600), bold (700), strong (750), and extra-bold (800). The canonical `--sh-type-*` tokens are the source of truth; old numeric `--sh-font-size-*` names are compatibility aliases only. Prefer semantic role tokens for new UI instead of selecting a number without considering its role.

## Font weights

| Token | Weight | Typical use |
|---|---:|---|
| `--sh-weight-regular` | 400 | Standard text |
| `--sh-weight-medium` | 500 | Medium emphasis |
| `--sh-weight-semibold` | 600 | Secondary emphasis |
| `--sh-weight-bold` | 700 | Buttons, labels, emphasis |
| `--sh-weight-strong` | 750 | Existing strong emphasis where used |
| `--sh-weight-extrabold` | 800 | Logo, display headings, prominent metrics |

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

### StreamNotify green — 4 roles
| Token | Value | Use |
|---|---|---|
| `--sh-accent` | `#35c96b` | Main brand accent |
| `--sh-accent-hover` | `#28b85d` | Hover state |
| `--sh-accent-strong` | `#168642` | Strong green text and icons |
| `--sh-accent-soft` | `#eaf7ee` | Soft green surfaces |

### Primary action buttons

- Primary action buttons, including **“+ Добавить стримера”** and **“Выйти”**, use white text: `color: var(--sh-white)`.
- Their background remains the StreamNotify accent: `var(--sh-accent)`; hover remains `var(--sh-accent-hover)`.
- Keep the white foreground consistent across these primary buttons. Do not revert them to `--sh-accent-contrast` unless the button palette is explicitly redesigned.

### Semantic states
- `--sh-danger`, `--sh-danger-soft`, and `--sh-danger-border` — destructive and error states.
- `--sh-warning`, `--sh-warning-soft`, and `--sh-warning-border` — warning and pending states.
- `--sh-success`, `--sh-success-soft`, and `--sh-success-border` — successful status feedback.

### Platform identity
- `--sh-platform-twitch` — Twitch identity only.
- `--sh-platform-kick` — Kick identity only.
- `--sh-platform-kick-mark` — exact bright Kick mark color retained for the existing platform icon.

### Compatibility and technical tokens
Existing component-specific shades, translucent colors, shadows, and compatibility aliases remain centralized in `design-system.css` where the current styles or scripts use them. Unused legacy root aliases were removed after checking the full repository. They are implementation details, not additional palette colors. Consolidate them only when exact visual equivalence has been verified and all references can be safely migrated.

### Accessibility contrast refinements

The Axe guest-page audit found insufficient contrast in the logo badge, landing eyebrow, green hero emphasis, and hero description. These components now use the existing `--sh-accent-contrast`, `--sh-text-label`, and `--sh-accent-strong` tokens. The language switch's localized `aria-label` includes the visible `RU`/`EN` code so its accessible and visible names stay aligned. Authenticated views retain a screen-reader-only H1 after the promotional hero is hidden. The streamer directory exposes a screen-reader-only H2 so empty-state headings keep a valid order. Active navigation, statistics labels, and footer branding use contrast-checked existing tokens. Keep these role assignments when adjusting the guest hero.

## Change checklist
- Does the page preserve the approved desktop layout at every viewport width, without breakpoint-driven rearrangement?
- Are shared colors taken from the six base colors, four green roles, semantic states, or platform identity tokens?
- Are legacy/technical values retained wherever still referenced?
- Are typography, spacing, component dimensions, and responsive behavior unchanged?


## Startup loading readiness

- For an authenticated startup, keep the workspace loader visible until the initial channel list, notification preferences, saved stream history, Kick avatars, stream details, and the first Twitch and Kick status checks have settled.
- The initial Twitch and Kick status checks are part of the same awaited startup task group as the other channel data requests. Do not release the loader while any supported streamer card can still display the temporary “Загружается...” status.
- After those requests settle, wait for the streamer-card images currently rendered in the grid to load and decode before removing `workspace-hydrating`.
- Preserve the existing behavior for signed-out visitors and failed upstream requests: settled failures must not leave the loader stuck indefinitely; cards may show their existing error state when a provider cannot be checked.

## JavaScript architecture

The browser application is split into ordered classic scripts that share the existing top-level state and function bindings. Keep the script order in `index.html` intact. All Supabase Edge Function calls use the shared `supabaseFunctionFetch` and `readSupabaseFunctionJson` helpers in `app.js`. Kick token refresh is single-flight. The authenticated channel-load cycle owns an `AbortController`; logout, a new account load, or an expired session aborts outstanding account requests and clears private channel and notification state from memory and the visible UI. Polling also uses a session-generation guard so stale responses cannot repaint the signed-out or next session. Stream details and live/offline status for Twitch and Kick are refreshed together in one request; the latest channel list, stream details, and live/offline statuses are cached locally for up to 2 minutes and rendered immediately on reload while a fresh update runs in the background. Cached channel names are validated against their channel URLs; stream details expire independently after 2 minutes so a status refresh cannot keep stale metadata alive. Twitch profile-only or partial responses preserve the last confirmed live details instead of hiding viewer count, category, or title. Saved Twitch avatar URLs are preloaded from the document head before app rendering; when a profile picture URL changes, the current image remains visible until the replacement has loaded and decoded. Streamer-card updates reuse keyed card and avatar image nodes instead of replacing unchanged media. The service worker caches Twitch/Kick profile pictures for subsequent reloads. Notification preferences are restored from local storage before their section renders. The one-second stream-duration updater runs only while the streamer directory is visible.


1. `app.js` — shared state, API helpers, channel loading, streamer directory rendering, and per-account saved card order (default live/viewer/alphabetical sort until a user saves a custom order).
2. `app-stream-players.js` — Twitch/Kick embed URLs and expandable players inside streamer cards.
3. `app-stream-status.js` — Twitch/Kick status and stream detail polling.
4. `app-channel-management.js` — channel selection, deletion, and add-channel dialog.
5. `app-notifications.js` — Push subscription and notification preferences.
6. `app-kick-auth.js` — Kick OAuth login, session lifecycle, and startup.

These are deliberately classic scripts, not isolated ES modules: the existing app shares state across features. Do not add `type="module"`, reorder these scripts, or move shared state without first migrating the relevant dependencies explicitly. The quality workflow syntax-checks every script, while regression tests read the combined application source.

## Stylesheet architecture

- `styles.css` contains shared site layout, navigation, streamer cards, account controls, and responsive shell styles. Inter and Manrope are declared as document stylesheets in `index.html` with preconnect hints rather than a blocking CSS `@import`.

## Automated quality gates

The GitHub Actions quality workflow runs on every push and on pull requests targeting `main`. It checks application syntax, storage and stream-duration regressions, and the shared design system. The workflow runs dependency-free Node regression checks plus a Playwright Chromium smoke test against a local static server with isolated API stubs. The browser test also runs Axe across WCAG 2.0/2.1 A/AA tags on guest and authenticated views and Lighthouse categories for performance, accessibility, best practices, and SEO. The checks ensure that:
- every CSS custom property referenced by the application is defined exactly once;
- CSS font families, sizes, and weights use approved design tokens;
- `styles.css` contains no hardcoded hexadecimal colors;
- Russian source phrases have unique English translation entries and static page copy has matching translations.
- Static form controls have accessible names, active tab/filter state is exposed through `aria-pressed`, dynamic status updates are announced, and keyboard focus remains visible.
- The browser smoke test covers guest and authenticated shells, language switching, view navigation, dialog keyboard dismissal, and a narrow mobile viewport.
- Axe reports no WCAG 2.0/2.1 A/AA or best-practice violations on the tested guest and authenticated states.
- Lighthouse runs against the guest page and prints performance, accessibility, best-practice, and SEO scores in the workflow log. Scores are recorded rather than hidden behind a brittle pass threshold.

Run the checks locally with:

```sh
node --check app.js
node tests/stream-duration.test.cjs
node --test tests/storage.test.mjs
node --test tests/quality-gates.test.mjs
npm install --no-save --no-package-lock playwright @axe-core/playwright lighthouse chrome-launcher
npx playwright install --with-deps chromium
node tests/browser-smoke.mjs
```


## Color-token consolidation audit

Audit date: 2026-12-27.

No exact duplicate literal color values were found among the centralized color tokens. Several shades are intentionally close because they serve different existing component roles, including disabled surfaces, inputs, cards, borders, muted labels, hover states, and soft status backgrounds. Do not merge tokens based only on numeric color similarity. Keep them separate until the affected components have been reviewed together and exact rendered equivalence is confirmed.


## Streamer card platform watermarks

- Each streamer card displays a large, low-opacity watermark of its platform logo in the card background: Twitch cards use the Twitch wordmark asset; Kick cards use the official Kick wordmark asset.
- Keep the Twitch watermark at its original `contain` scale. Scale the Kick watermark to `70% 70%` (30% smaller) within the same centered watermark area. Do not change the shared watermark area, position, or opacity.
- Center the watermark horizontally in the card's main information row. Anchor it to that row with a fixed bottom offset, not to the full expanded card height: when the player is open above the row, the watermark must stay in the same position behind the streamer information rather than moving with the taller card.
- Keep the watermark inside the card, visually subtle, and behind all card content and controls. It must not intercept pointer events or affect card dimensions, text readability, responsive layout, or dropdown/player interactions.
- Tint each watermark with its platform identity token (--sh-platform-twitch or --sh-platform-kick); do not introduce new interface colors.
- Do not display a platform logo beside the streamer nickname. The avatar itself is the channel link: clicking the avatar opens the corresponding Twitch or Kick channel in a new tab (with `noopener noreferrer`). Keep the nickname as plain text.


## Streamer card player toggle

- Place the inline-player toggle at the top center of each Twitch/Kick streamer card, independently of the card's flex content and expanded player. Keep it in the same position before and after expansion.
- Preserve the inline player's original placement at the beginning of the expanded card. Do not move the player as part of a toggle-position adjustment.
- The control is icon-only: no text. Integrate it into the card's top edge as a small centered tab with the card surface color, subtle card-border side/bottom edges, and rounded lower corners.
- Position the tab at `top: -1px`, slightly higher than before, and keep it at the same top-center position in both states.
- Hovering the arrow itself changes the chevron icon to `--sh-accent-strong`, without adding a green background, glow, or shadow.
- Keep all four sides of the tab outline visible, including the top border; do not suppress `border-top`.
- When the player is closed, hovering the card highlights only the tab's top border with `--sh-accent-border-hover`; its side and bottom borders retain their normal color.
- When the inline player is open, hovering the card highlights the complete tab outline with `--sh-accent-border-hover`.
- The tab remains visually integrated with the card edge.
- Preserve the visible keyboard focus outline.
- Show an upward chevron while the player is closed; show a downward chevron while it is open.
- Preserve an accessible, channel-specific `aria-label`, an explanatory `title`, and the `aria-expanded` state. Keep a visible keyboard focus outline.
- Keep the player toggle absolutely positioned at the card's top center so opening the player does not shift the control. Preserve the existing player placement and all other card content positions.


### Collapsed streamer card while the player is open

- When an inline player is open, remove the avatar, streamer information, status, and action controls from the card's layout with `display: none`; do not reserve invisible space for them. Show only the player and its existing arrow toggle.
- Keep the arrow absolutely positioned at the card's top center (`top: 7px`) in both states. The player begins immediately below the arrow: use `31px` top padding so there is no empty strip above the player.
- Let the expanded card height be determined by the player and the existing card padding. Do not retain the original card height or leave blank areas above or below the player.
- Hide the platform watermark while the player is open. Restore all card content and the watermark when the player closes.


## Responsive layout hardening

- **Global button sizing contract:** every `<button>` is non-shrinking (`flex-shrink: 0`). Shared `.button` controls also keep their established padding, font size, and single-line label at every viewport width. Responsive media queries must not reduce button padding, font size, width, or height; reflow or shrink adjacent non-button content instead. This applies to header, language, authentication, directory, filter, modal, bulk-action, and icon buttons. Do not introduce mobile-only compact button variants unless the user explicitly requests a redesign.

- Responsive changes may reflow existing elements, but must preserve approved design tokens, colors, typography, component appearance, content, and application behavior.
- Keep the two-column streamer grid on desktop and its existing single-column layout on narrower screens. Streamer cards and inline players must stay within the available content width.
- At compact widths, allow header controls and directory actions to wrap instead of forcing horizontal page scrolling. Keep all controls available.
- Keep the streamer search field on the left and the “+ Добавить стримера” button on the right in the same row at compact widths. The search field may use the remaining width, but the button must retain its established dimensions and must not shrink or wrap its label.
- Keep hero copy readable beside its decorative notification preview; reduce the preview's reserved width at intermediate and very narrow sizes rather than allowing it to squeeze or overflow the headline.
- At very narrow widths, the three statistics filters may stack their number and label within equal grid columns. Preserve their order, labels, click behavior, and shared typography.
- Long ended-stream dates and list metadata must wrap safely inside their existing regions.
- Verify guest and authenticated layouts at 320, 360, 375, 390, 430, 470, 600, 760, 768, 820, 1024, and 1280 CSS pixels. Assert that the document has no horizontal overflow at each width.
- Do not change JavaScript, API calls, authentication, notification logic, card interactions, or script loading order as part of responsive-only work.


## Responsive header layout

- At widths up to 980px, keep the StreamNotify brand in the top row on the left.
- Keep **all Kick authentication elements** together in the same top row, aligned to the right opposite the brand: the guest “Войти через Kick” button, or the authenticated account profile (avatar and name) together with the “Выйти” button. No Kick authentication element may move into the lower control stack.
- Keep the RU/EN language switch in the top row beside the complete Kick authentication group, opposite the brand; it must not drop into the lower controls when the viewport narrows.
- Place the visible notification and Telegram status buttons directly beneath the brand, aligned left and side by side on one horizontal row. They may wrap only if the available width genuinely requires it.
- At compact widths, preserve the existing behavior that hides the notification and Telegram text labels while keeping their icon buttons available.
- Keep the logo, control order, colors, typography, button appearance, and all authentication/notification actions unchanged. This is a layout-only reflow.
- Check guest and authenticated headers at 320, 360, 390, 430, 470, 600, 760, 820, and 980px.


## Fixed desktop layout — no viewport responsiveness

- StreamNotify keeps the approved desktop composition at every screen width. The page has a minimum layout width of `1180px`; narrower screens scroll horizontally instead of shrinking, wrapping, hiding, stacking, or rearranging interface elements.
- Remove all `max-width` and `min-width` viewport media-query overrides from the site stylesheet. The only permitted media query is `prefers-reduced-motion` because it responds to an accessibility preference, not screen dimensions.
- Keep the existing desktop dimensions, spacing, typography, card grid, header, hero, search field, action buttons, and navigation unchanged. Do not introduce mobile-specific sizing or positioning.
- The document viewport remains device-width; horizontal overflow is intentional on screens narrower than the fixed layout width.
