// SPDX-License-Identifier: GPL-3.0-only
// A change to a song of the open set that Undo takes back: f changes the song and gives what to say of it; thrown, nothing is
// changed and that is said. whole: a part put in (state.js's whenPut), not notes edited.
import { act, tried } from "./library.js";
import { bump, edited, partPut, st } from "./state.js";

export const changeSong = (p, f, whole = false) => tried(() => {
  if (!p) return false;
  const par = p.par.slice(), kept = p.studio;
  let text;
  try { text = f(p); } catch (e) { p.par = par; p.studio = kept; throw e; }
  const was = { p, par: {}, studio: {} };
  par.forEach((v, i) => { if (v !== p.par[i]) was.par[i] = v; });
  for (const k of new Set([...Object.keys(kept), ...Object.keys(p.studio)])) if (kept[k] !== p.studio[k]) was.studio[k] = kept[k];
  if (!Object.keys(was.par).length && !Object.keys(was.studio).length) return false;
  act(() => {}, text, was);
  const { msg } = st;
  if (whole) partPut(p); else edited();
  st.msg = msg; bump();
  return true;
});
