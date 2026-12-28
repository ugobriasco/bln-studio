// SPDX-License-Identifier: GPL-3.0-only
// What was played on the Play synth between two presses of REC, fitted to the song's bars as a loop (Ugo, 2026-12-28: "when I
// press the REC the device listens to the synth piece until the user presses REC again. Then it fits the loop in the timeline").
import { REC_NOTES } from "./model.js";

const BAR = 16, PICKUP = 4, SLIP = 2;              // (notes up to a beat before their bar lead into it; REC pressed as the loop began again: its first notes, two steps of them, aren't new)
const barOf = (s) => Math.floor(s / BAR);

// evs: [{ t, n, on }], t in sixteenths since PLAY; to: when REC ended it; old: the loop there already ({ bars, notes }), which
// sounds in evs too, and stays. A step of the loop is its sixteenth since PLAY, so the loop goes on where it was played (amb.c's
// en_syn_loop_put). { bars, notes, last: only the last 4 bars, full: notes left out }, or null: nothing was played
export function fitLoop(evs, to, old = null) {
  const oldLen = old ? BAR * old.bars : 0, had = new Set(old ? old.notes.map(([s, , n]) => `${s}.${n}`) : []);
  let played = evs.flatMap((e, i) => {
    if (!e.on || (Number.isInteger(e.t) && had.has(`${e.t % oldLen}.${e.n}`))) return [];
    const off = evs.find((o, j) => j > i && !o.on && o.n === e.n), s = Math.round(e.t);
    return [{ s, n: e.n, len: off ? Math.max(1, Math.round(off.t - e.t)) : Infinity }];
  });
  if (!played.length) return null;
  const first = barOf(played[0].s), lead = played.filter((x) => barOf(x.s) === first), rest = played.length > lead.length;
  let start = rest && lead.every((x) => x.s >= BAR * (first + 1) - PICKUP) ? first + 1 : first;
  // its end: REC's bar line; the bar REC fell in too, if something was played there or half of it went by
  let end = barOf(to);
  if (to - BAR * end >= BAR / 2 || played.some((x) => x.s >= BAR * end + SLIP)) end++;
  end = Math.max(start + 1, end);
  played = played.filter((x) => x.s < BAR * end);
  const empty = (b) => !played.some((x) => barOf(x.s) === b);
  if (end - start === 3 || end - start > 4) while (empty(end - 1)) end--;
  const last = end - start > 4;
  if (last) { start = end - 4; played = played.filter((x) => x.s >= BAR * start); }
  const bars = Math.max(end - start === 3 ? 4 : end - start, old ? old.bars : 1), len = BAR * bars;
  const all = played.map((x) => [x.s % len, Math.min(x.len, BAR * end - x.s, len), x.n]);
  if (old) for (let at = 0; at < len; at += oldLen) all.push(...old.notes.filter(([s]) => s < oldLen).map(([s, l, n]) => [s + at, l, n]));
  // a pitch twice on a step: the longer; cut where it starts again
  const notes = [...all.reduce((m, x) => { const k = `${x[0]}.${x[2]}`; if (!m.has(k) || m.get(k)[1] < x[1]) m.set(k, x); return m; }, new Map()).values()]
    .map(([s, l, n], _, them) => [s, Math.min(l, ...them.filter((o) => o[2] === n && o[0] !== s).map((o) => (o[0] - s + len) % len)), n]).sort((a, b) => a[0] - b[0] || a[2] - b[2]);
  return { bars, notes: notes.slice(0, REC_NOTES), last, full: notes.length > REC_NOTES };
}
