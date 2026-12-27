// SPDX-License-Identifier: GPL-3.0-only
// A piece's 8 chord slots (Root n, Kind n, Type n): yours (a kind), the walk's (no kind, a degree + 1 in Root), or a gap;
// the Loop they make; the chord that sounds. Slot semantics and suffixes are amb.c's (en_chord_iv): keep in step.
import * as M from "../studio/model.js";
import { bump, edited, piece, st } from "./state.js";
import { NOTE, PI } from "./tracks.js";

const KIND_SUF = ["", "", "m", "sus2", "sus4", "dim", "+"], TYPE_SUF = ["", "6", "7", "maj7", "9", "11", "add9"];
export const CR = (k) => PI(`Root ${k + 1}`), CQ = (k) => PI(`Kind ${k + 1}`), CX = (k) => PI(`Type ${k + 1}`);
const CHANGE_BARS = [2, 4, 8, 16, 32, 64];
export const changeBars = (p) => CHANGE_BARS[p.par[M.PAR.CHANGE]] || 0;   // (0: Hold)

export const KINDS = ["major", "minor", "sus2", "sus4", "dim", "aug"], TYPES = ["–", "6", "7", "maj7", "9", "11", "add9"];   // (Kind 1 .. 6, Type 0 .. 6)
export const chordName = ({ r, q, x }) => NOTE[r] + KIND_SUF[q] + TYPE_SUF[x];
export function slotOf(p, k) {
  const r = p.par[CR(k)], q = p.par[CQ(k)], x = p.par[CX(k)];
  if (q) return { how: "mine", r, q, x, name: chordName({ r, q, x }) };
  return { how: r ? "walk" : "gap", r, q, x, name: "" };
}
// a chord's notes (pitch classes above its root), as amb.c's en_chord_iv builds it
export function chordNotes(r, q, x) {
  const third = [3, 4, 3, 2, 5, 3, 4][q] ?? 4, fifth = [7, 7, 7, 7, 7, 6, 8][q] ?? 7, sev = q === 5 ? 9 : 10;
  const ext = { 1: [9], 2: [sev], 3: [11], 4: [sev, 2], 5: [sev, 5], 6: [2] }[x] || [];
  return [0, third, fifth, ...ext].map((i) => (r + i) % 12);
}
// notes played -> the chord they make: { r, q, x } (null: none); the lowest note the root when it fits
export function chordOf(notes) {
  const pcs = [...new Set(notes.map((n) => n % 12))];
  if (pcs.length < 2) return pcs.length ? { r: pcs[0], q: 1, x: 0 } : null;
  const KINDS = [[1, 4, 7], [2, 3, 7], [3, 2, 7], [4, 5, 7], [5, 3, 6], [6, 4, 8]];
  let best = null;
  for (const r of pcs) {
    const iv = new Set(pcs.map((n) => (n - r + 12) % 12));
    for (const [q, th, fi] of KINDS) {
      if (!iv.has(th) && !(th === 4 && q === 1 && iv.has(7) && pcs.length === 2)) continue;
      const rest = [...iv].filter((i) => i !== 0 && i !== th && i !== fi);
      let x = 0;
      const has = (i) => rest.includes(i), sev = q === 5 ? 9 : 10;
      if (has(sev) && has(2)) x = 4; else if (has(sev) && has(5)) x = 5; else if (has(sev)) x = 2; else if (has(11)) x = 3; else if (has(9)) x = 1; else if (has(2)) x = 6;
      const known = new Set([0, th, fi, ...chordNotes(0, q, x)]);
      const score = (iv.has(fi) ? 2 : 0) + (r === Math.min(...notes) % 12 ? 1.5 : 0) - [...iv].filter((i) => !known.has(i)).length * 3;
      if (!best || score > best.score) best = { r, q, x, score };
    }
  }
  return best && best.score > -3 ? best : null;
}
const write = (p, k, r, q, x) => { p.par[CR(k)] = r; p.par[CQ(k)] = q; p.par[CX(k)] = x; };
export function setSlot(p, k, c) {   // c: { r, q, x } yours, "walk", or null (a gap)
  if (c === "walk") write(p, k, 1, 0, 0); else if (!c) write(p, k, 0, 0, 0); else write(p, k, c.r, c.q, c.x);
  edited();
}
// one of a slot's three values by its select. (Root or Type chosen where there was none: a major chord of yours)
export function setSlotPart(p, k, i, v) { p.par[i] = v; if (i !== CQ(k) && !p.par[CQ(k)]) p.par[CQ(k)] = 1; st.held = []; edited(); }
const heldOf = (c) => (c.how === "mine" ? chordNotes(c.r, c.q, c.x).map((n) => 48 + n) : []);
export function pickSlot(k) { st.slot = k; st.held = heldOf(slotOf(piece(), k)); bump(); }

export const chordCells = (p) => Array.from({ length: 8 }, (_, k) => ({ ...slotOf(p, k), slot: k }));
// the Loop: a sounding slot plus the gaps that hold it; trailing gaps end it
export function loopEvents(p) {
  const cells = chordCells(p), last = cells.findLastIndex((s) => s.how !== "gap"), events = [];
  for (const s of cells.slice(0, last + 1)) {
    if (s.how !== "gap") events.push({ ...s, bars: 1 });
    else if (events.length) events[events.length - 1].bars++;
  }
  return events;
}
function commitEvents(p, events, index) {
  const out = events.flatMap((e) => [e, ...Array(e.bars - 1).fill(null)]);
  if (out.length > 8) return;
  for (let k = 0; k < 8; k++) { const c = out[k]; if (!c) write(p, k, 0, 0, 0); else if (c.how === "walk") write(p, k, c.r || 1, 0, c.x || 0); else write(p, k, c.r, c.q, c.x); }
  st.slot = events.slice(0, index).reduce((n, e) => n + e.bars, 0);
  st.held = heldOf(slotOf(p, st.slot));
  edited();
}
export const loopLength = (events) => events.reduce((n, e) => n + e.bars, 0);
export function setEventBars(p, index, bars) {
  const events = loopEvents(p);
  if (!events[index] || bars < 1 || (index === events.length - 1 && bars > 1)) return;
  const sel = events.findIndex((e) => e.slot === st.slot);
  commitEvents(p, events.map((e, i) => (i === index ? { ...e, bars } : e)), sel < 0 ? index : sel);
}
// a chord added: like the one chosen, or A minor
const another = (c) => (c && c.how === "walk" ? { how: "walk", r: c.r || 1, q: 0, x: c.x || 0 } : c && c.how === "mine" ? { how: "mine", r: c.r, q: c.q, x: c.x } : { how: "mine", r: 9, q: 2, x: 0 });
export function addChord(p) {
  const events = loopEvents(p);
  if (loopLength(events) >= 8) return;
  const next = [...events, { ...another(events.find((e) => e.slot === st.slot) || events[events.length - 1]), bars: 1 }];
  commitEvents(p, next, next.length - 1);
}
export function removeChord(p, index) {
  const next = loopEvents(p).filter((_, i) => i !== index);
  commitEvents(p, next, Math.min(index, Math.max(0, next.length - 1)));
}
// Walk's line: the next empty slot takes a chord
export function addToWalk(p) {
  const cells = chordCells(p), gap = cells.find((s) => s.how === "gap");
  if (!gap) return;
  const c = another(cells[st.slot]);
  setSlot(p, gap.slot, c.how === "walk" ? "walk" : c);
  pickSlot(gap.slot);
}
export const slotName = (e) => (e.how === "mine" ? e.name : e.how === "walk" ? "walk" : "·");


// the names a chord lane can show: Hold's chord, or each chord of the Loop or Walk
export function chordChoices(p) {
  const slots = chordCells(p), name = (c) => (c.how === "mine" ? c.name : c.how === "walk" ? "walk" : ""), play = M.chordPlay(p);
  if (play === "Hold") { const n = name(slots[0]); return n ? [n] : []; }
  const out = slots.map(name).filter(Boolean);
  if (play === "Walk" && !out.includes("walk")) out.push("walk");
  return out;
}
export function soundingChord(p) {                  // the Loop chord the emulator is on (Change × the bar); null while stopped
  if (!p || !(st.emuOn && st.playing) || st.emuBars === null || M.chordPlay(p) !== "Loop") return null;
  const step = changeBars(p), events = loopEvents(p);
  if (!events.length) return null;
  const at = (i) => ({ index: i, name: slotName(events[i]), slot: events[i].slot });
  if (!step) return at(0);
  let b = Math.floor(st.emuBars / 16) % (loopLength(events) * step);
  for (let i = 0; i < events.length; i++) { const len = events[i].bars * step; if (b < len) return at(i); b -= len; }
  return null;
}
export const chordPage = (p) => Math.min(st.page.chord, Math.max(0, chordChoices(p).length - 1));
export function chordShown(p) {
  const live = soundingChord(p);
  return live ? live.name : chordChoices(p)[chordPage(p)] || "";
}
// the chord's own keys (the window's two octaves): the notes held make the slot's chord
export function holdNote(p, n) {
  const held = new Set(st.held);
  if (held.has(n)) held.delete(n); else held.add(n);
  st.held = [...held].sort((a, b) => a - b);
  const got = chordOf(st.held);
  if (got) setSlot(p, st.slot, got); else bump();
}

// the chord a song is known by: its Loop's (or Hold's) first; where BLN-1 walks by itself, the key's own
export function mainChord(p) {
  const first = M.chordPlay(p) !== "Walk" && loopEvents(p)[0];
  if (first && first.how === "mine") return first.name;
  const has = (semi) => p.chunk.pool >> semi & 1;
  return NOTE[p.par[M.PAR.ROOT]] + (has(3) && !has(4) ? "m" : "");
}
