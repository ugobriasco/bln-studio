// SPDX-License-Identifier: GPL-3.0-only
// REC on the Play pages (Ugo, 2026-12-28): pressed, it listens to what is played on the synth; pressed again, that is the song's
// loop, fitted to its bars (studio/loop.js) and going on from there. Over a loop: added to it. Held 1 s: the loop deleted. All
// here: the emulator isn't told of this REC (emulator.js's recHere), only given the loop (synth.js).
import { fitLoop } from "../studio/loop.js";
import * as M from "../studio/model.js";
import { playStop, recHere, startPlaying, whenEmu } from "./emulator.js";
import { dropRecording, keepRecording } from "./synth.js";
import { bump, piece, say, sleep, st, whenOpened } from "./state.js";
import { setLoop } from "./timeline.js";

const HOLD = 1000, LATE = 120;                     // (LATE: the last notes played are told with a frame to come)
let turn = 0;                                      // (a REC after this one, or what ended it: what waits here is over)

async function listen() {
  if (st.trying) { say("Stop the clip first.", true); return; }
  const p = piece(), mine = ++turn;
  if (!p) return;
  if (st.loop) setLoop(false);                     // (what is played is fitted to the song's bars, not the range's)
  st.listening = { p, evs: [], now: -1, on: false };
  bump();
  if (!st.emuOn) await playStop(); else startPlaying();
  for (let i = 0; i < 100 && mine === turn && !(st.emuOn && st.playing && (st.emuView === st.pn.page || !recHere())); i++) await sleep(50);
  if (mine !== turn) return;                       // (its keys are the synth's once it is on the page too)
  if (st.playing) { st.listening.on = true; say("Listening: play the synth. REC again makes it a loop."); return; }
  st.listening = null; bump();
}
function end(to) {
  const l = st.listening;
  turn++; st.listening = null; bump();
  if (!l || !st.set || !st.set.pieces.includes(l.p)) return;
  const old = M.recording(l.p), r = l.on && fitLoop(l.evs, to, old);
  if (!r) { say(`No notes were played.${old ? " The loop is as it was." : ""}`); return; }
  keepRecording(l.p, r, `${old ? "Added to the loop" : "Looped"}: ${r.bars} bar${r.bars > 1 ? "s" : ""}, ${r.notes.length} note${r.notes.length > 1 ? "s" : ""}.${r.last ? " The last 4 bars played, the longest a loop can be." : ""}${r.full ? ` Only ${M.REC_NOTES} notes fit.` : ""} Not saved yet.`);
}
async function tap() {
  const l = st.listening;
  if (!l) { listen(); return; }
  if (l.ending) return;
  l.ending = true;
  const to = st.emuBars === null ? l.now : Math.max(l.now, st.emuBars - 1), mine = turn;
  await sleep(LATE);
  if (mine === turn) end(to);
}
whenEmu("played", (w) => {
  for (let i = 0; i < w.length; i += 2) {
    const l = st.listening, t = w[i] / 16, what = w[i + 1] & 255;
    if (!l || !l.on || st.trying) return;
    if (t < l.now - 8) { if (l.evs.length) { end(l.now); return; } l.now = -1; }   // (played from the top again, or the next song)
    l.now = Math.max(l.now, t);
    if (what === 0x9e || (what === 0x8e && l.evs.length)) l.evs.push({ t, n: w[i + 1] >> 8 & 255, on: what === 0x9e });
  }
});
const over = () => { const l = st.listening; if (l && l.on) end(l.now); };
whenEmu("song", over); whenEmu("stopped", over);
whenEmu("off", () => { if (st.listening) end(st.listening.now); });
whenOpened(() => { const l = st.listening; if (l && l.p !== piece()) end(l.now); });

let t = 0, long = false;
export function recDown() {
  clearTimeout(t); long = false;
  t = setTimeout(() => { long = true; turn++; st.listening = null; bump(); const p = piece(); if (p && M.recording(p)) dropRecording(p); }, HOLD);
}
export function recUp(tapped = true) { clearTimeout(t); t = 0; if (!tapped) return; if (!long) tap(); long = false; }
