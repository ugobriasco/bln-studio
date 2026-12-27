// SPDX-License-Identifier: GPL-3.0-only
// An instrument's window (Ugo, 2026-12-16): a track's sound, page by page, and its keys played by the mouse, the computer's
// keys or the FM-1's own. REC: one bar, round; a note lands on the step playing, held: its holds after it.
import * as M from "../studio/model.js";
import { clockLoop, stepNow } from "./clock.js";
import { post, startPlaying } from "./emulator.js";
import { parKnob } from "./knob.js";
import { barsOf, from } from "./notes.js";
import { bump, edited, piece, say, st } from "./state.js";
import { EVO, instrumentOf, ivName, NOTES_OF, pageKnobs, soundPages, soundParams, TRACKS } from "./tracks.js";

// the page shown and its four knobs; null: a place Evolution holds ({ label } tells which)
export const instPage = () => { const pages = soundPages(st.sound); return pages[Math.max(0, Math.min(st.rackPage, pages.length - 1))]; };
export const instKnobs = () => pageKnobs(instPage()).map((x, j) => ({ label: x.label, n: j + 1, knob: EVO.has(x.i) ? null : parKnob(x.i, `${j + 1} · ${x.label}`, x.help) }));

const lit = (semi, on) => { if (on) st.lit.add(semi); else st.lit.delete(semi); };
export function play(semi, on, step = null) {      // step: the FM-1's own key (it sounded there), its sixteenth or 0x80
  const ins = instrumentOf(st.track), p = piece(), tr = NOTES_OF[ins], pitched = ins === 1 || ins === 2;
  if (ins < 0 || !p) return;
  if (step === null) post({ type: "audition", t: ins, semi, on });
  lit(semi, on);
  if (on && pitched) st.lastSemi = semi;
  if (on) st.lastNote = pitched ? ivName(semi) : ins === 0 ? "♪" : "●";
  const now = step !== null && step < 16 ? step : stepNow(), s = now + (pitched ? from(p, tr) : 0), end = pitched ? 16 * barsOf(p, tr) : 16;
  if (!st.rec || now < 0) { bump(); return; }
  if (pitched && on) {
    M.setNoteStep(p, tr, s, M.NOTE_ROOT + semi);
    for (let k = s + 1; k < end && (M.noteStep(p, tr, k) & 0x7f) === M.NOTE_TIE; k++) M.setNoteStep(p, tr, k, 0);
    st.recHeld[semi] = s;
  } else if (pitched) {
    const s0 = st.recHeld[semi];
    delete st.recHeld[semi];
    if (s0 === undefined) { bump(); return; }
    if ((M.noteStep(p, tr, s0) & 0x7f) === M.NOTE_ROOT + semi) for (let k = s0 + 1; k < s; k++) M.setNoteStep(p, tr, k, M.NOTE_TIE);
  } else if (!on) { bump(); return; }
  else if (ins === 0) M.setNoteStep(p, "Chord", s, 1);
  else { if (!M.drumBars(p)) M.setDrumBars(p, 1); M.setStep(p, ins - 3, st.bar, s, Math.max(1, M.stepState(p, ins - 3, st.bar, s))); }
  edited();
}
export function recToggle() {
  st.rec = !st.rec; st.recHeld = {};
  if (st.rec) { if (st.fmStep >= 16) startPlaying(); st.own0 = performance.now(); }
  clockLoop();
  say(st.rec ? "REC: play a bar; it goes round. REC again to stop." : "REC off.");
}
export function letGo() { st.rec = false; st.recHeld = {}; st.lit.clear(); }

// another song's sound, from any set of the library: its values and nothing else
let sources = { lib: null, ready: null, list: [] };
export function copySources() {
  if (sources.lib !== st.lib || sources.ready !== st.ready) {
    const list = [];
    for (const it of [...st.lib, ...st.ready.filter((r) => !st.lib.some((x) => x.id === r.id))]) {
      try { M.openSet(it.bytes).pieces.forEach((pc, k) => list.push({ label: `${pc.name || "piece " + (k + 1)} (${it.name})`, par: pc.par })); } catch { /* a set this app can't open has none to give */ }
    }
    sources = { lib: st.lib, ready: st.ready, list };
  }
  return sources.list;
}
export function copySound(n) {
  const src = copySources()[n];
  if (!src || !piece()) return;
  for (const i of soundParams(st.sound)) piece().par[i] = src.par[i];
  edited();
  say(`${M.SOUNDS[st.sound].name}: now the sound of ${src.label}.`);
}

// the computer's keys: A W S E D F T G Y H U J K, from the root; Z, X: an octave down, up
const QWERTY = "awsedftgyhujk";
let octave = 0;
const down = new Map();                            // (a key down: the note it plays, whatever the octave is when it's let go)
export function typeDown(e) {
  if (!st.open.inst || st.ask || e.metaKey || e.ctrlKey || e.altKey || e.target.closest("input:not([type=range]), select, textarea")) return;
  const c = e.key.toLowerCase(), i = QWERTY.indexOf(c);
  if (c === "z" || c === "x") { octave = Math.max(-1, Math.min(1, octave + (c === "z" ? -1 : 1))); say(`Your keyboard: octave ${octave > 0 ? "+" : ""}${octave}`); return; }
  if (c.length !== 1 || i < 0 || e.repeat || down.has(c) || instrumentOf(st.track) < 0) return;
  e.preventDefault(); down.set(c, i + 12 * octave); play(i + 12 * octave, true);
}
export function typeUp(e) {
  const c = e.key.toLowerCase();
  if (!down.has(c)) return;
  const semi = down.get(c);
  down.delete(c); play(semi, false);
}
export const trackTitle = () => TRACKS[st.track].name.toUpperCase();
