import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const [tokens, styles, clips, ...appAndTranslations] = await Promise.all([
  readFile(new URL("../design-system.css", import.meta.url), "utf8"),
  readFile(new URL("../styles.css", import.meta.url), "utf8"),
  readFile(new URL("../clips.css", import.meta.url), "utf8"),
  ...[
    readFile(new URL("../app.js", import.meta.url), "utf8"),
    readFile(new URL("../app-multistream.js", import.meta.url), "utf8"),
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
const index = await readFile(new URL("../index.html", import.meta.url), "utf8");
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
  assert.doesNotMatch(allStyles, /#(?:[0-9a-f]{3,8})\b/i, "styles.css must not contain hardcoded hex colors");
});

test("translation keys are unique", () => {
  const keys = [...translations.matchAll(/"((?:\\.|[^"\\])*)"\s*:/g)].map((match) => match[1]);
  assert.equal(new Set(keys).size, keys.length, "each Russian source phrase must have one English translation");
});


test("clip workspace styles are isolated from the shared stylesheet", () => {
  assert.match(clips, /\.clips-section/);
  assert.doesNotMatch(styles, /\.clips-section\s*\{/);
});


test("application feature scripts load in dependency order", () => {
  const expected = [
    "app.js",
    "app-multistream.js",
    "app-clips.js",
    "app-views.js",
    "app-stream-status.js",
    "app-channel-management.js",
    "app-notifications.js",
    "app-kick-auth.js"
  ];
  const actual = [...index.matchAll(/<script src="([^"]+\\.js)(?:\\?[^"]*)?"><\\/script>/g)]
    .map((match) => match[1])
    .filter((path) => path.startsWith("app"));
  assert.deepEqual(actual, expected, "shared classic scripts must retain their dependency order");
});
