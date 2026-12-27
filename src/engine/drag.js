// SPDX-License-Identifier: GPL-3.0-only
// A set dragged in the sidebar: from the library or an FM-1 slot, onto a slot, between two sets of the library, or onto the
// bin. With the mouse from anywhere on its row, with a finger from its grip. A store of its own: only the sidebar follows it.
//   Where it can be dropped says so itself: data-drop="slot:0" .. "slot:7", "row:<id>", "lib", "bin".
import { inLib, moveSet, removeSet } from "./library.js";
import { clearSlot, itemOf, slots, toLibrary, toSlot } from "./slots.js";
import { st, store } from "./state.js";

const moving = store();
let drag = null;                                   // { o, name, x, y, over: { k: "slot" | "lib" | "bin", i, before } or null }
const show = (d) => { drag = d; moving.bump(); };
export const useDrag = () => { moving.use(); return drag; };

function overAt(x, y) {
  const z = document.elementFromPoint(x, y)?.closest("[data-drop]");
  if (!z) return null;
  const at = z.dataset.drop.indexOf(":"), k = at < 0 ? z.dataset.drop : z.dataset.drop.slice(0, at), v = z.dataset.drop.slice(at + 1);
  if (k !== "row") return { k, i: +v };
  const r = z.getBoundingClientRect(), i = st.lib.findIndex((q) => q.id === v) + (y > r.top + r.height / 2 ? 1 : 0);
  return { k: "lib", before: st.lib[i] ? st.lib[i].id : null };
}
function drop(o, z) {
  if (z.k === "slot") toSlot(o, z.i);
  else if (z.k === "bin") { if (o.at === "slot") clearSlot(o.id); else removeSet(inLib(o.id)); }
  else if (o.at === "slot") toLibrary(o, z.before);
  else if (z.before !== undefined) moveSet(inLib(o.id), z.before);
}
export function grab(o, e) {
  const it = itemOf(o);
  if (!it || e.button || e.target.closest("input, [data-act]") || (e.pointerType === "touch" && !e.target.closest("[data-grip]"))) return;
  const row = e.currentTarget, id = e.pointerId, x0 = e.clientX, y0 = e.clientY;
  let live = false, y = y0;
  const roll = setInterval(() => {                 // (held at the library's top or bottom edge: it scrolls)
    const box = live && document.querySelector("[data-scroll]"), r = box && box.getBoundingClientRect();
    if (r && y < r.top + 26 && y > r.top - 26) box.scrollTop -= 8; else if (r && y > r.bottom - 26 && y < r.bottom) box.scrollTop += 8;
  }, 30);
  const move = (ev) => {
    if (ev.pointerId !== id || (!live && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6)) return;
    if (!live) { live = true; row.setPointerCapture(id); }
    y = ev.clientY;
    show({ o, name: it.name, x: ev.clientX, y, over: overAt(ev.clientX, y) });
  };
  const stop = () => {
    clearInterval(roll);
    removeEventListener("pointermove", move); removeEventListener("pointerup", end); removeEventListener("pointercancel", stop); removeEventListener("keydown", esc, true);
    if (live) show(null);
  };
  const end = (ev) => {
    if (ev.pointerId !== id) return;
    const z = live ? overAt(ev.clientX, ev.clientY) : null;
    stop();
    if (z && itemOf(o)) drop(o, z);                // (still there: the FM-1 may be unplugged meanwhile)
  };
  const esc = (ev) => { if (ev.key === "Escape" && live) { ev.preventDefault(); ev.stopPropagation(); stop(); } };
  addEventListener("pointermove", move); addEventListener("pointerup", end); addEventListener("pointercancel", stop); addEventListener("keydown", esc, true);
}
// what letting go here does
export function hint({ o, over: z }) {
  if (!z) return "drop on a slot or in the library";
  if (z.k === "bin") return o.at === "slot" ? "empty the slot" : "delete";
  if (z.k === "lib") return o.at === "lib" ? "move here" : "copy to the library";
  const there = slots()[z.i].to;
  if (o.at === "slot") return z.i === o.id ? "back where it was" : there ? `swap with ${there.name}` : `move to slot ${z.i + 1}`;
  return there ? `replace ${there.name}` : `send to slot ${z.i + 1}`;
}
