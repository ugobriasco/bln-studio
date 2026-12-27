// SPDX-License-Identifier: GPL-3.0-only
// A knob, wherever it's drawn: { label, help, lo, hi, def, get(), set(v), text(v) }, the shape src/studio/panel.js makes.
// Turned by the mouse (ui/Knob.jsx) or by the FM-1's own (remote.js): put and nudge.
import * as M from "../studio/model.js";
import { edited, piece, st } from "./state.js";

export function put(k, v) { const n = Math.max(k.lo, Math.min(k.hi, Math.round(v))); if (n !== k.get()) k.set(n); }
export const nudge = (k, clicks) => put(k, k.get() + (k.hi - k.lo > 60 && Math.abs(clicks) > 2 ? 2 * clicks : clicks));   // (the FM-1's knob: its clicks)

export function parKnob(i, label, help) {
  const q = M.info(i);
  return { i, label: label || q.name, help: help ?? ((q.at[0] || [])[2] || ""), lo: q.lo, hi: q.hi, def: q.def,
    get: () => piece().par[i], set: (v) => { M.setPar(piece(), i, v); edited(); }, text: (v) => M.show(i, v) };
}
export const sirenKnobs = (s) => M.T.sirens[s].knobs.map((kn, k) => ({ label: kn.name, help: `${M.T.sirens[s].tap}; ${M.T.sirens[s].held}`, lo: kn.lo, hi: kn.hi, def: kn.def,
  get: () => M.sirenKnob(st.set, s, k), set: (v) => { M.setSirenKnob(st.set, s, k, v); edited(); }, text: (v) => M.sirenText(s, k, v) }));
