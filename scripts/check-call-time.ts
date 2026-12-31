/**
 * Checks src/lib/call-time.ts against the backend's own cases
 * (DurationParsingTests in apps/callminutes/tests.py). Run: npm run check:call-time
 */
import assert from "node:assert/strict";
import { durationText, parseDurationToSeconds } from "../src/lib/call-time";

const SAME_AS_BACKEND: [string, number][] = [
  ["4:19", 259],
  ["4.19", 259],
  ["04:19", 259],
  ["4m19s", 259],
  ["259", 259],
  ["1:02:30", 3750],
  ["4.5", 245], // one figure after the dot is seconds: 4 min 05 sec, not 4.5 minutes
  ["", 0],
  ["7.89", 509], // seconds past 59 carry: 8 min 29 sec
  ["7:89", 509],
  ["4m89s", 329],
  ["1:99:99", 9639],
  [" 4:19 ", 259],
  ["4M19S", 259],
  ["0", 0],
  ["4.", 240],
  ["4.195", 259], // only two figures after the dot are read
];

const EXTRAS_HERE: [string, number][] = [
  ["1,30", 90],
  [":45", 45],
  [".7", 7],
  ["4m", 240],
  ["19s", 19],
  ["4m 19s", 259],
];

const UNREADABLE = ["abc", "4:", "4:1a", "1:2:3:4", "-5", "4.5.6", "m", "s", ".", ":", "4 19", "4:-1", "1e3", "4.5m"];

for (const [typed, seconds] of [...SAME_AS_BACKEND, ...EXTRAS_HERE]) {
  assert.equal(parseDurationToSeconds(typed), seconds, `"${typed}" should be ${seconds} seconds`);
}
for (const typed of UNREADABLE) {
  assert.equal(parseDurationToSeconds(typed), null, `"${typed}" should not be read`);
}

assert.equal(durationText(259), "4 min 19 sec");
assert.equal(durationText(509), "8 min 29 sec");
assert.equal(durationText(45), "45 sec");
assert.equal(durationText(0), "0 sec");
assert.equal(durationText(3750), "1 h 2 min 30 sec");
assert.equal(durationText(240), "4 min 0 sec");

console.log(`call-time: ${SAME_AS_BACKEND.length + EXTRAS_HERE.length + UNREADABLE.length + 6} checks passed`);
