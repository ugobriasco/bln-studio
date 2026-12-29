// SPDX-License-Identifier: GPL-3.0-only
// The Play synth's recording, kept with its song (Ugo, 2026-12-27; model.js's recording). REC makes it (loop.js); each song's
// own is put into the emulator as that goes to the song, with the synth's sound. The emulator tells what it has when that
// changes there (web_syn in bln-1's web/emu/amb_web.c): the sound, as the knobs are turned.
import * as M from "../studio/model.js";
import * as N from "../studio/panel.js";
import { post, shape, whenEmu } from "./emulator.js";
import { act } from "./library.js";
import { synth } from "./panel.js";
import { edited, piece, say, st, whenOpened, whenPut } from "./state.js";

const KNOBS = ["voice", "cut", "res", "sdrive", "crush", "level", "sync", "loop", "filt", "env", "att", "dec", "sus", "rel"], HEAD = 2 + KNOBS.length;   // (amb.h's EN_SY_*)
let own = null, id = 0;                            // (the song whose recording is in: { p, id, events })
const clampLive = (k, v) => { const d = N.LIVE[k]; return Number.isFinite(v) ? Math.max(d.lo, Math.min(d.hi, Math.round(v))) : st.pn.v[k]; };
const soundOf = (r) => Object.fromEntries(KNOBS.map((k) => [k, k === "loop" ? Math.log2(r.bars) : clampLive(k, r.sound[k])]));

function putIn(p) {
  const r = M.recording(p), cut = shape.synth && shape.synth(r), sound = r ? soundOf(r) : null, events = r ? M.recEvents(cut || r) : [];
  id = id % 255 + 1;
  own = { p, id, events: String(events), cut: !!cut };          // (cut: only the bars that go round, timeline.js)
  const b = Uint8Array.from([id, events.length, ...KNOBS.map((k) => (!sound ? 0 : k === "loop" && cut ? Math.log2(cut.bars) : sound[k])), ...events.flat()]);
  if (sound) { Object.assign(st.pn.v, sound); Object.assign(synth.known, sound); }
  post({ type: "synput", id, knobs: !!sound, bytes: b.buffer }, [b.buffer]);
}
whenPut((p) => { if (own && own.p === p) putIn(p); });
export const putAgain = () => { if (own && own.p) putIn(own.p); };
// a clip tried on the synth (clips.js): r, a recording that is no song's; null: the song's own again
export function tryRecording(p, r) {
  if (r) { const x = { studio: { synth: r } }; putIn(x); own.p = null; own.tried = true; } else if (own && own.tried) putIn(p);
}
const goTo = (k) => {
  if (own && own.tried) return;
  const p = st.set && st.set.pieces[k]; if (!own || own.p !== p) putIn(p);
};
whenEmu("set", goTo); whenEmu("song", goTo);
whenEmu("off", () => { own = null; });
whenEmu("syn", (b) => {
  if (!own || b[0] !== own.id || !own.p || !st.set || !st.set.pieces.includes(own.p)) return;
  const p = own.p, was = M.recording(p), sound = Object.fromEntries(KNOBS.map((k, i) => [k, b[2 + i]])), bars = 1 << sound.loop;
  const events = Array.from({ length: b[1] }, (_, i) => [b[HEAD + 2 * i], b[HEAD + 2 * i + 1]]), same = String(events) === own.events;
  if (own.cut) { if (!same || !was) return; sound.loop = Math.log2(was.bars); M.setRecording(p, { ...was, sound: { ...was.sound, ...sound } }); if (JSON.stringify(was) !== JSON.stringify(M.recording(p))) edited(true); return; }
  own.events = String(events);
  if (!events.length) { if (was) { M.setRecording(p, null); edited(true); say("The synth's recording is gone. Not saved yet."); } return; }
  const notes = same && was ? was.notes : M.recNotes(bars, events);
  M.setRecording(p, { bars, notes, sound: { ...(was ? was.sound : {}), ...sound } });
  if (JSON.stringify(was) === JSON.stringify(M.recording(p))) return;
  edited(true);
  if (!same) say(`Recorded: ${notes.length} synth note${notes.length > 1 ? "s" : ""}, kept with the song. Save keeps them.`);
});
// (the emulator off, or a moment before the set is in it: the panel shows the song's own sound)
whenOpened(() => { const r = M.recording(piece()); if (r) Object.assign(st.pn.v, soundOf(r)); });

// r: { bars, notes }, a new loop, with the synth's sound as it is; null: none. Undo has the one before
function change(p, r, msg) {
  const was = p.studio && p.studio.synth, own1 = own && own.p === p;
  M.setRecording(p, r && { bars: r.bars, notes: r.notes, sound: { ...(was ? was.sound : {}), ...(own1 ? Object.fromEntries(KNOBS.map((k) => [k, st.pn.v[k]])) : {}), loop: Math.log2(r.bars) } });
  if (own1) putIn(p);
  if (p === piece()) st.page.synth = 0;
  edited(true); act(() => {}, msg, { p, par: {}, studio: { synth: was } });
}
export const keepRecording = change;
export const dropRecording = (p) => change(p, null, "The synth's recording is deleted. Not saved yet.");
