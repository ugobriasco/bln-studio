// SPDX-License-Identifier: GPL-3.0-only
// The library (IndexedDB, one store of items: model.js's newItem; their order beside it), and the set open: opened, saved,
// renamed. The ready-made sets are put in it once, and are sets like any other from there (Ugo, 2026-12-27). What's done
// to the library or the FM-1's slots goes through act(), so Undo takes it back.
import * as M from "../studio/model.js";
import { bump, edited, onOpen, say, st } from "./state.js";

const DB = "bln-studio", STORE = "items";
const wait = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
let opened = null;
function db() {
  if (!opened) {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "id" });
    opened = wait(r);
  }
  return opened;
}
const items = async (mode) => (await db()).transaction(STORE, mode).objectStore(STORE);
const ORDER = "bln-library";                       // { order: [id], had: [the ready-made sets put in so far] }
const kept = () => { try { return { order: [], had: [], ...JSON.parse(localStorage.getItem(ORDER)) }; } catch { return { order: [], had: [] }; } };
const keepOrder = (more = {}) => localStorage.setItem(ORDER, JSON.stringify({ ...kept(), order: st.lib.map((x) => x.id), ...more }));

const fromReady = (r) => ({ ...r, kind: "set", made: Date.now() });
export async function libLoad() {
  const { order, had } = kept(), at = (x) => order.indexOf(x.id);    // (-1, on top: one it doesn't know)
  st.ready = await readyLoad();
  const all = (await wait((await items("readonly")).getAll())).sort((a, b) => at(a) - at(b) || b.made - a.made);
  const add = st.ready.filter((r) => !had.includes(r.id) && !all.some((x) => x.id === r.id)).map(fromReady);
  st.lib = all;
  await keep([...all, ...add]);
  keepOrder({ had: [...new Set([...had, ...st.ready.map((r) => r.id)])] });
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
// st.lib is a new array of the same items (an item changed is a new object): what differs is written
let writing = Promise.resolve();
function keep(lib) {
  const was = st.lib;
  st.lib = lib;
  keepOrder();
  const p = writing.then(async () => {
    const s = await items("readwrite");
    for (const x of lib) if (!was.includes(x)) s.put(x);
    for (const x of was) if (!lib.some((y) => y.id === x.id)) s.delete(x.id);
    await new Promise((res, rej) => { s.transaction.oncomplete = res; s.transaction.onabort = () => rej(s.transaction.error); });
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
// f changes a copy of { lib, want, sel }; msg says what was done
export function act(f, msg) {
  const { lib, want, sel } = st, d = { lib: [...lib], want: want && [...want], sel };
  f(d);
  st.past = [...st.past, { lib, want, sel, msg }].slice(-50);
  put(d); say(msg);
}
function put({ lib, want, sel }) {
  const was = st.lib;
  Object.assign(st, { want, sel });
  if (lib.length !== was.length || lib.some((x, i) => x !== was[i])) { keep(lib).catch(notKept); follow(was); }
}
export function undo() {
  const p = st.past[st.past.length - 1];
  if (!p) return;
  st.past = st.past.slice(0, -1);
  put(p); say(`Undone: ${p.msg}`);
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
    st.set = M.openSet(item.bytes);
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
    for (const p of st.past) p.lib = into(p.lib);  // (Undo never takes back what was saved)
    st.item = item;
    await keep(into(st.lib));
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
