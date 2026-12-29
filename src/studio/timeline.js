// SPDX-License-Identifier: GPL-3.0-only
// The grid's timeline (Ugo, 2026-12-29: "I like the Alternative A - ideally the swimlanes are collapsable"): a song's parts are
// 1, 2 or 4 bars that go round under its chords. No DOM and no state here (test/timeline.test.js): the chords along the bars, a
// part's notes as they repeat, and what is done to a range of bars, [from, to) counted from the timeline's first.
//   a part (clips.js's PARTS) as items: [{ s: step, len, x }], x: { d, v } a drum lane and its state, a note's byte (Pings,
//   Bass: model.js's noteStep), a MIDI note (synth), or a strike's byte (chord)
import * as M from "./model.js";

const TRACK = { pings: "Pings", bass: "Bass" }, BARS = [1, 2, 4], mod = (n, m) => ((n % m) + m) % m;
const gcd = (a, b) => (b ? gcd(b, a % b) : a), lcm = (a, b) => a / gcd(a, b) * b;
export const CHANGE_2 = 0;                         // (Change's first value: 2 bars)

// how many bars of a part are written; 0: BLN-1 plays it by itself
export function partBars(p, part) {
  if (part === "drums") return M.drumBars(p);
  if (part === "synth") { const r = M.recording(p); return r ? r.bars : 0; }
  if (part === "chord") return M.written(p, "Chord") ? 1 : 0;
  return M.written(p, TRACK[part]) ? M.noteBars(p, TRACK[part]) : 0;
}
export function items(p, part) {
  const bars = partBars(p, part), out = [];
  if (!bars) return out;
  if (part === "drums") { for (let s = 0; s < 16 * bars; s++) M.LANES.forEach((_, d) => { const v = M.stepState(p, d, s >> 4, s & 15); if (v) out.push({ s, len: 1, x: { d, v } }); }); return out; }
  if (part === "synth") return M.recording(p).notes.filter((n) => n[0] < 16 * bars).map(([s, l, n]) => ({ s, len: Math.min(l, 16 * bars), x: n }));
  if (part === "chord") { for (let s = 0; s < 16; s++) { const b = M.noteStep(p, "Chord", s); if (b & 0x7f) out.push({ s, len: 1, x: b }); } return out; }
  return M.noteList(p, TRACK[part]).map((n) => ({ s: n.s, len: n.len, x: n.b }));
}
// the notes that begin in n bars from bar a on, of a part of `bars` that goes round; none lasts past the end
export function cut(list, bars, a, n) {
  const len = 16 * bars, from = 16 * a, end = 16 * n, out = [];
  for (let r = Math.floor(from / len) * len; r < from + end; r += len)
    for (const it of list) { const s = r + it.s - from; if (s >= 0 && s < end) out.push({ ...it, s, len: Math.min(it.len, end - s) }); }
  return out.sort((x, y) => x.s - y.s);
}
// a part written: its notes, in so many bars. None: Pings, Bass and the synth are as if never written
export function putItems(p, part, list, bars) {
  if (part === "drums") {
    M.setDrumBars(p, bars);
    for (let b = 0; b < bars; b++) for (let s = 0; s < 16; s++) M.LANES.forEach((_, d) => M.setStep(p, d, b, s, 0));
    const loud = new Set(list.filter((i) => i.x.v === 2).map((i) => `${i.x.d}.${i.s & 15}`));   // (one accent a step for all bars)
    for (const { s, x } of list) M.setStep(p, x.d, s >> 4, s & 15, loud.has(`${x.d}.${s & 15}`) ? 2 : 1);
  } else if (part === "synth") {
    if (list.length > M.REC_NOTES) throw new Error(`The synth's loop holds ${M.REC_NOTES} notes; that would be ${list.length}.`);
    M.setRecording(p, list.length ? { bars, notes: list.map((i) => [i.s, i.len, i.x]), sound: M.recording(p)?.sound ?? {} } : null);
  } else if (!list.length) M.clearNotes(p, TRACK[part]);
  else {                                           // (one note at a time: each till the next)
    const line = [...list].sort((x, y) => x.s - y.s);
    M.setNoteList(p, TRACK[part], line.map((i, k) => ({ s: i.s, len: line[k + 1] ? Math.max(1, Math.min(i.len, line[k + 1].s - i.s)) : i.len, b: i.x })), bars);
  }
}

// ---------------------------------------------------------------- a range of a part
const need = (p, part, name) => { const bars = partBars(p, part); if (!bars) throw new Error(`BLN-1 plays the ${name} by itself: write it first.`); return bars; };
// the bars of the range again, right after it. -> how long the part is then
export function duplicate(p, part, [a, b], name = part) {
  const bars = need(p, part, name), n = b - a, x = a % bars, len = BARS.find((l) => l >= x + 2 * n && l >= bars);
  if (!len) throw new Error("A part is 4 bars at most: select 1 or 2 bars nearer its start.");
  const list = items(p, part), lo = 16 * (x + n), hi = lo + 16 * n;
  const kept = cut(list, bars, 0, len).filter((i) => i.s < lo || i.s >= hi).map((i) => (i.s < lo ? { ...i, len: Math.min(i.len, lo - i.s) } : i));
  putItems(p, part, [...kept, ...cut(list, bars, x, n).map((i) => ({ ...i, s: i.s + lo }))], len);
  return len;
}
// -> whether any of it is left
export function clear(p, part, [a, b], name = part) {
  const bars = need(p, part, name), gone = new Set(Array.from({ length: Math.min(b - a, bars) }, (_, i) => (a + i) % bars));
  const left = items(p, part).filter((i) => !gone.has(i.s >> 4));
  putItems(p, part, left, bars);
  return left.length > 0;
}

// ---------------------------------------------------------------- the chords along the bars
// events: the Loop's ([{ name, r, q, x, how, slot, bars: how many changes }], chords.js), step: the bars a change lasts (0: it stays)
// -> { total: the bars till all of it comes round (8 at least, and the parts' 4 go into it), blocks: [{ a, b, i: the event }] }
export function lay(events, step) {
  if (!step || events.length < 2) return { total: 8, blocks: [{ a: 0, b: 8, i: 0 }] };
  const cycle = step * events.reduce((n, e) => n + e.bars, 0), blocks = [];
  let total = lcm(cycle, 4);
  while (total < 8) total += lcm(cycle, 4);
  for (let a = 0; a < total;) events.forEach((e, i) => { blocks.push({ a, b: a + e.bars * step, i }); a += e.bars * step; });
  return { total, blocks };
}
export const blockAt = (blocks, bar) => blocks.findIndex((q) => bar >= q.a && bar < q.b);
// where the bar playing is shown. raw: by the count of bars; cur: the block whose chord sounds (-1: not known). BLN-1 starts a
// chord's length again after an edit, so a chord can last past its block: its last bars again till it changes
export function shownAt(blocks, raw, cur) {
  const q = blocks[cur];
  if (!q || (raw >= q.a && raw < q.b)) return raw;
  const w = Math.min(4, q.b - q.a);
  return q.b - w + mod(raw - q.b, w);
}

// ---------------------------------------------------------------- a range played round and round
// as a copy of the song whose parts and chords are only those bars: BLN-1 itself has no such loop
export function whyNot(p, [a, b], { blocks, events, walks }) {
  const n = b - a, long = ["drums", "bass", "pings", "synth"].filter((x) => { const l = partBars(p, x); return l && !BARS.includes(n) && n % l; });
  if (long.length) return `A loop of ${n} bars can't hold parts of 4: select 1, 2, 4, 8 or 16 bars.`;
  const inside = blocks.filter((q) => q.a < b && q.b > a);
  if (walks || inside.length < 2) return "";
  if (n > 16 || n % 2 || inside.some((q) => q.a > a && (q.a - a) % 2)) return "Over a chord change, a loop is 2 to 16 bars, begun an even number of bars before it.";
  if (inside.some((q) => events[q.i].how !== "mine")) return "BLN-1 walks one of these chords: loop bars of one chord.";
  return "";
}
export const manyChords = ([a, b], { blocks, walks }) => !walks && blocks.filter((q) => q.a < b && q.b > a).length > 1;
// a part's bars for it: from: the bar of the range that sounds as the song's bar 0 does
export function looped(list, bars, [a, b], from) {
  const n = b - a, long = BARS.includes(n) ? n : bars;
  return { bars: long, list: cut(cut(list, bars, a, n), n, mod(from, n), long) };
}
// p (a copy) changed to it. at: the bar of the range its first chord is for; slots: [[root, kind, type] value places] of the 8
export function loopSong(p, range, chords, { from, at, slots }) {
  const { blocks, events, walks } = chords, n = range[1] - range[0];
  for (const [part, level] of [["drums"], ["bass", "BASS"], ["pings", "PINGS"]]) {
    const bars = partBars(p, part);
    if (!bars) continue;
    const c = looped(items(p, part), bars, range, from);
    if (!c.list.length && level) p.par[M.PAR[level]] = 0; else putItems(p, part, c.list, c.bars);   // (silent there: not BLN-1's own)
  }
  p.par[M.P_SMODE] = 0;                            // (Endless: no intro, no end)
  if (walks || !events.length) return;
  const put = (k, e) => slots[k].forEach((i, j) => { p.par[i] = e ? [e.r, e.q, e.x][j] : 0; }), on = (bar) => events[blocks[blockAt(blocks, bar)].i];
  if (!manyChords(range, chords)) { slots.forEach((_, k) => put(k, k ? null : on(range[0]))); M.setChordPlay(p, "Hold"); return; }
  slots.forEach((_, k) => put(k, 2 * k < n ? on(range[0] + mod(at + 2 * k, n)) : null));
  M.setChordPlay(p, "Loop"); M.setPar(p, M.PAR.CHANGE, CHANGE_2);
}
