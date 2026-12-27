// SPDX-License-Identifier: GPL-3.0-only
// BLN Studio's model: a set opened for editing, its pieces' values read and
// written as the firmware has them (bln1cuetables.js: the firmware's own table of values), the drum pattern's steps,
// the sirens' knobs, the seed's profiles, what the FM-1's storage would hold. No DOM here: the components draw
// (src/ui), the tests drive this (test/model.test.js). Notes for agents: docs/agents/studio.md.
//   A set opened is made today's format (bln1makeset.js's LIFT: an older piece's missing values 0, as the firmware
//   reads them), so every value sits where the table says. Saved, it is a SET container of today's format: META,
//   GLOB, each piece's PIEC (FULL: every value), each piece's CUES as it came, then the chunks the page doesn't know, and
//   STUD: what only the Studio keeps (below). For the FM-1 (forFm1) the same without STUD.
import { parse, build, nameField, nameFits, name as fieldText, FULL } from "../bln1/bln1container.js";
import { T } from "../bln1/bln1cuetables.js";
import { LIFT, MODES_FROM, P_SMODE } from "../bln1/bln1makeset.js";

export { T, P_SMODE };
export const FORMAT = T.format, NPAR = T.npar, NPIECES = 8, FRAME = 16128, FRAMES = 17, WORK = 1, SET = 2;
export const NSETS = 8, PREP = 2;                   // (the frame store: 17 frames, 2 kept erased ahead of a write)

export class StudioError extends Error {
  constructor(code, msg) { super(msg); this.code = code; }
}

const P = Object.fromEntries(T.params.map((p) => [p.name, p.i]));
const pi = (name) => { if (!(name in P)) throw new Error(`no value "${name}" in the firmware's table`); return P[name]; };
export const PAR = {
  CHORD_VOICE: pi("Chord voice"), PING_VOICE: pi("Ping voice"), BASS_VOICE: pi("Bass voice"), KIT: pi("Kit"),
  NOISE: pi("Noise"), PLAY: pi("Play"), CHANGE: pi("Change"), VARY: pi("Vary"), MOTION: pi("Motion"), DRIFT: pi("Drift"),
  DRUM_PLAY: pi("Drum play"), DRUM_SOUNDS: pi("Drum sounds"), TEMPO: pi("Tempo"), ROOT: pi("Root"), MODE: pi("Mode"),
  SWING: pi("Swing"), CHORD: pi("Chord"), PINGS: pi("Pings"), BASS: pi("Bass"), KICK: pi("Kick level"),
  HATS: pi("Hats level"), NOISE_LEVEL: pi("Crackle"),
  GROOVE: pi("Groove"), GATE: pi("Gate"), STABS: pi("Stabs"), NOISE_DENSITY: pi("Noise density"),
};
export const LANES = ["Kick", "Shaker", "Open", "Rim", "Clap"];
// lane d's steps in bar b (0..3): bar 1 "Kick steps", bars 2-4 "Kick steps 2" .. (amb.h EN_DPAT_W); accents shared
const STEPS = LANES.map((l) => [pi(l + " steps"), pi(l + " steps 2"), pi(l + " steps 3"), pi(l + " steps 4")]);
const ACC = LANES.map((l) => pi(l + " acc"));
export const BARS = [0, 1, 2, 4];                  // Drum play: Auto, 1, 2, 4 bars
export const KITS = T.params[PAR.KIT].text;        // Tight, Deep, Punch, Soft, Dusty
// P_PMODE ("Play"): bits 0-1 the walk's character, bit 2 Loop, bit 3 Hold (amb.h EN_PLOOP, EN_PHOLD)
export const WALKS = ["Home", "Wander", "Free", "Prog"], PLOOP = 4, PHOLD = 8;

// ---------------------------------------------------------------- a set opened
// bytes (a SET, or WORK: the pieces) -> { name, kind, format, meta, glob, pieces: [{ name, chunk, par, cues }], other,
// flags, edits }; every piece FULL (else StudioError "recipe": a piece only the FM-1 can make whole)
export function openSet(bytes) {
  let c;
  try { c = parse(bytes); } catch (e) { throw new StudioError("file", `Not a .bln1 file BLN-1 reads (${e.message}).`); }
  const h = c.header;
  if (h.kind !== WORK && h.kind !== SET) throw new StudioError("file", `Not a set or the pieces (kind ${h.kind}).`);
  if (h.format > FORMAT) throw new StudioError("format", `Made by a newer BLN-1 (format ${h.format}); this BLN Studio knows ${FORMAT}.`);
  if (h.format !== FORMAT && LIFT[h.format] === undefined)
    throw new StudioError("format", `Made by an old BLN-1 (format ${h.format}): load it on the FM-1 and read it back.`);
  const lift = (par) => (par.length < NPAR ? par.concat(new Array(NPAR - par.length).fill(0)) : par.slice(0, NPAR));
  const meta = c.chunks.find((ch) => ch.id === "META") || null, g = c.chunks.find((ch) => ch.id === "GLOB") || null;
  const pieces = [];
  for (const ch of c.chunks.filter((x) => x.id === "PIEC").sort((a, b) => a.index - b.index)) {
    if (ch.kind !== FULL)
      throw new StudioError("recipe", `Piece ${ch.index + 1} is stored as its recipe only: on the FM-1, turn any knob of it and save, then read it again.`);
    pieces.push({ name: fieldText(ch.name), chunk: ch, par: lift(Array.from(ch.par)),
      cues: c.chunks.find((x) => x.id === "CUES" && x.index === ch.index) || null });
  }
  if (!pieces.length) throw new StudioError("file", "No pieces in it.");
  const own = c.chunks.map(readStudio).find(Boolean) || { songs: [] }, { songs, ...studio } = own;
  pieces.forEach((p, k) => { p.studio = isObj(songs[k]) ? songs[k] : {}; });
  const other = c.chunks.filter((x) => !["META", "GLOB", "PIEC", "CUES", STUDIO].includes(x.id));
  if (h.format < MODES_FROM && g && g.par.length > P_SMODE)   // (format 49: a Mode for each piece; before, GLOB's for all)
    for (const p of pieces) p.par[P_SMODE] = g.par[P_SMODE];
  return { name: meta ? fieldText(meta.name) : "", kind: h.kind, format: h.format, flags: h.flags, meta,
    glob: g ? { ...g, par: lift(Array.from(g.par)), sir: keysOf(Array.from(g.sir)) } : null, pieces, other, studio };
}

// ---------------------------------------------------------------- what only the Studio keeps (Ugo, 2026-12-27: "Studio
// should save songs only in the local machine. Porting sets into fm-1 will be handled afterwards")
// a chunk of its own, STUD, which BLN-1 skips: JSON, { v: 1, songs: [{ .. }] }, a song's as piece.studio. What isn't known
// here is kept as it came
//   synth: the Play synth's recording, { bars: 1 | 2 | 4, notes: [[step, length, MIDI note]] in sixteenths, sound: { voice,
//   cut, .. } (panel.js's LIVE) }
//   pings, bass: notes of 2 or 4 bars, { bars, more: [the bars after the first, a step byte each (noteStep)] }: the first
//   bar is the set's own, all an FM-1 plays
const STUDIO = "STUD", isObj = (x) => !!x && typeof x === "object" && !Array.isArray(x);
function readStudio(ch) {
  if (ch.id !== STUDIO) return null;
  try { const o = JSON.parse(new TextDecoder().decode(ch.data)); return isObj(o) && Array.isArray(o.songs) ? o : null; } catch { return null; }
}
function studioChunk(set) {
  const songs = set.pieces.map((p) => p.studio || {}), rest = Object.fromEntries(Object.entries(set.studio || {}).filter(([k]) => k !== "v"));
  if (!songs.some((x) => Object.keys(x).length) && !Object.keys(rest).length) return [];
  return [{ id: STUDIO, data: new TextEncoder().encode(JSON.stringify({ v: 1, ...set.studio, songs })) }];
}
// the synth's recording of a song, as it can be played, or null
const BARS_REC = [1, 2, 4], int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
export function recording(piece) {
  const r = piece && piece.studio && piece.studio.synth;
  if (!isObj(r) || !BARS_REC.includes(r.bars) || !Array.isArray(r.notes)) return null;
  const notes = r.notes.filter((n) => Array.isArray(n) && int(n[0], 0, 63) && int(n[1], 1, 64) && int(n[2], 0, 127));
  return notes.length ? { bars: r.bars, notes, sound: isObj(r.sound) ? r.sound : {} } : null;
}
export function setRecording(piece, r) { piece.studio = { ...piece.studio }; if (r) piece.studio.synth = { ...piece.studio.synth, ...r }; else delete piece.studio.synth; }
// its notes as BLN-1's loop has them (amb.c's syn_ev): [step, note | 0x80 let go], those let go first; and back
export const REC_NOTES = 48;
const around = (bars, steps) => [16, 32, 64].find((n) => n >= Math.max(bars * 16, ...steps.map((s) => s + 1)));
export function recEvents({ bars, notes }) {
  const some = notes.slice(0, REC_NOTES), len = around(bars, some.map((n) => n[0]));
  return [...some.map(([s, l, n]) => [(s + Math.min(l, len)) % len, n | 0x80]), ...some.map(([s, , n]) => [s, n])];
}
export function recNotes(bars, events) {
  const len = around(bars, events.map((e) => e[0])), used = new Set();
  return events.flatMap(([s, n], i) => {
    if (n & 0x80) return [];
    let best = -1, far = len + 1;
    events.forEach(([t, m], j) => { const d = (t - s + len - 1) % len + 1; if (m === (n | 0x80) && !used.has(j) && d < far && j !== i) { best = j; far = d; } });
    if (best >= 0) used.add(best);
    return [[s, best < 0 ? 1 : far, n]];
  }).sort((a, b) => a[0] - b[0] || a[2] - b[2]);
}

// the formats a set can be written in for an older BLN-1 (an FM-1 not updated, the release emulator): today's values
// are an older format's plus new ones at the end (bln1makeset.js's LIFT), so an older one is today's cut short.
// (format 46: no pattern bars 2-4; its Drum play only Auto or 1 bar)
export const OLDEST = 46;
export const canWrite = (f) => f === FORMAT || (f >= OLDEST && f < FORMAT && LIFT[f] !== undefined);
// what writing a set in format f loses: [text] (empty: nothing)
export function losses(set, f = FORMAT) {
  const out = [];
  if (f < 47) out.push(...set.pieces.filter((p) => drumBars(p) > 1).map((p) => `${p.name || "a piece"}: its drums play ${drumBars(p)} bars here, 1 bar on a BLN-1 of format ${f}`));
  if (f < 48) for (const p of set.pieces) for (const t of NOTE_TRACKS) if (written(p, t))
    out.push(`${p.name || "a piece"}: its ${t} notes are yours here; a BLN-1 of format ${f} plays its own`);
  if (f < MODES_FROM && set.pieces.some((p) => p.par[P_SMODE] !== set.pieces[0].par[P_SMODE]))
    out.push(`the songs' own Modes: a BLN-1 of format ${f} has one for all, ${T.smodes[set.pieces[0].par[P_SMODE]]}`);
  return out;
}

// (format 48) written notes: a bar of 16 steps for Chord, Pings, Bass (amb.h P_NOTE0: 8 words a track, step 2k in word
// k's low byte). A step: 0 rest, 0x7F tie, bit 7 accent; Pings and Bass 1..0x7E = 64 + semitones over the root of the
// chord playing (the walk moves them); Chord any 1..0x7E strikes the chord playing. A track with no word set: BLN-1's
export const NOTE_TRACKS = ["Chord", "Pings", "Bass"];
export const NOTE_TIE = 0x7f, NOTE_ACC = 0x80, NOTE_ROOT = 64;
const noteW = (t, k) => T.params.findIndex((q) => q.name === `${t} notes ${k + 1}`);
export const hasNotes = () => noteW("Bass", 0) >= 0;
const longer = (piece, t) => { const x = piece.studio && piece.studio[t.toLowerCase()]; return t !== "Chord" && isObj(x) && (x.bars === 2 || x.bars === 4) && Array.isArray(x.more) ? x : null; };
export const noteBars = (piece, t) => { const x = longer(piece, t); return x ? x.bars : 1; };
export function written(piece, t) { if (!hasNotes()) return false; if (longer(piece, t)) return true; for (let k = 0; k < 8; k++) if (piece.par[noteW(t, k)]) return true; return false; }
export function noteStep(piece, t, s) { if (s > 15) { const x = longer(piece, t); return x && s < 16 * x.bars ? x.more[s - 16] & 0xff : 0; } return ((piece.par[noteW(t, s >> 1)] & 0xffff) >> ((s & 1) * 8)) & 0xff; }
export function setNoteStep(piece, t, s, v) {
  if (s > 15) {
    const x = longer(piece, t);
    if (x && s < 16 * x.bars) piece.studio = { ...piece.studio, [t.toLowerCase()]: { ...x, more: Array.from({ length: 16 * (x.bars - 1) }, (_, i) => (i === s - 16 ? v & 0xff : x.more[i] | 0)) } };
    return;
  }
  const i = noteW(t, s >> 1), w = piece.par[i] & 0xffff, sh = (s & 1) * 8;
  const n = (w & ~(0xff << sh)) | ((v & 0xff) << sh);
  piece.par[i] = n > 32767 ? n - 65536 : n;
}
// 1, 2 or 4 bars (Pings, Bass): a bar added is the one it repeats
export function setNoteBars(piece, t, bars) {
  const was = noteBars(piece, t), all = Array.from({ length: 16 * bars }, (_, i) => noteStep(piece, t, i % (16 * was)));
  piece.studio = { ...piece.studio };
  if (bars > 1) piece.studio[t.toLowerCase()] = { bars, more: all.slice(16) }; else delete piece.studio[t.toLowerCase()];
}
// the notes, each with its holds: [{ s, len, b }], and put in
export function noteList(piece, t) {
  const n = 16 * noteBars(piece, t), out = [];
  for (let s = 0; s < n; s++) {
    const b = noteStep(piece, t, s), v = b & 0x7f;
    if (!v || v === NOTE_TIE) continue;
    let len = 1;
    while (s + len < n && (noteStep(piece, t, s + len) & 0x7f) === NOTE_TIE) len++;
    out.push({ s, len, b });
  }
  return out;
}
export function setNoteList(piece, t, list, bars = noteBars(piece, t)) {
  if (bars !== noteBars(piece, t)) setNoteBars(piece, t, bars);
  const all = Array(16 * bars).fill(0);
  for (const n of list) for (let k = 0; k < n.len && n.s + k < all.length; k++) all[n.s + k] = k ? NOTE_TIE : n.b;
  all.forEach((v, s) => setNoteStep(piece, t, s, v));
}
export function clearNotes(piece, t) { if (longer(piece, t)) setNoteBars(piece, t, 1); for (let k = 0; k < 8; k++) piece.par[noteW(t, k)] = 0; }

// ---------------------------------------------------------------- what BLN-1 plays before you write it
// Home patterns, the ones the engine starts from (amb.c). Copied here: keep them in step with GROOVE, GROOVE_PAT,
// GROOVE_GATE, GROOVE_GSPAN, RIFF, STAB_FIG, EN_MODE_POOL, en_euclid, nz_dens. Vary, Density's thinning and the
// noise's nudges come later, in the phrase, so a lane shows this picture and says so.
const bits = (...xs) => xs.reduce((m, a) => m | (1 << a), 0);
const MODE_POOL = [                                 // EN_MODE_POOL (the root is always in the scale)
  bits(0, 2, 4, 5, 7, 9, 11), bits(0, 2, 3, 5, 7, 9, 10), bits(0, 1, 3, 5, 7, 8, 10), bits(0, 2, 4, 6, 7, 9, 11),
  bits(0, 2, 4, 5, 7, 9, 10), bits(0, 2, 3, 5, 7, 8, 10), bits(0, 2, 4, 7, 9), bits(0, 3, 5, 7, 10),
  bits(0, 2, 3, 7, 8), bits(0, 1, 5, 7, 8), bits(0, 1, 5, 6, 10), bits(0, 2, 5, 7, 9), bits(0, 1, 5, 7, 10)];
const GROOVE_RIFF = 7, GROOVE_QUAD = 5;            // pattern numbers (GROOVE_PAT), not the knob's order
const GROOVE_PAT = [0, 1, 2, 4, 3, GROOVE_QUAD, 6, 7, 8, 9];
const GROOVE = [0x0001, 0x4444, 0x0909, 0x4949, 0x0481, 0x4141, 0x1111, 0x0510, 0x5500, 0x2A80];
const GROOVE_GATE = [15, 3.25, 2.2, 1.8, 2.6, 4.4, 2.3, 1, 1.5, 1.25];
const GROOVE_GSPAN = [0.075, 1, 1, 1, 1, 1, 1, 1, 1, 1];
const QUAD_SHORT = 1.5 / 4.4;
const RIFF = [                                      // Nile, Zion, Satta: bars, then each bar's scale degrees in order
  { bars: 2, bar: [0x0510, 0x0510], deg: [[0, 2, 2], [0, -3, -3]] },
  { bars: 4, bar: [0x5500, 0x0151, 0x7500, 0x0151], deg: [[-3, -3, -1, -1], [-3, -3, -1, 0], [0, -1, -2, -2, -3], [-4, -4, -3, 0]] },
  { bars: 4, bar: [0x2A80, 0x2A82, 0x2BC0, 0x2A80], deg: [[-3, 0, 0, 0], [-1, 2, 4, 4, 4], [-3, -3, 0, 0, 0, 0], [-3, 0, 0, 0]] },
];
const STAB_FIG = [                                  // Density past 6: Quadrant, Loop, Skank (bar A; the lane shows A)
  { bar: 0x1144 }, { bar: 0x1FFF }, { bar: 0x1010 }];
const STAB_NCOUNT = 6;

// Bjorklund, as en_euclid: bit i set means a hit on step i. rot walks the pattern on.
export function euclid(k, n, rot) {
  if (n <= 0 || n > 32 || k <= 0) return 0;
  if (k > n) k = n;
  const gb = new Array(n), gl = new Array(n);
  for (let i = 0; i < n; i++) { gb[i] = i < k ? 1 : 0; gl[i] = 1; }
  let ng = n, heads = k, tails = n - k;
  while (tails > 1 && heads > 0) {
    const pairs = heads < tails ? heads : tails;
    for (let i = 0; i < pairs; i++) {
      gb[i] = (gb[i] | (gb[ng - pairs + i] << gl[i])) >>> 0;
      gl[i] += gl[ng - pairs + i];
    }
    if (heads > tails) { tails = heads - pairs; heads = pairs; }
    else { tails -= pairs; heads = pairs; }
    ng = heads + tails;
  }
  let m = 0, pos = 0;
  for (let i = 0; i < ng; i++) {
    for (let j = 0; j < gl[i]; j++) if ((gb[i] >>> j) & 1) m |= 1 << ((pos + j + rot) % n + n) % n;
    pos += gl[i];
  }
  return m >>> 0;
}
const scaleOf = (mode) => {
  const pool = MODE_POOL[(mode >= 0 && mode < MODE_POOL.length ? mode : 5)] | 1;
  const steps = [];
  for (let i = 0; i < 12; i++) if ((pool >> i) & 1) steps.push(i);
  return steps;
};
// a riff degree, in semitones from the chord's root, when that root is the key's (riff_semi at degree 0)
const degreeSemi = (steps, d) => {
  if (!d) return 0;
  const n = steps.length || 1, a = d;
  const q = a >= 0 ? Math.floor(a / n) : -Math.floor((n - 1 - a) / n);
  return steps[a - q * n] + 12 * q;
};
const bassGate = (pat, gate) => {
  const r = gate * 0.02, span = r > 0 ? r * GROOVE_GSPAN[pat] : r;
  return Math.min(GROOVE_GATE[pat] * 2 ** span, 15.8);
};
// the bass's home bar: 16 cells { attack, tie, semi }. bars is 1, or the riff's length. semi is from the root.
export function bassHome(piece, bar = 0) {
  const knob = Math.max(0, Math.min(GROOVE_PAT.length - 1, piece.par[PAR.GROOVE] | 0));
  const pat = GROOVE_PAT[knob];
  const riff = pat >= GROOVE_RIFF ? RIFF[pat - GROOVE_RIFF] : null;
  const bars = riff ? riff.bars : 1;
  const b = ((bar % bars) + bars) % bars;
  const mask = riff ? riff.bar[b] : GROOVE[pat];
  const steps = scaleOf(piece.par[PAR.MODE]);
  const degs = riff ? riff.deg[b] : null;
  const gate0 = bassGate(pat, piece.par[PAR.GATE] || 0);
  const attacks = [];
  for (let s = 0, j = 0; s < 16; s++) if ((mask >> s) & 1) {
    const semi = degs ? degreeSemi(steps, degs[Math.min(j, degs.length - 1)]) : 0;
    const g = pat === GROOVE_QUAD && (s & 7) === 6 ? gate0 * QUAD_SHORT : gate0;
    attacks.push({ s, semi, hold: Math.max(0, Math.ceil(g - 1e-6) - 1) });
    j++;
  }
  const cells = Array.from({ length: 16 }, () => ({ attack: false, tie: false, semi: 0 }));
  attacks.forEach((a, i) => {
    const next = i + 1 < attacks.length ? attacks[i + 1].s : 16;
    cells[a.s] = { attack: true, tie: false, semi: a.semi };
    for (let s = a.s + 1; s < Math.min(a.s + 1 + a.hold, next, 16); s++) cells[s] = { attack: false, tie: true, semi: 0 };
  });
  return { bars, bar: b, cells };
}
// the chord's home stabs, one bar: bit i a stab on step i (a count is Euclidean, rotated by 2; a figure is its bar A)
export function chordStabs(piece) {
  const v = piece.par[PAR.STABS] | 0;
  if (v > STAB_NCOUNT) return STAB_FIG[v - STAB_NCOUNT - 1]?.bar ?? 0;
  const k = v < 1 ? 1 : v > STAB_NCOUNT ? STAB_NCOUNT : v;
  return euclid(k, 16, 2);
}
// the noise's home hits over two bars (32 steps). The engine turns and nudges this. fade is the last hit's step
// when Density has not reached it yet (-1: every hit whole).
export function noiseHome(piece) {
  const v = Math.max(0, Math.min(100, piece.par[PAR.NOISE_DENSITY] | 0));
  const hits = Math.floor((v * 16 + 99) / 100);
  const pat = euclid(hits, 32, 0);
  let fade = -1;
  if (pat && hits) {
    const pv = (v * 16 - (hits - 1) * 100) * 0.01;
    if (pv < 0.996) fade = 31 - Math.clz32(pat);
  }
  return { hits, pat, fade };
}

// the set's bytes (a SET of today's format, or an older one canWrite takes), all of it, for the disk; StudioError "name" /
// "format". For the FM-1: without the Studio's own, and no bigger than it stores ("size")
export const saveSet = (set, format = FORMAT) => write(set, format, studioChunk(set));
export function forFm1(set, format = FORMAT) {
  const out = write(set, format, []);
  if (out.length > FRAME) throw new StudioError("size", `Too big for the FM-1 (${out.length} bytes; 16,128 at most).`);
  return out;
}
function write(set, format, studio) {
  if (!canWrite(format)) throw new StudioError("format", `This BLN Studio writes formats ${OLDEST} to ${FORMAT}, not ${format}: update the FM-1.`);
  const npar = format === FORMAT ? NPAR : LIFT[format];
  const cut = (par, isPiece) => { const q = par.slice(0, npar); if (isPiece && format < 47 && q[PAR.DRUM_PLAY] > 1) q[PAR.DRUM_PLAY] = 1; return q; };
  const field = (text, what) => {
    let f;
    try { f = text ? nameField(text) : new Uint8Array(16); } catch (_) { throw new StudioError("name", `${what}: "${text}" is not a name the FM-1 takes.`); }
    if (text && nameFits(f) < 0) throw new StudioError("name", `${what}: "${text}" is wider than the FM-1 shows.`);
    return f;
  };
  const n = set.pieces.length;
  if (n < 1 || n > NPIECES) throw new StudioError("count", `A set has 1 to 8 pieces (${n}).`);
  const chunks = [set.meta ? { ...set.meta, name: field(set.name, "The set's name"), source: 1 } :
    { id: "META", name: field(set.name, "The set's name"), fw: new Uint8Array(16), source: 1, migrated: 0, saves: 0 }];
  const gpar = set.glob ? cut(set.glob.par, false) : null;
  if (gpar) gpar[P_SMODE] = set.pieces[0].par[P_SMODE];   // (an older format's one Mode for all: the first piece's)
  if (set.glob) chunks.push({ ...set.glob, par: gpar, sir: set.glob.sir.slice(), setlen: n < NPIECES ? n : 0 });
  set.pieces.forEach((p, k) => chunks.push({ ...p.chunk, kind: FULL, index: k, par: cut(p.par, true),
    name: field(p.name, `Piece ${k + 1}'s name`) }));
  set.pieces.forEach((p, k) => { if (p.cues) chunks.push({ ...p.cues, index: k }); });
  chunks.push(...set.other, ...studio);
  const out = build({ header: { format, kind: SET, npieces: n, flags: set.flags & 1, rsv: [0, 0] }, chunks });
  parse(out);
  return out;
}

export const clone = (set) => openSet(saveSet(set));

// ---------------------------------------------------------------- values
export const info = (i) => T.params[i];
export function clamp(i, v) { const p = T.params[i]; return Math.max(p.lo, Math.min(p.hi, Math.round(v))); }
export function setPar(piece, i, v) { piece.par[i] = clamp(i, v); return piece.par[i]; }
export function show(i, v) { const p = T.params[i]; return p.text ? p.text[v - p.lo] ?? String(v) : String(v); }

// the knobs, grouped by the FM-1's page each sits on (the table's "at"): { page: [{ i, label, help }] }
export function pages() {
  const out = {};
  for (const p of T.params) for (const [page, label, help] of p.at) (out[page] ||= []).push({ i: p.i, label, help });
  return out;
}

// the Sounds page: each sound, its voice (a value, or null), the FM-1 pages that shape it
export const SOUNDS = [
  { id: "chord", name: "Chord", voice: PAR.CHORD_VOICE, pages: ["Chord voice", "Chord FM", "Chord filter", "Chord LFO", "Chord glide", "Chord strip"] },
  { id: "pings", name: "Pings", voice: PAR.PING_VOICE, pages: ["Pings voice", "Pings", "Pings FM", "Pings strip"] },
  { id: "bass", name: "Bass", voice: PAR.BASS_VOICE, pages: ["Bass voice", "Bass", "Bass FM", "Bass strip"] },
  { id: "kick", name: "Kick", voice: PAR.KIT, pages: ["Kick", "Drums", "Kick strip"] },
  { id: "hats", name: "Hats", voice: PAR.KIT, pages: ["Hats", "Hats strip"] },
  { id: "noise", name: "Noise", voice: PAR.NOISE, pages: ["Noise", "Noise voice", "Noise space", "Noise LFO", "Noise glide", "Noise strip"] },
  { id: "space", name: "Dub & space", voice: null, pages: ["Dub", "Echo", "Arrangement"] },
];

// ---------------------------------------------------------------- the scale (a piece's pool: bit n, n semitones over the root)
export function setMode(piece, m) { setPar(piece, PAR.MODE, m); piece.chunk.pool = MODE_POOL[piece.par[PAR.MODE]]; }
const fromRoot = (piece, pc) => (pc - piece.par[PAR.ROOT] + 12) % 12;
export const inScale = (piece, pc) => ((piece.chunk.pool >> fromRoot(piece, pc)) & 1) === 1;
// a note in or out, as the FM-1's keys do it (ui.c toggle_note): "" done, else why not
export function toggleNote(piece, pc) {
  const rel = fromRoot(piece, pc), pool = piece.chunk.pool ^ (1 << rel);
  if (!rel) return "The root stays: change it on the Key page.";
  if (pool.toString(2).replace(/0/g, "").length < 3) return "Three notes at least.";
  piece.chunk.pool = pool;
  return "";
}

// ---------------------------------------------------------------- the drum pattern
export const drumBars = (piece) => BARS[piece.par[PAR.DRUM_PLAY]] || 0;      // 0: Auto (BLN-1 writes them)
export function setDrumBars(piece, bars) {
  const m = BARS.indexOf(bars);
  if (m < 0) throw new StudioError("bars", `Auto, 1, 2 or 4 bars (${bars}).`);
  const was = drumBars(piece);
  piece.par[PAR.DRUM_PLAY] = m;
  // from Auto, nothing written yet: a plain start (the kick on the four, the shaker between, the open hat off-beat)
  if (!was && bars && STEPS.every((w) => !piece.par[w[0]])) {
    const START = [0x1111, 0x4444, 0x0000, 0x0000, 0x1010];
    START.forEach((v, d) => { piece.par[STEPS[d][0]] = signed(v); });
  }
  // a bar never written takes the one it repeats (as the FM-1's pat_grow)
  if (bars > Math.max(1, was)) for (let d = 0; d < LANES.length; d++)
    for (let b = Math.max(1, was); b < bars; b++) if (!piece.par[STEPS[d][b]]) piece.par[STEPS[d][b]] = piece.par[STEPS[d][b % Math.max(1, was)]];
}
const word = (v) => v & 0xffff, signed = (w) => (w & 0x8000 ? w - 0x10000 : w);
export function step(piece, lane, bar, s) { return (word(piece.par[STEPS[lane][bar]]) >> s & 1) === 1; }
export function accent(piece, lane, s) { return (word(piece.par[ACC[lane]]) >> s & 1) === 1; }
// a step's state: 0 off, 1 on, 2 on and accented
export function stepState(piece, lane, bar, s) { return step(piece, lane, bar, s) ? (accent(piece, lane, s) ? 2 : 1) : 0; }
export function setStep(piece, lane, bar, s, state) {
  if (!drumBars(piece)) setDrumBars(piece, 1);         // (a step written on Auto: the pattern plays as written, 1 bar)
  const w = word(piece.par[STEPS[lane][bar]]), a = word(piece.par[ACC[lane]]), bit = 1 << s;
  piece.par[STEPS[lane][bar]] = signed(state ? w | bit : w & ~bit);
  if (state) piece.par[ACC[lane]] = signed(state === 2 ? a | bit : a & ~bit);
}
// each lane's own sound: 0 the piece's Kit, 1..5 kit 0..4 (3 bits a lane, "Drum sounds")
export const laneSound = (piece, lane) => (piece.par[PAR.DRUM_SOUNDS] >> (3 * lane)) & 7;
export function setLaneSound(piece, lane, v) {
  if (!(v >= 0 && v <= KITS.length)) throw new StudioError("sound", `No such sound (${v}).`);
  piece.par[PAR.DRUM_SOUNDS] = (piece.par[PAR.DRUM_SOUNDS] & ~(7 << (3 * lane))) | (v << (3 * lane));
}

// ---------------------------------------------------------------- the seed: how BLN-1 varies what was designed
export const chordPlay = (piece) => (piece.par[PAR.PLAY] & PHOLD ? "Hold" : piece.par[PAR.PLAY] & PLOOP ? "Loop" : "Walk");
export const walk = (piece) => WALKS[(piece.par[PAR.PLAY] & 3) % WALKS.length];
export function setChordPlay(piece, play, character = walk(piece)) {
  const w = WALKS.indexOf(character);
  if (w < 0 || !["Hold", "Loop", "Walk"].includes(play)) throw new StudioError("seed", `Hold, Loop or Walk (${play}, ${character}).`);
  piece.par[PAR.PLAY] = w | (play === "Hold" ? PLOOP | PHOLD : play === "Loop" ? PLOOP : 0);
}
// the four profiles: values the FM-1 has today (the Form page and the Chords page)
export const PROFILES = [
  { name: "Smooth walk", about: "The default: chords walk close to home in a minor key (Prog), slow changes, gentle variation.",
    play: "Walk", walk: "Prog", change: 2, vary: 45, motion: 35, drift: 15 },
  { name: "Locked", about: "What you designed, held: one chord, the loop barely changes, the sound stays put.",
    play: "Hold", walk: "Prog", change: 6, vary: 10, motion: 10, drift: 0 },
  { name: "Lively", about: "Chords wander further, change every 4 bars; the loop and arrangement move more.",
    play: "Walk", walk: "Wander", change: 1, vary: 70, motion: 60, drift: 35 },
  { name: "Free", about: "Anything goes: the walk roams, changes every 2 bars, restless loop and sound.",
    play: "Walk", walk: "Free", change: 0, vary: 95, motion: 85, drift: 60 },
];
export function applyProfile(piece, k) {
  const p = PROFILES[k];
  setChordPlay(piece, p.play, p.walk);
  setPar(piece, PAR.CHANGE, p.change); setPar(piece, PAR.VARY, p.vary);
  setPar(piece, PAR.MOTION, p.motion); setPar(piece, PAR.DRIFT, p.drift);
}
export function profileOf(piece) {
  return PROFILES.findIndex((p) => chordPlay(piece) === p.play && (p.play === "Hold" || walk(piece) === p.walk) &&
    piece.par[PAR.CHANGE] === p.change && piece.par[PAR.VARY] === p.vary && piece.par[PAR.MOTION] === p.motion &&
    piece.par[PAR.DRIFT] === p.drift);
}

// ---------------------------------------------------------------- the sirens (GLOB: every piece's)
// a set's as the firmware takes them (project.c's sir_clamp): an old Whoop, Hi-lo or Laser untouched is the sound key's
// default, and a value past its range its end
const OLD_SIR = [null, [0, 11, 12, 50], [0, 3, 7, 50], [0, 15, 24, 50]];
const keysOf = (sir) => T.sirens.flatMap((q, s) => {
  const v = sir.slice(s * T.nsk, (s + 1) * T.nsk), old = OLD_SIR[s] && OLD_SIR[s].every((x, k) => v[k] === x);
  return q.knobs.map((kn, k) => (old ? kn.def : Math.max(kn.lo, Math.min(kn.hi, v[k] ?? kn.def))));
});
export const sirenKnob = (set, s, k) => (set.glob ? set.glob.sir[s * T.nsk + k] : T.sirens[s].knobs[k].def);
export function setSirenKnob(set, s, k, v) {
  if (!set.glob) throw new StudioError("glob", "This file has no set-wide settings (no GLOB).");
  const kn = T.sirens[s].knobs[k];
  set.glob.sir[s * T.nsk + k] = Math.max(kn.lo, Math.min(kn.hi, Math.round(v)));
}
export const sirenText = (s, k, v) => { const kn = T.sirens[s].knobs[k]; return kn.text ? kn.text[v - kn.lo] ?? String(v) : String(v); };

// ---------------------------------------------------------------- storage: what the FM-1 would hold
// 17 frames of 16 KB: its pieces, a frame for each set (waiting: those not there yet), 2 kept erased
// -> { frames: [ "work" | "set" | "new" | "prep" | "free" ] (17), free (KB) }
export function storage(sets, waiting = 0) {
  const free = FRAMES - PREP - 1 - sets, of = (n, what) => Array(n).fill(what);
  return { frames: ["work", ...of(sets - waiting, "set"), ...of(waiting, "new"), ...of(free, "free"), ...of(PREP, "prep")], free: free * 16 };
}

// ---------------------------------------------------------------- the library
// an item: { id, name, kind ("set"), bytes, origin, made (ms), versions: [{ at, bytes }] }
export function newItem(bytes, origin, name = null) {
  const set = openSet(bytes);
  return { id: `i${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`, name: name ?? (set.name || "Untitled"),
    kind: "set", bytes, origin, made: Date.now(), versions: [] };
}
// a set's bytes with another name (12 characters at most: fitName)
export function renamed(bytes, name) { const set = openSet(bytes); set.name = name; return saveSet(set); }
// a set to start from: like's, with one song, every value where BLN-1 starts it
export function freshSet(like, name) {
  const set = openSet(like), p = set.pieces[0];
  Object.assign(p, { name: "Song 1", par: T.params.map((q) => q.def), cues: null, studio: {} });
  Object.assign(p.chunk, { recipe: 0, pings_ok: 0 });
  setPar(p, PAR.TEMPO, 130); setMode(p, p.par[PAR.MODE]);
  if (set.glob) set.glob.sir = T.sirens.flatMap((q) => q.knobs.map((k) => k.def));
  Object.assign(set, { name, pieces: [p], other: [], studio: {} });
  return saveSet(set);
}
// before a Sync (Ugo, 2026-12-27: "a consistency check of a given session before syncing to fm1"): a set as the FM-1 will
// get it, in format f; its own is reads; takes(bytes): BLN-1's own answer to it (< 0: refused). -> { bytes, wrong: [text] (it can't go),
// left: [text] (what won't be the same there) }
export function checkSet(bytes, f, takes = () => 0, reads = f) {
  let set;
  try { set = openSet(bytes); } catch (e) {
    // (one read from the FM-1 that this app can't open goes back as it is, unless that FM-1 couldn't read it)
    if (e.code === "recipe" || (e.code === "format" && parse(bytes).header.format <= reads)) return { bytes, wrong: [], left: ["can't be checked here: it goes as it is"] };
    return { bytes, wrong: [e.message], left: [] };
  }
  const song = (p, k) => p.name || `song ${k + 1}`, left = [];
  set.pieces.forEach((p, k) => {
    const r = recording(p), n = p.par.filter((v, i) => v !== clamp(i, v)).length, more = Object.keys(p.studio).filter((x) => !["synth", "pings", "bass"].includes(x));
    if (r) left.push(`${song(p, k)}: its synth recording (${r.notes.length} note${r.notes.length > 1 ? "s" : ""})`);
    for (const t of ["Pings", "Bass"]) if (noteBars(p, t) > 1) left.push(`${song(p, k)}: its ${t.toLowerCase()} after the first bar (${noteBars(p, t)} bars here)`);
    if (more.length) left.push(`${song(p, k)}: ${more.join(", ")}`);
    if (n) left.push(`${song(p, k)}: ${n} value${n > 1 ? "s" : ""} past the range, set to its end`);
  });
  left.push(...losses(set, f));
  try {
    const out = forFm1(set, f), rc = takes(out);
    if (fingerprint(out, f) !== fingerprint(bytes, f)) return { bytes: out, wrong: ["It doesn't read back as it was written."], left };
    return { bytes: out, wrong: rc < 0 ? [`BLN-1 refuses it (${rc}).`] : [], left };
  } catch (e) { return { bytes, wrong: [e.message], left }; }
}
// what makes two sets the same one to the FM-1 (written in format f): the names, every value, the cues. Not when or by
// what it was saved
export function fingerprint(bytes, f = FORMAT) {
  const s = openSet(f === FORMAT ? bytes : saveSet(openSet(bytes), f));
  return JSON.stringify([s.name, s.pieces.map((p) => [p.name, p.par, p.chunk.pool, p.cues && { ...p.cues, index: 0 }]), s.glob && s.glob.sir]);
}
// a new version: the old bytes kept (the last 20)
export function commit(item, bytes) {
  return { ...item, versions: [...item.versions, { at: Date.now(), bytes: item.bytes }].slice(-20), bytes };
}
// a name the FM-1 takes, from any text (12 characters at most, what fits)
export function fitName(text) {
  let t = (text || "").replace(/[^A-Za-z0-9 .\-'&!?/+#():,_]/g, "").trim().slice(0, 12);
  while (t) { try { if (nameFits(nameField(t)) >= 0) return t; } catch (_) { /* shorter */ } t = t.slice(0, -1).trim(); }
  return "Untitled";
}
// the same, not one of those taken: "Freitag", "Freitag 2", ..
export function freeName(text, taken) {
  const name = fitName(text);
  if (!taken.includes(name)) return name;
  for (let k = 2; ; k++) for (let n = 12; n >= 0; n--) {
    const t = `${name.slice(0, n).trim()} ${k}`.trim();
    if (fitName(t) === t) { if (taken.includes(t)) break; return t; }
  }
}
