import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const [tokens, styles, clips, ...appAndTranslations] = await Promise.all([
  readFile(new URL("../design-system.css", import.meta.url), "utf8"),
  readFile(new URL("../styles.css", import.meta.url), "utf8"),
  readFile(new URL("../clips.css", import.meta.url), "utf8"),
  ...[
    readFile(new URL("../app.js", import.meta.url), "utf8"),
    readFile(new URL("../app-stream-players.js", import.meta.url), "utf8"),
    readFile(new URL("../app-clips.js", import.meta.url), "utf8"),
    readFile(new URL("../app-views.js", import.meta.url), "utf8"),
    readFile(new URL("../app-stream-status.js", import.meta.url), "utf8"),
    readFile(new URL("../app-channel-management.js", import.meta.url), "utf8"),
    readFile(new URL("../app-notifications.js", import.meta.url), "utf8"),
    readFile(new URL("../app-kick-auth.js", import.meta.url), "utf8")
  ],
  readFile(new URL("../i18n.js", import.meta.url), "utf8")
]);
const translations = appAndTranslations.pop();
const coreApp = appAndTranslations[0];
const translationTable = translations.match(/const translations = \{([\s\S]*?)\n  \};/)?.[1] ?? "";
const index = await readFile(new URL("../index.html", import.meta.url), "utf8");
const edgeFunction = await readFile(new URL("../supabase/functions/kick-auth/index.ts", import.meta.url), "utf8");
const serviceWorker = await readFile(new URL("../sw.js", import.meta.url), "utf8");
const app = appAndTranslations.join("\n");

test("all CSS custom properties used by the app are defined", () => {
  const definitions = [...tokens.matchAll(/(--[\w-]+)\s*:/g)].map((match) => match[1]);
  const definitionSet = new Set(definitions);
  const references = [...styles, ...clips, ...app].join("").match(/var\((--[\w-]+)/g) ?? [];
  const missing = [...new Set(references.map((reference) => reference.slice(4)))].filter((name) => !definitionSet.has(name));
  assert.equal(new Set(definitions).size, definitions.length, "design tokens must not be declared more than once");
  assert.deepEqual(missing, [], "every referenced design token must be defined");
});

test("CSS typography uses shared design-system tokens", () => {
  const allStyles = styles + "\n" + clips;
  const declarations = (property) => [...allStyles.matchAll(new RegExp(property + "\\s*:\\s*([^;}]+)", "g"))].map((match) => match[1].trim());
  for (const value of declarations("font-size")) {
    assert.match(value, /^var\(--sh-(?:type|font-size)-[\w-]+\)$/, "font-size must use a shared typography token");
  }
  for (const value of declarations("font-weight")) {
    assert.match(value, /^var\(--sh-weight-[\w-]+\)$/, "font-weight must use a shared weight token");
  }
  for (const value of declarations("font-family")) {
    assert.match(value, /^var\(--sh-font-[\w-]+\)$/, "font-family must use an approved font token");
  }
  assert.doesNotMatch(allStyles, /#(?:[0-9a-f]{3,8})\b/i, "styles.css and clips.css must not contain hardcoded hex colors");

  const colorValues = [...allStyles.matchAll(/(?:^|[;{])\s*(?:color|background|background-color|border-color|outline-color)\s*:\s*([^;}]+)/g)]
    .map((match) => match[1].trim());
  const unapprovedColors = colorValues.filter((value) =>
    !value.includes("var(--sh-") &&
    !/^(?:transparent|currentColor|inherit|initial|unset|none)(?:\s*!important)?$/i.test(value)
  );
  assert.deepEqual(unapprovedColors, [], "CSS color declarations must use design-system tokens");
});

test("CSS rule blocks have balanced braces", () => {
  for (const [file, source] of [["styles.css", styles], ["clips.css", clips]]) {
    let depth = 0;
    for (const character of source) {
      if (character === "{") depth += 1;
      if (character === "}") depth -= 1;
      assert.ok(depth >= 0, file + " has an unexpected closing brace");
    }
    assert.equal(depth, 0, file + " has unclosed CSS rules");
  }
});

test("translation keys are unique", () => {
  const keys = [...translationTable.matchAll(/"((?:\\.|[^"\\])*)"\s*:/g)].map((match) => match[1]);
  assert.equal(new Set(keys).size, keys.length, "each Russian source phrase must have one English translation");
});


test("clip workspace styles are isolated from the shared stylesheet", () => {
  assert.match(clips, /\.clips-section/);
  assert.doesNotMatch(styles, /\.clips-section\s*\{/);
});


test("static form controls have accessible names", () => {
  const controls = [...index.matchAll(/<(input|select|textarea)\b[^>]*>/gi)];
  for (const match of controls) {
    const tag = match[0];
    const id = tag.match(/\bid=["']([^"']+)["']/i)?.[1];
    const hasAriaName = /\baria-label=["'][^"']+["']|\baria-labelledby=["'][^"']+["']|\btitle=["'][^"']+["']/i.test(tag);
    const hasExplicitLabel = id && new RegExp("<label\\b[^>]*\\bfor=[\"']" + id + "[\"']", "i").test(index);
    const before = index.slice(0, match.index);
    const nestedLabel = before.lastIndexOf("<label") > before.lastIndexOf("</label>");
    assert.ok(hasAriaName || hasExplicitLabel || nestedLabel, "form control lacks an accessible name: " + tag);
  }
});

test("reduced-motion preference limits decorative motion site-wide", () => {
  assert.match(styles, /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*?animation-duration:\s*0\.01ms/i);
  assert.match(styles, /transition-duration:\s*0\.01ms/i);
});

test("status polling is single-flight and stops when the session ends", () => {
  assert.match(app, /let twitchCheckRunning = false/);
  assert.match(app, /let kickCheckRunning = false/);
  assert.match(app, /if \(twitchCheckRunning\) return/);
  assert.match(app, /if \(kickCheckRunning\) return/);
  const stop = app.match(/function stopChannelPolling\(\)\s*\{([\s\S]*?)\n\}/);
  assert.ok(stop, "polling cleanup helper must exist");
  for (const timer of ["channelStatesTimer", "twitchCheckTimer", "kickCheckTimer", "detailsCheckTimer"]) {
    assert.match(stop[1], new RegExp("clearInterval\\(" + timer + "\\)"));
  }
});

test("application feature scripts load in dependency order", () => {
  const expected = [
    "app.js",
    "app-stream-players.js",
    "app-stream-status.js",
    "app-channel-management.js",
    "app-notifications.js",
    "app-kick-auth.js"
  ];
  const actual = [...index.matchAll(/<script[^>]+src="([^"]+)"/g)]
    .map((match) => match[1].split("?")[0])
    .filter((path) => path.startsWith("app"));
  assert.deepEqual(actual, expected, "shared classic scripts must retain their dependency order");
});


test("static Russian interface copy has English translations", () => {
  const translationKeys = new Set([...translationTable.matchAll(/"((?:\\.|[^"\\])*)"\s*:/g)].map(match => match[1]));
  const staticText = [...index.matchAll(/>([^<>]+)</g)].map(match => match[1].trim()).filter(Boolean);
  const missing = [...new Set(staticText.filter(value => /[А-Яа-яЁё]/.test(value) && !translationKeys.has(value)))];
  assert.deepEqual(missing, [], "every static Russian interface string must have an English translation");
});

test("dynamic Russian messages have translation patterns", () => {
  const requiredPatterns = [
    "[/^Удалить канал «(.+)» из твоего списка\\?$/",
    "[/^Удалить выбранные каналы \\(«(.+)»\\)\\?$/",
    "[/^Не удалось сохранить порядок: (.+)$/",
    "[/^Загрузка завершена: (.+)$/"
  ];
  for (const requiredPattern of requiredPatterns) {
    assert.ok(translations.includes(requiredPattern), "missing translation pattern: " + requiredPattern);
  }
});

test("streamer cards use keyed DOM reconciliation and preserve unchanged nodes", () => {
  const renderStart = coreApp.indexOf("function render() {");
  assert.ok(renderStart >= 0, "streamer render function must be present");
  const renderFunction = coreApp.slice(renderStart);
  assert.match(renderFunction, /const existingCards = new Map\(/);
  assert.match(renderFunction, /card\.dataset\.renderSignature = renderSignature/);
  assert.match(renderFunction, /grid\.insertBefore\(card, current\)/);
  assert.doesNotMatch(renderFunction, /grid\.replaceChildren\(\)/);
});

test("authenticated workspace is revealed only after initial data hydration", () => {
  assert.match(index, /classList\.toggle\("workspace-hydrating", loggedIn\)/);
  assert.match(styles, /html\.workspace-hydrating[\s\S]*?visibility:\s*hidden/);
  assert.match(app, /document\.documentElement\.classList\.remove\("workspace-hydrating"\)/);
});


test("streamer avatars open their channel in a new tab and nicknames have no platform logo", () => {
  const renderStart = app.indexOf("function render() {");
  assert.ok(renderStart >= 0, "streamer render function must be present");
  const renderFunction = app.slice(renderStart);
  assert.match(renderFunction, /avatarLink\.href = channel\.url/);
  assert.match(renderFunction, /avatarLink\.target = "_blank"/);
  assert.match(renderFunction, /avatarLink\.rel = "noopener noreferrer"/);
  assert.match(renderFunction, /avatarLink\.replaceChildren\(avatar\)/);
  assert.doesNotMatch(renderFunction, /streamer-name-platform|platformLink/);
  assert.match(renderFunction, /card\.replaceChildren\(avatarLink, info, statusWrap, actions, \.\.\.\(playerToggle \? \[playerToggle\] : \[\]\)\)/);
  assert.match(renderFunction, /playerToggle\.className = "streamer-player-toggle"/);
  assert.match(renderFunction, /card\.replaceChildren\(avatarLink, info, statusWrap, actions, playerToggle, existingPlayer\)/);
  assert.match(renderFunction, /card\.replaceChildren\(avatarLink, info, statusWrap, actions, playerToggle, createStreamerInlinePlayer\(channel\)\)/);
});

test("streamer avatars are eagerly requested instead of waiting for lazy loading", () => {
  assert.match(app, /avatarImage\.loading = "eager"/);
  assert.match(app, /avatarImage\.fetchPriority = "high"/);
});

test("clip channel controls and results preserve unchanged DOM during status refreshes", () => {
  assert.match(app, /option\.dataset\.renderSignature = signature/);
  assert.match(app, /list\.insertBefore\(option, current\)/);
  assert.match(app, /grid\.dataset\.renderSignature === renderSignature/);
});

test("stream date labels rerender when the selected language changes", () => {
  const signature = coreApp.match(/const renderSignature = JSON.stringify\(\[([\s\S]*?)\]\);/)?.[1] || "";
  assert.match(signature, /activeLocale\(\)/);
  assert.match(coreApp, /document\.addEventListener\("streamhub:languagechange", render\)/);
});

test("stream duration polling exists only while duration elements are rendered", () => {
  assert.match(app, /function syncStreamDurationTimer\(\)/);
  assert.match(app, /directory\.querySelector\("\.streamer-duration\[data-started-at\]"\)/);
  assert.match(app, /clearInterval\(streamDurationTimer\)/);
  assert.match(app, /syncStreamDurationTimer\(\);/);
});

test("clip search requests can be aborted when the session ends", () => {
  assert.match(app, /function cancelClipSearch\(\)/);
  assert.match(app, /clipsAbortController\?\.abort\(\)/);
  assert.match(app, /signal:\s*requestController\.signal/);
  assert.match(app, /cancelClipSearch\(\);/);
});

test("polling responses from an expired session are ignored", () => {
  assert.match(app, /let channelPollingGeneration = 0/);
  assert.match(app, /channelPollingGeneration \+= 1/);
  assert.match(app, /generation !== channelPollingGeneration/);
});

test("Supabase requests are centralized, refresh is single-flight, and account data is cancellable", () => {
  assert.equal((app.match(/function supabaseFunctionFetch\(/g) || []).length, 1);
  assert.equal((app.match(/async function readSupabaseFunctionJson\(/g) || []).length, 1);
  assert.match(app, /async function refreshKickSession\(/);
  assert.match(app, /kickRefreshPromise/);
  assert.match(app, /function expireKickSession\(\)/);
  assert.match(app, /notificationPreferences\.clear\(\)/);
  assert.match(app, /channelPollingController\?\.abort\(\)/);
  assert.match(app, /options\.signal = signal/);
  assert.doesNotMatch(app, /fetch\((?:KICK_FUNCTION_URL|PUSH_FUNCTION_URL|TWITCH_CLIPS_FUNCTION_URL)/);
  assert.match(app, /function abortableDelay\(/);
  assert.match(app, /abortableDelay\(450, requestController\.signal\)/);
});

test("shared fonts load as document stylesheets and clip range controls have one canonical base rule", () => {
  assert.doesNotMatch(styles, /@import\s+url\([^)]*fonts\.googleapis\.com/i);
  assert.match(index, /rel="preconnect" href="https:\/\/fonts\.googleapis\.com"/);
  assert.match(index, /rel="preconnect" href="https:\/\/fonts\.gstatic\.com"/);
  assert.equal((clips.match(/(?:^|\n)\s*\.clips-range-input\s*\{/g) || []).length, 1);
  assert.equal((clips.match(/\.clips-range-input::-webkit-slider-runnable-track\s*\{/g) || []).length, 1);
  assert.equal((clips.match(/\.clips-range-input::-moz-range-track\s*\{/g) || []).length, 1);
});


test("language switch accessible label includes its visible language code", () => {
  assert.match(translations, /RU — Switch to Russian/);
  assert.match(translations, /EN — Переключить на английский/);
});

test("guest landing text uses approved high-contrast color tokens", () => {
  assert.match(styles, /\.brand-accent\{[^}]*color:var\(--sh-accent-contrast\)/);
  assert.match(styles, /\.eyebrow\{[^}]*color:var\(--sh-text-label\)/);
  assert.match(styles, /\.hero h1 span\{color:var\(--sh-accent-strong\)\}/);
  assert.match(styles, /\.hero p\{color:var\(--sh-text-label\)/);
  assert.doesNotMatch(index, /id="languageSwitch"[^>]*(?:aria-label|title)=/);
});

test("authenticated workspace keeps a page heading and high-contrast labels", () => {
  assert.match(index, /<h1 class="sr-only app-page-title">StreamNotify<\/h1>/);
  assert.match(index, /<h2 class="sr-only">Стримеры<\/h2>/);
  assert.match(styles, /html\.logged-out \.app-page-title\{display:none!important\}/);
  assert.match(styles, /\.view-tab\.active\{[^}]*color:var\(--sh-text-label\)/);
  assert.match(styles, /\.stat-label\{[^}]*color:var\(--sh-text-label\)/);
  assert.match(styles, /footer\{[^}]*color:var\(--sh-text-label\)/);
  assert.match(styles, /\.footer-hub\{[^}]*color:var\(--sh-accent-contrast\)!important/);
  assert.match(clips, /\.clips-empty p\{[^}]*color:var\(--sh-text-label\)/);
});

test("keyboard focus and dynamic status updates are accessible", () => {
  assert.match(styles, /button:focus-visible/);
  assert.match(styles, /\.view-tabs \.stat-filter\[aria-pressed="true"\] \.stat-label/);
  assert.match(styles, /\.view-tabs \.stats \{[\s\S]*?justify-content: center/);
  assert.match(styles, /\.view-tabs \.stat-filter\[aria-pressed="true"\] \.stat-value,[\s\S]*?color: var\(--sh-text\)/);
  assert.match(styles, /outline: 2px solid var\(--sh-accent-strong\)/);
  assert.match(index, /id="addDialog"[^>]*aria-labelledby="addDialogTitle"/);
  assert.match(index, /id="totalCountButton"[^>]*aria-pressed="true"/);
  assert.match(index, /id="twitchLiveButton"[^>]*aria-pressed="false"/);
  assert.match(index, /id="kickLiveButton"[^>]*aria-pressed="false"/);
  assert.doesNotMatch(index, /class="filters"|data-platform=/);
});


test("live platform counters filter only online channels and streamer total resets the filter", () => {
  assert.match(index, /id="twitchLiveCount"/);
  assert.match(index, /id="kickLiveCount"/);
  assert.match(coreApp, /channel\.platform === platform && getDisplayedStatus\(channel\) === "online"/);
  assert.match(coreApp, /activePlatform === "all" \|\| \(channel\.platform === activePlatform && getDisplayedStatus\(channel\) === "online"\)/);
  assert.match(coreApp, /setAttribute\("aria-pressed", String\(activePlatform === "all"\)\)/);
  assert.match(app, /getElementById\("totalCountButton"\)\.addEventListener\("click"/);
  assert.match(app, /getElementById\("twitchLiveButton"\)\.addEventListener\("click"/);
  assert.match(app, /getElementById\("kickLiveButton"\)\.addEventListener\("click"/);
});

test("notification icon remains accessible when its mobile text label is hidden", () => {
  assert.match(index, /id="notificationsButton"[^>]*aria-label="Включить уведомления"/);
  assert.match(styles, /@media\(max-width:470px\)\s*\{\s*#notificationsLabel\{display:none\}\s*\}/);
});

test("streamer cards show canonical Twitch and Kick display names with URL-login fallback", () => {
  assert.match(coreApp, /nameLabel\.textContent = details\?\.displayName \|\| channel\.name/);
  assert.match(edgeFunction, /gql\.twitch\.tv\/gql/);
  assert.match(edgeFunction, /user\(login: \$login\) \{ login displayName \}/);
  assert.match(edgeFunction, /api\.kick\.com\/public\/v1\/users/);
  assert.match(edgeFunction, /details\["Kick:" \+ slug\]\.displayName = displayName/);
  assert.doesNotMatch(coreApp, /streamer-description/);
  assert.doesNotMatch(coreApp, /details\?\.description/);
});

test("cached channel names are URL-validated and cached stream details expire independently", () => {
  assert.doesNotMatch(coreApp, /STREAM_DETAILS_CACHE_TTL|detailsUpdatedAt|channelDetailsUpdatedAt/);
  assert.doesNotMatch(coreApp, /restoreStreamDataCache|persistStreamDataCache/);
  assert.match(coreApp, /const channelDetails = new Map\(\)/);
  assert.match(coreApp, /const channelAvatars = new Map\(\)/);
});

test("Twitch profile-only and partial responses preserve the last confirmed live details", () => {
  const status = appAndTranslations[4];
  assert.match(status, /const previousDetail = channelDetails\.get\(channel\.url\)/);
  assert.match(status, /typeof detail\.isLive !== "boolean"/);
  assert.match(status, /isLive: previousDetail\?\.isLive \?\? null/);
  assert.match(status, /detail\[field\] == null && previousDetail\?\.\[field\] != null/);
  assert.doesNotMatch(status, /channelDetailsUpdatedAt|detailsUpdatedAt/);
});

test("Twitch profile pictures are preloaded and only swapped after successful decoding", () => {
  const edge = edgeFunction;
  const status = appAndTranslations[4];
  assert.match(edge, /user\?\.logo/);
  assert.match(edge, /profilePicture:\s*twitchProfile\?\.profilePicture/);
  assert.ok(status.includes('detail.profilePicture.startsWith("https://")'));
  assert.ok(status.includes("function preloadTwitchAvatarForSwap(url)"));
  assert.ok(status.includes("image.decode().then(() => finish(true)"));
  assert.ok(status.includes("preloadTwitchAvatarForSwap(update.picture)"));
  assert.ok(status.includes("channelAvatars.set(update.channelUrl, update.picture)"));
  assert.doesNotMatch(status, /persistChannelAvatarCache/);
  assert.match(edge, /isLive:\s*uptime \? !offline : null/);
  assert.ok(status.includes('if (typeof detail.isLive === "boolean")'));
});

test("Kick avatar lookup uses authenticated API and a persistent slug-keyed cache before first render", () => {
  assert.match(coreApp, /kickApi\("channel_avatars"/);
  assert.doesNotMatch(coreApp, /supabaseFunctionFetch\(KICK_FUNCTION_URL,\s*\{\s*action:\s*"channel_avatars"/);
  assert.doesNotMatch(coreApp, /CHANNEL_AVATAR_CACHE_KEY|channelAvatarCacheKey|restoreChannelAvatarCache|persistChannelAvatarCache|persistStreamDataCache/);
  assert.match(coreApp, /channelAvatars\.set\(url, picture\)/);
  assert.doesNotMatch(coreApp, /https:\/\/unavatar\.io\//);
  assert.match(coreApp, /avatar !== previousAvatar && desiredAvatarUrl/);
});


test("streamer cards update in place and preserve unchanged avatar image nodes", () => {
  const renderStart = coreApp.indexOf("function render() {");
  const renderFunction = coreApp.slice(renderStart);
  assert.ok(renderFunction.includes('const card = existing || document.createElement("article")'));
  assert.ok(renderFunction.includes('const previousAvatar = existing?.querySelector(".avatar")'));
  assert.ok(renderFunction.includes("previousAvatarUrl === desiredAvatarUrl"));
  assert.ok(renderFunction.includes("const desiredAvatarUrl = typeof avatarUrl === \"string\""));
  assert.ok(renderFunction.includes("if (!existing) {"));
  assert.ok(!renderFunction.includes("existing.remove()"));
});

test("cached Twitch profile pictures are preloaded from the document head", () => {
  assert.doesNotMatch(index, /streamhub\.channel-avatars\.v1/);
  assert.doesNotMatch(index, /preload\.rel = "preload"/);
  assert.doesNotMatch(index, /pictureHost\.endsWith\("\.jtvnw\.net"\)/);
});

test("service worker caches Twitch and Kick remote images on ordinary page visits", () => {
  assert.ok(index.includes('navigator.serviceWorker.register("./sw.js?v='));
  assert.doesNotMatch(serviceWorker, /request\.destination !== "image"|cache\.put\(request/);
  assert.doesNotMatch(serviceWorker, /host\.endsWith\("\.jtvnw\.net"\)|host\.endsWith\("\.twitch\.tv"\)|host\.endsWith\("\.kick\.com"\)/);
  assert.ok(serviceWorker.includes('caches.delete("streamhub-stream-images-v1")'));
  assert.ok(serviceWorker.includes("self.clients.claim()"));
});

test("streamer cards expose an expandable inline player and preserve its iframe during refreshes", () => {
  assert.doesNotMatch(index, /data-view="clips"|clipsSection|clips-section|clipsMeta/);
  assert.doesNotMatch(index, /data-view="multi"|multiStreamSection|app-multistream/);
  assert.match(coreApp, /expandedStreamIds\.has\(id\)/);
  assert.match(coreApp, /expandedStreamIds\.add\(id\)/);
  assert.match(coreApp, /expandedStreamIds\.delete\(id\)/);
  assert.match(coreApp, /const existingPlayer = existing\?\.querySelector\("\.streamer-inline-player"\)/);
  assert.match(coreApp, /playerToggle\.setAttribute\("aria-expanded"/);
  assert.match(appAndTranslations[1], /player\.twitch\.tv/);
  assert.match(appAndTranslations[1], /player\.kick\.com/);
});

test("clip search shows its loading placeholder and blocks controls during refresh", () => {
  const clipsModule = appAndTranslations[2];
  assert.doesNotMatch(clipsModule, /restoreClipWorkspaceCache|CLIPS_WORKSPACE_CACHE_TTL/);
  assert.ok(clipsModule.includes("const displayed = clipsLoading ? [] : visible.slice(0, clipsDisplayLimit)"));
  assert.ok(clipsModule.includes("if (clipsLoading) {"));
  assert.ok(clipsModule.includes("clipsLoading = true;"));
  assert.ok(clipsModule.includes("clipsLoading = false;"));
});



test("streamer cards retain automatic default sorting without manual reorder or saved order", () => {
  assert.match(coreApp, /const sortedChannels = getDefaultSortedChannels\(\)/);
  assert.match(coreApp, /const getDefaultSortedChannels = \(\) =>/);
  assert.doesNotMatch(coreApp, /channelOrderIds|saveChannelOrder|card-drag-handle|channels_order_save|addEventListener\("drag(start|over|end)"|addEventListener\("drop"/);
  assert.doesNotMatch(styles, /card-drag-handle|reorder-enabled|\.streamer-card\.dragging/);
});


test("streamer player toggle is icon-only, top-centered, and reflects expanded state", () => {
  assert.match(app, /playerToggle\.innerHTML = playerExpanded[\s\S]*?m6 9 6 6 6-6[\s\S]*?m6 15 6-6 6 6/);
  assert.match(app, /playerToggle\.setAttribute\("aria-expanded", String\(playerExpanded\)\)/);
  assert.match(styles, /\.streamer-card>\.streamer-player-toggle\{position:absolute;[^}]*top:7px;left:50%/);
  assert.match(styles, /\.streamer-inline-player\{position:relative;order:-1;/);
  assert.match(styles, /\.streamer-card:has\(\.streamer-inline-player\)\{padding-top:31px\}/);
  assert.match(styles, /\.streamer-card:has\(\.streamer-inline-player\) > :not\(\.streamer-inline-player\):not\(\.streamer-player-toggle\)\{display:none!important\}/);
  assert.match(styles, /\.streamer-card:has\(\.streamer-inline-player\)>\.streamer-player-toggle\{top:7px;bottom:auto\}/);
  assert.match(app, /card\.replaceChildren\(existingPlayer, avatarLink, info, statusWrap, actions, playerToggle\)/);
  assert.match(app, /card\.replaceChildren\(createStreamerInlinePlayer\(channel\), avatarLink, info, statusWrap, actions, playerToggle\)/);
});
