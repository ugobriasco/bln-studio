// SPDX-License-Identifier: GPL-3.0-only
// The updater without a Mac: which build it picks, what it refuses, the swap; and the versions CI gives.
// (test/update.mac.js updates the real app, on a Mac)
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { newest, stuck, updater } from "../electron/update.js";
import { versionOf } from "../scripts/version.js";

const ZIP = Buffer.from("a new app"), U = "https://x/o/r/releases/";
const feed = (build, version, tag, more) => ({ build, version, tag, files: { arm64: { name: "a.zip", size: ZIP.length, sha256: createHash("sha256").update(ZIP).digest("hex"), ...more } } });
function setup(t, feeds) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "bln-update-")), bundle = path.join(root, "BLN Studio.app"), dir = path.join(root, "updates"), asked = [], told = [];
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(bundle); fs.writeFileSync(path.join(bundle, "v"), "old");
  const s = { bundle, dir, asked, told, feeds, channelFile: path.join(root, "channel"), inApp: () => fs.readFileSync(path.join(bundle, "v"), "utf8") };
  const fetch = async (url) => {
    asked.push(url); const f = feeds[/main-build/.test(url) ? "main" : "release"];
    return !f ? new Response("", { status: 404 }) : new Response(url.endsWith("a.zip") ? ZIP : JSON.stringify(f));
  };
  const unpackWith = async (zip, to) => { const app = path.join(to, "BLN Studio.app"); fs.mkdirSync(app, { recursive: true }); fs.copyFileSync(zip, path.join(app, "v")); return app; };
  const make = (more) => updater({ fetch, updates: U, build: 10, id: "x", bundle, dir, channelFile: s.channelFile, dev: true, arch: "arm64", tell: (s) => told.push(s.step), unpackWith, ...more });
  return Object.assign(s, { make });
}

test("the newest build, by its number", () => {
  const a = feed(12, "0.0.1-abc", "main-build"), b = feed(13, "0.0.2", "v0.0.2");
  assert.equal(newest([a, b], 10, "arm64"), b);
  assert.equal(newest([null, a], 12, "arm64"), null);
  assert.equal(newest([a], 10, "x64"), null);
});
test("fetched, then in the app's place as it quits; the old one gone at the next start", async (t) => {
  const s = setup(t, { main: feed(12, "0.0.1-abc", "main-build") }), up = s.make();
  await up.check();
  assert.deepEqual(up.state(), { step: "ready", version: "0.0.1-abc", error: "", channel: "dev" });
  assert.deepEqual(s.told, ["checking", "downloading", "ready"]);
  assert.equal(s.asked.at(-1), U + "download/main-build/a.zip");
  assert.equal(s.inApp(), "old"); assert.ok(up.install()); assert.equal(s.inApp(), "a new app");
  s.make(); assert.deepEqual(fs.readdirSync(s.dir), []);
});
test("a newer one while one is ready takes its place", async (t) => {
  const s = setup(t, { main: feed(12, "0.0.1-abc", "main-build") }), up = s.make();
  await up.check(); s.feeds.release = feed(13, "0.0.2", "v0.0.2"); await up.check();
  assert.equal(up.state().version, "0.0.2"); assert.deepEqual(fs.readdirSync(s.dir), ["13"]); assert.ok(up.install());
});
test("nothing newer: nothing happens", async (t) => {
  const s = setup(t, { main: feed(10, "0.0.1-abc", "main-build") }), up = s.make();
  await up.check(); assert.deepEqual(up.state(), { step: "", version: "", error: "", channel: "dev" }); assert.ok(!up.install()); assert.equal(s.inApp(), "old");
});
test("a damaged download is refused", async (t) => {
  const s = setup(t, { main: feed(12, "0.0.1-abc", "main-build", { sha256: "00" }) }), up = s.make();
  await up.check(); assert.match(up.state().error, /damaged/); assert.ok(!up.install()); assert.deepEqual(fs.readdirSync(s.dir), []);
});
test("a swap that fails leaves the app, says why at the next start, and doesn't fetch again until asked", async (t) => {
  const s = setup(t, { main: feed(12, "0.0.1-abc", "main-build") }), up = s.make();
  await up.check(); fs.rmSync(path.join(s.dir, "12"), { recursive: true });
  assert.ok(!up.install()); assert.equal(s.inApp(), "old");
  const again = s.make(), n = s.asked.length; await again.check();
  assert.match(again.state().error, /could not replace/); assert.equal(s.asked.filter((u) => u.endsWith("a.zip")).length, 1); assert.ok(s.asked.length > n);
  await again.check(true); assert.equal(again.state().step, "ready");
});
test("the releases only: main's builds aren't looked at, and one that was ready is dropped", async (t) => {
  const s = setup(t, { main: feed(14, "0.0.2-abc", "main-build"), release: feed(13, "0.0.2", "v0.0.2") }), up = s.make();
  await up.check(); assert.equal(up.state().version, "0.0.2-abc");
  await up.setChannel("releases"); assert.deepEqual(up.state(), { step: "ready", version: "0.0.2", error: "", channel: "releases" });
  assert.deepEqual(fs.readdirSync(s.dir), ["13"]);
  const n = s.asked.length, again = s.make(); await again.check();
  assert.equal(again.state().version, "0.0.2", "kept at the next start"); assert.ok(s.asked.slice(n).every((u) => !u.includes("main-build")));
  await again.setChannel("dev"); assert.equal(again.state().version, "0.0.2-abc");
  await again.setChannel("toString"); assert.equal(again.state().channel, "dev");
});
test("until it's chosen: the kind of build it was when first opened", (t) => {
  const s = setup(t, {}); assert.equal(s.make({ dev: false }).state().channel, "releases");
  assert.equal(s.make({ dev: true }).state().channel, "releases", "and it stays that");
});
test("an app opened from the .dmg says to move it", () => { assert.match(stuck("/Volumes/BLN Studio/BLN Studio.app"), /Applications/); });

test("versions: a tag's own, main's after the last release", () => {
  const git = (commit, tag) => (cmd) => { if (cmd === "describe" && !tag) throw new Error("no names"); return { "rev-parse": commit, "rev-list": "40", describe: tag }[cmd]; };
  assert.deepEqual(versionOf("refs/tags/v0.0.2", git("abc1234def", "")), { version: "0.0.2", tag: "v0.0.2", build: 81, commit: "abc1234def" });
  assert.deepEqual(versionOf("refs/heads/main", git("abc1234def", "v0.0.1")), { version: "0.0.1-abc1234", tag: "main-build", build: 80, commit: "abc1234def" });
  assert.equal(versionOf("", git("01234567ab", "")).version, "0.0.0-01234567a");
});
