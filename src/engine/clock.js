// SPDX-License-Identifier: GPL-3.0-only
// The step playing: the FM-1's (REMOTE and MIRROR tell it), else the emulator's, else, with REC on and nothing playing,
// the Studio's own from the REC press at the song's tempo. And the chord of a Loop that sounds.
import * as M from "../studio/model.js";
import { chordShown, soundingChord } from "./chords.js";
import { bump, piece, sleep, st, stepMoved } from "./state.js";

const stepMs = () => 15000 / (piece() ? piece().par[M.PAR.TEMPO] : 120);
function clockStep() {
  const now = performance.now();
  if (st.fmStep < 16 && now - st.fmT < 300) return st.fmStep;
  if (st.emuOn && st.playing && st.emuBars !== null) return (st.emuBars - 1) & 15;
  if (st.rec && st.open.inst) return Math.floor((now - st.own0) / stepMs()) & 15;
  return -1;
}
function tick() {
  const step = clockStep();
  if (step !== st.ph.step) { st.ph = { step, t: performance.now() }; stepMoved(); }
  const live = soundingChord(piece()), key = live ? `${live.index}:${chordShown(piece())}` : "";
  if (key !== st.sounding) { st.sounding = key; bump(); }
  return step;
}
let running = false;
export async function clockLoop() {
  tick();
  if (running) return;
  running = true;
  try { while (tick() >= 0 || (st.emuOn && st.playing) || st.open.inst) await sleep(20); } finally { running = false; }
}
export function stepNow() {                        // where a key pressed now lands: the nearer step (-1: nothing goes round)
  const { step, t } = st.ph;
  return step < 0 ? -1 : (performance.now() - t) / stepMs() > .5 ? (step + 1) & 15 : step;
}
