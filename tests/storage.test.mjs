import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const app = await readFile(new URL("../app.js", import.meta.url), "utf8");
const edge = await readFile(new URL("../supabase/functions/kick-auth/index.ts", import.meta.url), "utf8");
const migration = await readFile(new URL("../supabase/migrations/20261226203000_streamhub_multistream_preferences.sql", import.meta.url), "utf8");

test("browser storage is limited to one-time legacy migration and temporary auth", () => {
  assert.doesNotMatch(app, /indexedDB/i);
  assert.doesNotMatch(app, /localStorage\.setItem/i);
  assert.match(app, /localStorage\.getItem\(LEGACY_MULTI_STREAM_KEY\)/);
  assert.match(app, /localStorage\.removeItem\(LEGACY_MULTI_STREAM_KEY\)/);
  assert.match(app, /sessionStorage\.getItem\(KICK_SESSION_KEY\)/);
  assert.match(app, /migrateLegacyKickBrowserState\(\)/);
});

test("multistream settings use Supabase and migrate old selections once", () => {
  assert.match(app, /kickApi\("multi_stream_get"\)/);
  assert.match(app, /kickApi\("multi_stream_save"/);
  assert.match(app, /const LEGACY_MULTI_STREAM_KEY = "streamhub\.multistream\.v1"/);
  assert.doesNotMatch(app, /const MULTI_STREAM_KEY\s*=/);
  assert.match(app, /ownedIds\.has\(id\)/);
  assert.match(edge, /action === "multi_stream_get"/);
  assert.match(edge, /has_preferences: Array\.isArray\(rows\) && rows\.length > 0/);
  assert.match(edge, /action === "multi_stream_save"/);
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
