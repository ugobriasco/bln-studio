// SPDX-License-Identifier: GPL-3.0-only
// What BLN-1 played on the open song, the last bars of it, so that a part it plays by itself, or one played by hand, can be
// kept as a clip (Ugo, 2026-12-27: "the user, by playing around is always able to save a clip of a specific channel").
import { clipHeard } from "../studio/clips.js";
import { chordOf } from "./chords.js";
import { whenEmu } from "./emulator.js";
import { bump, piece, st, whenOpened } from "./state.js";

const KEEP = 16 * 9, OF = { 0x99: "drums", 0x90: "chord", 0xb0: "chord", 0x91: "pings", 0x92: "bass", 0x9e: "synth" };
let evs = [], chords = [], now = 0;                // (chords: they last longer, so more of them)
const forget = () => { evs = []; chords = []; now = 0; tell(); };
function tell() {                                  // (the parts heard: their "+ Clip" is on)
  const any = [...new Set([...chords, ...evs].map((e) => OF[e.st]).filter(Boolean))].sort().join();
  if (any !== st.heardAny) { st.heardAny = any; bump(); }
}
whenEmu("played", (w) => {
  if (st.trying) return;
  for (let i = 0; i < w.length; i += 2) {
    const e = { t: w[i] / 16, st: w[i + 1] & 255, n: w[i + 1] >> 8 & 255, x: w[i + 1] >>> 16 };
    if (e.t < now - 8) { evs = []; chords = []; now = 0; }   // (played again from the top)
    now = Math.max(now, e.t);
    if (e.st !== 0xb0) evs.push(e);
    else { const last = chords[chords.length - 1]; if (!last || last.n !== e.n || last.x !== e.x) chords.push(e); }
  }
  if (evs.length && evs[0].t < now - KEEP - 32) evs = evs.filter((e) => e.t >= now - KEEP);
  chords = chords.slice(-8);
  tell();
});
whenEmu("song", forget); whenEmu("off", forget); whenOpened(forget);

export const wasHeard = (part) => st.heardAny.split(",").includes(part);
// the last 4 bars of a part (its whole ones; by hand, up to the one going on), as a clip, or null
export function heard(part) {
  const all = [...chords, ...evs].sort((a, b) => a.t - b.t), last = evs.findLast((e) => OF[e.st] === part), t = part === "synth" ? last : { t: now };
  if (!t) return null;
  const c = clipHeard(all, part, Math.max(16, part === "synth" ? 16 * (Math.floor(Math.round(t.t) / 16) + 1) : 16 * Math.floor((now + .5) / 16)), piece());
  if (c && c.kind === "chords") c.chords = c.chords.map(({ r, mask, n }) => { const is = chordOf(Array.from({ length: 12 }, (_, i) => i).filter((i) => mask >> i & 1).map((i) => 48 + r + i)) || { r, q: 1, x: 0 }; return { r: is.r, q: is.q, x: is.x, n }; });
  return c;
}
