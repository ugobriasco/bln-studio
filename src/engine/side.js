// SPDX-License-Identifier: GPL-3.0-only
// How the sidebar is laid out: folded whole or section by section, each section's height. Kept for the next time.
// Its sections hang one under the other; a section made taller takes the free space, then what the others can spare.
import { bump, st } from "./state.js";

const KEY = "bln-sidebar", LOW = { set: 34, lib: 90, fm: 168 };        // (px: the least each keeps)
export const side = { slim: false, set: innerHeight >= 820, lib: true, fm: true, settings: false, site: false,   // open, or not
  h: {}, held: "" };                               // h: px once resized (else its own); held: the one resized last, the last to give way
try { Object.assign(side, JSON.parse(localStorage.getItem(KEY))); } catch { /* as it starts */ }
export function lay(change) { Object.assign(side, change); localStorage.setItem(KEY, JSON.stringify(side)); bump(); }
export const showFm1 = () => lay({ slim: false, fm: true });

const el = (k) => document.querySelector(`[data-size="${k}"]`), tall = (k) => el(k)?.getBoundingClientRect().height || 0;
const least = (k) => (k === "fm" && !(side.fm && st.slots) ? tall(k) : LOW[k]);
export function sizeTo(k, px) {
  let most = tall(k) + tall("rest");
  for (const x of ["set", "lib", "fm"]) if (x !== k) most += Math.max(0, tall(x) - least(x));
  lay({ held: k, h: { ...side.h, [k]: Math.round(Math.max(LOW[k], Math.min(px, most))) } });
}
export const sizeBy = (k, d) => sizeTo(k, tall(k) + d);
export const sizeOwn = (k) => lay({ held: "", h: { ...side.h, [k]: 0 } });
export function sizeDrag(k, e) {
  if (e.button) return;
  const bar = e.currentTarget, h0 = tall(k), y0 = e.clientY;
  const move = (ev) => { if (ev.clientY !== y0) sizeTo(k, h0 + ev.clientY - y0); };
  const end = () => { bar.removeEventListener("pointermove", move); bar.removeEventListener("pointerup", end); bar.removeEventListener("pointercancel", end); };
  bar.setPointerCapture(e.pointerId);
  bar.addEventListener("pointermove", move); bar.addEventListener("pointerup", end); bar.addEventListener("pointercancel", end);
}
// a section's flex: its height, and who gives way first when there isn't room (the library; the one just resized last)
export const sizeOf = (k, sized = true) => ({ flex: `0 ${side.held === k ? 1 : k === "lib" ? 1000000 : 1000} ${sized && side.h[k] ? side.h[k] + "px" : "auto"}`,
  minHeight: sized ? LOW[k] : undefined, maxHeight: "max-content" });
