// SPDX-License-Identifier: GPL-3.0-only
// REC's loop, fitted to the song's bars (studio/loop.js). Node only.
import assert from "node:assert/strict";
import test from "node:test";
import { fitLoop } from "../src/studio/loop.js";

const ev = (...notes) => notes.flatMap(([t, len, n]) => [{ t, n, on: true }, ...(len ? [{ t: t + len, n, on: false }] : [])]).sort((a, b) => a.t - b.t);

test("two bars, REC a little late: two bars, on the steps they were played on", () => {
  assert.deepEqual(fitLoop(ev([32.3, 1.9, 60], [39.8, 2, 63], [52.1, 3.2, 65]), 66), { bars: 2, notes: [[0, 2, 60], [8, 2, 63], [20, 3, 65]], last: false, full: false });
});
test("a loop goes on where it was played: bar 2 and 3 of the song", () => {
  assert.deepEqual(fitLoop(ev([16, 1, 60], [33, 1, 62]), 48).notes, [[1, 1, 62], [16, 1, 60]]);
});
test("a first note just before the bar isn't lost, nor a bar of its own", () => {
  const near = fitLoop(ev([15.7, 2, 60], [24, 1, 62]), 32); assert.equal(near.bars, 1); assert.deepEqual(near.notes, [[0, 2, 60], [8, 1, 62]]);
  const lead = fitLoop(ev([14, 1, 60], [16, 1, 62]), 32); assert.equal(lead.bars, 1); assert.deepEqual(lead.notes, [[0, 1, 62], [14, 1, 60]]);
});
test("REC before the bar is over, or as the loop began again", () => {
  assert.equal(fitLoop(ev([0, 1, 60], [8, 1, 62]), 12).bars, 1);
  assert.equal(fitLoop(ev([0, 1, 60], [20, 1, 62]), 22).bars, 2);
  const again = fitLoop(ev([0, 1, 60], [8, 1, 62], [16.2, 1, 60]), 18); assert.equal(again.bars, 1); assert.equal(again.notes.length, 2);
});
test("three bars, and more than four", () => {
  assert.equal(fitLoop(ev([0, 1, 60], [40, 1, 62]), 48).bars, 4);
  assert.equal(fitLoop(ev([0, 1, 60], [20, 1, 62]), 48).bars, 2);
  assert.equal(fitLoop(ev([0, 1, 60], [20, 1, 62]), 200).bars, 2);
  const long = fitLoop(ev([0, 1, 60], [32, 1, 62], [90, 1, 64]), 96); assert.ok(long.last); assert.deepEqual(long.notes, [[26, 1, 64], [32, 1, 62]]);
});
test("a note still held at REC lasts to the loop's end; one pitch again cuts it", () => {
  assert.deepEqual(fitLoop(ev([4, 0, 60]), 16).notes, [[4, 12, 60]]);
  assert.deepEqual(fitLoop(ev([0, 6, 60], [4, 1, 60]), 16).notes.map((x) => x[0]), [0, 4]);
});
test("over a loop: its own notes aren't taken for new ones; it stays, repeated under a longer one", () => {
  const old = { bars: 1, notes: [[0, 2, 60]] };
  assert.equal(fitLoop(ev([0, 2, 60], [16, 2, 60]), 32, old), null);
  assert.deepEqual(fitLoop(ev([0, 2, 60], [4.3, 1, 63], [16, 2, 60], [28, 1, 65]), 32, old), { bars: 2, notes: [[0, 2, 60], [4, 1, 63], [16, 2, 60], [28, 1, 65]], last: false, full: false });
  assert.equal(fitLoop(ev([5, 1, 63]), 16, { bars: 4, notes: [[0, 1, 60]] }).bars, 4);
});
test("nothing played; too many notes", () => {
  assert.equal(fitLoop([], 40), null);
  const r = fitLoop(ev(...Array.from({ length: 60 }, (_, i) => [i, 1, 60])), 64); assert.ok(r.full); assert.equal(r.notes.length, 48);
});
