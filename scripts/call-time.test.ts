import assert from "node:assert/strict";
import test from "node:test";
import { parseCallTime } from "../src/lib/call-time";

test("dot and colon entries produce exact call seconds", () => {
  for (const entry of ["4.19", "4:19", "04:19", " 4.19 ", "4m19s", "259"]) {
    assert.equal(parseCallTime(entry), 259, entry);
  }
});

test("seconds, overflow, hours and invalid entries", () => {
  assert.equal(parseCallTime("5"), 5);
  assert.equal(parseCallTime("1.5"), 65);
  assert.equal(parseCallTime("1:05"), 65);
  assert.equal(parseCallTime("7:89"), 509);
  assert.equal(parseCallTime("7.89"), 509);
  assert.equal(parseCallTime("1:02:30"), 3750);
  assert.equal(parseCallTime(""), 0);
  assert.equal(parseCallTime("abc"), null);
  assert.equal(parseCallTime("4.19.2"), null);
});
