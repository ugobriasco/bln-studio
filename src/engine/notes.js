// SPDX-License-Identifier: GPL-3.0-only
// Written notes (format 48: docs/agents/written-notes.md in bln-1): a bar of 16 steps for Pings and Bass (their notes, from
// the chord's root; 2 or 4 bars where a clip brought them: the bar shown is st.page's) and Chord (its strikes). Where nothing is written, BLN-1's own home pattern shows, grey; the first
// click on it writes that picture. Cells: { attack, tie, accent, semi, fade }.
import * as M from "../studio/model.js";
import { edited, piece, st } from "./state.js";

const S16 = Array.from({ length: 16 }, (_, s) => s);
export const isWritten = (p, tr) => M.hasNotes() && M.written(p, tr);
const value = (p, tr, s) => M.noteStep(p, tr, s) & 0x7f;

// the bar of a part's notes shown, and the step it begins on
export const barsOf = (p, tr) => (tr === "Chord" ? 1 : M.noteBars(p, tr));
export const from = (p, tr) => 16 * Math.min(st.page[tr.toLowerCase()] || 0, barsOf(p, tr) - 1);
export function writtenCells(p, tr) {
  const at = tr === "Chord" ? 0 : from(p, tr);
  return S16.map((s) => {
    const b = M.noteStep(p, tr, at + s), v = b & 0x7f, tie = v === M.NOTE_TIE, attack = !!v && !tie;
    return { attack, tie: tie && tr !== "Chord", accent: attack && !!(b & M.NOTE_ACC), semi: attack ? v - M.NOTE_ROOT : 0 };
  });
}
export const bassCells = (p) => (isWritten(p, "Bass") ? writtenCells(p, "Bass") : M.bassHome(p, st.page.bass).cells);
export function allHome(p) {                       // BLN-1's own bass, all its bars (a riff's 2 or 4), as M.noteList has yours
  const bars = M.bassHome(p, 0).bars;
  return Array.from({ length: bars }, (_, b) => {
    const out = [];
    M.bassHome(p, b).cells.forEach((c, s) => { if (c.attack) out.push({ s: 16 * b + s, len: 1, b: M.NOTE_ROOT + c.semi }); else if (c.tie && out.length) out[out.length - 1].len++; });
    return out;
  }).flat();
}
export function strikeCells(p) {
  if (isWritten(p, "Chord")) return writtenCells(p, "Chord");
  const m = M.chordStabs(p);
  return S16.map((s) => ({ attack: !!((m >>> s) & 1), tie: false, accent: false, semi: 0 }));
}
export function noiseCells(p) {
  const home = M.noiseHome(p), bar = st.page.noise & 1;
  return S16.map((s) => { const i = bar * 16 + s, on = !!((home.pat >>> i) & 1); return { attack: on, tie: false, fade: on && i === home.fade }; });
}
export const homeBars = (p, key) => (key === "noise" ? 2 : M.bassHome(p, 0).bars);

export function writeHome(p, tr) {                 // the picture on the lane becomes yours (Pings: the root on 1)
  if (tr === "Pings") M.setNoteStep(p, tr, 0, M.NOTE_ROOT + 12);
  else if (tr === "Bass") M.setNoteList(p, tr, allHome(p), M.bassHome(p, 0).bars);
  else for (const [s, c] of strikeCells(p).entries()) M.setNoteStep(p, tr, s, c.attack ? 1 : 0);
  st.wrote = performance.now();
  edited();
}
export const justWrote = () => performance.now() - st.wrote < 400;   // (a double-click on a grey bar: its second press isn't a note)
export const clearNotes = (tr) => { M.clearNotes(piece(), tr); edited(); };

function clearTies(p, tr, s) { for (let k = s; k < 16 * barsOf(p, tr) && value(p, tr, k) === M.NOTE_TIE; k++) M.setNoteStep(p, tr, k, 0); }
export function clickStrike(p, s) {                // on, accent, off
  if (!M.hasNotes()) return;
  if (!isWritten(p, "Chord")) { writeHome(p, "Chord"); return; }
  if (justWrote()) return;
  const b = M.noteStep(p, "Chord", s);
  M.setNoteStep(p, "Chord", s, !b ? 1 : b & M.NOTE_ACC ? 0 : 1 | M.NOTE_ACC);
  edited();
}

// the note sounding on a cell of the roll, if any; its step counted from the bar shown (before it: less than 0)
export function noteAt(p, tr, s, semi) {
  if (!isWritten(p, tr)) return null;
  const at = from(p, tr), n = M.noteList(p, tr).find((x) => at + s >= x.s && at + s < x.s + x.len);
  return n && (n.b & 0x7f) - M.NOTE_ROOT === semi ? { s: n.s - at } : null;
}
// the roll: a press on a cell; true: a note was put there, and dragging holds it on
export function pressRoll(p, tr, s, semi, accent) {
  if (tr === "Bass" && !isWritten(p, tr)) { if (M.hasNotes()) writeHome(p, tr); return false; }
  s += from(p, tr);
  const b = M.noteStep(p, tr, s), v = M.NOTE_ROOT + semi, here = (b & 0x7f) === v;
  if (accent) { if (here) M.setNoteStep(p, tr, s, b ^ M.NOTE_ACC); }
  else if (here) { M.setNoteStep(p, tr, s, 0); clearTies(p, tr, s + 1); }
  else { M.setNoteStep(p, tr, s, v); st.lastSemi = semi; }
  edited();
  return !accent && !here;
}
export function stretch(p, tr, s, to) {            // the note on step s held up to `to`
  const at = from(p, tr);
  to += at;
  for (let k = at + s + 1; k < 16 * barsOf(p, tr); k++) {
    if (k <= to) M.setNoteStep(p, tr, k, M.NOTE_TIE); else if (value(p, tr, k) === M.NOTE_TIE) M.setNoteStep(p, tr, k, 0); else break;
  }
  edited();
}

// the notes put in ([{ s, len, b }]: M.noteList); none left: BLN-1 plays the part again
export function putNotes(p, tr, list) { if (list.length) M.setNoteList(p, tr, list); else M.clearNotes(p, tr); }
