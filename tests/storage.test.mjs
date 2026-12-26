import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const app = await readFile(new URL("../app.js", import.meta.url), "utf8");
const edge = await readFile(new URL("../supabase/functions/kick-auth/index.ts", import.meta.url), "utf8");
const migration = await readFile(new URL("../supabase/migrations/20261226203000_streamhub_multistream_preferences.sql", import.meta.url), "utf8");
test("no permanent browser storage is used", () => {
  assert.doesNotMatch(app, /localStorage|indexedDB/i);
  assert.match(app, /sessionStorage\.getItem\(KICK_SESSION_KEY\)/);
});
test("multistream settings use Supabase", () => {
  assert.match(app, /kickApi\("multi_stream_get"\)/);
  assert.match(app, /kickApi\("multi_stream_save"/);
  assert.doesNotMatch(app, /MULTI_STREAM_KEY|streamhub\.multistream\.v1/);
  assert.match(edge, /action === "multi_stream_get"/);
  assert.match(edge, /has_preferences: Array\\.isArray\\(rows\\) && rows\\.length > 0/);
  assert.match(edge, /action === "multi_stream_save"/);
  assert.match(app, /ownedIds\\.has\\(id\\)/);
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
