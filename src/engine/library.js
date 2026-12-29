// SPDX-License-Identifier: GPL-3.0-only
// The library, sets and songs (items: model.js's newItem; files in a folder on the disk: electron/library.js), and the set open:
// opened, saved, renamed. Every set's songs are among the library's (studio/songs.js; what one does with them: songs.js). The ready-made sets are put in it once, and are sets like any other from there (Ugo, 2026-12-27). What's done
// to the library or the FM-1's slots goes through act(), so Undo takes it back.
import { readClip } from "../studio/clips.js";
import * as M from "../studio/model.js";
import * as S from "../studio/songs.js";
import { bump, edited, onOpen, partPut, say, st } from "./state.js";
import { closeWindow } from "./windows.js";

// (before the folder, the library was the page's own IndexedDB: brought over once, and left there as it was)
const OLD_DB = "bln-studio", OLD_ORDER = "bln-library", MOVED = "bln-library-moved";
const wait = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
async function before() {
  if (localStorage.getItem(MOVED)) return { sets: [], had: [] };
  const r = indexedDB.open(OLD_DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore("items", { keyPath: "id" });
  const db = await wait(r), sets = await wait(db.transaction("items").objectStore("items").getAll());
  db.close();
  let kept = {};
  try { kept = JSON.parse(localStorage.getItem(OLD_ORDER)) || {}; } catch { /* no order */ }
  const { order = [], had = [] } = kept, at = (x) => order.indexOf(x.id);
  return { sets: sets.sort((a, b) => at(a) - at(b) || b.made - a.made), had };
}

const fromReady = (r) => ({ ...r, kind: "set", made: Date.now() });
export async function libLoad() {
  st.ready = await readyLoad();
  const disk = await window.disk.load(), old = await before(), has = (list, x) => list.some((y) => y.id === x.id);
  st.libDir = disk.dir;
  st.lib = written.lib = disk.sets;
  st.songs = written.songs = disk.songs.sets;
  st.clips = disk.clips.map(readClip).filter(Boolean);
  const found = [];                                // (.bln1 files put in the folder by hand; what isn't a set is left alone)
  for (const { file, bytes } of disk.found) try { found.push({ ...M.newItem(bytes, `found in the folder: ${file}`), file }); } catch { /* not one */ }
  const all = [...found, ...old.sets.filter((x) => !has(disk.sets, x)), ...disk.sets], had = [...new Set([...disk.had, ...old.had])];
  const prints = new Set(found.map((x) => M.fingerprint(x.bytes)));
  const add = st.ready.filter((r) => !had.includes(r.id) && !has(all, r) && !prints.has(M.fingerprint(r.bytes))).map(fromReady);
  await keep([...all, ...add], { had: [...new Set([...had, ...st.ready.map((r) => r.id)])] });
  localStorage.setItem(MOVED, "1");
  // the songs: put in the folder by hand; those of every set, the first time; from then on those of a set new here
  const { found: files, had: filled } = disk.songs, mine = [];
  for (const { file, bytes } of files) { const s = S.songsIn(bytes); if (s.length === 1) mine.push({ ...S.songItem(bytes, s[0].p.name || file.replace(/\.[^.]*$/, ""), `found in the folder: ${file}`, [...mine, ...st.songs]), file }); }
  const have = [...mine, ...st.songs], more = S.missing(have, filled.length ? [...found, ...add] : st.lib);
  if (mine.length || more.length || !filled.length) await keep([...have, ...more], { had: ["all"] }, "songs");
  bump();
}
async function readyLoad() {
  try {
    const list = await (await fetch("sets/sets.json")).json();
    return await Promise.all(list.map(async (o) => ({ id: "ready:" + o.file, name: o.name, origin: "ready-made", versions: [],
      bytes: new Uint8Array(await (await fetch("sets/" + o.file)).arrayBuffer()) })));
  } catch { say("The ready-made sets could not be loaded.", true); return []; }
}

// ---------------------------------------------------------------- the library changed
// st.lib is a new array of the same items (an item changed is a new object): what differs is written to the disk
let writing = Promise.resolve();
const written = { lib: [], songs: [] };            // (the items as the disk has them. A write that failed is made up for by the next)
function keep(list, more = {}, what = "lib") {     // what: "lib", the sets, or "songs"
  st[what] = list;
  const p = writing.then(async () => {
    const was = written[what];
    await window.disk[what === "lib" ? "write" : "songs"]({ put: list.filter((x) => !was.includes(x)), del: was.filter((x) => !list.some((y) => y.id === x.id)).map((x) => x.id), order: list.map((x) => x.id), ...more });
    written[what] = list;
  });
  writing = p.catch(() => {});
  return p;
}
const notKept = (e) => say("Your library could not be written: " + e.message, true);
// renamed there, or that undone: the open set follows, its changes not saved untouched
function follow(was) {
  const now = st.item && st.lib.find((x) => x.id === st.item.id), old = now && was.find((x) => x.id === now.id);
  if (!now) return;
  if (old && old.name !== now.name) { st.set.name = now.name; st.rev++; }
  st.item = now;
}
export function keepClips(list) {
  st.clips = list;
  writing = writing.then(() => window.disk.clips(list)).catch((e) => say("Your clips could not be written: " + e.message, true));
}
// f changes a copy of { lib, songs, clips, want, sel }; msg says what was done; song: a part of the open set's that was changed with it
// ({ p, par: { value: as it was }, studio: { key: as it was } }), or its songs as they were ({ pieces, piece })
export function act(f, msg, song = null) {
  const { lib, songs, clips, want, sel } = st, d = { lib: [...lib], songs: [...songs], clips: [...clips], want: want && [...want], sel };
  f(d);
  d.songs = S.withThese(d.songs, S.missing(d.songs, d.lib.filter((x) => x.origin !== "new" && !lib.some((y) => y.id === x.id))));   // (a set new here brings its songs)
  st.past = [...st.past, { lib, songs, clips, want, sel, msg, song }].slice(-50);
  put(d); say(msg);
}
const differ = (a, b) => a.length !== b.length || a.some((x, i) => x !== b[i]);
function put({ lib, songs, clips, want, sel }) {
  const was = st.lib;
  Object.assign(st, { want, sel });
  if (differ(clips, st.clips)) keepClips(clips);
  if (differ(songs, st.songs)) keep(songs, {}, "songs").catch(notKept);
  if (st.open.clip && !clips.some((c) => c.id === st.clip)) closeWindow("clip");
  if (differ(lib, was)) { keep(lib).catch(notKept); follow(was); }
}
export function undo() {
  const p = st.past[st.past.length - 1];
  if (!p) return;
  st.past = st.past.slice(0, -1);
  put(p);
  if (p.song && p.song.pieces) { st.set.pieces = p.song.pieces; st.piece = p.song.piece; onOpen(); edited(); }
  else if (p.song) {
    const { p: x, par, studio } = p.song;
    for (const [i, v] of Object.entries(par)) x.par[i] = v;
    x.studio = { ...x.studio, ...studio };
    for (const k of Object.keys(studio)) if (studio[k] === undefined) delete x.studio[k];
    partPut(x);
  }
  say(`Undone: ${p.msg}`);
}

export const inLib = (id) => st.lib.find((x) => x.id === id);
export const freeName = (name, lib = st.lib) => M.freeName(name, lib.map((x) => x.name));
const after = (d, id, x) => { d.lib.splice(d.lib.findIndex((y) => y.id === id) + 1, 0, x); d.sel = { at: "lib", id: x.id }; };
export const newSet = () => tried(() => {
  const like = st.ready[0] || st.lib[0], name = freeName("New set"), x = M.newItem(M.freshSet(like.bytes, name), "new", name);
  act((d) => { d.lib.unshift(x); d.sel = { at: "lib", id: x.id }; }, `“${name}” is in the library.`);
});
export const copySet = (it) => tried(() => {
  const name = freeName(it.name), x = M.newItem(M.renamed(it.bytes, name), `copied from ${it.name}`, name);
  act((d) => after(d, it.id, x), `Copied “${it.name}” as “${name}”.`);
});
export const renameSet = (it, text) => tried(() => {
  const name = M.fitName(text);
  if (!text.trim() || name === it.name) return;
  const x = { ...M.commit(it, M.renamed(it.bytes, name)), name };
  act((d) => { d.lib[d.lib.indexOf(it)] = x; }, `Renamed “${it.name}” to “${name}”.`);
});
export const removeSet = (it) => act((d) => { d.lib = d.lib.filter((x) => x !== it); d.sel = null; }, `Deleted “${it.name}”.`);
// before: the item it goes above (null: to the end)
export function moveSet(it, before) {
  const lib = st.lib.filter((x) => x !== it), at = before ? lib.findIndex((x) => x.id === before) : lib.length;
  if (before === it.id || st.lib[st.lib.indexOf(it) + 1]?.id === (before ?? undefined)) return;
  act((d) => { lib.splice(at, 0, it); d.lib = lib; }, `Moved “${it.name}”.`);
}
export const readyGone = () => st.ready.filter((r) => !inLib(r.id));
export const readyBack = () => act((d) => { d.lib.push(...readyGone().map(fromReady)); }, "The ready-made sets are back.");
export function tried(f) { try { return f(); } catch (e) { say(e.message, true); } }

// ---------------------------------------------------------------- the set open
export function openItem(item) {
  try {
    st.set = M.openSet(item.bytes); S.mark(st.set);
    st.past = st.past.filter((x) => !x.song);      // (the songs they changed are gone)
    st.item = item; st.piece = 0; st.dirty = false; st.bar = 0; st.rev++;
    onOpen();
    say(`Opened “${item.name}”.`);
  } catch (e) { say(e.message, true); }
}
export async function save() {
  if (!st.set) return;
  try {
    const set = st.set, bytes = M.saveSet(set), rev = st.rev;
    const mine = inLib(st.item.id), name = set.name || st.item.name;
    const item = mine ? { ...M.commit(mine, bytes), name } : M.newItem(bytes, st.item.origin || "ready-made", name);
    const into = (lib) => (lib.some((x) => x.id === item.id) ? lib.map((x) => (x.id === item.id ? item : x)) : [item, ...lib]);
    const mySongs = S.savedSongs(st.songs, set);
    S.mark(set);
    for (const p of st.past) { p.lib = into(p.lib); p.songs = S.withThese(p.songs, mySongs); }   // (Undo never takes back what was saved)
    st.item = item;
    const kept = keep(into(st.lib));
    if (mySongs.length) await keep(S.withThese(st.songs, mySongs), {}, "songs");
    await kept;
    if (st.set === set && st.rev === rev) st.dirty = false;   // (something turned meanwhile: that isn't saved yet)
    say(mine ? `Saved “${name}” (version ${item.versions.length + 1}; earlier ones kept).` : `Saved “${name}” in your library.`);
  } catch (e) { say(e.message, true); }
}
function toFile(bytes, name) {
  const a = document.createElement("a"), url = URL.createObjectURL(new Blob([bytes]));
  a.href = url; a.download = `bln-${(name || "set").replace(/[^A-Za-z0-9]+/g, "-")}.bln1`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
export const download = () => tried(() => { if (st.set) toFile(M.saveSet(st.set), st.set.name); });   // (the open one, as it is now)
export const exportSet = (it) => toFile(it.bytes, it.name);
// .bln1 files, one or many (every set of the web Studio's library, say): the last one read is opened
export async function importFiles(files) {
  const got = [], bad = [];
  for (const f of files) {
    try { got.unshift(M.newItem(new Uint8Array(await f.arrayBuffer()), `imported from ${f.name}`)); }
    catch (e) { bad.push(`${f.name}: ${e.message}`); }
  }
  const n = got.length;
  if (n) {
    act((d) => { d.lib.unshift(...got); d.sel = { at: "lib", id: got[0].id }; }, n > 1 ? `${n} sets are in your library.` : `“${got[0].name}” is in your library.`);
    if (!st.dirty) openItem(got[0]);
  }
  if (bad.length) say(`${n ? `${n} imported. ` : ""}Not imported: ${bad.join("; ")}`, true);
}
export function renamePiece(k, text) {
  const p = st.set.pieces[k];
  if (text.trim() !== p.name) { p.name = M.fitName(text); edited(); }
}
export function openPiece(k, heard = false) {           // (heard: the emulator is on it already)
  if (st.piece === k || !st.set.pieces[k]) return;
  st.piece = k; st.pn.step = -1; st.recHeld = {};
  onOpen(heard); bump();
}
