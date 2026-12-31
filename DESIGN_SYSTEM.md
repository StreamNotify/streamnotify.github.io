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
- The cut-out must adapt to the actual background wherever the logo appears: header, loading screen, and footer.
- Preserve the approved `stream` lettering and green brand mark styling; do not alter their colors or appearance as part of the cut-out treatment.
- All three current logo instances (header, loading screen, and footer) must use the same visual treatment. Use unique SVG mask IDs for each inline SVG instance to avoid ID collisions.
- Any logo markup or CSS change must preserve this cut-out behavior. Never replace `notify` with ordinary colored text or a simulated fixed-color fill.

## Kick authentication button logo

- The **“Войти через Kick”** authentication button must use the original, official full Kick wordmark asset from Kick's official static asset host: `https://static.kick.com/kick-logo.svg`.
- Do not redraw, approximate, trace, or replace the official wordmark with a hand-written SVG path or a text substitute. Do not use the standalone Kick “K” mark where the full wordmark is required.
- Render the official wordmark using `currentColor`, matching the button's standard white foreground (`var(--sh-white)`). The logo must remain fully visible, preserve its aspect ratio, and not be clipped or distorted.
- Keep the existing StreamNotify green button background and use the shared `.button` typography, border radius, padding, and spacing without `.button-kick` overrides. Do not introduce a separate Kick-colored background for this authentication button.
- If the official asset URL or format changes, verify the replacement against Kick's official brand resources before updating the implementation and this rule.

## Statistics text selection

- The three interactive statistics counters in `.view-tabs` (total streamers, Twitch live, and Kick live) must allow mouse text selection and copying, including both numeric values and labels.
- Keep the counters clickable as platform filters; enabling `user-select: text` must not change their button behavior or layout.
- Scope this rule to `.view-tabs .stat-filter`. Do not change text-selection behavior for other buttons or controls.

## Statistics filter appearance

- Clicking a statistics counter applies its filter but must not change the text color or visual emphasis of the selected counter. Keep all three counters' number and label colors constant in both active and inactive states.
- Within each counter, the numeric value and label must use the same `--sh-text-label` color.
- Do not place dots or other separator marks between the statistics counters. Create separation with spacing only: use a fixed `30px` gap at every viewport width. Keep the counters centered and preserve their existing colors and typography.

## Statistics typography and filter controls

- In the `.view-tabs` statistics row, each counter's number and label (total streamers, Twitch live, and Kick live) use the shared control size `--sh-type-13`, Inter, and bold weight.
- Each statistics filter has a minimum clickable height of 40px and the shared control padding of 10px 15px, with 9px corner rounding.
- Keep the counters visually centered. Their appearance remains text-only: no background or border in default, hover, or active states.
- Preserve the existing neutral text color, text selection, and clickable filter behavior.

## Interface language

- StreamNotify is a Russian-only website. Keep all interface text, status labels, dates, dialogs, accessibility labels, browser Push notifications, and Telegram notifications in Russian.
- Do not add a language selector, language persistence, English translations, or alternate English UI strings.

## Input focus appearance

- All text, numeric, search, and category input fields must use a border only when focused. Never show a glow, halo, or box-shadow around an input field or its search container.
- Every focused text, numeric, search, and category field must use exactly `var(--sh-accent-border-hover)` for its border color — the same token used by streamer-card borders on hover.
- Apply this consistently to all fields, including the streamer search container, modal `.field` controls, the “Онлайн выше” threshold, and category search. Never use a different focus-border color for an individual field.
- Remove focus shadows/glows everywhere. Do not change field dimensions, typography, spacing, or input behavior.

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
| `--sh-text-muted` | `#737d76` | General secondary text |
| `--sh-text-hero-muted` | `#6d776f` | Hero notification message; contrast-checked on white surfaces |

### StreamNotify green — 4 roles
| Token | Value | Use |
|---|---|---|
| `--sh-accent` | `#35c96b` | Main brand accent |
| `--sh-accent-hover` | `#28b85d` | Hover state |
| `--sh-accent-strong` | `#168642` | Strong green text and icons |
| `--sh-accent-soft` | `#eaf7ee` | Soft green surfaces |
| `--sh-accent-live-text` | `#147a3c` | LIVE status text on soft green surfaces; contrast-checked |

### Primary action buttons

- Green primary action buttons, including **“Выйти”**, **“Войти через Kick”**, **“+ Добавить стримера”**, **“Открыть Telegram”**, and **“Сохранить канал”**, use the standard white foreground: `color: var(--sh-white)`.
- Their green background remains unchanged: `var(--sh-accent)`; hover remains `var(--sh-accent-hover)`.
- Apply the same white foreground token to all `.button-primary` and `.button-kick` controls.
- All shared `.button` controls use the same typography, border radius, and padding. Platform-specific button classes may change their colors or include a logo, but must not override the shared font weight, border radius, or padding.

### Other action and filter controls

- The **“Удалить выбранные”** confirmation button uses the shared action-control typography (Inter, 13px, bold), 40px height, 10px 15px padding, and 9px corner radius. Preserve its destructive red colors and disabled behavior.
- The three interactive statistics filters use 13px Inter bold typography for both number and label, 40px minimum clickable height, and 10px 15px padding. They remain text-only with no background or border; preserve their neutral color and text-selection behavior.
- Modal close buttons use a 40×40px clickable area. Preserve the existing close glyph size and appearance.
- The bulk-delete selection toggle keeps its 40×40px clickable area and destructive red styling. Its SVG icon uses the shared 16×16px control-icon size with 10px internal padding.
- These sizing rules do not change the controls' actions, placement, or semantic colors.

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

The Axe guest-page audit found insufficient contrast in the logo badge, landing eyebrow, green hero emphasis, and hero description. These components now use the existing `--sh-accent-contrast`, `--sh-text-label`, and `--sh-accent-strong` tokens. Authenticated views retain a screen-reader-only H1 after the promotional hero is hidden. The streamer directory exposes a screen-reader-only H2 so empty-state headings keep a valid order. Active navigation, statistics labels, and footer branding use contrast-checked existing tokens. Keep these role assignments when adjusting the guest hero.

## Change checklist
- Does the page preserve the approved desktop layout at every viewport width, without breakpoint-driven rearrangement?
- Are shared colors taken from the six base colors, four green roles, semantic states, or platform identity tokens?
- Are legacy/technical values retained wherever still referenced?
- Are typography, spacing, and component dimensions unchanged at every viewport width?


## Startup loading readiness

- For an authenticated startup, keep the workspace loader visible until the initial channel list, notification preferences, saved stream history, Kick avatars, stream details, and the first Twitch and Kick status checks have settled.
- The initial Twitch and Kick status checks are part of the same awaited startup task group as the other channel data requests. Do not release the loader while any supported streamer card can still display the temporary “Загружается...” status.
- After those requests settle, wait for the streamer-card images currently rendered in the grid to load and decode before removing `workspace-hydrating`.
- Preserve the existing behavior for signed-out visitors and failed upstream requests: settled failures must not leave the loader stuck indefinitely; cards may show their existing error state when a provider cannot be checked.

## JavaScript architecture

- The Clips section has been removed. Do not reintroduce Clips UI, scripts, or styles unless the feature is explicitly restored.
- Streamer cards use automatic sorting only: live channels first by viewer count, followed by all remaining channels alphabetically. There is no manual card ordering or saved card-order preference.

The browser application is split into ordered classic scripts that share the existing top-level state and function bindings. Keep the script order in `index.html` intact. All Supabase Edge Function calls use the shared `supabaseFunctionFetch` and `readSupabaseFunctionJson` helpers in `app.js`. Kick token refresh is single-flight. The authenticated channel-load cycle owns an `AbortController`; logout, a new account load, or an expired session aborts outstanding account requests and clears private channel and notification state from memory and the visible UI. Polling also uses a session-generation guard so stale responses cannot repaint the signed-out or next session. Stream details and live/offline status for Twitch and Kick are refreshed together in one request; the latest channel list, stream details, and live/offline statuses are cached locally for up to 2 minutes and rendered immediately on reload while a fresh update runs in the background. Cached channel names are validated against their channel URLs; stream details expire independently after 2 minutes so a status refresh cannot keep stale metadata alive. Twitch profile-only or partial responses preserve the last confirmed live details instead of hiding viewer count, category, or title. Saved Twitch avatar URLs are preloaded from the document head before app rendering; when a profile picture URL changes, the current image remains visible until the replacement has loaded and decoded. Streamer-card updates reuse keyed card and avatar image nodes instead of replacing unchanged media. The service worker caches Twitch/Kick profile pictures for subsequent reloads. Notification preferences are restored from local storage before their section renders. The one-second stream-duration updater runs only while the streamer directory is visible.


1. `app.js` — shared state, API helpers, channel loading, streamer directory rendering, and automatic card sorting (live channels by viewer count first, then all remaining channels alphabetically).
2. `app-stream-players.js` — Twitch/Kick embed URLs and expandable players inside streamer cards.
3. `app-stream-status.js` — Twitch/Kick status and stream detail polling.
4. `app-channel-management.js` — channel selection, deletion, and add-channel dialog.
5. `app-notifications.js` — Push subscription and notification preferences.
6. `app-kick-auth.js` — Kick OAuth login, session lifecycle, and startup.

These are deliberately classic scripts, not isolated ES modules: the existing app shares state across features. Do not add `type="module"`, reorder these scripts, or move shared state without first migrating the relevant dependencies explicitly. The quality workflow syntax-checks every script, while regression tests read the combined application source.

## Stylesheet architecture

- `styles.css` contains shared site layout, navigation, streamer cards, account controls, and the fixed desktop shell. Inter and Manrope are declared as document stylesheets in `index.html` with preconnect hints rather than a blocking CSS `@import`.

## Automated quality gates

The GitHub Actions quality workflow runs on every push and on pull requests targeting `main`. It checks application syntax, storage and stream-duration regressions, and the shared design system. The workflow runs dependency-free Node regression checks plus a Playwright Chromium smoke test against a local static server with isolated API stubs. The browser test also runs Axe across WCAG 2.0/2.1 A/AA tags on guest and authenticated views and Lighthouse categories for performance, accessibility, best practices, and SEO. The checks ensure that:
- every CSS custom property referenced by the application is defined exactly once;
- CSS font families, sizes, and weights use approved design tokens;
- `styles.css` contains no hardcoded hexadecimal colors;
- The website interface and all notification delivery copy remain Russian-only; no language selector or English translation layer is present.
- Static form controls have accessible names, active tab/filter state is exposed through `aria-pressed`, and dynamic status updates are announced.
- The browser smoke test covers guest and authenticated Russian-only shells, view navigation, dialog keyboard dismissal, and narrow viewports with the fixed desktop layout.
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
- Center the watermark horizontally in the card's main information row, positioned 15px higher than its previous placement (33px from the card bottom). Anchor it to that row with a fixed bottom offset, not to the full expanded card height: when the player is open above the row, the watermark must stay in the same position behind the streamer information rather than moving with the taller card.
- Keep the watermark inside the card, visually subtle, and behind all card content and controls. It must not intercept pointer events or affect card dimensions, text readability, fixed layout, or dropdown/player interactions.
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
- Show an upward chevron while the player is closed; show a downward chevron while it is open.
- Preserve an accessible, channel-specific `aria-label`, an explanatory `title`, and the `aria-expanded` state.
- Keep the player toggle absolutely positioned at the card's top center so opening the player does not shift the control. Preserve the existing player placement and all other card content positions.


### Collapsed streamer card while the player is open

- When an inline player is open, remove the avatar, streamer information, status, and action controls from the card's layout with `display: none`; do not reserve invisible space for them. Show only the player and its existing arrow toggle.
- Keep the arrow absolutely positioned at the card's top center (`top: 7px`) in both states. The player begins immediately below the arrow: use `31px` top padding so there is no empty strip above the player.
- Let the expanded card height be determined by the player and the existing card padding. Do not retain the original card height or leave blank areas above or below the player.
- Hide the platform watermark while the player is open. Restore all card content and the watermark when the player closes.


## Fixed desktop layout — no viewport responsiveness

- **Permanent rule: do not perform any further responsive or adaptive design work based on screen size.** Do not add, restore, or modify mobile/tablet layouts, viewport breakpoints, fluid sizing, or screen-width-specific overrides. This prohibition applies to the entire site and all future changes.
- The site must remain exactly in its approved original desktop presentation: preserve the existing desktop composition, component dimensions, positions, spacing, typography, and behavior. Do not redesign or optimize the interface for narrower screens.
- Every screen width uses the same desktop composition and component dimensions. The page has a minimum layout width of `1180px`; narrower screens scroll horizontally instead of shrinking, wrapping, hiding, stacking, or rearranging interface elements.
- **Global button sizing contract:** every `<button>` is non-shrinking (`flex-shrink: 0`). Shared `.button` controls keep their established padding, font size, dimensions, and single-line labels at every viewport width.
- Keep the two-column streamer grid, the desktop header arrangement, and the search field / “+ Добавить стримера” row unchanged at all viewport widths.
- Preserve the approved hero composition, typography, statistics layout, card dimensions, ended-stream dates, controls, and footer exactly as on desktop.
- Remove all viewport-width media-query overrides and fluid viewport-width sizing. The only permitted media query is `prefers-reduced-motion`, which responds to an accessibility preference rather than screen dimensions.
- Do not change JavaScript, API calls, authentication, notification logic, card interactions, or script loading order as part of this layout change.
- Verify guest and authenticated layouts at 320, 360, 375, 390, 430, 470, 600, 760, 768, 820, 1024, and 1280 CSS pixels. At widths below 1180px, assert that the fixed layout width remains 1180px and horizontal scrolling is available.


## Inline notification settings in streamer cards

- Remove the bell icon and its dropdown from streamer cards.
- For an authenticated user, show the existing per-streamer notification controls directly and continuously inside the card: “Начало трансляции”, “Смена категории”, “Выбранные категории”, and “Онлайн выше”. Do not display a separate “Уведомления” heading in the card.
- Keep both checkboxes connected to the existing per-channel preference save flow and preserve their saved/default values. This is a presentation change only; do not alter Push, Telegram, or notification delivery behavior.
- Keep the settings compact and aligned within the existing card layout. Reuse the current typography and color tokens; do not add new colors, tokens, responsive rules, or screen-width-specific layout changes.
- Do not show these account-specific controls to signed-out visitors. Preserve the existing card and player-toggle behavior.


## Button text decoration

- **No buttons anywhere on the site may have underlined text.** This applies globally to every button, including text-style buttons, icon buttons with labels, and controls in all interface sections.
- The prohibition applies in every interaction state: default, hover, active, focus, and disabled.
- Do not add `text-decoration: underline`, underline offsets, or any other underline styling to buttons.
- Keep existing button colors, typography, dimensions, spacing, and behavior unchanged; this rule only prohibits underlining button text.

## Per-streamer viewer-threshold notifications

- Each authenticated streamer card includes an “Онлайн выше” notification option with a numeric viewer threshold field (default 10,000).
- When enabled, send one notification when the live viewer count rises above that channel's saved threshold. If the count later falls to or below the threshold and rises above it again, notify again.
- The checkbox and threshold are saved independently per channel in Supabase. Disabling the checkbox suppresses viewer-threshold alerts; the threshold value remains saved.
- Deliver threshold alerts through the existing browser Push and connected Telegram channels, in Russian.
- Viewer counts are checked by the server-side scheduled notification poll for Twitch and Kick. A missing/failed viewer-count response must not be interpreted as zero or trigger an alert.
- Keep the existing card layout, typography, colors, and all other notification behavior unchanged. Do not add responsive rules or screen-width-specific layout changes.


## Per-streamer selected-category notifications

- The existing per-streamer category notification checkbox enables alerts only for categories explicitly selected by the user; do not send an alert for every arbitrary category change.
- Category selection is a text-only autocomplete overlay inside the streamer card. Search the Kick category API after at least three characters; show category names only, with no thumbnails or images.
- Users may select up to 20 categories per streamer. Display selected names as removable text chips and persist the category IDs and names independently per channel in Supabase.
- Keep the picker as an overlay so it does not change the approved streamer-card dimensions, grid, spacing, or layout. Reuse existing design tokens; do not add new colors, tokens, responsive rules, or screen-width-specific layout changes.
- Notify through the existing browser Push and connected Telegram channels when a stream starts in a selected category or switches into one. Do not repeat notifications while the stream remains in the same category.


## Category-change notification settings

- Each streamer card has one **“Смена категории”** notification checkbox and one adjacent **“Настроить”** control. Do not render a separate “Выбранные категории” checkbox.
- The category picker contains a short explanation above search: an empty selected-category list means notifications for every category change; a non-empty list means notifications only when the streamer changes to one of the selected categories.
- Keep category selections per streamer and persist them through the existing notification-preferences API. Removing the last selected category restores the all-categories behavior automatically.
- The single “Смена категории” checkbox enables or disables category-change notifications regardless of whether the list is empty or filtered. Preserve legacy saved preferences by treating either old category-notification flag as this unified setting and synchronize both legacy database fields when it is changed.
- A category notification is triggered by an actual category change during a live stream. Starting a stream in a selected category alone is not a category-change event.


## Streamer card height

- Every collapsed streamer card in the directory has a fixed outer height of exactly **100px** at every viewport width.
- Apply the fixed height consistently regardless of platform, online/offline status, or notification settings. Keep the existing card content, alignment, spacing, and typography; do not resize individual cards to fit their content.
- When an inline player is expanded, the card is exempt from the 100px collapsed-card height and keeps the existing player-driven natural height. Closing the player restores the exact 100px card height.


## Footer logo abbreviation

- The footer logo is intentionally abbreviated to **“S N”**: keep only the first uppercase **S** from “Stream” and the first uppercase **N** from “Notify”.
- Preserve the existing Manrope typography, weight, font size, text color, green mark color, rounded mark treatment, and baseline alignment. The **N** remains a transparent cut-out revealing the footer background; do not render it as a fixed foreground color.
- This abbreviation applies only to the footer. Keep the full “streamnotify” logo in the header and loading screen unchanged.

## Favicon

- The approved favicon repeats the footer's abbreviated **“S N”** logo, not the full StreamNotify wordmark and not a bell icon.
- Render an uppercase **S** in the existing dark brand text color (`#171c19`) and an uppercase **N** as a transparent cut-out revealing the background inside the existing StreamNotify green rounded mark (`#35c96b`).
- Preserve the footer logo's Manrope font family, extra-bold weight, and compact letter styling. Keep the favicon's green mark rounded and the N cut-out transparent; do not render the N as a fixed white or dark foreground letter.
- Keep the favicon artwork centered and legible at small browser-tab sizes. Do not add other letters, symbols, gradients, or decorative elements.
- The favicon is implemented in `favicon.svg` and referenced from `index.html`. Any future favicon update must preserve this exact approved S N identity and must not alter the header or loading-screen logos.

## Footer title text

- The footer text must always exactly match the document `<title>` in `index.html`, including wording, punctuation, and capitalization. When the page title changes, update the footer text to the same value; do not maintain a separate footer slogan.


## Unified control sizing — December 31, 2026

- The streamer search field, “Добавить стримера” button, and bulk-delete toggle are aligned to an exact 35px height. Preserve the existing search styling, shared button typography/padding, and destructive icon-button styling; do not alter streamer cards.

The five primary buttons — “Войти через Kick”, “Выйти”, “Добавить стримера”, “Открыть Telegram”, and “Сохранить канал” — are equal reference controls. Their shared standard is 13px Inter, weight 700, 10px 15px padding, and 9px radius. Apply that typography and standard sizing to other text-action controls without forcing icon-only controls or compact picker surfaces to become full-size buttons.

- “Добавить канал” uses the shared 13px button text; it must not have a smaller empty-state override.
- Twitch/Kick directory filters use 13px bold text, 10px 15px padding, and 9px radius.
- “Удалить выбранные” retains its 40px height, 13px bold text, 10px 15px padding, 9px radius, and red destructive colors. Do not add a separate divider/left border before its label.
- Statistics filters keep the number and label on one horizontal line, with 15px bold text and a 40px minimum click target.
- Modal close controls retain a 40×40px click target; use a 16px close glyph.
- The bulk-delete selection control uses a simple 20×20px close (×) glyph, visually proportionate to the 20px plus sign in “Добавить стримера”. Preserve the existing clickable area, destructive red styling, and selection behavior.
- The player toggle remains a compact 36×19px tab; its chevron is 16×16px.
- The category “Настроить” action uses 13px bold text and the shared 10px 15px padding / 9px radius.
- Selected category chips and category search results use 13px bold text. Keep chips visually compact with 6px 10px padding; result rows use 10px 15px padding and 9px radius so they remain easy to select inside the picker.
- Preserve the existing category picker width, overlay behavior, and surrounding streamer-card layout. Do not change notification logic or other application behavior.


## Live information in streamer cards

- For live channels, display exactly three labeled information lines in the card: **“В эфире:”** followed by the live duration in HH:MM:SS format, **“Зрителей:”** followed by the localized viewer count, and **“Категория:”** followed by the current platform category.
- Keep the live duration updating once per second using the existing stream start timestamp. Keep viewer count and category sourced from the existing Twitch/Kick stream-details data.
- Place viewer count and category on separate lines rather than side by side. Do not change the fixed 100px collapsed-card height, avatar, card actions, notification settings, or player behavior.
- Do not display the stream title in the live-information block; the three labeled lines are the complete live summary.

## Streamer card live-information typography — December 31, 2026

- In the live-information block of every streamer card, all field labels use **Inter, 400 Regular**: “В эфире:”, “Зрителей:”, and “Категория:”.
- The live-duration value (HH:MM:SS), viewer-count value, and category-name value use **700 Bold**.
- The stream title uses **400 Regular**.
- Keep the label and its value as distinct text elements so their font weights can be controlled independently. Do not apply a bold weight to an entire information row when only its value should be bold.
- Use the existing typography tokens from `design-system.css`: `--sh-weight-regular` (400) and `--sh-weight-bold` (700). Do not introduce hardcoded font weights, new font sizes, or new typography tokens.
- This is a typography-only rule. Preserve the existing card layout, line order, spacing, colors, dimensions, and behavior.

## Bulk-delete confirmation hover — December 31, 2026

- When the pointer hovers over **“Удалить выбранные (N)”**, apply a subtle darkening to the existing bulk-delete group as a whole, matching the restrained hover feedback used by **“+ Добавить стримера”**.
- Use the existing group background and shape; do not add a separate rounded background, colored fill, border, or overlay to the confirmation button.
- The hover effect must not change the group's dimensions, corner radius, spacing, or layout. Keep the existing destructive styling and all button behavior unchanged.
- Apply the subtle effect through the parent `.bulk-delete-group` using `filter: brightness(.97)` while `.bulk-delete-confirm` is hovered, with a `.15s` transition. Keep the confirmation button's own hover background transparent.