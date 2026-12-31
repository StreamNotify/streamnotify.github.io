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
  assert.equal(await guest.locator("html").getAttribute("lang"), "ru");
  assert.equal(await guest.locator("#languageSwitch").count(), 0);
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
    localStorage.setItem("streamnotify.kick.session.v1", JSON.stringify({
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
      body: login === "secondchannel" ? "2 hours" : "STREAMNOTIFY_OFFLINE"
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
  assert.equal(await workspace.locator("html").getAttribute("lang"), "ru");
  assert.equal(await workspace.locator("#languageSwitch").count(), 0);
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
  const axeFindings = [];
  const auditAxeState = async (page, label) => {
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"])
      .analyze();
    const violations = result.violations.map(item => ({
      id: item.id,
      impact: item.impact,
      description: item.description,
      nodes: item.nodes.map(node => ({ target: node.target, summary: node.failureSummary }))
    }));
    if (violations.length) {
      axeFindings.push({ state: label, violations });
      console.error(`Axe accessibility violations: ${label}`, JSON.stringify(violations));
    } else {
      console.log(`Axe accessibility passed: ${label}`);
    }
  };

  // Audit the public landing page at desktop and mobile widths.
  await guest.setViewportSize({ width: 1280, height: 900 });
  await auditAxeState(guest, "guest landing page (desktop)");
  await guest.setViewportSize({ width: 390, height: 844 });
  await auditAxeState(guest, "guest landing page (mobile)");
  await guest.setViewportSize({ width: 1280, height: 900 });

  // Audit the authenticated workspace in its default and interactive states.
  await workspace.setViewportSize({ width: 1280, height: 844 });
  await auditAxeState(workspace, "authenticated workspace (desktop)");
  await workspace.locator(".streamer-player-toggle").first().click();
  await workspace.locator(".streamer-inline-player iframe").first().waitFor({ state: "attached" });
  await auditAxeState(workspace, "authenticated workspace (expanded player)");
  await workspace.locator(".streamer-player-toggle").first().click();
  await workspace.locator("#addButton").click();
  await auditAxeState(workspace, "authenticated workspace (add streamer dialog)");
  await workspace.keyboard.press("Escape");
  await workspace.setViewportSize({ width: 390, height: 844 });
  await auditAxeState(workspace, "authenticated workspace (mobile)");
  await workspace.setViewportSize({ width: 1280, height: 844 });

  assert.deepEqual(workspaceErrors, [], "authenticated workspace must not throw runtime errors");

  await workspace.locator("#kickLogoutButton").click();
  assert.equal(await workspace.locator("#kickLoginButton").isVisible(), true);
  assert.equal(await workspace.locator("#addButton").isVisible(), false);
  assert.equal(await workspace.evaluate(() => localStorage.getItem("streamnotify.kick.session.v1")), null);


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
    if (!audit?.lhr?.categories) throw new Error("Lighthouse did not return guest category scores");
    const guestScores = Object.fromEntries(
      Object.entries(audit.lhr.categories).map(([name, category]) => [name, Math.round((category.score ?? 0) * 100)])
    );
    console.log("Lighthouse guest landing page scores (desktop):", JSON.stringify(guestScores));

    // Lighthouse uses the same Chrome profile. Seed the test session and preserve
    // storage for the authenticated workspace audit instead of auditing guest mode twice.
    const auditBrowser = await chromium.connectOverCDP(`http://127.0.0.1:${auditChrome.port}`);
    const auditContext = auditBrowser.contexts()[0];
    await auditContext.route("https://srzyvxhmdrobxaeesgna.supabase.co/functions/v1/**", async route => {
      let payload = {};
      try { payload = JSON.parse(route.request().postData() || "{}"); } catch {}
      const result = payload.action === "profile_get"
        ? { user: { name: "Browser QA" } }
        : payload.action === "channels_list"
          ? { channels: [{ id: "browser-test-channel", name: "testchannel", url: "https://www.twitch.tv/testchannel", platform: "Twitch" }, { id: "browser-test-channel-2", name: "secondchannel", url: "https://www.twitch.tv/secondchannel", platform: "Twitch" }] }
          : payload.action === "stream_details"
            ? { details: { "Twitch:testchannel": { isLive: false }, "Twitch:secondchannel": { isLive: true, startedAt: "2026-12-28T12:34:56.000Z" } } }
            : {};
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(result) });
    });
    await auditContext.route("https://decapi.me/twitch/uptime/**", async route => {
      const login = new URL(route.request().url()).pathname.split("/").filter(Boolean).pop();
      await route.fulfill({ status: 200, contentType: "text/plain", body: login === "secondchannel" ? "2 hours" : "STREAMNOTIFY_OFFLINE" });
    });
    const auditPage = await auditContext.newPage();
    await auditPage.goto(origin, { waitUntil: "domcontentloaded" });
    await auditPage.evaluate(() => {
      localStorage.setItem("streamnotify.kick.session.v1", JSON.stringify({
        access_token: "browser-test-token",
        refresh_token: "browser-test-refresh",
        expires_at: Date.now() + 3600000
      }));
    });
    await auditPage.close();
    const workspaceAudit = await lighthouse(origin, {
      port: auditChrome.port,
      output: "json",
      logLevel: "error",
      disableStorageReset: true,
      onlyCategories: ["performance", "accessibility", "best-practices", "seo"]
    });
    if (!workspaceAudit?.lhr?.categories) throw new Error("Lighthouse did not return authenticated category scores");
    const workspaceScores = Object.fromEntries(
      Object.entries(workspaceAudit.lhr.categories).map(([name, category]) => [name, Math.round((category.score ?? 0) * 100)])
    );
    console.log("Lighthouse authenticated workspace scores (desktop):", JSON.stringify(workspaceScores));
    await auditBrowser.close();
    assert.deepEqual(axeFindings, [], "all audited guest/authenticated pages and UI states must pass axe accessibility");
  } finally {
    await auditChrome.kill();
  }

  console.log("Browser smoke tests passed: guest and authenticated accessibility (desktop/mobile/interactive states), Lighthouse guest and authenticated audits, navigation, dialog keyboard behavior, and responsive layout.");
} finally {
  await browser?.close();
  await new Promise(resolveClose => server.close(resolveClose));
}
