// SPDX-License-Identifier: GPL-3.0-only
// The grid's timeline of the open song: its chords along the bars, the bars in view and those selected, where BLN-1 is on it,
// and the selected bars played round and round. The sums are studio/timeline.js's. (Bars count from 0.)
import * as M from "../studio/model.js";
import * as T from "../studio/timeline.js";
import { changeBars, chordCells, chordName, chordNotes, CQ, CR, CX, loopEvents } from "./chords.js";
import { fm, hearNow, hearSoon, shape, whenEmu } from "./emulator.js";
import { changeSong } from "./songact.js";
import { bump, piece, say, sleep, st, whenEdited, whenOpened } from "./state.js";
import { putAgain } from "./synth.js";
import { NOTE, partOf, TRACKS } from "./tracks.js";

export const ZOOMS = [1, 2, 4, 8, 16];
const mod = (n, m) => ((n % m) + m) % m, bars = (n) => `${n} bar${n > 1 ? "s" : ""}`;

// ---------------------------------------------------------------- the chords
// the key's own chord: what the rows show where BLN-1 picks the chords
function keyChord(p) { const has = (n) => p.chunk.pool >> n & 1, q = has(3) && !has(4) ? 2 : 1; return { r: p.par[M.PAR.ROOT], q, x: 0 }; }
// { total, blocks: [{ a, b, i }], events, walks: BLN-1 picks them }
export function chords(p = piece()) {
  const play = M.chordPlay(p), all = play === "Walk" ? [] : loopEvents(p), events = play === "Hold" ? all.slice(0, 1) : all;
  return { ...T.lay(events, play === "Loop" ? changeBars(p) : 0), events, walks: !events.length };
}
// a block's chord as it is shown: { name, r, pcs, known: false where BLN-1 picks it and it isn't sounding }
export function chordOfBlock(p, c, k) {
  const e = c.events[c.blocks[k].i], now = st.playing && st.chordNow, key = keyChord(p);
  if (e && e.how === "mine") return { name: e.name, r: e.r, pcs: chordNotes(e.r, e.q, e.x), known: true };
  if (now && now.i < 0 && (c.walks || T.blockAt(c.blocks, barNow(c)) === k)) return { name: now.name, r: now.r, pcs: now.pcs, known: true, walks: true };
  return { name: "", r: key.r, pcs: chordNotes(key.r, key.q, key.x), known: false, walks: true };
}
// the triads of the song's scale, to pick a chord from: [{ r, q }]
export function triads(p) {
  const root = p.par[M.PAR.ROOT], has = (n) => p.chunk.pool >> (n % 12) & 1, out = [];
  for (let d = 0; d < 12; d++) if (has(d)) for (const [q, a, b] of [[2, 3, 7], [1, 4, 7], [5, 3, 6]]) if (has(d + a) && has(d + b)) { out.push({ r: (root + d) % 12, q, name: chordName({ r: (root + d) % 12, q, x: 0 }) }); break; }
  return out;
}
const inRange = (c, [a, b]) => [...new Set(c.blocks.filter((q) => q.a < b && q.b > a).map((q) => q.i))];
export const rangeOr = (c) => st.range || [0, c.total];
export function setChords(f, what) {               // f: a chord -> what changes in it, for the chords of the range
  const p = piece(), c = chords(p);
  changeSong(p, () => {
    for (const i of inRange(c, rangeOr(c))) { const e = c.events[i], key = keyChord(p), n = { ...(e.how === "mine" ? { r: e.r, q: e.q, x: e.x } : key), ...f }; [CR, CQ, CX].forEach((at, j) => { p.par[at(e.slot)] = [n.r, n.q, n.x][j]; }); }
    return `${what}. The bass and the pings go along.`;
  });
}

// ---------------------------------------------------------------- the view and the range
const clampView = (c, from, n) => ({ n, from: Math.max(0, Math.min(c.total - Math.min(n, c.total), from)) });
export function look(from, n = st.view.n, byHand = true) {
  const v = clampView(chords(), Math.round(from), n);
  if (v.from === st.view.from && v.n === st.view.n) return;
  st.view = v; if (byHand && st.playing) st.follow = false;
  bump();
}
export const shown = (c) => Math.min(st.view.n, c.total);
export function zoom(by, at = null) {              // one step closer (-1) or further, about a bar, else the range or the middle
  const c = chords(), k = ZOOMS.indexOf(st.view.n) + by, n = ZOOMS[k];
  if (!n || (by > 0 && st.view.n >= c.total)) return;
  const mid = at ?? (st.range ? (st.range[0] + st.range[1]) / 2 : st.view.from + st.view.n / 2), part = at === null ? .5 : (at - st.view.from) / st.view.n;
  look(Math.round(mid - n * part), n);
}
export function zoomToRange() { if (st.range) look(st.range[0], ZOOMS.find((n) => n >= st.range[1] - st.range[0]) || ZOOMS[ZOOMS.length - 1]); }
export function select(range) {
  if (String(range) === String(st.range)) return;
  st.range = range;
  clearTimeout(later);
  if (!range) setLoop(false); else if (st.loop) later = setTimeout(goRound, 250);   // (once the drag rests)
  bump();
}
function goRound() {                               // the loop, to the bars selected now
  if (!st.loop || !st.range) return;
  const why = T.whyNot(piece(), st.range, chords());
  if (why) { setLoop(false); say(why, true); } else again();
}

// ---------------------------------------------------------------- where BLN-1 is
// base: the count of bars the range began on; shift: from the count to the timeline's bar (a multiple of 4: the parts' bars stay)
let base = 0, shift = 0, going = null, later = 0;   // (going: the bars that go round, those selected once BLN-1 is told)
const count = () => (st.emuBars === null ? 0 : Math.max(0, st.emuBars - 1) >> 4);
export function barNow(c = chords()) {             // the timeline's bar playing; -1: not known (stopped, or the FM-1's own)
  if (!(st.emuOn && st.playing) || st.emuBars === null) return -1;
  if (going) return going[0] + mod(count() - base, going[1] - going[0]);
  const raw = mod(count() + shift, c.total);
  return c.blocks.length > 1 && !c.walks ? T.shownAt(c.blocks, raw, st.chordNow ? st.chordNow.i : 0) : raw;
}
whenEmu("played", (w) => {
  if (st.trying || !piece()) return;
  for (let i = 0; i < w.length; i += 2) if ((w[i + 1] & 255) === 0xb0) went(w[i] >> 8, w[i + 1] >> 8 & 255, w[i + 1] >>> 16);
});
function went(bar, r, mask) {                      // to a chord: its root, and its notes above it a bit each
  const p = piece(), c = chords(p), is = (e) => e.how === "mine" && e.r === r && bits(chordNotes(0, e.q, 2)) === mask,   // (one of yours is told with its 7th, whatever its type: amb.c's voice_chord)
    here = going ? going[0] + mod(bar - base, going[1] - going[0]) : mod(bar + shift, c.total);
  const first = c.blocks.findIndex((q) => here < q.b), order = c.blocks.map((_, k) => (Math.max(0, first) + k) % c.blocks.length);
  const i = c.walks ? -1 : (order.find((k) => is(c.events[c.blocks[k].i])) ?? -1), pcs = Array.from({ length: 12 }, (_, n) => n).filter((n) => mask >> n & 1).map((n) => (r + n) % 12);
  const q = c.blocks[i];
  if (q && !going && !(here >= q.a && here < q.b)) shift = q.a - bar + mod(bar - q.a, 4);   // (later than its block by less than 4)
  const name = q ? c.events[q.i].name : nameOf(r, mask);
  if (st.chordNow && st.chordNow.i === i && st.chordNow.name === name) return;
  st.chordNow = { i, ev: q ? q.i : -1, r, pcs, name }; bump();
}
const bits = (notes) => notes.reduce((m, n) => m | 1 << n, 0);
function nameOf(r, mask) { for (const x of [0, 1, 2, 3, 4, 5, 6]) for (const q of [2, 1, 3, 4, 5, 6]) if (bits(chordNotes(0, q, x)) === mask) return chordName({ r, q, x }); return NOTE[r]; }

// ---------------------------------------------------------------- what BLN-1 is given
const slots = Array.from({ length: 8 }, (_, k) => [CR(k), CQ(k), CX(k)]);
shape.song = (p) => {
  const c = chords(piece()), next = st.playing ? count() + 1 : 0;
  if (going) {
    const n = going[1] - going[0], many = T.manyChords(going, c), was = base;
    if (!st.playing) base = 0; else if (many && mod(next - base, n) % 2) base++;   // (a chord begins with the next bar, for 2 bars: a bar again, so it fits)
    T.loopSong(p, going, c, { from: mod(-base, n), at: mod(next - base, n), slots });
    if (base !== was) queueMicrotask(putAgain);
    return;
  }
  // (BLN-1 begins its chords again with every set: from the one that sounds)
  const now = st.playing && !fm.on && st.chordNow, e = now && now.i >= 0 && c.blocks.length > 1 && c.blocks[now.i];
  if (!e) return;
  if (!e.i) return;
  const cells = chordCells(piece()), out = [];
  for (const x of [...c.events.slice(e.i), ...c.events.slice(0, e.i)]) for (let k = 0; k < x.bars; k++) out.push(cells[x.slot]);
  slots.forEach((at, k) => at.forEach((i, j) => { p.par[i] = out[k] ? [out[k].r, out[k].q, out[k].x][j] : 0; }));
};
shape.synth = (r) => {                             // the synth's recording for the range
  if (!r || !going || st.trying) return null;
  const n = going[1] - going[0], c = T.looped(T.items({ studio: { synth: r } }, "synth"), r.bars, going, mod(-base, n));
  return { ...r, bars: c.bars, notes: c.list.map((i) => [i.s, i.len, i.x]) };
};
shape.wait = async () => {                         // (not as a bar ends: the count of bars would be another there)
  if (!going || !st.playing || st.trying) return;
  for (let k = 0; k < 40 && st.playing && (st.emuBars - 1 & 15) >= 14; k++) await sleep(15);
};
function again() { going = st.loop ? st.range : null; base = st.playing ? count() + 1 : 0; hearNow(); putAgain(); }
export function setLoop(on) {
  if (on === st.loop) return;
  if (on) {
    const c = chords();
    if (!st.range) st.range = [st.view.from, st.view.from + shown(c)];
    const why = T.whyNot(piece(), st.range, c);
    if (why) { say(why, true); bump(); return; }
    if (st.listening) { say("Stop REC first.", true); return; }
  } else { clearTimeout(later); if (going && barNow() >= 0) { shift = barNow() - count(); shift -= mod(shift, 4); } }
  st.loop = on;
  again(); bump();
  if (on) say(`${bars(st.range[1] - st.range[0])} go round. Only here: the song stays as it is.`);
}
whenEmu("stopped", () => { shift = 0; base = 0; const from = st.chordNow || st.loop; st.chordNow = null; if (from) hearSoon(); if (st.loop) putAgain(); bump(); });
whenEmu("off", () => { shift = 0; base = 0; st.chordNow = null; });
whenEmu("song", () => { shift = 0; st.chordNow = null; });
whenOpened(() => { going = null; Object.assign(st, { range: null, loop: false, chordNow: null }); st.view = { ...st.view, from: 0 }; shift = 0; base = 0; });
const end = () => { st.loop = false; going = null; putAgain(); };
// (the song shorter now, or its parts longer than the loop)
whenEdited(() => {
  const p = piece(), c = p && chords(p);
  if (!c) return;
  st.view = clampView(c, st.view.from, st.view.n);
  if (st.range && st.range[1] > c.total) { st.range = null; if (st.loop) end(); }
  if (going && T.whyNot(p, going, c)) end();
});

// ---------------------------------------------------------------- what is done to the range, on the track chosen
export const chosen = () => { const t = TRACKS[st.track], part = partOf(t); return { part, name: part === "drums" ? "Drums" : t.name }; };
const where = (r) => (r ? (r[1] - r[0] > 1 ? `bars ${r[0] + 1}–${r[1]}` : `bar ${r[0] + 1}`) : "all of it");
const spanOf = (p, part) => st.range || [0, Math.max(1, T.partBars(p, part))];
export function duplicateRange() {
  const p = piece(), { part, name } = chosen(), r = spanOf(p, part), n = r[1] - r[0];
  if (part === "chord") { duplicateChords(p); return; }
  if (changeSong(p, () => { const len = T.duplicate(p, part, r, name.toLowerCase()); return `${name}: ${where(r)} again after it. ${name} is ${bars(len)} long.`; }, part === "synth") && st.range && r[1] + n <= chords(p).total) select([r[1], r[1] + n]);
}
export function clearRange() {
  const p = piece(), { part, name } = chosen(), r = spanOf(p, part);
  if (part === "chord") { removeChords(p); return; }
  changeSong(p, () => { const left = T.clear(p, part, r, name.toLowerCase()); return `${name}: ${where(r)} cleared.${left || part === "drums" || part === "synth" ? "" : " Nothing is left of it: BLN-1 plays it by itself."}`; }, part === "synth");
}
// the chords' own: of the Loop's 8 places
function write(p, events) {
  const out = events.flatMap((e, k) => Array.from({ length: e.bars }, (_, j) => (j && k < events.length - 1 ? null : e)));
  slots.forEach((at, k) => at.forEach((i, j) => { p.par[i] = out[k] ? [out[k].r, out[k].q, out[k].x][j] : 0; }));
}
function duplicateChords(p) {
  const c = chords(p), which = inRange(c, rangeOr(c)), some = which.map((i) => c.events[i]);
  changeSong(p, () => {
    if (c.walks) throw new Error("BLN-1 picks the chords here: choose Loop in Evolution first.");
    const all = [...c.events.slice(0, Math.max(...which) + 1), ...some, ...c.events.slice(Math.max(...which) + 1)];
    if (all.reduce((n, e) => n + e.bars, 0) > 8) throw new Error("A song has 8 places for chords, and that would be more.");
    write(p, all); M.setChordPlay(p, "Loop");
    return `${some.map((e) => e.name || "walk").join(" ")} again after it.`;
  });
}
function removeChords(p) {
  const c = chords(p), which = inRange(c, rangeOr(c)), left = c.events.filter((_, i) => !which.includes(i));
  changeSong(p, () => {
    if (c.walks) throw new Error("BLN-1 picks the chords here: choose Loop in Evolution first.");
    if (!left.length) throw new Error("A song keeps one chord at least.");
    write(p, left);
    return `${which.map((i) => c.events[i].name || "walk").join(" ")} taken out of the loop.`;
  });
  select(null);
}
export function pickBlock(c, k) { const e = c.events[c.blocks[k].i]; if (e) st.slot = e.slot; }
// a copy of the song with only the range in a part, for + Clip; null: all of it
export function onlyRange(part) {
  const p = piece(), long = T.partBars(p, part), r = st.range, n = r && r[1] - r[0];
  if (!r || !long || part === "chord" || n >= long || ![1, 2].includes(n)) return null;
  const q = { ...p, par: p.par.slice() };
  T.putItems(q, part, T.cut(T.items(p, part), long, r[0], n), n);
  return q;
}
