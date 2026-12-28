// SPDX-License-Identifier: GPL-3.0-only
// The clips in the sidebar (Ugo, 2026-12-27; what one is: studio/clips.js): made, changed, taken from the open song's parts
// and put into a song. Everything goes through act(), so Undo takes it back; a song gets a copy, so a clip changed later
// leaves it as it is. And a clip tried in its window: BLN-1 plays it alone, with the open song's sounds.
import * as C from "../studio/clips.js";
import * as M from "../studio/model.js";
import { chordName } from "./chords.js";
import { emuOn, hearSoon, hearNow, playStop, whenEmu } from "./emulator.js";
import { heard, wasHeard } from "./heard.js";
import { act, keepClips, tried } from "./library.js";
import { lay, side } from "./side.js";
import { bump, partPut, piece, say, st, whenOpened } from "./state.js";
import { tryRecording } from "./synth.js";
import { closeWindow, openWindow, whenClosed } from "./windows.js";

export const clipById = (id) => st.clips.find((c) => c.id === id);
const nameOf = (name) => C.freeName(name, st.clips.map((c) => c.name)), sel = (id) => ({ at: "clip", id });
export const songName = (p = piece()) => p.name || `song ${st.set.pieces.indexOf(p) + 1}`;
export const about = (c) => (c.kind === "chords" ? c.chords.map(chordName).join(" ") : `${c.bars} bar${c.bars > 1 ? "s" : ""}${c.kind === "notes" ? `, ${c.notes.length} note${c.notes.length === 1 ? "" : "s"}` : ""}`);
const show = (id) => requestAnimationFrame(() => document.querySelector(`[data-drop="clip:${id}"]`)?.scrollIntoView({ block: "nearest" }));
function add(c, name, msg, before = undefined) {   // before: the clip it goes above (null: the end; undefined: on top)
  const x = { id: C.newId(), kind: c.kind, name: nameOf(name), ...c };
  act((d) => { d.clips.splice(before ? d.clips.findIndex((y) => y.id === before) : before === null ? d.clips.length : 0, 0, x); d.sel = sel(x.id); }, msg(x.name));
  st.clipsOf = "all";
  if (side.slim || !side.lib || !side.clips) lay({ slim: false, lib: true, clips: true });
  bump(); show(x.id);
  return x;
}
export function newClip(kind) { editClip(add(C.freshClip(kind), `New ${kind}`, (n) => `“${n}” is in your clips.`)); }
export function copyClip(c) {
  const x = { ...c };
  delete x.id; delete x.name;
  add(x, c.name, (n) => `Copied “${c.name}” as “${n}”.`, st.clips[st.clips.indexOf(c) + 1]?.id ?? null);
}
export function renameClip(c, text) {
  const name = C.cleanName(text);
  if (!text.trim() || name === c.name) return;
  const free = C.freeName(name, st.clips.filter((x) => x !== c).map((x) => x.name));
  change(c.id, (x) => ({ ...x, name: free }), `Renamed “${c.name}” to “${free}”.`);
}
export function removeClip(c) {
  if (st.clip === c.id) closeWindow("clip");
  act((d) => { d.clips = d.clips.filter((x) => x !== c); d.sel = null; }, `Deleted “${c.name}”. Songs that have it keep it.`);
}
export function moveClip(c, before) {
  const rest = st.clips.filter((x) => x !== c), at = before ? rest.findIndex((x) => x.id === before) : rest.length;
  if (before === c.id || st.clips[st.clips.indexOf(c) + 1]?.id === (before ?? undefined)) return;
  act((d) => { rest.splice(at, 0, c); d.clips = rest; }, `Moved “${c.name}”.`);
}
const change = (id, f, msg) => act((d) => { const i = d.clips.findIndex((x) => x.id === id); d.clips[i] = f(d.clips[i]); }, msg);

// ---------------------------------------------------------------- from the open song
const byItself = (part) => !C.clipOfSong(piece(), part);
export const canTake = (part) => !byItself(part) || wasHeard(part);
export const takeTip = (part, name) => (!canTake(part) ? (part === "synth" ? "Play something on its keys first" : "Press Play first: then what BLN-1 played can be kept") : `Keep ${part === "drums" ? "the drums" : name} as a clip${byItself(part) ? ": the last 4 bars played" : ""}`);
export function takeClip(part, before) {
  const p = piece(), own = C.clipOfSong(p, part), c = own || heard(part);
  if (!c) { say("Nothing of it was heard yet: let it play a bar.", true); return null; }
  if (own && c.kind === "chords" && !c.hits && !C.strikesOf(p)) { const h = heard(part); if (h) c.hits = h.hits; }   // (its chords written, the strikes BLN-1's: as it last struck them)
  return add(c, part === "synth" ? `${songName(p)} synth` : `${songName(p)} ${C.PARTS[part]}`, (n) => `Kept “${n}”${own ? "" : ": the last bars played"}.`, before);
}

// ---------------------------------------------------------------- into a song
export const homeOf = (c) => (c.from && C.FITS[c.kind].includes(c.from) ? c.from : C.FITS[c.kind][0]);
export const intoTip = (c, part = homeOf(c), p = piece()) => (p ? `put it in ${songName(p)}'s ${C.PARTS[part]}` : "open a set first");
export const intoSong = (c, part = homeOf(c), p = piece()) => tried(() => {
  if (!p) return;
  const par = p.par.slice(), kept = p.studio;
  try {
    const more = C.putClip(p, c, part);
    const was = { p, par: {}, studio: {} };
    par.forEach((v, i) => { if (v !== p.par[i]) was.par[i] = v; });
    for (const k of new Set([...Object.keys(kept), ...Object.keys(p.studio)])) if (kept[k] !== p.studio[k]) was.studio[k] = kept[k];
    act(() => {}, `“${c.name}” is in ${songName(p)}'s ${C.PARTS[part]} now.${more && ` ${more}`}`, was);
  } catch (e) { p.par = par; p.studio = kept; throw e; }
  const { msg } = st;
  if (p === piece()) { st.bar = 0; if (st.page[part] !== undefined) st.page[part] = 0; }
  partPut(p);
  st.msg = msg; bump();
});

// ---------------------------------------------------------------- its window
export function editClip(c) { stopTrying(); st.clip = c.id; st.clipBar = 0; openWindow("clip"); }
export function editNow(f, more = false) {         // f: the clip -> it, changed; more: the change before, gone on with (one Undo)
  const c = clipById(st.clip), x = c && f(c);
  if (!x || C.sameClip(x, c)) return;
  if (more) { st.clips = st.clips.map((y) => (y === c ? x : y)); keepClips(st.clips); if (st.trying) tryNow(x); bump(); return; }
  change(c.id, () => x, `“${c.name}” is changed. Songs that have it stay as they are.`);
  if (st.trying) { if (x.kind === "notes" && !x.notes.length) stopTrying(); else tryNow(x); }
}
function tryNow(c) {
  const part = homeOf(c);
  st.trying = { clip: c, part, was: st.trying ? st.trying.was : st.playing };
  if (part === "synth") { const p = M.clone(st.set).pieces[st.piece]; C.putClip(p, c, part); tryRecording(null, M.recording(p)); }
  hearSoon(); bump();
}
export async function tryClip() {
  const c = clipById(st.clip);
  if (st.trying) { stopTrying(); return; }
  if (!c || !st.set) return;
  if (c.kind === "notes" && !c.notes.length) { say("Put a note in first.", true); return; }
  if (!st.emuOn) await emuOn();
  if (!st.emuOn) return;
  tryNow(c);
  await hearNow();
  if (st.trying && !st.playing) playStop();
}
export function stopTrying() {
  if (!st.trying) return;
  const { was, part } = st.trying;
  st.trying = null;
  if (part === "synth") tryRecording(piece(), null);
  if (!was && st.playing) playStop();
  hearNow(); bump();
}
whenClosed("clip", stopTrying);
whenOpened(stopTrying);
whenEmu("stopped", stopTrying);
whenEmu("off", () => { st.trying = null; });
