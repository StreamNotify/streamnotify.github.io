const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const source = fs.readFileSync("app.js", "utf8");
const parseMatch = source.match(/function parseStreamUptime\(value\) \{[\s\S]*?\n\}/);
const formatMatch = source.match(/function formatStreamDuration\(totalSeconds\) \{[\s\S]*?\n\}/);
assert.ok(parseMatch, "parseStreamUptime must exist");
assert.ok(formatMatch, "formatStreamDuration must exist");
const context = {};
vm.runInNewContext(parseMatch[0] + "
this.parse = parseStreamUptime;", context);
vm.runInNewContext(formatMatch[0] + "
this.format = formatStreamDuration;", context);
assert.equal(context.parse("1 day, 2 hours, 3 minutes, 4 seconds"), 93784);
assert.equal(context.parse("2 hours, 5 minutes"), 7500);
assert.equal(context.parse("STREAMHUB_OFFLINE"), null);
assert.equal(context.format(93784), "26:03:04");
assert.equal(context.format(0), "00:00:00");
console.log("Stream duration helper tests passed.");
