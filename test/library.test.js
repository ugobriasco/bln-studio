// SPDX-License-Identifier: GPL-3.0-only
// The library's folder (electron/library.js) in Node: what is written is read back, whatever the names; nothing is lost when
// a write stops halfway or library.json is damaged; the user's own files are never written over.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { library } from "../electron/library.js";

const dirs = [];
const fresh = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), "bln-library-")); dirs.push(d); return path.join(d, "BLN Studio"); };
test.after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });
const bytes = (...x) => Uint8Array.from(x), item = (id, name, b = bytes(1, 2, 3), versions = []) => ({ id, name, kind: "set", origin: "test", made: 7, bytes: b, versions });
const sets = (dir) => fs.readdirSync(dir).filter((x) => x.endsWith(".bln1")).sort(), opened = (dir) => { const l = library(dir); return [l, l.load()]; };

test("written, then read back: the sets, their order, their versions", () => {
  const dir = fresh(), [l, was] = opened(dir), a = item("ready:a.bln1", "Freitag", bytes(1), [{ at: 1000, bytes: bytes(9) }, { at: 1001, bytes: bytes(8) }]), b = item("b", "Halle 7", bytes(2));
  assert.deepEqual(was, { sets: [], found: [], had: [], clips: [] });
  l.write({ put: [a, b], order: ["b", "ready:a.bln1"], had: ["ready:a.bln1"] });
  assert.deepEqual(opened(dir)[1], { sets: [b, a], found: [], had: ["ready:a.bln1"], clips: [] });
  assert.deepEqual(sets(dir), ["Freitag.bln1", "Halle 7.bln1"]);
  assert.deepEqual([...fs.readFileSync(path.join(dir, "Freitag.bln1"))], [1]);
});
test("names: any the FM-1 takes, on any system; none twice", () => {
  const dir = fresh(), [l] = opened(dir), all = ["A/B: C?", "../up", "con", "...", "freitag", "Freitag", "Freitag"].map((n, i) => item("i" + i, n, bytes(i)));
  l.write({ put: all, order: all.map((x) => x.id) });
  assert.deepEqual(sets(dir), ["-up.bln1", "A-B- C-.bln1", "Freitag (2).bln1", "Freitag (3).bln1", "Set.bln1", "_con.bln1", "freitag.bln1"]);
  assert.deepEqual(opened(dir)[1].sets, all);
  assert.deepEqual(fs.readdirSync(path.dirname(dir)), ["BLN Studio"]);
});
test("saved, renamed, deleted: the files follow; the deleted one is kept", () => {
  const dir = fresh(), [l] = opened(dir);
  l.write({ put: [item("a", "One", bytes(1))], order: ["a"] });
  l.write({ put: [item("a", "One", bytes(2), [{ at: 5, bytes: bytes(1) }])], order: ["a"] });
  l.write({ put: [item("a", "Two", bytes(3), [{ at: 5, bytes: bytes(1) }, { at: 6, bytes: bytes(2) }])], order: ["a"] });
  assert.deepEqual(sets(dir), ["Two.bln1"]);
  assert.deepEqual(opened(dir)[1].sets[0].versions, [{ at: 5, bytes: bytes(1) }, { at: 6, bytes: bytes(2) }]);
  l.write({ put: [], del: ["a"], order: [] });
  assert.deepEqual([sets(dir), fs.readdirSync(path.join(dir, "Earlier versions")).length, sets(path.join(dir, "Deleted")).length], [[], 0, 1]);
});
test("changed by hand: put there, renamed, replaced, taken away", () => {
  const dir = fresh(), [l] = opened(dir);
  l.write({ put: [item("a", "A", bytes(1)), item("b", "B", bytes(2)), item("c", "C", bytes(3))], order: ["a", "b", "c"] });
  fs.renameSync(path.join(dir, "A.bln1"), path.join(dir, "Moved.bln1")); fs.writeFileSync(path.join(dir, "B.bln1"), bytes(7)); fs.rmSync(path.join(dir, "C.bln1")); fs.writeFileSync(path.join(dir, "New.bln1"), bytes(8));
  const [m, now] = opened(dir);
  assert.deepEqual(now.sets, [item("a", "A", bytes(1)), item("b", "B", bytes(7))]);
  assert.deepEqual(now.found, [{ file: "New.bln1", bytes: bytes(8) }]);
  m.write({ put: [{ ...item("n", "Other name", bytes(8)), file: "New.bln1" }], order: ["n", "a", "b"] });
  assert.deepEqual(sets(dir), ["B.bln1", "Moved.bln1", "New.bln1"]);
  m.write({ put: [item("b", "B", bytes(2))], order: ["n", "a", "b"] });
  assert.deepEqual([...fs.readFileSync(path.join(dir, "B.bln1"))], [2]);
});
test("a file of the user's own is never written over", () => {
  const dir = fresh(), [l] = opened(dir);
  fs.writeFileSync(path.join(dir, "Freitag.bln1"), "mine");
  l.write({ put: [item("a", "Freitag")], order: ["a"] });
  assert.equal(fs.readFileSync(path.join(dir, "Freitag.bln1"), "utf8"), "mine");
  assert.deepEqual(sets(dir), ["Freitag (2).bln1", "Freitag.bln1"]);
});
test("library.json damaged or lost: every set is found again", () => {
  const dir = fresh(), [l] = opened(dir);
  l.write({ put: [item("a", "A", bytes(1)), item("b", "B", bytes(2))], order: ["a", "b"] });
  fs.writeFileSync(path.join(dir, "library.json"), "{ half");
  assert.deepEqual(opened(dir)[1].found.map((x) => x.file).sort(), ["A.bln1", "B.bln1"]);
  assert.ok(fs.readdirSync(dir).some((x) => x.startsWith("library damaged")));
});
test("a write that fails: said, and what was there stays", (t) => {
  const dir = fresh(), [l] = opened(dir);
  l.write({ put: [item("a", "A", bytes(1))], order: ["a"] });
  t.mock.method(fs, "renameSync", () => { throw new Error("disk full"); });
  assert.throws(() => l.write({ put: [item("a", "A", bytes(2)), item("b", "B")], order: ["a", "b"] }), /disk full/);
  t.mock.restoreAll();
  assert.deepEqual(opened(dir)[1].sets, [item("a", "A", bytes(1))]);
  l.write({ put: [item("a", "A", bytes(2)), item("b", "B")], order: ["a", "b"] });
  assert.deepEqual(opened(dir)[1].sets.map((x) => x.name), ["A", "B"]);
});
test("not opened: nothing is written", () => { const dir = fresh(); assert.throws(() => library(dir).write({ put: [], order: [] })); assert.ok(!fs.existsSync(dir)); });
