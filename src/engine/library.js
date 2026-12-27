// SPDX-License-Identifier: GPL-3.0-only
// The library (IndexedDB, one store of items: model.js's newItem), the ready-made sets, and the set open: opened, saved,
// downloaded, imported, renamed.
import * as M from "../studio/model.js";
import { ask, bump, edited, onOpen, say, st } from "./state.js";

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
export async function libLoad() { st.lib = (await wait((await items("readonly")).getAll())).sort((a, b) => b.made - a.made); bump(); }
export async function libPut(item) { await wait((await items("readwrite")).put(item)); await libLoad(); }
async function libDel(id) { await wait((await items("readwrite")).delete(id)); await libLoad(); }

export async function readyLoad() {
  try {
    const list = await (await fetch("sets/sets.json")).json();
    st.ready = await Promise.all(list.map(async (o) => ({ id: "ready:" + o.file, name: o.name, about: o.pieces.join(", "), origin: "ready-made", versions: [],
      bytes: new Uint8Array(await (await fetch("sets/" + o.file)).arrayBuffer()) })));
  } catch { st.ready = []; st.readyFailed = true; }
  bump();
}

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
    const mine = st.lib.find((x) => x.id === st.item.id);
    const item = mine ? M.commit(mine, bytes) : { ...M.newItem(bytes, st.item.origin || "ready-made", st.set.name || st.item.name) };
    item.name = st.set.name || item.name;
    await libPut(item);
    if (st.set === set) { st.item = item; if (st.rev === rev) st.dirty = false; }   // (something turned meanwhile: that isn't saved yet)
    say(mine ? `Saved “${item.name}” (version ${item.versions.length + 1}; earlier ones kept).` : `Saved “${item.name}” in your library.`);
  } catch (e) { say(e.message, true); }
}
export function download() {
  if (!st.set) return;
  try {
    const a = document.createElement("a"), url = URL.createObjectURL(new Blob([M.saveSet(st.set)]));
    a.href = url; a.download = `bln-${(st.set.name || "set").replace(/[^A-Za-z0-9]+/g, "-")}.bln1`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (e) { say(e.message, true); }
}
export async function fork(it) {
  try {
    const name = M.fitName((it.name || "Set").slice(0, 9) + " 2"), f = M.fork(it, name);
    await libPut(f);
    openItem(f);
    say(`Forked “${it.name}” as “${name}”: yours to change, save and send.`);
  } catch (e) { say(e.message, true); }
}
export async function remove(it) { if (await ask({ text: `Delete “${it.name}” from your library?`, ok: "Delete" })) await libDel(it.id); }
// .bln1 files, one or many (every set of the web Studio's library, say): the last one read is opened
export async function importFiles(files) {
  let last = null, n = 0;
  const bad = [];
  for (const f of files) {
    try { last = M.newItem(new Uint8Array(await f.arrayBuffer()), `imported from ${f.name}`); await libPut(last); n++; }
    catch (e) { bad.push(`${f.name}: ${e.message}`); }
  }
  if (last) openItem(last);
  if (bad.length) say(`${n ? `${n} imported. ` : ""}Not imported: ${bad.join("; ")}`, true);
  else if (n > 1) say(`${n} sets are in your library.`);
}
export async function renameSet() {
  const t = await ask({ text: "The set's name, as the FM-1 shows it (up to 12 letters)", ok: "Rename", input: st.set.name || "", max: 12 });
  if (typeof t === "string") { st.set.name = M.fitName(t); edited(); }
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
