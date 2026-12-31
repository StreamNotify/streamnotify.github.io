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
  assert.match(app, /localStorage\\.getItem\\(KICK_SESSION_KEY\\)/);
  assert.match(app, /localStorage\\.setItem\\(KICK_SESSION_KEY/);
  assert.match(app, /localStorage\\.removeItem\\(KICK_SESSION_KEY/);
  assert.doesNotMatch(app, /sessionStorage\\.(?:getItem|setItem|removeItem)\\(KICK_SESSION_KEY/);
  assert.match(app, /sessionStorage\\.setItem\\("streamhub\\.kick\\.verifier"/);
  assert.match(app, /sessionStorage\\.setItem\\("streamhub\\.kick\\.state"/);
  assert.doesNotMatch(app, /migrateLegacy|LEGACY_MULTI_STREAM_KEY/);
});

test("inline streamer player URLs are generated for supported platforms", () => {
  assert.match(app, /expandedStreamId/);
  assert.match(appFiles[1], /player\\.twitch\\.tv/);
  assert.match(appFiles[1], /player\\.kick\\.com/);
  assert.doesNotMatch(app, /multiStreamIds|renderMultiStream|multi_stream_get|multi_stream_save|app-multistream/);
});

test("server scopes channel deletion to the authenticated owner", () => {
  assert.ok(edge.includes('channels?id=eq." + encodeURIComponent(body.id) + "&owner_kick_id=eq." + encodeURIComponent(ownerId)'));
  assert.doesNotMatch(edge, /streamhub_multistream_preferences/);
});

test("channel state is deleted automatically with its own channel", () => {
  assert.match(migration, /foreign key \\(channel_id\\)/i);
  assert.match(migration, /references public\\.channels \\(id\\)/i);
  assert.match(migration, /on delete cascade/i);
});
