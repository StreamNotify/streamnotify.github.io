const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const source = fs.readFileSync("app.js", "utf8");
const parseMatch = source.match(/function parseStreamUptime\(value\) \{[\s\S]*?\n\}/);
const formatMatch = source.match(/function formatStreamDuration\(totalSeconds\) \{[\s\S]*?\n\}/);
assert.ok(parseMatch, "parseStreamUptime must exist");
assert.ok(formatMatch, "formatStreamDuration must exist");
const context = {};
vm.runInNewContext(parseMatch[0] + String.fromCharCode(10) + "this.parse = parseStreamUptime;", context);
vm.runInNewContext(formatMatch[0] + String.fromCharCode(10) + "this.format = formatStreamDuration;", context);
assert.equal(context.parse("1 day, 2 hours, 3 minutes, 4 seconds"), 93784);
assert.equal(context.parse("2 hours, 5 minutes"), 7500);
assert.equal(context.parse("STREAMNOTIFY_OFFLINE"), null);
assert.equal(context.format(93784), "26:03:04");
assert.equal(context.format(0), "00:00:00");
console.log("Stream duration helper tests passed.");

const edgeSource = fs.readFileSync("supabase/functions/kick-auth/index.ts", "utf8");
assert.match(edgeSource, /channel\.stream\?\.start_time/);
assert.doesNotMatch(edgeSource, /channel\.stream\?\.start\b/);
console.log("Kick start_time field test passed.");

const pushSource = fs.readFileSync("supabase/functions/streamnotify-push/index.ts", "utf8");
const historyMatch = pushSource.match(/function getStreamHistoryUpdate\([\s\S]*?\n\}/);
assert.ok(historyMatch, "getStreamHistoryUpdate must exist");
const historyContext = {};
vm.runInNewContext(historyMatch[0] + String.fromCharCode(10) + "this.update = getStreamHistoryUpdate;", historyContext);
assert.deepEqual(
  JSON.parse(JSON.stringify(historyContext.update("offline", "online", null, "2026-01-01T00:00:00.000Z", "2026-01-02T00:00:00.000Z"))),
  { last_stream_started_at: "2026-01-02T00:00:00.000Z", last_stream_ended_at: null }
);
assert.deepEqual(
  JSON.parse(JSON.stringify(historyContext.update("online", "offline", "2026-01-01T00:00:00.000Z", null, "2026-01-02T00:00:00.000Z"))),
  { last_stream_started_at: "2026-01-01T00:00:00.000Z", last_stream_ended_at: "2026-01-02T00:00:00.000Z" }
);
assert.deepEqual(
  JSON.parse(JSON.stringify(historyContext.update("offline", "offline", null, "2026-01-01T00:00:00.000Z", "2026-01-02T00:00:00.000Z"))),
  { last_stream_started_at: null, last_stream_ended_at: "2026-01-01T00:00:00.000Z" }
);
assert.match(pushSource, /last_stream_ended_at/);
assert.match(pushSource, /body\.action === "channel_states"/);
console.log("Last stream transition tests passed.");
