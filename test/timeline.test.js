// SPDX-License-Identifier: GPL-3.0-only
// The timeline's sums (src/studio/timeline.js), on a ready-made song.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import * as M from "../src/studio/model.js";
import * as T from "../src/studio/timeline.js";
import { ROOT } from "./bln1.js";

const song = () => M.openSet(new Uint8Array(fs.readFileSync(path.join(ROOT, "public/sets/berlin-1.bln1")))).pieces[0];
const events = (...bars) => bars.map((n, i) => ({ how: "mine", r: i, q: 1, x: 0, slot: i, bars: n }));
const at = (l) => l.map((i) => `${i.s}+${i.len}`).join(" ");

test("the chords along the bars", () => {
  assert.deepEqual(T.lay([], 0), { total: 8, blocks: [{ a: 0, b: 8, i: 0 }] });
  assert.equal(T.lay(events(1, 1), 2).total, 8);   // twice, to fill 8
  assert.deepEqual(T.lay(events(1, 2, 1), 2).blocks, [{ a: 0, b: 2, i: 0 }, { a: 2, b: 6, i: 1 }, { a: 6, b: 8, i: 2 }]);
  assert.equal(T.lay(events(1, 1, 1), 2).total, 12);   // (6 bars twice: a part's 4 go into it)
  assert.equal(T.shownAt([{ a: 0, b: 4 }, { a: 4, b: 8 }], 5, 0), 1);   // (a chord held past its end)
});
test("a part's notes, cut and repeated", () => {
  const l = [{ s: 0, len: 4, x: 1 }, { s: 14, len: 4, x: 2 }];
  assert.equal(at(T.cut(l, 2, 0, 1)), "0+4 14+2");
  assert.equal(at(T.cut(l, 2, 2, 2)), "0+4 14+4");
  assert.equal(at(T.cut(l, 1, 0, 2)), "0+4 14+4 16+4 30+2");
});
test("duplicate and clear: bass, drums, synth", () => {
  const p = song();
  M.setNoteList(p, "Bass", [{ s: 0, len: 2, b: 64 }, { s: 18, len: 1, b: 67 }], 2);
  assert.equal(T.duplicate(p, "bass", [0, 2]), 4);
  assert.equal(at(T.items(p, "bass")), "0+2 18+1 32+2 50+1");
  assert.throws(() => T.duplicate(p, "bass", [2, 4]), /4 bars at most/);
  assert.equal(T.clear(p, "bass", [1, 2]), true);
  assert.equal(at(T.items(p, "bass")), "0+2 32+2 50+1");
  assert.equal(T.clear(p, "bass", [0, 4]), false);
  assert.equal(T.partBars(p, "bass"), 0);
  assert.throws(() => T.clear(p, "bass", [0, 1]), /by itself/);
  M.setDrumBars(p, 1); for (let d = 0; d < 5; d++) for (let s = 0; s < 16; s++) M.setStep(p, d, 0, s, d === 0 && s % 4 === 0 ? 1 : 0);
  assert.equal(T.duplicate(p, "drums", [0, 1]), 2);
  assert.equal(T.items(p, "drums").length, 8);
  M.setRecording(p, { bars: 1, notes: [[3, 2, 60]], sound: {} });
  assert.equal(T.duplicate(p, "synth", [0, 1]), 2);
  assert.deepEqual(M.recording(p).notes, [[3, 2, 60], [19, 2, 60]]);
});
test("a range played round", () => {
  const p = song(), c = { ...T.lay(events(1, 1, 1, 1), 2), events: events(1, 1, 1, 1), walks: false };
  M.setNoteList(p, "Bass", [{ s: 0, len: 1, b: 64 }, { s: 16, len: 1, b: 66 }, { s: 32, len: 1, b: 67 }, { s: 48, len: 1, b: 69 }], 4);
  assert.equal(T.whyNot(p, [2, 4], c), "");
  assert.match(T.whyNot(p, [0, 3], c), /can't hold/);
  assert.match(T.whyNot(p, [1, 3], c), /chord change/);
  const slots = Array.from({ length: 8 }, (_, k) => ["Root", "Kind", "Type"].map((n) => M.T.params.findIndex((q) => q.name === `${n} ${k + 1}`)));
  T.loopSong(p, [2, 6], c, { from: 0, at: 0, slots });
  assert.deepEqual(T.items(p, "bass").map((i) => i.x), [67, 69, 64, 66]);   // (bars 3 4 1 2)
  assert.deepEqual(slots.map((s) => p.par[s[1]] && p.par[s[0]]), [1, 2, 0, 0, 0, 0, 0, 0]);
  assert.equal(M.chordPlay(p), "Loop");
});
