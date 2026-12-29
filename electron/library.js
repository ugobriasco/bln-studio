// SPDX-License-Identifier: GPL-3.0-only
// The library on the computer's disk (Ugo, 2026-12-27): a folder of .bln1 files, one a set, that one can open, copy and back
// up. Beside them library.json (their order and what a .bln1 doesn't say), "Earlier versions", "Deleted", and "Clips": a .json file
// each (src/studio/clips.js), their order in library.json. The songs are a folder like it in this one, "Songs", with its own of all
// that: a .bln1 a song (src/studio/songs.js).
//   All of it is written at once, not awaited (the files are a few KB): quitting never cuts a write short. Each file is written
//   beside its place and then put there, and library.json after the files it names: stopped anywhere, no set is lost.
//   What's done in the folder by hand counts at the next start: a set put there, renamed, replaced or taken away.
// Nothing here imports Electron: test/library.test.js runs it in Node.
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const INDEX = "library.json", OLD = "Earlier versions", GONE = "Deleted", CLIPS = "Clips", EXT = ".bln1", KEEP_GONE = 50, BIG = 1 << 20;
const sum = (b) => createHash("sha256").update(b).digest("hex");
const stamp = (at) => { const d = new Date(at), p = (x) => String(x).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}.${p(d.getMinutes())}.${p(d.getSeconds())}`; };
// a set's name as a file's, on any system
function stem(name) {
  const t = String(name).replace(/[^A-Za-z0-9 .\-'&!+#(),_]/g, "-").replace(/^[ .]+|[ .]+$/g, "").slice(0, 60) || "Set";
  return /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(t) ? "_" + t : t;
}

export function library(dir) {
  const at = (...p) => path.join(dir, ...p);
  const names = (sub = "") => { try { return fs.readdirSync(at(sub), { withFileTypes: true }).filter((e) => e.isFile() && !e.name.startsWith(".")).map((e) => e.name); } catch (e) { if (e.code === "ENOENT") return []; throw e; } };
  function put(file, data) {
    const tmp = path.join(path.dirname(at(file)), `.${path.basename(file)}.tmp`), f = fs.openSync(tmp, "w");
    try { fs.writeFileSync(f, data); fs.fsyncSync(f); } finally { fs.closeSync(f); }
    fs.renameSync(tmp, at(file));
  }
  const drop = (file) => fs.rmSync(at(file), { force: true });
  // a file name nobody has there (macOS and Windows: "a" is "A")
  function free(sub, name, ext = EXT) {
    const taken = new Set(names(sub).map((x) => x.toLowerCase()));
    for (let k = 1; ; k++) { const t = `${stem(name)}${k > 1 ? ` (${k})` : ""}${ext}`; if (!taken.has(t.toLowerCase())) return path.join(sub, t); }
  }
  function index() {
    let text;
    try { text = fs.readFileSync(at(INDEX), "utf8"); } catch (e) { if (e.code === "ENOENT") return { had: [], sets: [] }; throw e; }
    try { const x = JSON.parse(text); if (Array.isArray(x.sets) && Array.isArray(x.had)) return x; } catch { /* below */ }
    fs.renameSync(at(INDEX), at(`library damaged ${stamp(Date.now())}.json`));   // (the sets are all there still, as files put in by hand are)
    return { had: [], sets: [] };
  }
  const read = (file) => { try { return fs.statSync(at(file)).size > BIG ? null : new Uint8Array(fs.readFileSync(at(file))); } catch (e) { if (e.code === "ENOENT") return null; throw e; } };
  let now = null, clips = new Map();               // (library.json as it stands; the clips: id -> { file, text, name })
  const clipText = (c) => JSON.stringify(c, null, 1).replace(/\[\s*(-?\d+),\s*(-?\d+),\s*(-?\d+)\s*\]/g, "[$1, $2, $3]");   // (a note a line)
  function loadClips(order) {
    clips = new Map();
    const at = (id) => { const i = order.indexOf(id); return i < 0 ? -1 : i; }, out = [];
    for (const file of names(CLIPS).filter((x) => x.toLowerCase().endsWith(".json"))) {
      const bytes = read(path.join(CLIPS, file));
      let c;
      try { c = JSON.parse(Buffer.from(bytes).toString("utf8")); } catch { continue; }   // (not one: left alone)
      if (!c || typeof c !== "object" || !["drums", "chords", "notes"].includes(c.kind)) continue;
      const name = path.basename(file, path.extname(file));
      if (typeof c.id !== "string" || !c.id || clips.has(c.id)) c.id = `f${sum(file + sum(bytes)).slice(0, 12)}`;   // (a copy made by hand)
      if (typeof c.name !== "string" || stem(c.name) !== name.replace(/ \(\d+\)$/, "")) c.name = name;              // (or renamed)
      clips.set(c.id, { file, text: Buffer.from(bytes).toString("utf8"), name: c.name });
      out.push(c);
    }
    return out.sort((a, b) => at(a.id) - at(b.id));
  }

  return {
    dir,
    // { sets: [an item (src/studio/model.js's newItem)], found: [{ file, bytes }] (not in library.json), had }
    load() {
      fs.mkdirSync(at(OLD), { recursive: true }); fs.mkdirSync(at(GONE), { recursive: true });
      const { had, sets, clips: order } = index(), files = new Map(names().filter((x) => x.toLowerCase().endsWith(EXT)).map((x) => [x, read(x)]).filter(([, b]) => b));
      const claimed = new Set(sets.map((s) => s.file)), stray = [...files].filter(([f]) => !claimed.has(f)), out = [], kept = [];
      for (const s of sets) {
        if (!files.has(s.file)) {                  // (renamed by hand: the same bytes elsewhere)
          const i = stray.findIndex(([, b]) => sum(b) === s.sum);
          if (i < 0) continue;
          s.file = stray[i][0]; stray.splice(i, 1);
        }
        const versions = s.versions.map((v) => ({ v, bytes: read(path.join(OLD, path.basename(v.file))) })).filter((x) => x.bytes);
        s.versions = versions.map((x) => x.v);
        s.sum = sum(files.get(s.file));            // (another set put in its place by hand)
        kept.push(s);
        out.push({ id: s.id, name: s.name, kind: "set", origin: s.origin, made: s.made, bytes: files.get(s.file), versions: versions.map((x) => ({ at: x.v.at, bytes: x.bytes })) });
      }
      now = { had, sets: kept, clips: Array.isArray(order) ? order : [] };
      return { sets: out, found: stray.map(([file, bytes]) => ({ file, bytes })), had, clips: loadClips(now.clips) };
    },
    // every clip there is, in order: those new or changed are written, those not there any more go to Deleted
    clips(list) {
      if (!now) throw new Error("the library isn't open");
      fs.mkdirSync(at(CLIPS), { recursive: true }); fs.mkdirSync(at(GONE), { recursive: true });
      const next = new Map();
      for (const c of list) {
        const id = String(c.id), name = String(c.name), was = clips.get(id), text = clipText(c), file = was && was.name === name ? was.file : path.basename(free(CLIPS, name, ".json"));
        if (!was || was.text !== text) put(path.join(CLIPS, file), text);
        if (was && was.file !== file) drop(path.join(CLIPS, was.file));
        next.set(id, { file, text, name });
        clips.set(id, next.get(id));
      }
      const gone = [...clips].filter(([id]) => !next.has(id));
      put(INDEX, JSON.stringify(now = { ...now, clips: [...next.keys()] }, null, 1));
      for (const [, c] of gone) try { fs.renameSync(at(CLIPS, c.file), at(free(GONE, `${stamp(Date.now())} ${c.name}`, ".json"))); } catch (e) { if (e.code !== "ENOENT") throw e; }
      clips = next;
      if (gone.length) for (const f of names(GONE).sort().slice(0, -KEEP_GONE)) drop(path.join(GONE, f));
    },
    // put: items new or changed (file: one of those found, that it already is); del: ids; order: every id; had: the ready-made
    // sets put in so far
    write({ put: items = [], del = [], order, had }) {
      if (!now) throw new Error("the library isn't open");
      fs.mkdirSync(at(OLD), { recursive: true }); fs.mkdirSync(at(GONE), { recursive: true });
      const sets = new Map(now.sets.map((s) => [s.id, s])), after = [];
      for (const x of items) {
        const was = sets.get(x.id), bytes = Buffer.from(x.bytes), s = { id: String(x.id), name: String(x.name), origin: String(x.origin), made: +x.made, sum: sum(bytes) };
        s.versions = x.versions.map((v) => {
          const known = was && was.versions.find((o) => o.at === v.at);
          if (known) return known;
          const file = free(OLD, `${was ? was.name : x.name} ${stamp(v.at)}`);
          put(file, Buffer.from(v.bytes));
          return { at: +v.at, file: path.basename(file) };
        });
        const own = was ? was.file : x.file && path.basename(x.file);
        s.file = own && (!was || was.name === s.name) ? own : free("", s.name);
        if (!was || was.sum !== s.sum || was.file !== s.file) put(s.file, bytes);
        if (was && was.file !== s.file) after.push(() => drop(was.file));
        if (was) for (const v of was.versions) if (!s.versions.includes(v)) after.push(() => drop(path.join(OLD, v.file)));
        sets.set(s.id, s);
      }
      for (const id of del) {
        const s = sets.get(id);
        if (!s) continue;
        sets.delete(id);
        after.push(() => { try { fs.renameSync(at(s.file), at(free(GONE, `${stamp(Date.now())} ${s.name}`))); } catch (e) { if (e.code !== "ENOENT") throw e; } });
        for (const v of s.versions) after.push(() => drop(path.join(OLD, v.file)));
      }
      const place = new Map(order.map((id, i) => [id, i]));
      const next = { about: "BLN Studio's library: the order of what is here, and where it came from. The sets, or songs, are the .bln1 files.", had: had || now.had, clips: now.clips,
        sets: [...sets.values()].sort((a, b) => (place.get(a.id) ?? Infinity) - (place.get(b.id) ?? Infinity) || 0) };
      put(INDEX, JSON.stringify(next, null, 1));
      now = next;
      for (const f of after) f();
      if (del.length) for (const f of names(GONE).sort().slice(0, -KEEP_GONE)) drop(path.join(GONE, f));
    },
  };
}
