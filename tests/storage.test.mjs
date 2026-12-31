import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const appFiles = await Promise.all([
  readFile(new URL("../app.js", import.meta.url), "utf8"),
  readFile(new URL("../app-stream-players.js", import.meta.url), "utf8"),
  readFile(new URL("../app-stream-status.js", import.meta.url), "utf8"),
  readFile(new URL("../app-channel-management.js", import.meta.url), "utf8"),
  readFile(new URL("../app-notifications.js", import.meta.url), "utf8"),
  readFile(new URL("../app-kick-auth.js", import.meta.url), "utf8")
]);
const app = appFiles.join("\n");
const edge = await readFile(new URL("../supabase/functions/kick-auth/index.ts", import.meta.url), "utf8");
const migration = await readFile(new URL("../supabase/migrations/20261231093316_cascade_channel_state_cleanup.sql", import.meta.url), "utf8");

test("Kick login persists across browser tabs and restarts", () => {
  assert.ok(app.includes("localStorage.getItem(KICK_SESSION_KEY)"));
  assert.ok(app.includes("localStorage.setItem(KICK_SESSION_KEY"));
  assert.ok(app.includes("localStorage.removeItem(KICK_SESSION_KEY"));
  assert.ok(!app.includes("sessionStorage.getItem(KICK_SESSION_KEY)"));
  assert.ok(app.includes('sessionStorage.setItem("streamhub.kick.verifier"'));
  assert.ok(app.includes('sessionStorage.setItem("streamhub.kick.state"'));
  assert.ok(!app.includes("LEGACY_MULTI_STREAM_KEY"));
});

test("inline streamer player URLs are generated for supported platforms", () => {
  assert.ok(app.includes("expandedStreamId"));
  assert.ok(appFiles[1].includes("player.twitch.tv"));
  assert.ok(appFiles[1].includes("player.kick.com"));
  assert.ok(!app.includes("multiStreamIds"));
  assert.ok(!app.includes("renderMultiStream"));
  assert.ok(!app.includes("multi_stream_get"));
  assert.ok(!app.includes("multi_stream_save"));
  assert.ok(!app.includes("app-multistream"));
});

test("server scopes channel deletion to the authenticated owner", () => {
  assert.ok(edge.includes('channels?id=eq." + encodeURIComponent(body.id) + "&owner_kick_id=eq." + encodeURIComponent(ownerId)'));
  assert.ok(!edge.includes("streamhub_multistream_preferences"));
});

test("channel state is deleted automatically with its own channel", () => {
  assert.ok(migration.toLowerCase().includes("foreign key (channel_id)"));
  assert.ok(migration.toLowerCase().includes("references public.channels (id)"));
  assert.ok(migration.toLowerCase().includes("on delete cascade"));
});
