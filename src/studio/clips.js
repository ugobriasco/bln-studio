// SPDX-License-Identifier: GPL-3.0-only
// Clips (Ugo, 2026-12-27): a drum pattern, a run of chords or a line of notes, kept on its own to use again in any song. The
// pattern only: a song plays it with its own sounds. No DOM here (test/clips.test.js). A clip, as its file has it:
//   drums:  { id, kind, name, bars: 1 | 2 | 4, lanes: [5 texts of 16 * bars steps: "." off, "x" on, "X" accented] }
//   chords: { .., key: the root it was made in (0 C .. 11 B), chords: [{ r, q, x (the slots' Root, Kind, Type), n: how many
//           changes it lasts }], hits: 16 steps as above ("" or none on: BLN-1 strikes them itself) }
//   notes:  { .., bars, notes: [[step, length, semitones from the root]], from: the part it was taken from }
// A song gets a copy (putClip): the chords moved to its key, the notes from its root.
import * as M from "./model.js";

export const KINDS = { drums: "Drums", chords: "Chords", notes: "Notes" };
export const FITS = { drums: ["drums"], chords: ["chord"], notes: ["pings", "bass", "synth"] };   // the parts of a song a kind goes to
export const PARTS = { chord: "chords", synth: "synth", pings: "pings", bass: "bass", drums: "drums" };
export const NAME_MAX = 20, SLOTS = 8, SEMIS = [-24, 36];
const BARS = [1, 2, 4], TRACK = { pings: "Pings", bass: "Bass" };
const S16 = Array.from({ length: 16 }, (_, s) => s), int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi, mod12 = (n) => ((n % 12) + 12) % 12;
const slot = (k) => ["Root", "Kind", "Type"].map((w) => M.T.params.findIndex((q) => q.name === `${w} ${k + 1}`)), WORD = [".", "x", "X"];
export const steps = (text) => [...text].map((c) => Math.max(0, WORD.indexOf(c))), text = (list) => list.map((v) => WORD[v]).join("");

export const cleanName = (t) => [...String(t ?? "")].filter((c) => c >= " " && c !== "\x7f").join("").trim().slice(0, NAME_MAX).trim() || "Untitled";
export function freeName(name, taken) {
  const t = cleanName(name);
  if (!taken.includes(t)) return t;
  for (let k = 2; ; k++) { const x = `${t.slice(0, NAME_MAX - 1 - String(k).length).trim()} ${k}`; if (!taken.includes(x)) return x; }
}
// a clip from a file, or null where it isn't one
export function readClip(o) {
  if (!o || typeof o !== "object" || !(o.kind in KINDS)) return null;
  const base = { id: typeof o.id === "string" && o.id ? o.id : newId(), kind: o.kind, name: cleanName(o.name) };
  const line = (t, n) => typeof t === "string" && t.length === n && /^[.xX]*$/.test(t);
  if (o.kind === "chords") {
    const some = Array.isArray(o.chords) ? o.chords.filter((c) => c && int(c.r, 0, 11) && int(c.q, 1, 6) && int(c.x, 0, 6) && int(c.n, 1, SLOTS)).map(({ r, q, x, n }) => ({ r, q, x, n })) : [];
    return some.length ? { ...base, key: int(o.key, 0, 11) ? o.key : some[0].r, chords: some, hits: line(o.hits, 16) ? o.hits : "" } : null;
  }
  if (!BARS.includes(o.bars)) return null;
  if (o.kind === "drums") return Array.isArray(o.lanes) && o.lanes.length === M.LANES.length && o.lanes.every((t) => line(t, 16 * o.bars)) ? { ...base, bars: o.bars, lanes: [...o.lanes] } : null;
  if (!Array.isArray(o.notes)) return null;
  const notes = o.notes.filter((n) => Array.isArray(n) && int(n[0], 0, 16 * o.bars - 1) && int(n[1], 1, 64) && int(n[2], -63, 62)).map((n) => n.slice(0, 3));
  return { ...base, bars: o.bars, notes, ...(FITS.notes.includes(o.from) ? { from: o.from } : {}) };
}
export const newId = () => `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
export function freshClip(kind) {
  if (kind === "drums") return { kind, bars: 1, lanes: M.LANES.map((_, d) => (d ? ".".repeat(16) : "x...".repeat(4))) };
  if (kind === "chords") return { kind, key: 9, chords: [{ r: 9, q: 2, x: 0, n: 1 }], hits: "..x...x...x...x." };
  return { kind, bars: 1, notes: [] };
}

// ---------------------------------------------------------------- changed in its window (each gives a new clip)
export const lasts = (c) => c.chords.reduce((n, x) => n + x.n, 0);
const turned = (t, i, v) => t.slice(0, i) + WORD[v] + t.slice(i + 1);
const next = (c) => (WORD.indexOf(c) + 1) % 3;     // off, on, accented
export const pressDrum = (c, d, i) => ({ ...c, lanes: c.lanes.map((t, k) => (k === d ? turned(t, i, next(t[i])) : t)) });
export function pressHit(c, i) { const t = c.hits || ".".repeat(16), hits = turned(t, i, next(t[i])); return { ...c, hits: /x/i.test(hits) ? hits : "" }; }
export function setBars(c, bars) {
  if (c.kind === "drums") return { ...c, bars, lanes: c.lanes.map((t) => t.repeat(4).slice(0, 16 * bars)) };
  return { ...c, bars, notes: c.notes.filter((n) => n[0] < 16 * bars).map(([s, l, n]) => [s, Math.min(l, 16 * bars - s), n]) };
}
export const noteAt = (c, i, semi) => c.notes.find((n) => n[2] === semi && i >= n[0] && i < n[0] + n[1]);
// a note put in, over those at its pitch it lies on; or one taken out
export const putNote = (c, note) => ({ ...c, notes: [...c.notes.filter((n) => n[2] !== note[2] || n[0] + n[1] <= note[0] || n[0] >= note[0] + note[1]), note].sort((a, b) => a[0] - b[0] || a[2] - b[2]) });
export const dropNote = (c, note) => ({ ...c, notes: c.notes.filter((n) => n !== note) });

// ---------------------------------------------------------------- a song's part as a clip; null: BLN-1 plays it by itself
const rootNote = (p) => { const k = p.par[M.PAR.ROOT]; return 60 + (k > 6 ? k - 12 : k); };   // (the synth's: the key's root by middle C)
const strikes = (p) => (M.written(p, "Chord") ? text(S16.map((s) => { const b = M.noteStep(p, "Chord", s); return b & 0x7f ? (b & M.NOTE_ACC ? 2 : 1) : 0; })) : null);
export function merged(chords) {                   // (a chord again: the same one, longer)
  const out = [];
  for (const c of chords) { const last = out[out.length - 1]; if (last && last.r === c.r && last.q === c.q && last.x === c.x) last.n += c.n; else out.push({ ...c }); }
  return out;
}
function songChords(p) {
  const play = M.chordPlay(p), all = Array.from({ length: SLOTS }, (_, k) => slot(k).map((i) => p.par[i])), out = [];
  if (play === "Walk") return null;
  const last = play === "Hold" ? 0 : all.findLastIndex(([r, q]) => r || q);
  for (const [r, q, x] of all.slice(0, last + 1)) {
    if (q) out.push({ r, q, x, n: 1 }); else if (r) return null;     // (a slot BLN-1 walks)
    else if (out.length) out[out.length - 1].n++;
  }
  return out.length ? merged(out) : null;
}
// -> { clip } what is written, and whether it lacks its strikes ("hits"), or null
export function clipOfSong(p, part) {
  if (part === "drums") {
    const bars = M.drumBars(p);
    return bars ? { kind: "drums", bars, lanes: M.LANES.map((_, d) => text(Array.from({ length: 16 * bars }, (_, i) => M.stepState(p, d, i >> 4, i & 15)))) } : null;
  }
  if (part === "chord") { const chords = songChords(p); return chords && { kind: "chords", key: p.par[M.PAR.ROOT], chords, hits: strikes(p) ?? "" }; }
  if (part === "synth") {
    const r = M.recording(p), len = r && 16 * r.bars;
    return r && { kind: "notes", bars: r.bars, notes: r.notes.filter((n) => n[0] < len).map(([s, l, n]) => [s, Math.min(l, len - s), n - rootNote(p)]), from: part };
  }
  const t = TRACK[part];
  return M.written(p, t) ? { kind: "notes", bars: M.noteBars(p, t), notes: M.noteList(p, t).map((n) => [n.s, n.len, (n.b & 0x7f) - M.NOTE_ROOT]), from: part } : null;
}
export const strikesOf = strikes;

// ---------------------------------------------------------------- a clip put in a song's part
// Pings and Bass sound one note at a time: of notes together the highest, each till the next one
export function oneLine(notes, len) {
  const out = [];
  for (const [s, l, n] of [...notes].sort((a, b) => a[0] - b[0] || b[2] - a[2])) {
    const last = out[out.length - 1];
    if (s >= len || (last && last[0] === s)) continue;
    if (last) last[1] = Math.min(last[1], s - last[0]);
    out.push([s, Math.min(l, len - s), n]);
  }
  return out;
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), inReach = (n, lo, hi) => { while (n < lo) n += 12; while (n > hi) n -= 12; return n; };
// p is changed; -> what is worth saying about it, or ""
export function putClip(p, c, part) {
  if (!FITS[c.kind].includes(part)) throw new Error(`${KINDS[c.kind]} don't go there.`);
  if (part === "drums") {
    M.setDrumBars(p, c.bars);
    const all = c.lanes.map(steps);
    // (a set has one accent a step for all its bars: where any bar has it)
    all.forEach((l, d) => S16.forEach((s) => {
      const loud = l.some((v, i) => i % 16 === s && v === 2);
      for (let b = 0; b < c.bars; b++) M.setStep(p, d, b, s, l[b * 16 + s] ? (loud ? 2 : 1) : 0);
    }));
    return "";
  }
  if (part === "chord") {
    const by = mod12(p.par[M.PAR.ROOT] - c.key), out = [];
    c.chords.forEach((x, i) => { for (let k = 0; k < x.n; k++) out.push(k && i < c.chords.length - 1 ? [0, 0, 0] : [mod12(x.r + by), x.q, x.x]); });   // (the last held: said again, as a gap at the end ends the loop)
    for (let k = 0; k < SLOTS; k++) slot(k).forEach((i, j) => { p.par[i] = out[k] ? out[k][j] : 0; });
    M.setChordPlay(p, c.chords.length > 1 ? "Loop" : "Hold");
    if (c.hits) steps(c.hits).forEach((v, s) => M.setNoteStep(p, "Chord", s, v && (v === 2 ? 1 | M.NOTE_ACC : 1))); else M.clearNotes(p, "Chord");
    return by ? "Moved to the song's key." : "";
  }
  if (!c.notes.length) throw new Error("There are no notes in it yet.");
  if (part === "synth") {
    const was = M.recording(p), notes = c.notes.slice(0, M.REC_NOTES);
    M.setRecording(p, { bars: c.bars, notes: notes.map(([s, l, n]) => [s, l, inReach(rootNote(p) + n, 0, 127)]), sound: was ? was.sound : {} });
    return notes.length < c.notes.length ? `Its first ${M.REC_NOTES} notes, as many as the synth's loop holds.` : "";
  }
  const line = oneLine(c.notes, 16 * c.bars), chords = c.notes.length > line.length;
  M.setNoteList(p, TRACK[part], line.map(([s, len, n]) => ({ s, len, b: M.NOTE_ROOT + n })), c.bars);
  return chords ? "One note at a time: the highest of each chord." : "";
}
// a copy of the song that plays only the clip, as it is: for its window's Play
export function trying(p, c, part, playing) {
  const has = (name) => M.T.params.findIndex((q) => q.name === name), set = (name, v) => { const i = has(name); if (i >= 0) p.par[i] = v; };
  putClip(p, c, part);
  for (const n of ["Vary", "Chord vary", "Pings vary", "Bass vary", "Drums vary", "Pickup"]) set(n, 0);
  if (!playing) p.par[M.P_SMODE] = 0;              // (Endless: all of it from the first bar, no intro)
  const level = { chord: ["CHORD"], pings: ["PINGS"], bass: ["BASS"], drums: ["KICK", "HATS"] }[part] || [];
  for (const k of level) p.par[M.PAR[k]] = Math.max(p.par[M.PAR[k]], 40);
}
export const sameClip = (a, b) => same({ ...a, id: 0 }, { ...b, id: 0 });

// ---------------------------------------------------------------- what was heard (engine/heard.js), as a clip
// evs: [{ t: when, in sixteenths since PLAY, st, n, x }] (bln-1's web_ev); to: the bar line it ends on; change: how many
// bars the song's chords last. The last 4 bars, or 2 or 1 if there are no more; null: nothing in them
const DRUM = [36, 42, 46, 37, 39], ON = { pings: 0x91, bass: 0x92, synth: 0x9e };
export function clipHeard(evs, part, to, p) {
  const from4 = Math.max(0, to - 64), at = (e) => Math.round(e.t), changes = Math.max(1, M.T.params[M.PAR.CHANGE] ? [2, 4, 8, 16, 32, 64][p.par[M.PAR.CHANGE]] || 1 : 1);
  if (part === "chord") {
    const seen = [];
    for (const e of evs) if (e.st === 0xb0 && (!seen.length || seen[seen.length - 1].n !== e.n || seen[seen.length - 1].x !== e.x)) seen.push(e);
    const last = seen.slice(-4), end = Math.max(to, last.length ? last[last.length - 1].t + 1 : 0);
    const hits = Array(16).fill(0);
    for (const e of evs) if (e.st === 0x90 && at(e) >= to - 16 && at(e) < to) hits[at(e) & 15] = 1;
    return last.length ? { kind: "chords", key: p.par[M.PAR.ROOT], hits: hits.some(Boolean) ? text(hits) : "",
      chords: last.map((e, i) => ({ r: e.n, mask: e.x, n: Math.max(1, Math.min(2, Math.round(((last[i + 1] || { t: end }).t - e.t) / 16 / changes))) })) } : null;
  }
  const mine = evs.filter((e) => at(e) >= from4 && at(e) < to && (part === "drums" ? e.st === 0x99 : e.st === ON[part]));
  if (!mine.length) return null;
  const long = to - from4, first = part === "synth" ? Math.min(...mine.map(at)) : from4;   // (by hand: from the bar it begins in)
  const bars = BARS.findLast((b) => b * 16 <= long && (b === 1 || first < to - 8 * b)) || 1, from = to - 16 * bars, len = 16 * bars, here = mine.filter((e) => at(e) >= from);
  if (part === "drums") {
    const lanes = DRUM.map(() => Array(len).fill(0));
    for (const e of here) { const d = DRUM.indexOf(e.n); if (d >= 0) lanes[d][at(e) - from] = 1; }
    return { kind: "drums", bars, lanes: lanes.map(text) };
  }
  const notes = [];
  for (const e of here) {
    // (no end told yet: held still)
    const s = at(e) - from, semi = part === "synth" ? e.n - rootNote(p) : e.x - 64, off = evs.find((o) => o.st === ON[part] - 16 && o.n === e.n && o.t > e.t), again = part === "synth" ? null : mine.find((o) => at(o) > at(e));
    const end = Math.min(off ? Math.max(s + 1, at(off) - from) : part === "pings" ? s + 1 : len, again ? at(again) - from : len, len);
    if (!notes.some((n) => n[0] === s && n[2] === semi)) notes.push([s, Math.max(1, end - s), Math.max(-63, Math.min(62, semi))]);
  }
  return notes.length ? { kind: "notes", bars, notes, from: part } : null;
}
