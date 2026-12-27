// SPDX-License-Identifier: GPL-3.0-only
// The app updates itself (macOS). The builds aren't signed by an Apple developer account, so Electron's own updater refuses
// them. This one asks GitHub for the newest build, unpacks it beside the library, and swaps it for the app as the app quits.
// Nothing here imports Electron: test/update.test.js runs it in Node.
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { promisify } from "node:util";

const sh = promisify(execFile), FEEDS = ["latest/download/latest.json", "download/main-build/latest.json"];   // (the last release, the last build of main)

// the newest build for this Mac above `build`; null if there is none. (versions of main end in a hash: only `build` orders them)
export const newest = (feeds, build, arch) => feeds.filter((f) => f && Number.isInteger(f.build) && f.build > build && f.files?.[arch])
  .sort((a, b) => b.build - a.build)[0] || null;

// why the app at `bundle` can't be replaced, or ""
export function stuck(bundle) {
  if (bundle.startsWith("/Volumes/") || bundle.includes("/AppTranslocation/")) return "Move BLN Studio into the Applications folder first, and open it from there.";
  try { for (const p of [path.dirname(bundle), bundle]) fs.accessSync(p, fs.constants.W_OK); return ""; }
  catch { return `This user may not change ${path.dirname(bundle)}.`; }
}

export function swap(bundle, fresh, old) {
  fs.rmSync(old, { recursive: true, force: true });
  fs.renameSync(bundle, old);
  try { fs.renameSync(fresh, bundle); } catch (e) { fs.renameSync(old, bundle); throw e; }
}

export async function download(fetch, url, { sha256, size }, to) {
  const r = await fetch(url, { signal: AbortSignal.timeout(30 * 60e3) });
  if (!r.ok) throw new Error(`The download answered ${r.status}.`);
  const hash = createHash("sha256"); let n = 0;
  await pipeline(Readable.fromWeb(r.body), async function* (chunks) { for await (const c of chunks) { hash.update(c); n += c.length; yield c; } }, fs.createWriteStream(to));
  if (n !== size || hash.digest("hex") !== sha256) throw new Error("The download arrived damaged.");
}

async function unpack(zip, dir, { id, version }) {
  await sh("/usr/bin/ditto", ["-x", "-k", zip, dir]);
  const name = fs.readdirSync(dir).find((x) => x.endsWith(".app")), app = path.join(dir, name || "");
  if (!name) throw new Error("There is no app in the download.");
  const plist = async (key) => (await sh("/usr/bin/plutil", ["-extract", key, "raw", path.join(app, "Contents/Info.plist")])).stdout.trim();
  if (await plist("CFBundleIdentifier") !== id || await plist("CFBundleShortVersionString") !== version) throw new Error("The download is another app or version.");
  await sh("/usr/bin/codesign", ["--verify", "--deep", "--strict", app]);
  return app;
}

// updates: where the releases are; build: this app's; bundle: its .app; dir: a folder of the updater's own; tell(state): told of
// each change. State: { step: "" | "checking" | "downloading" | "ready", version, error }
export function updater({ fetch, updates, build, id, bundle, dir, arch = process.arch, tell = () => {}, unpackWith = unpack }) {
  const failed = path.join(dir, "failed.json");
  let state = { step: "", version: "", error: "" }, ready = null, busy = null, bad = null;
  const set = (s) => { state = { ...state, ...s }; tell(state); };
  try { bad = JSON.parse(fs.readFileSync(failed, "utf8")); } catch { /* the last update went well */ }
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });   // (the app before this one, too)
  if (bad) fs.writeFileSync(failed, JSON.stringify(bad));

  const feed = async (at) => {
    const r = await fetch(updates + at, { cache: "no-store", signal: AbortSignal.timeout(20e3) });
    if (r.status === 404) return null;               // (none published yet, or being replaced)
    if (!r.ok) throw new Error(`GitHub answered ${r.status}.`);
    return r.json();
  };
  async function look(asked) {
    const back = ready ? { step: "ready", version: ready.version } : { step: "", version: "" };
    let tmp = "";
    try {
      const why = stuck(bundle); if (why) throw new Error(why);
      set({ step: ready ? "ready" : "checking", error: "" });
      const f = newest(await Promise.all(FEEDS.map(feed)), ready ? ready.build : build, arch);
      if (!f) return set(back);
      if (bad && bad.build === f.build && !asked) throw new Error(bad.why);   // (it couldn't be put in place: not fetched again and again)
      if (!ready) set({ step: "downloading", version: f.version });
      tmp = path.join(dir, String(f.build)); fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp);
      const zip = path.join(tmp, "update.zip"), file = f.files[arch];
      await download(fetch, `${updates}download/${f.tag}/${file.name}`, file, zip);
      const app = await unpackWith(zip, path.join(tmp, "app"), { id, version: f.version });
      fs.rmSync(zip);
      const before = ready; ready = { app, build: f.build, version: f.version };
      if (before) fs.rmSync(path.join(dir, String(before.build)), { recursive: true, force: true });
      set({ step: "ready", version: f.version });
    } catch (e) {
      if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
      set({ ...back, error: e.message });
    }
  }
  return {
    state: () => state,
    check: (asked = false) => (busy ||= look(asked).finally(() => { busy = null; })),
    // as the app quits: the new one in its place. False if there is none, or it couldn't be
    install() {
      if (!ready) return false;
      try { swap(bundle, ready.app, path.join(dir, "old.app")); fs.rmSync(failed, { force: true }); return true; }
      catch (e) { fs.writeFileSync(failed, JSON.stringify({ build: ready.build, why: `The update could not replace the app: ${e.message}` })); return false; }
    },
  };
}
