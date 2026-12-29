// SPDX-License-Identifier: GPL-3.0-only
// BLN Studio's state: one object, changed in place by the engine (src/engine), drawn by React (src/ui). Whatever changes
// it calls bump() after; every component that reads it goes through useStudio(). The step playing is a store of its
// own (useStep): it moves eight times a second, and only the playheads follow it.
import { useSyncExternalStore } from "react";
import * as N from "../studio/panel.js";

export function store() {
  let version = 0;
  const subs = new Set();
  const subscribe = (f) => { subs.add(f); return () => subs.delete(f); };
  return { bump: () => { version++; for (const f of subs) f(); }, use: () => useSyncExternalStore(subscribe, () => version) };
}
const all = store(), step = store();
export const bump = all.bump, useStudio = all.use, stepMoved = step.bump;
export function useStep() { step.use(); return st.ph.step; }

export const st = {
  about: { version: "", updates: false }, update: { step: "", version: "", error: "", channel: "" }, looked: false,   // (the app's own: electron/update.js; looked: asked for, and answered)
  msg: { text: "", err: false }, ask: null, readyFailed: false,
  // what's open: the library's item, the set, its piece; rev counts the edits
  item: null, set: null, piece: 0, dirty: false, rev: 0, lib: [], songs: [], libDir: "", ready: [],
  // the clips (clips.js), those shown ("all" or a kind), the one in its window and its bar; what's tried there: { clip, part, was: it played }
  clips: [], clipsOf: "all", clip: null, clipBar: 0, trying: null, heardAny: "",
  // REC on a Play page, listening to the synth (loop.js): { p: the song, evs, now, on }
  listening: null,
  // the row chosen in the sidebar ({ at: "lib" | "song" | "clip", id } or { at: "slot", id: 0..7 }), and what Undo goes back to (library.js's act)
  sel: null, past: [],
  // the lanes: the track chosen (TRACKS), the drums' bar shown, the bar or chord a grey lane shows, M and S (never saved)
  // the grid's timeline (timeline.js): the bars in view, the bars selected ([from, to) or null), played round and round, the view
  // going along; the chord sounding ({ i: its block, -1 none of them, name })
  view: { from: 0, n: 4 }, range: null, loop: false, follow: true, chordNow: null,
  track: 0, bar: 0, page: { bass: 0, pings: 0, noise: 0, chord: 0, synth: 0 }, mute: new Set(), solo: -1, wrote: 0,
  // the instrument's window: its sound (M.SOUNDS) and page, the chord slot and the notes held on its keys, REC
  sound: 0, rackPage: 0, notes: "", slot: 0, held: [], rec: false, recHeld: {}, lastNote: "", lastSemi: 0, lit: new Set(), own0: 0,
  // the windows: open, where, which on top; the sound-keys window's key
  open: { inst: false, keys: false, clip: false, about: false }, pos: {}, order: [], key: 1,
  // the panel: its page, the drum lane, the step or strip held open, the playing knobs, the keys down with the mouse
  pn: { page: "Form", lane: 0, step: -1, strip: "", v: N.liveDefaults(), remote: true, said: "", master: 44, down: new Set(), song: null },
  // the step playing; the chord of a Loop sounding
  ph: { step: -1, t: 0 }, sounding: "",
  // the emulator, as it last said
  emuOn: false, emuStarting: false, playing: false, emuBars: null, emuKeys: 0, emuRec: 0, btn: 0, emuView: "", emuFollows: false, masked: new Set(), frames: 0,
  // the FM-1: the device, what it holds, Live, the polling
  dev: null, devText: "FM-1 not connected", devTone: "", work: null, live: false, sent: null, linking: false,
  // its 8 slots (slots.js): as they are there, and as they will be after the next Sync (null: not read, or empty); the question it asks
  slots: null, want: null, asking: null,
  devOp: 0, pollP: null, polling: false, remoteOk: null, remoteShown: false, fmStep: 0x80, fmT: 0,
};
export const piece = () => st.set && st.set.pieces[st.piece];
export const say = (text, err = false) => { st.msg = { text, err }; bump(); };
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// a question in a dialog of the app's own (Electron has no window.prompt): resolves to the text typed, true or false;
// null when closed. { text, ok, input: the text to start from, max }
export function ask(q) { return new Promise((res) => { st.ask = { ...q, done: (v) => { st.ask = null; bump(); res(v); } }; bump(); }); }

// an edit: the set isn't saved, the emulator and a Live FM-1 hear it. (They register here: nothing imports them back)
const hearing = { edit: [], open: [], part: [] };
export const whenEdited = (f) => { hearing.edit.push(f); };
export const whenOpened = (f) => { hearing.open.push(f); };
export const whenPut = (f) => { hearing.part.push(f); };        // (a song's part put in whole, by a clip or Undo: f(song))
// (heard: the emulator did it itself, and needs no set sent)
export function edited(heard = false) { st.dirty = true; st.rev++; for (const f of hearing.edit) f(heard); bump(); }
export function partPut(p) { for (const f of hearing.part) f(p); edited(); }
export function onOpen(heard = false) { for (const f of hearing.open) f(heard); }     // (another set, or another of its songs)
