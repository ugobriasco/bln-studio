// SPDX-License-Identifier: GPL-3.0-only
// A row dragged in the sidebar: a set, from the list or an FM-1 slot, onto a slot, between two sets, or onto the bin; a song, from
// the library or the open set, into the open set, onto another set, between two of the library's, or onto the bin; a clip onto a lane that takes it, a song, between two clips, or onto the bin; a lane's name into the clips. With the mouse from anywhere on its row, with a finger from its grip. A store of its own: only the sidebar follows it.
//   Where it can be dropped says so itself: data-drop="slot:0" .. "slot:7", "row:<id>", "lib", "bin",
//   "own:<id>", "own" (the library's songs), "clip:<id>", "clips", "lane:<part>" (studio/clips.js's PARTS), "song:<k>" (the open set's).
import { FITS } from "../studio/clips.js";
import { clipById, homeOf, intoSong, intoTip, moveClip, removeClip, takeClip } from "./clips.js";
import { inLib, moveSet, removeSet } from "./library.js";
import { clearSlot, itemOf, slots, toLibrary, toSlot } from "./slots.js";
import { intoSet, movePiece, moveSong, pieceName, removePiece, removeSong, songById, songIntoOpen } from "./songs.js";
import { st, store } from "./state.js";

const moving = store();
let drag = null;                                   // { o, name, x, y, over: { k: "slot" | "lib" | "bin" | "clips" | "lane" | "song" | "into" | "own" | "set", i, part, before } or null }
const show = (d) => { drag = d; moving.bump(); };
export const useDrag = () => { moving.use(); return drag; };

const above = (z, y, list, id) => { const r = z.getBoundingClientRect(), i = list.findIndex((q) => q.id === id) + (y > r.top + r.height / 2 ? 1 : 0); return list[i] ? list[i].id : null; };
function overAt(o, x, y) {
  const z = document.elementFromPoint(x, y)?.closest("[data-drop]");
  if (!z) return null;
  const at = z.dataset.drop.indexOf(":"), k = at < 0 ? z.dataset.drop : z.dataset.drop.slice(0, at), v = z.dataset.drop.slice(at + 1), clip = o.at === "clip" && clipById(o.id);
  if (o.at === "song" || o.at === "piece") {
    if (k === "song") { const r = z.getBoundingClientRect(); return { k: "into", i: +v + (y > r.top + r.height / 2 ? 1 : 0) }; }
    if (k === "row") return o.at === "piece" && st.item.id === v ? null : { k: "set", id: v };
    if (k === "own" && o.at === "song") return { k, before: at < 0 ? null : above(z, y, st.songs, v) };
    return k === "bin" && (o.at === "song" || st.set.pieces.length > 1) ? { k } : null;
  }
  if (k === "own") return null;
  if (k === "clip" || k === "clips") return clip || o.at === "lane" ? { k: "clips", before: k === "clip" ? above(z, y, st.clips, v) : o.at === "lane" ? undefined : null } : null;
  if (k === "lane") return clip && FITS[clip.kind].includes(v) ? { k, part: v } : null;
  if (k === "song") return clip ? { k, i: +v } : null;
  if (o.at === "lane" || (clip && k !== "bin")) return null;
  return k === "row" ? { k: "lib", before: above(z, y, st.lib, v) } : { k, i: +v };
}
function drop(o, z) {
  if (o.at === "song" || o.at === "piece") {
    const s = o.at === "song" && songById(o.id);
    if (z.k === "set") intoSet(o, inLib(z.id)); else if (z.k === "own") moveSong(s, z.before);
    else if (z.k === "into") { if (s) songIntoOpen(s, z.i); else movePiece(o.id, z.i); } else if (s) removeSong(s); else removePiece(o.id);
    return;
  }
  if (o.at === "lane") { takeClip(o.id, z.before); return; }
  if (o.at === "clip") {
    const c = clipById(o.id);
    if (z.k === "bin") removeClip(c); else if (z.k === "clips") moveClip(c, z.before);
    else if (z.k === "lane") intoSong(c, z.part); else intoSong(c, homeOf(c), st.set.pieces[z.i]);
    return;
  }
  if (z.k === "slot") toSlot(o, z.i);
  else if (z.k === "bin") { if (o.at === "slot") clearSlot(o.id); else removeSet(inLib(o.id)); }
  else if (o.at === "slot") toLibrary(o, z.before);
  else if (z.before !== undefined) moveSet(inLib(o.id), z.before);
}
// what is dragged: { name }. o: { at: "lib" | "slot" | "song" | "clip", id }, { at: "piece", id: which of the open set's }, or { at: "lane", id: the part, name }
const thing = (o) => (o.at === "lane" ? o : o.at === "clip" ? clipById(o.id) : o.at === "song" ? songById(o.id) : o.at === "piece" ? st.set.pieces[o.id] && { name: pieceName(o.id) } : itemOf(o));
export function grab(o, e) {
  const it = thing(o);
  if (!it || e.button || e.target.closest("input, [data-act]") || (e.pointerType === "touch" && !e.target.closest("[data-grip]"))) return;
  const row = e.currentTarget, id = e.pointerId, x0 = e.clientX, y0 = e.clientY;
  let live = false, y = y0, x = x0;
  const roll = setInterval(() => {                 // (held at the sidebar's top or bottom edge: it scrolls)
    const box = live && document.querySelector("[data-scroll]"), r = box && box.getBoundingClientRect();
    if (!r || x > r.right) return;
    if (y < r.top + 30) box.scrollTop -= 8; else if (y > r.bottom - 30) box.scrollTop += 8;
  }, 30);
  const move = (ev) => {
    if (ev.pointerId !== id || (!live && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6)) return;
    if (!live) { live = true; row.setPointerCapture(id); }
    y = ev.clientY; x = ev.clientX;
    show({ o, name: it.name, x: ev.clientX, y, over: overAt(o, ev.clientX, y) });
  };
  const stop = () => {
    clearInterval(roll);
    removeEventListener("pointermove", move); removeEventListener("pointerup", end); removeEventListener("pointercancel", stop); removeEventListener("keydown", esc, true);
    if (live) show(null);
  };
  const end = (ev) => {
    if (ev.pointerId !== id) return;
    const z = live ? overAt(o, ev.clientX, ev.clientY) : null;
    stop();
    if (z && thing(o)) drop(o, z);                // (still there: the FM-1 may be unplugged meanwhile)
  };
  const esc = (ev) => { if (ev.key === "Escape" && live) { ev.preventDefault(); ev.stopPropagation(); stop(); } };
  addEventListener("pointermove", move); addEventListener("pointerup", end); addEventListener("pointercancel", stop); addEventListener("keydown", esc, true);
}
// what letting go here does
export function hint({ o, over: z }) {
  if (o.at === "song" || o.at === "piece") {
    if (!z) return o.at === "song" ? "drop in the open set, or on a set" : "move it, or drop on another set";
    if (z.k === "set") return `add to ${inLib(z.id).name}`;
    return z.k === "bin" ? (o.at === "song" ? "delete" : "take it out of the set") : z.k === "into" && o.at === "song" ? `add as song ${z.i + 1}` : "move here";
  }
  if (o.at === "lane") return z ? "keep it as a clip" : "drop in Clips to keep it";
  if (o.at === "clip") {
    const c = clipById(o.id);
    if (!z) return "drop on a lane, or on a song";
    return z.k === "bin" ? "delete" : z.k === "clips" ? "move here" : z.k === "lane" ? intoTip(c, z.part) : intoTip(c, homeOf(c), st.set.pieces[z.i]);
  }
  if (!z) return "drop on a slot or in Sets";
  if (z.k === "bin") return o.at === "slot" ? "empty the slot" : "delete";
  if (z.k === "lib") return o.at === "lib" ? "move here" : "copy to your sets";
  const there = slots()[z.i].to;
  if (o.at === "slot") return z.i === o.id ? "back where it was" : there ? `swap with ${there.name}` : `move to slot ${z.i + 1}`;
  return there ? `replace ${there.name}` : `send to slot ${z.i + 1}`;
}
