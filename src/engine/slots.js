// SPDX-License-Identifier: GPL-3.0-only
// The FM-1's 8 slots: what is in them (st.slots, read by device.js) and what will be after the next Sync (st.want), changed
// here as one drags, renames and clears. A slot: null, or { from: the library item it came from (or null), name, bytes }.
//   Sync goes one way, from here to the FM-1: a slot whose set has a newer version in the library gets that one too.
import * as M from "../studio/model.js";
import { act, inLib, freeName, tried } from "./library.js";
import { say, st } from "./state.js";

export const NSLOTS = M.NSETS;
// the format the FM-1 reads: sets are compared as it would hold them
export const formatThere = () => { const f = Math.min(st.dev ? st.dev.info.format : M.FORMAT, M.FORMAT); return M.canWrite(f) ? f : M.FORMAT; };

const prints = new WeakMap();                      // (bytes -> { format: its fingerprint }: read once)
function print(bytes) {
  const f = formatThere(), known = prints.get(bytes) || prints.set(bytes, {}).get(bytes);
  if (!known[f]) { try { known[f] = M.fingerprint(bytes, f); } catch { known[f] = "raw " + bytes.join(); } }   // (one this app can't open: byte by byte)
  return known[f];
}
export const same = (a, b) => a === b || (!!a && !!b && print(a.bytes) === print(b.bytes));
// the library's own of what is in a slot: the one it came from, the same one, or one it is an earlier version of
export function homeOf(w) {
  if (!w) return null;
  const k = print(w.bytes), is = (x) => print(x.bytes) === k;
  return (w.from && inLib(w.from)) || st.lib.find(is) || st.lib.find((x) => x.versions.some(is)) || null;
}
const slotOf = (it) => ({ from: it.id, name: it.name, bytes: it.bytes });

let seen = { key: [], view: null };
// [{ i, is: there now, to: after Sync, home, changed }] (null: not connected, or not read yet)
export function slots() {
  if (!st.slots) return null;
  const key = [st.slots, st.want, st.lib, formatThere()];
  if (key.some((x, i) => x !== seen.key[i])) seen = { key, view: st.want.map((w, i) => {
    const home = homeOf(w), to = home && !same(home, w) ? slotOf(home) : w, is = st.slots[i];
    return { i, is, to, home, changed: !same(is, to) };
  }) };
  return seen.view;
}
export const waiting = () => (slots() || []).filter((x) => x.changed);

// ---------------------------------------------------------------- o: a row, { at: "lib" | "slot", id }
export const itemOf = (o) => (o.at === "slot" ? slots()?.[o.id].to : inLib(o.id)) || null;
export const isSel = (at, id) => !!st.sel && st.sel.at === at && st.sel.id === id;

export function toSlot(o, i) {
  const it = itemOf(o);
  if (!it || (o.at === "slot" && o.id === i)) return;
  act((d) => {
    if (o.at === "slot") [d.want[i], d.want[o.id]] = [d.want[o.id], d.want[i]]; else d.want[i] = slotOf(it);
    d.sel = { at: "slot", id: i };
  }, `“${it.name}” ${o.at === "slot" ? "moves" : "goes"} to slot ${i + 1} at the next Sync.`);
}
// a slot's set copied into the library, above the item before (null: at the end; undefined: on top)
export const toLibrary = (o, before) => tried(() => {
  const it = itemOf(o);
  if (!it) return;
  if (st.lib.some((x) => same(x, it))) { say(`“${it.name}” is in the library already.`); return; }
  const name = freeName(it.name), x = M.newItem(name === M.openSet(it.bytes).name ? it.bytes : M.renamed(it.bytes, name), `read from the FM-1's set ${o.id + 1}`, name);
  act((d) => {
    d.lib.splice(before ? d.lib.findIndex((y) => y.id === before) : before === null ? d.lib.length : 0, 0, x);
    if (name === it.name) d.want[o.id] = { ...it, from: x.id };
    d.sel = { at: "lib", id: x.id };
  }, `“${name}” is in the library.`);
});
export const renameSlot = (i, text) => tried(() => {
  const w = slots()[i].to, name = M.fitName(text);
  if (!text.trim() || name === w.name) return;
  const x = { from: null, name, bytes: M.renamed(w.bytes, name) };
  act((d) => { d.want[i] = x; }, `Renamed “${w.name}” to “${name}” in slot ${i + 1}.`);
});
export const clearSlot = (i) => act((d) => { d.want[i] = null; }, `Slot ${i + 1} is emptied at the next Sync.`);
export const clearAll = () => act((d) => { d.want = d.want.map(() => null); }, "All 8 slots are emptied at the next Sync.");

// ---------------------------------------------------------------- the FM-1 read, or written (device.js)
// what is there now, slot by slot; one with nothing waiting shows it. Undo goes back to what the library was, and no
// further for the slots
export function thereNow(list) {
  st.want = st.want && st.slots ? st.want.map((w, i) => (same(w, st.slots[i]) ? list[i] && { ...list[i], from: list[i].from ?? (w ? w.from : null) } : w)) : list;
  st.slots = list;
  for (const p of st.past) p.want = st.want;
}
let left = null;                                   // (unplugged with changes waiting: they are there again if it comes back the same)
export function unplugged() { left = waiting().length ? { slots: st.slots, want: st.want } : null; st.slots = st.want = null; for (const p of st.past) p.want = null; if (st.sel && st.sel.at === "slot") st.sel = null; }
export function plugged(list) {
  st.slots = st.want = null;
  thereNow(list);
  if (left && left.slots.every((x, i) => same(x, list[i]))) { st.want = left.want; for (const p of st.past) p.want = st.want; }
  left = null;
}
