import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const appFiles = await Promise.all([
  readFile(new URL("../app.js", import.meta.url), "utf8"),
  readFile(new URL("../app-stream-players.js", import.meta.url), "utf8"),
  readFile(new URL("../app-clips.js", import.meta.url), "utf8"),
  readFile(new URL("../app-views.js", import.meta.url), "utf8"),
  readFile(new URL("../app-stream-status.js", import.meta.url), "utf8"),
  readFile(new URL("../app-channel-management.js", import.meta.url), "utf8"),
  readFile(new URL("../app-notifications.js", import.meta.url), "utf8"),
  readFile(new URL("../app-kick-auth.js", import.meta.url), "utf8")
]);
const app = appFiles.join("\n");
const edge = await readFile(new URL("../supabase/functions/kick-auth/index.ts", import.meta.url), "utf8");
const migration = await readFile(new URL("../supabase/migrations/20261226203000_streamhub_multistream_preferences.sql", import.meta.url), "utf8");

test("Kick login persists across browser tabs and restarts", () => {
  assert.match(app, /localStorage\.getItem\(KICK_SESSION_KEY\)/);
  assert.match(app, /localStorage\.setItem\(KICK_SESSION_KEY/);
  assert.match(app, /localStorage\.removeItem\(KICK_SESSION_KEY/);
  assert.doesNotMatch(app, /sessionStorage\.(?:getItem|setItem|removeItem)\(KICK_SESSION_KEY/);
  assert.match(app, /sessionStorage\.setItem\("streamhub\.kick\.verifier"/);
  assert.match(app, /sessionStorage\.setItem\("streamhub\.kick\.state"/);
  assert.doesNotMatch(app, /migrateLegacy|LEGACY_MULTI_STREAM_KEY/);
});

test("inline streamer player URLs are generated for supported platforms", () => {
  assert.match(app, /expandedStreamId/);
  assert.match(appFiles[1], /player\.twitch\.tv/);
  assert.match(appFiles[1], /player\.kick\.com/);
  assert.doesNotMatch(app, /multiStreamIds|renderMultiStream|multi_stream_get|multi_stream_save|app-multistream/);
});

test("server validates channel ownership", () => {
  assert.match(edge, /чужой или удалённый канал/);
  assert.match(edge, /streamhub_multistream_preferences\?on_conflict=owner_kick_id/);
});

test("multistream table is private and RLS protected", () => {
  assert.match(migration, /enable row level security/i);
  assert.match(migration, /revoke all/i);
  assert.match(migration, /owner_kick_id text primary key/i);
  assert.match(migration, /channel_ids uuid\[\]/i);
});
