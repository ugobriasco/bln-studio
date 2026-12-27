// SPDX-License-Identifier: GPL-3.0-only
// Clips without the app: taken from a song and put into another (src/studio/clips.js), notes of more than a bar in a set's
// file (model.js), what was heard made a clip, and their files on the disk (electron/library.js).
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { library } from "../electron/library.js";
import * as C from "../src/studio/clips.js";
import * as M from "../src/studio/model.js";
import { ROOT } from "./bln1.js";

const open = () => M.openSet(new Uint8Array(fs.readFileSync(path.join(ROOT, "public/sets/hauptraum.bln1"))));
const again = (set) => M.openSet(M.saveSet(set)), P = (n) => M.T.params.findIndex((q) => q.name === n);
const song = (root) => { const p = open().pieces[0]; p.par[M.PAR.ROOT] = root; return p; };

test("drums: a song's, in another song, the same steps and accents", () => {
  const a = song(0), b = song(5);
  M.setDrumBars(a, 2); M.setStep(a, 3, 1, 5, 2); M.setStep(a, 4, 0, 4, 0);
  const c = C.clipOfSong(a, "drums");
  assert.equal(c.bars, 2); assert.equal(c.lanes[3][21], "X");
  C.putClip(b, c, "drums");
  assert.deepEqual(C.clipOfSong(b, "drums"), c);
  assert.equal(b.par[M.PAR.KIT], song(5).par[M.PAR.KIT]);
  assert.equal(C.clipOfSong({ ...a, par: a.par.map((v, i) => (i === M.PAR.DRUM_PLAY ? 0 : v)) }, "drums"), null);
});
test("chords: moved to the song's key, held as long, struck as written", () => {
  const c = C.readClip({ id: "x", kind: "chords", name: "Night drive", key: 9, chords: [{ r: 9, q: 2, x: 0, n: 2 }, { r: 5, q: 1, x: 3, n: 1 }, { r: 7, q: 1, x: 0, n: 2 }], hits: "..x...X...x..x.." });
  const p = song(2);
  assert.match(C.putClip(p, c, "chord"), /key/);
  assert.equal(M.chordPlay(p), "Loop");
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((k) => [p.par[P(`Root ${k}`)], p.par[P(`Kind ${k}`)]]), [[2, 2], [0, 0], [10, 1], [0, 1], [0, 1], [0, 0]]);
  const back = C.clipOfSong(p, "chord");
  assert.deepEqual(back.chords.map((x) => [x.r, x.q, x.x, x.n]), [[2, 2, 0, 2], [10, 1, 3, 1], [0, 1, 0, 2]]);
  assert.equal(back.hits, c.hits); assert.equal(back.key, 2);
  C.putClip(p, { ...c, chords: [c.chords[0]], hits: "" }, "chord");
  assert.equal(M.chordPlay(p), "Hold"); assert.ok(!M.written(p, "Chord"));
});
test("notes: 4 bars of pings and bass in a song, in its file, not for the FM-1", () => {
  const c = { kind: "notes", bars: 4, notes: [[0, 2, 0], [0, 2, 7], [14, 6, 3], [40, 1, -2], [63, 1, 12]] }, set = open(), p = set.pieces[0];
  assert.match(C.putClip(p, c, "pings"), /highest/);
  assert.equal(C.putClip(p, { ...c, notes: c.notes.slice(1) }, "bass"), "");
  const q = again(set).pieces[0];
  for (const t of ["pings", "bass"]) assert.deepEqual(C.clipOfSong(q, t), { kind: "notes", bars: 4, notes: c.notes.slice(1), from: t });
  const there = M.openSet(M.forFm1(set)).pieces[0];
  assert.deepEqual(C.clipOfSong(there, "bass"), { kind: "notes", bars: 1, notes: [[0, 2, 7], [14, 2, 3]], from: "bass" });
  const left = M.checkSet(M.saveSet(set), M.FORMAT).left;
  assert.ok(left.some((x) => /its pings after the first bar \(4 bars here\)/.test(x)) && left.some((x) => /its bass after/.test(x)) && !left.some((x) => /: pings|: bass/.test(x)));
  M.setNoteBars(p, "Bass", 2); assert.deepEqual(M.noteList(p, "Bass").map((n) => [n.s, n.len]), [[0, 2], [14, 6]]);
  M.clearNotes(p, "Bass"); assert.ok(!M.written(p, "Bass") && !("bass" in p.studio));
});
test("notes: a synth recording, there and back, in another key; its sound the song's own", () => {
  const a = song(9), b = song(0), sound = { cut: 33 };
  M.setRecording(a, { bars: 2, notes: [[0, 4, 57], [0, 4, 64], [20, 2, 69]], sound: { cut: 80 } }); M.setRecording(b, { bars: 1, notes: [[0, 1, 60]], sound });
  const c = C.clipOfSong(a, "synth");
  assert.deepEqual(c.notes, [[0, 4, 0], [0, 4, 7], [20, 2, 12]]);
  C.putClip(b, c, "synth");
  assert.deepEqual(M.recording(b), { bars: 2, notes: [[0, 4, 60], [0, 4, 67], [20, 2, 72]], sound });
  assert.throws(() => C.putClip(b, c, "drums")); assert.throws(() => C.putClip(b, { ...c, notes: [] }, "bass"));
});
test("heard: the last 4 bars, on their steps; by hand, from the bar it began in", () => {
  const p = song(0), evs = [], on = (t, st, n, x) => evs.push({ t, st, n, x });
  for (let b = 0; b < 6; b++) { for (let s = 0; s < 16; s += 4) on(b * 16 + s, 0x99, 36, 100); on(b * 16 + 2 + b, 0x92, 30, 64 + b); on(b * 16 + 4 + b + .4, 0x82, 30, 0); }
  on(0, 0xb0, 9, 0b10001001); on(64, 0xb0, 5, 0b10010001); on(83.2, 0x9e, 64, 100); on(86.9, 0x8e, 64, 0);
  evs.sort((a, b) => a.t - b.t);
  const d = C.clipHeard(evs, "drums", 96, p); assert.equal(d.bars, 4); assert.equal(d.lanes[0], "x...".repeat(16)); assert.equal(d.lanes[1], ".".repeat(64));
  assert.deepEqual(C.clipHeard(evs, "bass", 96, p).notes, [[4, 2, 2], [21, 2, 3], [38, 2, 4], [55, 2, 5]]);
  assert.equal(C.clipHeard(evs, "bass", 32, p).bars, 2);
  const s = C.clipHeard(evs, "synth", 96, p); assert.equal(s.bars, 1); assert.deepEqual(s.notes, [[3, 4, 4]]);
  assert.deepEqual(C.clipHeard(evs, "chord", 96, p).chords.map((c) => c.r), [9, 5]);
  assert.equal(C.clipHeard(evs, "pings", 96, p), null);
});
test("in its window: steps, bars, a note over another; a file that isn't one", () => {
  let c = { id: "a", name: "N", ...C.freshClip("notes") };
  c = C.putNote(c, [0, 4, 3]); c = C.putNote(c, [2, 1, 3]); c = C.putNote(c, [2, 1, 5]);
  assert.deepEqual(c.notes, [[2, 1, 3], [2, 1, 5]]);
  assert.deepEqual(C.setBars({ ...c, bars: 2, notes: [[14, 6, 0], [20, 1, 0]] }, 1).notes, [[14, 2, 0]]);
  const d = { id: "d", name: "D", ...C.freshClip("drums") };
  assert.equal(C.pressDrum(C.pressDrum(d, 1, 0), 1, 0).lanes[1][0], "X"); assert.equal(C.setBars(d, 4).lanes[0].length, 64);
  for (const bad of [null, {}, { kind: "drums", bars: 1, lanes: ["x"] }, { kind: "notes", bars: 3, notes: [] }, { kind: "chords", chords: [] }]) assert.equal(C.readClip(bad), null);
  for (const k of Object.keys(C.KINDS)) assert.deepEqual(C.readClip({ id: "z", name: "Z", ...C.freshClip(k) }), { id: "z", name: "Z", ...C.freshClip(k) });
  assert.equal(C.freeName("Klettern drums", ["Klettern drums", "Klettern drums 2"]), "Klettern drums 3");
});
test("their files: written, renamed, in order, deleted, and changed by hand", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bln-clips-")), at = (...p) => path.join(dir, ...p), files = () => fs.readdirSync(at("Clips")).sort().join();
  try {
    const one = (id, name, kind = "drums") => ({ id, name, ...C.freshClip(kind) }), a = one("a", "Rolling"), b = one("b", "rolling", "notes"), c = one("c", "A/B: x?", "chords");
    let lib = library(dir);
    assert.deepEqual(lib.load().clips, []);
    lib.clips([a, b, c]); assert.equal(files(), "A-B- x-.json,Rolling.json,rolling (2).json");
    lib = library(dir); assert.deepEqual(lib.load().clips.map(C.readClip), [a, b, c]);
    lib.write({ put: [], del: [], order: [] }); lib = library(dir); assert.deepEqual(lib.load().clips.map((x) => x.id), ["a", "b", "c"]);   // (the sets written: the clips' order stays)
    lib.clips([c, { ...a, name: "Rolling 2" }]); assert.equal(files(), "A-B- x-.json,Rolling 2.json");
    assert.ok(fs.readdirSync(at("Deleted")).some((x) => /rolling\.json$/.test(x)));
    fs.copyFileSync(at("Clips/Rolling 2.json"), at("Clips/Mine.json")); fs.writeFileSync(at("Clips/notes.json"), "no"); fs.writeFileSync(at("Clips/x.json"), "{}");
    lib = library(dir); const got = lib.load().clips.map(C.readClip);
    assert.deepEqual(got.map((x) => x.name).sort(), ["A/B: x?", "Mine", "Rolling 2"]); assert.equal(new Set(got.map((x) => x.id)).size, 3);
    lib.clips([]); assert.equal(files(), "notes.json,x.json");
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
