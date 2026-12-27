// SPDX-License-Identifier: GPL-3.0-only
// Written notes (format 48: docs/agents/written-notes.md in bln-1): a bar of 16 steps for Pings and Bass (their notes, from
// the chord's root) and Chord (its strikes). Where nothing is written, BLN-1's own home pattern shows, grey; the first
// click on it writes that picture. Cells: { attack, tie, accent, semi, fade }.
import * as M from "../studio/model.js";
import { edited, piece, st } from "./state.js";

const S16 = Array.from({ length: 16 }, (_, s) => s);
export const isWritten = (p, tr) => M.hasNotes() && M.written(p, tr);
const value = (p, tr, s) => M.noteStep(p, tr, s) & 0x7f;

export function writtenCells(p, tr) {
  return S16.map((s) => {
    const b = M.noteStep(p, tr, s), v = b & 0x7f, tie = v === M.NOTE_TIE, attack = !!v && !tie;
    return { attack, tie: tie && tr !== "Chord", accent: attack && !!(b & M.NOTE_ACC), semi: attack ? v - M.NOTE_ROOT : 0 };
  });
}
export const bassCells = (p) => (isWritten(p, "Bass") ? writtenCells(p, "Bass") : M.bassHome(p, st.page.bass).cells);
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
  else for (const [s, c] of (tr === "Bass" ? M.bassHome(p, st.page.bass).cells : strikeCells(p)).entries())
    M.setNoteStep(p, tr, s, tr === "Chord" ? (c.attack ? 1 : 0) : c.attack ? M.NOTE_ROOT + c.semi : c.tie ? M.NOTE_TIE : 0);
  st.wrote = performance.now();
  edited();
}
const justWrote = () => performance.now() - st.wrote < 400;   // (a double-click on a grey bar: its second press isn't a note)
export const clearNotes = (tr) => { M.clearNotes(piece(), tr); edited(); };

function clearTies(p, tr, from) { for (let k = from; k < 16 && value(p, tr, k) === M.NOTE_TIE; k++) M.setNoteStep(p, tr, k, 0); }
export function clickBass(p, s) {
  if (!M.hasNotes()) return;
  if (!isWritten(p, "Bass")) { writeHome(p, "Bass"); return; }
  if (justWrote()) return;
  if (value(p, "Bass", s)) {
    let a = s;
    while (a > 0 && value(p, "Bass", a) === M.NOTE_TIE) a--;
    M.setNoteStep(p, "Bass", a, 0); clearTies(p, "Bass", a + 1);
  } else M.setNoteStep(p, "Bass", s, M.NOTE_ROOT + st.lastSemi);
  edited();
}
export function clickStrike(p, s) {                // on, accent, off
  if (!M.hasNotes()) return;
  if (!isWritten(p, "Chord")) { writeHome(p, "Chord"); return; }
  if (justWrote()) return;
  const b = M.noteStep(p, "Chord", s);
  M.setNoteStep(p, "Chord", s, !b ? 1 : b & M.NOTE_ACC ? 0 : 1 | M.NOTE_ACC);
  edited();
}

// the roll: a press on a cell; true: a note was put there, and dragging holds it on
export function pressRoll(p, tr, s, semi, accent) {
  if (tr === "Bass" && !isWritten(p, tr)) { if (M.hasNotes()) writeHome(p, tr); return false; }
  const b = M.noteStep(p, tr, s), v = M.NOTE_ROOT + semi, here = (b & 0x7f) === v;
  if (accent) { if (here) M.setNoteStep(p, tr, s, b ^ M.NOTE_ACC); }
  else if (here) { M.setNoteStep(p, tr, s, 0); clearTies(p, tr, s + 1); }
  else { M.setNoteStep(p, tr, s, v); st.lastSemi = semi; }
  edited();
  return !accent && !here;
}
export function stretch(p, tr, from, to) {         // the note at `from` held up to `to`
  for (let k = from + 1; k < 16; k++) {
    if (k <= to) M.setNoteStep(p, tr, k, M.NOTE_TIE); else if (value(p, tr, k) === M.NOTE_TIE) M.setNoteStep(p, tr, k, 0); else break;
  }
  edited();
}

// the notes as bars (a note and its holds): [{ s, len, b }]
export function notesOf(p, tr) {
  const out = [];
  for (let s = 0; s < 16; s++) {
    const v = value(p, tr, s);
    if (!v || v === M.NOTE_TIE) continue;
    let len = 1;
    while (s + len < 16 && value(p, tr, s + len) === M.NOTE_TIE) len++;
    out.push({ s, len, b: M.noteStep(p, tr, s) });
  }
  return out;
}
export function putNotes(p, tr, list) {
  for (const s of S16) M.setNoteStep(p, tr, s, 0);
  for (const n of list) { M.setNoteStep(p, tr, n.s, n.b); for (let k = 1; k < n.len && n.s + k < 16; k++) M.setNoteStep(p, tr, n.s + k, M.NOTE_TIE); }
}
