// SPDX-License-Identifier: GPL-3.0-only
// The library's songs (src/studio/songs.js): taken from every set, brought up to date by a set saved, put into another.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import * as M from "../src/studio/model.js";
import * as S from "../src/studio/songs.js";
import { ROOT } from "./bln1.js";

const ready = (f) => M.newItem(new Uint8Array(fs.readFileSync(path.join(ROOT, "public/sets", f))), "ready-made");
const A = ready("berlin-1.bln1"), B = ready("berlin-2.bln1"), names = (x) => M.openSet(x.bytes).pieces.map((p) => p.name);
const opened = (it) => { const s = M.openSet(it.bytes); S.mark(s); return s; };

test("every set's songs, once each", () => {
  const all = S.missing([], [A, B, A]);
  assert.deepEqual(all.map((s) => s.name).sort(), [...names(A), ...names(B)].sort());
  assert.equal(new Set(all.map((s) => s.name)).size, all.length);
  assert.deepEqual(S.missing(all, [A, B]), []);
  assert.deepEqual(S.setsWith(all[0], [A, B]), [A]);
  assert.ok(all.every((s) => M.openSet(s.bytes).pieces.length === 1 && s.kind === "song"));
});
test("a set saved: its changed songs are new versions of the library's, the rest left alone", () => {
  let all = S.missing([], [A]);
  const set = opened(A), first = all[0];
  assert.deepEqual(S.savedSongs(all, set), []);
  M.setPar(set.pieces[0], M.PAR.TEMPO, 99); M.setRecording(set.pieces[1], { bars: 1, notes: [[0, 1, 60]] });
  const out = S.savedSongs(all, set);
  assert.deepEqual(out.map((s) => [s.id, s.name, s.versions.length]), [first, all[1]].map((s) => [s.id, s.name, 1]));
  all = S.withThese(all, out);
  assert.equal(M.openSet(all[0].bytes).pieces[0].par[M.PAR.TEMPO], 99);
  assert.equal(S.known(all, S.print(M.openSet(A.bytes).pieces[0])).id, first.id, "a set with the version before still knows it");
  const other = opened(A); M.setPar(other.pieces[0], M.PAR.TEMPO, 101);
  assert.equal(S.savedSongs(all, other)[0].id, first.id);
});
test("renamed in the library it keeps that name; deleted, it comes back only when changed; twice in a set, two songs", () => {
  const all = S.missing([], [A]), mine = [S.renamedSong(all[0], "Mine"), ...all.slice(1)], set = opened(A);
  M.setPar(set.pieces[0], M.PAR.TEMPO, 99);
  assert.equal(S.savedSongs(mine, set)[0].name, "Mine");
  set.pieces[0].name = "Other"; assert.equal(S.savedSongs(mine, set)[0].name, "Other");
  assert.equal(S.savedSongs(all.slice(1), set)[0].id === all[0].id, false);
  assert.deepEqual(S.savedSongs(all.slice(1), opened(A)), []);
  const twice = opened(A), copy = S.copyOf(all[0]); twice.pieces[1] = copy; M.setPar(copy, M.PAR.TEMPO, 98);
  const out = S.savedSongs(all, twice);
  assert.equal(out.length, 1); assert.notEqual(out[0].id, all[0].id, "the one left as it was keeps the library's");
});
test("into a set: a copy, 8 at most", () => {
  const [s] = S.missing([], [B]); let bytes = M.freshSet(A.bytes, "New set");
  for (let k = 1; k < 8; k++) bytes = S.withSong(bytes, S.copyOf(s), "New set");
  const set = M.openSet(bytes);
  assert.equal(set.pieces.length, 8); assert.equal(set.pieces[7].name, s.name); assert.deepEqual(set.pieces[7].par, M.openSet(s.bytes).pieces[0].par);
  assert.ok(M.forFm1(set).length <= M.FRAME);
  assert.throws(() => S.withSong(bytes, S.copyOf(s), "New set"), /full/);
});
