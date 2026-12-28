// SPDX-License-Identifier: GPL-3.0-only
// What the right sidebar's Frequency shows (ui/Frequency.jsx): the chord or the Play synth, the filter and envelope of its knobs
// (studio/shape.js), where they are in the note playing now, and the sound itself. The emulator tells the notes while it plays
// (heard.js's "played"); stopped, the synth's are the keys down on a Play page.
import * as N from "../studio/panel.js";
import * as S from "../studio/shape.js";
import { sound, whenEmu } from "./emulator.js";
import { piece, st, whenOpened } from "./state.js";
import { TRACKS } from "./tracks.js";

// the part shown: the one last gone to, by its lane or its pages, or picked here
let part = "chord", at = "";
export function partShown() {
  const page = st.pn.strip || st.pn.page, now = `${page}/${st.track}/${st.piece}`, name = TRACKS[st.track].name;
  if (now !== at) {
    const was = at.split("/");
    at = now;
    if (page !== was[0] && /^(Play|Synth)/.test(page)) part = "synth";
    else if (page !== was[0] && (page === "Chord strip" || N.buttonOf(page) === "ENV")) part = "chord";
    else if (String(st.track) !== was[1] && (name === "Chord" || name === "Synth")) part = name.toLowerCase();
  }
  return part;
}
export function showPart(x) { partShown(); part = x; }
export const shapeOf = (x) => (x === "synth" ? S.synthShape(piece(), st.pn.v) : S.chordShape(piece()));

// ---------------------------------------------------------------- the note playing
const fresh = () => ({ ...S.silent(), t: performance.now(), since: 0, held: false });
let live = { chord: fresh(), synth: fresh() }, down = new Set();
function hit(x) { S.strike(shapeOf(x), live[x]); live[x].t = live[x].since = performance.now(); live[x].held = x === "synth"; }
function release() { if (!live.synth.held) return; S.letGo(shapeOf("synth"), live.synth); live.synth.held = false; live.synth.since = performance.now(); }
const forget = () => { live = { chord: fresh(), synth: fresh() }; down = new Set(); };
function synthNote(n, on) { if (on) { down.add(n); hit("synth"); } else if (down.delete(n) && !down.size) release(); }
whenEmu("played", (w) => {
  if (!piece()) return;
  let struck = false;                              // (a chord's four notes: one strike)
  for (let i = 0; i < w.length; i += 2) {
    const s = w[i + 1] & 255, n = w[i + 1] >> 8 & 255;
    if (s === 0x90) struck = true; else if (s === 0x9e || s === 0x8e) synthNote(n, s === 0x9e);
  }
  if (struck) hit("chord");
});
whenEmu("keys", (mask) => {
  if (st.playing || !piece() || N.keysMode(st.pn.page) !== "synth") return;
  for (let k = 0; k < 27; k++) { const on = !!(mask >>> k & 1); if (on !== down.has(k)) synthNote(k, on); }
});
whenEmu("stopped", forget); whenEmu("off", forget); whenOpened(forget);
// { amp, f (S.run's), secs: since it was struck, or let go; held }
export function liveNow(x, s) {
  const v = live[x], now = performance.now(), secs = Math.min((now - v.t) / 1000, 12);
  if (secs > .002) { S.run(s, v, secs); v.t = now; }
  return { amp: v.amp, f: v.f, held: v.held, secs: v.since ? (now - v.since) / 1000 : 0 };
}

// the sound: what the app plays now, all of it, as { db: a value a band, width: Hz a band }, or null (BLN-1 off)
let bins = null;
export function heardNow() {
  const a = sound();
  if (!a) return null;
  if (!bins || bins.length !== a.frequencyBinCount) bins = new Float32Array(a.frequencyBinCount);
  a.getFloatFrequencyData(bins);
  return { db: bins, width: a.context.sampleRate / a.fftSize };
}
