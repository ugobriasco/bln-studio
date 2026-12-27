// SPDX-License-Identifier: GPL-3.0-only
// The tracks of a piece, as lanes: sound = its sound in M.SOUNDS (the window it opens), level = its level's value,
// lane = a drum lane (M.LANES). The Play synth (synth) is played, not written: its recording is the
// Studio's own (synth.js), its mute and level the emulator's.
import * as M from "../studio/model.js";
import { piece, st, whenEdited, whenOpened } from "./state.js";

export const TRACKS = [
  { name: "Chord", sound: 0, level: M.PAR.CHORD }, { name: "Synth", synth: true }, { name: "Pings", sound: 1, level: M.PAR.PINGS },
  { name: "Bass", sound: 2, level: M.PAR.BASS },
  ...M.LANES.map((l, d) => ({ name: l, lane: d, sound: d === 0 ? 3 : 4, level: d === 0 ? M.PAR.KICK : d === 1 ? M.PAR.HATS : undefined })),
  { name: "Noise", sound: 5, level: M.PAR.NOISE_LEVEL }];
export const SYNTH = TRACKS.findIndex((t) => t.synth);
export const TRACK_PAGE = { Chord: "Chord", Pings: "Pings", Bass: "Bass", Kick: "Kick", Shaker: "Hats", Open: "Hats", Rim: "Drums", Clap: "Drums", Noise: "Noise", Synth: "Play" };
// the instrument a track is to the firmware (en_audition's t): 0 chord, 1 pings, 2 bass, 3 + a drum lane, -1 none
export const instrumentOf = (k) => { const t = TRACKS[k]; return !t ? -1 : t.lane !== undefined ? 3 + t.lane : t.sound <= 2 ? t.sound : -1; };
// the part of a song a clip goes to there (studio/clips.js's PARTS): the five drums are one; Noise none
export const partOf = (t) => (t.synth ? "synth" : t.lane !== undefined ? "drums" : ["chord", "pings", "bass"][t.sound] || "");
export const NOTES_OF = { 0: "Chord", 1: "Pings", 2: "Bass" };
export const trackOff = (k) => st.mute.has(k) || (st.solo >= 0 && st.solo !== k);

// a value's index by name. (Two are called Shape: the bass voice's, 45, a sound; the Arrangement's, 238, Evolution's: that one)
export const PI = (name) => (name === "Shape" ? M.T.params.findLastIndex((q) => q.name === name) : M.T.params.findIndex((q) => q.name === name));

// Evolution: how BLN-1 grows the seed over time. Never in the lanes or the instruments: those are the seed (Ugo,
// 2026-12-15); an instrument's page shows their place empty
export const EVO = new Set(["Change", "Vary", "Motion", "Drift", "Chord vary", "Pings vary", "Bass vary", "Drums vary", "Noise vary", "Pickup",
  "Shape", "Intro", "Main", "Outro", "Intro kind", "Song mode"].map(PI).filter((i) => i >= 0));

const PAGES_OF = M.pages();
export const pageKnobs = (page) => PAGES_OF[page] || [];
export const soundPages = (k) => M.SOUNDS[k].pages.filter((pg) => pageKnobs(pg).some((x) => !EVO.has(x.i)));
export function soundParams(k) { const s = M.SOUNDS[k]; return [...new Set([...(s.voice !== null ? [s.voice] : []), ...s.pages.flatMap((pg) => pageKnobs(pg).map((x) => x.i))])]; }

export const NOTE = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
const IV = ["R", "b2", "2", "b3", "3", "4", "b5", "5", "b6", "6", "b7", "7"];
export const ivName = (semi) => (semi < 0 ? "↓" : semi >= 12 ? "↑" : "") + IV[((semi % 12) + 12) % 12];

export function fitBar() { if (piece()) st.bar = Math.min(st.bar, Math.max(0, M.drumBars(piece()) - 1)); }   // (the drums' bar shown: one there is)
whenEdited(fitBar); whenOpened(fitBar);
