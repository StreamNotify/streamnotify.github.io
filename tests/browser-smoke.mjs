import assert from "node:assert/strict";
import AxeBuilder from "@axe-core/playwright";
import lighthouse from "lighthouse";
import * as chromeLauncher from "chrome-launcher";
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";
import { chromium } from "playwright";

const root = process.cwd();
const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml"
};

const server = createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url || "/", "http://127.0.0.1").pathname);
    let target = resolve(root, "." + pathname);
    if (target !== root && !target.startsWith(root + sep)) {
      response.writeHead(403).end("Forbidden");
      return;
    }
    try {
      if ((await stat(target)).isDirectory()) target = join(target, "index.html");
    } catch {}
    const body = await readFile(target);
    response.writeHead(200, {
      "Content-Type": contentTypes[extname(target)] || "application/octet-stream",
      "Cache-Control": "no-store"
    });
    response.end(body);
  } catch {
    response.writeHead(404).end("Not found");
  }
});

await new Promise((resolveListen, reject) => {
  server.once("error", reject);
  server.listen(0, "127.0.0.1", resolveListen);
});
const address = server.address();
const origin = `http://127.0.0.1:${address.port}`;
let browser;

try {
  browser = await chromium.launch({ headless: true });

  const guestContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const guest = await guestContext.newPage();
  const guestErrors = [];
  guest.on("pageerror", error => guestErrors.push(error.message));
  await guest.goto(origin, { waitUntil: "domcontentloaded" });
  await guest.locator("#languageSwitch").waitFor();
  assert.equal(await guest.locator("html").getAttribute("lang"), "ru");
  assert.equal((await guest.locator("#languageSwitch").innerText()).trim(), "RU");
  await guest.locator("#languageSwitch").click();
  assert.equal(await guest.locator("html").getAttribute("lang"), "en");
  assert.equal((await guest.locator("#languageSwitch").innerText()).trim(), "EN");
  await guest.locator("#languageSwitch").click();
  assert.equal(await guest.locator("html").getAttribute("lang"), "ru");
  assert.equal((await guest.locator("#languageSwitch").innerText()).trim(), "RU");
  for (const width of [320, 360, 375, 390, 430, 470, 600, 760, 768, 820, 1024, 1280]) {
    await guest.setViewportSize({ width, height: 900 });
    const dimensions = await guest.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      content: document.documentElement.scrollWidth,
      bodyMinWidth: getComputedStyle(document.body).minWidth,
      shellWidth: document.querySelector(".app-shell").getBoundingClientRect().width,
      heroHeadingSize: getComputedStyle(document.querySelector(".hero h1")).fontSize,
      heroColumnGap: getComputedStyle(document.querySelector(".hero")).columnGap
    }));
    assert.equal(dimensions.bodyMinWidth, "1180px");
    assert.equal(dimensions.shellWidth, 1180);
    assert.equal(dimensions.heroHeadingSize, "58px");
    assert.equal(dimensions.heroColumnGap, "90px");
    assert.ok(
      dimensions.content >= Math.max(dimensions.viewport, 1180),
      `guest layout must retain its fixed 1180px width at ${width}px: ${JSON.stringify(dimensions)}`
    );
  }
  await guest.setViewportSize({ width: 1280, height: 900 });
  assert.deepEqual(guestErrors, [], "guest page must not throw runtime errors");

  const workspaceContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const workspace = await workspaceContext.newPage();
  const workspaceErrors = [];
  workspace.on("pageerror", error => workspaceErrors.push(error.message));
  await workspace.addInitScript(() => {
    localStorage.setItem("streamhub.kick.session.v1", JSON.stringify({
      access_token: "browser-test-token",
      refresh_token: "browser-test-refresh",
      expires_at: Date.now() + 3600000
    }));
  });
  await workspace.route("https://srzyvxhmdrobxaeesgna.supabase.co/functions/v1/**", async route => {
    let payload = {};
    try { payload = JSON.parse(route.request().postData() || "{}"); } catch {}
    if (payload.action === "channels_list") await new Promise(resolve => setTimeout(resolve, 180));
    const result = payload.action === "profile_get"
      ? { user: { name: "Browser QA" } }
      : payload.action === "channels_list"
        ? { channels: [{ id: "browser-test-channel", name: "testchannel", url: "https://www.twitch.tv/testchannel", platform: "Twitch" }, { id: "browser-test-channel-2", name: "secondchannel", url: "https://www.twitch.tv/secondchannel", platform: "Twitch" }] }
        : payload.action === "stream_details"
          ? { details: { "Twitch:testchannel": { isLive: false }, "Twitch:secondchannel": { isLive: true, startedAt: "2026-12-28T12:34:56.000Z" } } }
          : {};
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(result)
    });
  });
  await workspace.route("https://decapi.me/twitch/uptime/**", async route => {
    const login = new URL(route.request().url()).pathname.split("/").filter(Boolean).pop();
    await route.fulfill({
      status: 200,
      contentType: "text/plain",
      body: login === "secondchannel" ? "2 hours" : "STREAMHUB_OFFLINE"
    });
  });
  await workspace.goto(origin, { waitUntil: "domcontentloaded" });
  await workspace.locator("#workspaceLoader").waitFor({ state: "visible" });
  await workspace.locator("#workspaceLoader").waitFor({ state: "hidden" });
  await workspace.locator("#addButton").waitFor({ state: "visible" });
  await workspace.locator("#kickLogoutButton").waitFor({ state: "visible" });
  await workspace.locator(".streamer-card").first().waitFor({ state: "visible" });
  await workspace.waitForFunction(() => document.getElementById("twitchLiveCount")?.textContent === "1");
  const streamDuration = workspace.locator(".streamer-duration").first();
  await streamDuration.waitFor();
  await workspace.waitForFunction(() => document.querySelector(".streamer-duration")?.getAttribute("title")?.includes(" в "));
  assert.match(await streamDuration.getAttribute("title"), / в /);
  await workspace.locator("#languageSwitch").click();
  await workspace.waitForFunction(() => document.documentElement.lang === "en" && document.querySelector(".streamer-duration")?.getAttribute("title")?.includes(" at "));
  assert.match(await streamDuration.getAttribute("title"), / at /);
  assert.doesNotMatch(await streamDuration.getAttribute("title"), / в /);
  await workspace.locator("#languageSwitch").click();
  await workspace.waitForFunction(() => document.documentElement.lang === "ru" && document.querySelector(".streamer-duration")?.getAttribute("title")?.includes(" в "));
  assert.match(await streamDuration.getAttribute("title"), / в /);

  assert.equal(await workspace.locator("#twitchLiveCount").innerText(), "1");
  assert.equal(await workspace.locator("#kickLiveCount").innerText(), "0");
  await workspace.locator("#twitchLiveButton").click();
  assert.equal(await workspace.locator(".streamer-card").count(), 1);
  assert.equal(await workspace.locator(".streamer-card").first().getAttribute("data-channel-id"), "browser-test-channel-2");
  await workspace.locator("#totalCountButton").click();
  assert.equal(await workspace.locator(".streamer-card").count(), 2);
  await workspace.locator(".streamer-player-toggle").nth(0).click();
  await workspace.locator(".streamer-inline-player iframe").nth(0).waitFor({ state: "attached" });
  assert.match(await workspace.locator(".streamer-inline-player iframe").nth(0).getAttribute("src"), /channel=secondchannel/);
  await workspace.locator(".streamer-player-toggle").nth(1).click();
  assert.equal(await workspace.locator(".streamer-inline-player").count(), 2);
  assert.equal(await workspace.locator(".streamer-player-toggle").nth(0).getAttribute("aria-expanded"), "true");
  assert.equal(await workspace.locator(".streamer-player-toggle").nth(1).getAttribute("aria-expanded"), "true");
  await workspace.locator(".streamer-player-toggle").nth(0).click();
  assert.equal(await workspace.locator(".streamer-inline-player").count(), 1);
  assert.equal(await workspace.locator(".streamer-player-toggle").nth(0).getAttribute("aria-expanded"), "false");
  assert.equal(await workspace.locator(".streamer-player-toggle").nth(1).getAttribute("aria-expanded"), "true");

  assert.equal(await workspace.locator(".streamer-card").first().getAttribute("data-channel-id"), "browser-test-channel-2");
  await workspace.reload({ waitUntil: "domcontentloaded" });
  await workspace.locator("#workspaceLoader").waitFor({ state: "hidden" });
  await workspace.locator(".streamer-card").first().waitFor();
  assert.equal(await workspace.locator(".streamer-card").first().getAttribute("data-channel-id"), "browser-test-channel-2");

  await workspace.locator("#addButton").click();
  assert.equal(await workspace.locator("#addDialog").isVisible(), true);
  assert.equal(await workspace.locator("#addDialog").getAttribute("aria-labelledby"), "addDialogTitle");
  await workspace.keyboard.press("Escape");
  assert.equal(await workspace.locator("#addDialog").isVisible(), false);

  for (const width of [320, 360, 375, 390, 430, 470, 600, 760, 768, 820, 1024, 1280]) {
    await workspace.setViewportSize({ width, height: 844 });
    const dimensions = await workspace.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      content: document.documentElement.scrollWidth,
      bodyMinWidth: getComputedStyle(document.body).minWidth,
      shellWidth: document.querySelector(".app-shell").getBoundingClientRect().width,
      cardColumns: getComputedStyle(document.querySelector(".streamer-grid")).gridTemplateColumns
    }));
    assert.equal(dimensions.bodyMinWidth, "1180px");
    assert.equal(dimensions.shellWidth, 1180);
    assert.equal(dimensions.cardColumns.split(" ").length, 2);
    assert.ok(
      dimensions.content >= Math.max(dimensions.viewport, 1180),
      `authenticated layout must retain its fixed 1180px width at ${width}px: ${JSON.stringify(dimensions)}`
    );
  }
  await workspace.setViewportSize({ width: 1280, height: 844 });
  const guestA11y = await new AxeBuilder({ page: guest })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"])
    .analyze();
  const guestViolations = guestA11y.violations.map(item => ({
    id: item.id,
    impact: item.impact,
    description: item.description,
    nodes: item.nodes.map(node => ({ target: node.target, summary: node.failureSummary }))
  }));
  assert.deepEqual(guestViolations, [], "guest page must have no axe accessibility violations");

  const workspaceA11y = await new AxeBuilder({ page: workspace })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"])
    .analyze();
  const workspaceViolations = workspaceA11y.violations.map(item => ({
    id: item.id,
    impact: item.impact,
    description: item.description,
    nodes: item.nodes.map(node => ({ target: node.target, summary: node.failureSummary }))
  }));
  assert.deepEqual(workspaceViolations, [], "authenticated workspace must have no axe accessibility violations");

  assert.deepEqual(workspaceErrors, [], "authenticated workspace must not throw runtime errors");

  await workspace.locator("#kickLogoutButton").click();
  assert.equal(await workspace.locator("#kickLoginButton").isVisible(), true);
  assert.equal(await workspace.locator("#addButton").isVisible(), false);
  assert.equal(await workspace.evaluate(() => localStorage.getItem("streamhub.kick.session.v1")), null);


  const auditChrome = await chromeLauncher.launch({
    chromePath: chromium.executablePath(),
    chromeFlags: ["--headless", "--no-sandbox", "--disable-dev-shm-usage"]
  });
  try {
    const audit = await lighthouse(origin, {
      port: auditChrome.port,
      output: "json",
      logLevel: "error",
      onlyCategories: ["performance", "accessibility", "best-practices", "seo"]
    });
    if (!audit?.lhr?.categories) throw new Error("Lighthouse did not return category scores");
    const scores = Object.fromEntries(
      Object.entries(audit.lhr.categories).map(([name, category]) => [name, Math.round((category.score ?? 0) * 100)])
    );
    console.log("Lighthouse guest page scores:", JSON.stringify(scores));
  } finally {
    await auditChrome.kill();
  }

  console.log("Browser smoke tests passed: guest, language switching, authenticated navigation, dialog keyboard behavior, and fixed desktop layout at narrow viewport widths.");
} finally {
  await browser?.close();
  await new Promise(resolveClose => server.close(resolveClose));
}
