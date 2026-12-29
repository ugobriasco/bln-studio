// SPDX-License-Identifier: GPL-3.0-only
// Over the lanes (Ugo, 2026-12-29, his pick of three mocks: "Arrangement"): what is done to the bars selected, the whole song's
// chords with the bars in view, the bars' ruler and the chords in view. Dragged over: bars selected; a chord clicked: its bars.
import { useEffect, useRef } from "react";
import { canTake, takeClip, takeTip } from "../engine/clips.js";
import { bump, piece, st, useStep, useStudio } from "../engine/state.js";
import { barNow, chordOfBlock, chords, chosen, clearRange, duplicateRange, look, onlyRange, pickBlock, rangeOr, select, setChords, setLoop, shown, triads, zoom, ZOOMS, zoomToRange } from "../engine/timeline.js";
import { lay, side } from "../engine/side.js";
import { NOTE } from "../engine/tracks.js";
import { blockAt } from "../studio/timeline.js";
import { cn } from "./bits.jsx";

const T = "h-6 shrink-0 whitespace-nowrap border border-rule px-2 text-[11px] font-semibold text-ink enabled:hover:border-ink disabled:opacity-40 aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-[#111]";
const B = ({ className, ...p }) => <button type="button" className={cn(T, className)} {...p} />;
const Group = ({ children, ...p }) => <div className="flex [&>*+*]:-ml-px" {...p}>{children}</div>;
export const rangeText = (r) => (r[1] - r[0] > 1 ? `Bars ${r[0] + 1}–${r[1]}` : `Bar ${r[0] + 1}`);
const TYPES = [[0, "plain"], [2, "7"], [3, "maj7"], [6, "add9"]];

export function Toolbar() {
  const p = piece(), c = chords(p), { part, name } = chosen(), r = st.range, own = part ? canTake(part) : false, what = r ? rangeText(r) : `All of ${name}`;
  const first = c.events[c.blocks[Math.max(0, blockAt(c.blocks, rangeOr(c)[0]))].i];
  return (
    <div role="toolbar" aria-label="The bars selected" className="flex shrink-0 flex-wrap items-center gap-x-2.5 gap-y-1.5 border-b border-rule bg-bar px-3 py-1.5">
      <b id="range" className="min-w-[72px] font-display text-[14px] font-medium">{r ? rangeText(r) : "All bars"}</b>
      <B id="range-loop" aria-pressed={st.loop} title={st.loop ? "The bars selected go round. Click: the whole song again" : "Play the bars selected round and round (only here, not saved)"} onClick={() => setLoop(!st.loop)} className="aria-pressed:border-accent aria-pressed:bg-accent">Loop</B>
      <Group role="group" aria-label={name}>
        <B id="range-dup" disabled={!part} title={part === "chord" ? "The chords of these bars again, after them" : `${what} of ${name} again, right after it (a part is 4 bars at most)`} onClick={duplicateRange}>Duplicate {name}</B>
        <B id="range-clear" disabled={!part} title={part === "chord" ? "Take the chords of these bars out of the loop" : `Clear ${name} in ${r ? rangeText(r).toLowerCase() : "all its bars"}`} onClick={clearRange}>Clear</B>
        <B data-take={part || undefined} disabled={!part || !own} title={part ? takeTip(part, name) : "BLN-1's own: not to be kept"} aria-label={part ? takeTip(part, name) : "+ Clip"} onClick={() => takeClip(part, undefined, onlyRange(part))}>+ Clip</B>
      </Group>
      <span className="flex-1" />
      {part === "chord" && !c.walks && <>
        <Group role="group" aria-label="The chord">{triads(p).map((t) => <B key={t.name} data-chord={t.name} aria-pressed={!!first && first.how === "mine" && first.r === t.r && first.q === t.q} title={`${t.name} in these bars`} onClick={() => setChords({ r: t.r, q: t.q }, `Now ${t.name}`)}>{t.name}</B>)}</Group>
        <Group role="group" aria-label="What is added to it">{TYPES.map(([x, text]) => <B key={x} aria-pressed={!!first && first.how === "mine" && first.x === x} onClick={() => setChords({ x }, text === "plain" ? "Plain" : `With ${text}`)}>{text}</B>)}</Group></>}
      <Group role="group" aria-label="What the notes say">
        <B aria-pressed={!side.degrees} title="Notes by their names" onClick={() => lay({ degrees: false })}>A C E</B>
        <B id="degrees" aria-pressed={side.degrees} title="Notes by their place over the chord's root" onClick={() => lay({ degrees: true })}>R 3 5</B>
      </Group>
      <Group role="group" aria-label="Zoom">
        <B aria-label="More bars" title="More bars (Ctrl + wheel)" disabled={st.view.n >= Math.min(c.total, ZOOMS[ZOOMS.length - 1])} onClick={() => zoom(1)}>–</B>
        <B aria-label="Fewer bars" title="Fewer bars (Ctrl + wheel)" disabled={st.view.n === ZOOMS[0]} onClick={() => zoom(-1)}>+</B>
        <B id="zoom-range" title="Show the bars selected" disabled={!r} onClick={zoomToRange}>Fit</B>
        <B aria-pressed={st.follow} title="The view goes along while it plays" onClick={() => { st.follow = !st.follow; bump(); }}>Follow</B>
      </Group>
    </div>
  );
}

// ---------------------------------------------------------------- bars by the pointer
const barAt = (e, box, from, n) => { const r = box.getBoundingClientRect(); return Math.max(from, Math.min(from + n - 1, from + Math.floor((e.clientX - r.left) / r.width * n))); };
// a drag that selects bars: near an end of the range it moves that end. snap: a bar -> [from, to) (a chord's); lazy: a press alone
// selects nothing (tap: what it does then)
export function useRangeDrag({ snap = (b) => [b, b + 1], lazy = false, tap = null } = {}) {
  const drag = useRef(null), { from } = st.view;
  const end = (e, keep) => { const d = drag.current; drag.current = null; if (d && !d.on && !keep && tap) tap(e); };
  return {
    onPointerDown: (e) => {
      if (e.button) return;
      const box = e.currentTarget, n = shown(chords()), bar = barAt(e, box, from, n), r = st.range, w = box.getBoundingClientRect(), px = (b) => w.left + (b - from) / n * w.width;
      let hold = snap(bar);
      const near = !lazy && r && (Math.abs(e.clientX - px(r[1])) < 8 ? [r[0], r[0] + 1] : Math.abs(e.clientX - px(r[0])) < 8 ? [r[1] - 1, r[1]] : null);
      if (near) hold = near; else if (!lazy) select(hold);
      drag.current = { hold, x: e.clientX, on: !lazy, n, near: !!near };
      box.setPointerCapture(e.pointerId);
    },
    onPointerMove: (e) => {
      const d = drag.current;
      if (!d || (!d.on && Math.abs(e.clientX - d.x) < 5)) return;
      d.on = true;
      const b = barAt(e, e.currentTarget, from, d.n), [a, z] = d.near ? [b, b + 1] : snap(b);
      select([Math.min(d.hold[0], a), Math.max(d.hold[1], z)]);
    },
    onPointerUp: (e) => end(e, false), onPointerCancel: (e) => end(e, true),
  };
}
export const at = (bar, n) => `${(bar - st.view.from) / n * 100}%`;
// the bars selected, as a wash over a lane; the line of what plays
export function Wash({ n }) {
  if (!st.range) return null;
  const a = Math.max(st.range[0], st.view.from), b = Math.min(st.range[1], st.view.from + n);
  return b > a && <span className="pointer-events-none absolute inset-y-0 border-x border-[#ff7a47]/75 bg-white/[.045]" style={{ left: at(a, n), width: `${(b - a) / n * 100}%` }} />;
}
export function Now({ n }) {
  const step = useStep(), bar = barNow();
  useEffect(() => { if (st.follow && bar >= 0 && (bar < st.view.from || bar >= st.view.from + n)) look(Math.floor(bar / n) * n, st.view.n, false); });
  if (step < 0) return null;
  // (the FM-1 plays: it tells its step, not its bar)
  return (bar < 0 ? Array.from({ length: n }, (_, k) => st.view.from + k) : [bar]).filter((b) => b >= st.view.from && b < st.view.from + n).map((b) => (
    <span key={b} data-now={b} className="pointer-events-none absolute inset-y-0 z-[2] border-l border-ink bg-ink/5" style={{ left: at(b + step / 16, n), width: `${100 / n / 16}%` }} />));
}

function Overview({ p, c, n }) {
  const drag = useRef(null), go = (e) => { const r = e.currentTarget.getBoundingClientRect(); look((e.clientX - r.left) / r.width * c.total - drag.current); };
  if (c.total <= n) return null;
  const pct = (x) => `${x / c.total * 100}%`;
  return (
    <div id="overview" title="The whole song's chords. Drag to look elsewhere" className="relative h-4 touch-none cursor-grab overflow-hidden bg-cell"
      onPointerDown={(e) => { const r = e.currentTarget.getBoundingClientRect(), b = (e.clientX - r.left) / r.width * c.total; drag.current = b >= st.view.from && b < st.view.from + n ? b - st.view.from : n / 2; e.currentTarget.setPointerCapture(e.pointerId); go(e); }}
      onPointerMove={(e) => { if (drag.current !== null) go(e); }} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
      {c.blocks.map((q, k) => <span key={k} className="absolute inset-y-0 truncate border-r border-ground bg-[#22303a] pl-1 text-[10px] leading-4 text-[#d6e6f0]" style={{ left: pct(q.a), width: pct(q.b - q.a) }}>{chordOfBlock(p, c, k).name}</span>)}
      {st.range && <span className="absolute bottom-0 h-[3px] bg-accent" style={{ left: pct(st.range[0]), width: pct(st.range[1] - st.range[0]) }} />}
      <span className="absolute inset-y-0 border border-ink bg-white/10" style={{ left: pct(st.view.from), width: pct(n), minWidth: 6 }} />
    </div>
  );
}
function Ruler({ n }) {
  const drag = useRangeDrag(), r = st.range;
  return (
    <div id="ruler" title="Drag: select bars. Drag an end to change it. Esc: none" className="relative h-6 touch-none cursor-ew-resize overflow-hidden bg-cell" {...drag}>
      {r && <span className={cn("pointer-events-none absolute inset-y-0 border-x-[3px] border-b-[6px]", st.loop ? "border-accent" : "border-[#8d8a83]")} style={{ left: at(r[0], n), width: `${(r[1] - r[0]) / n * 100}%` }} />}
      {Array.from({ length: n }, (_, k) => st.view.from + k).map((b) => <button key={b} type="button" data-bar={b + 1} aria-label={`Select bar ${b + 1}`} aria-pressed={!!r && b >= r[0] && b < r[1]} onClick={(e) => { if (!e.detail) select([b, b + 1]); }}
        className="absolute top-0 cursor-ew-resize pl-1.5 text-[11px] font-semibold leading-[18px] text-muted aria-pressed:text-ink" style={{ left: at(b, n) }}>{b + 1}</button>)}
    </div>
  );
}
function Chords({ p, c, n, onPick }) {
  const drag = useRangeDrag({ snap: (b) => { const q = c.blocks[blockAt(c.blocks, b)]; return q ? [q.a, q.b] : [b, b + 1]; } }), bar = barNow(c), to = st.view.from + n;
  return (
    <div id="chords" className="relative h-[26px] touch-none cursor-pointer overflow-hidden" {...drag} onPointerDown={(e) => { const q = blockAt(c.blocks, barAt(e, e.currentTarget, st.view.from, n)); if (q >= 0) { pickBlock(c, q); onPick(); } drag.onPointerDown(e); }}>
      {c.blocks.map((q, k) => {
        const a = Math.max(q.a, st.view.from), b = Math.min(q.b, to);
        if (b <= a) return null;
        const x = chordOfBlock(p, c, k), on = st.range && q.a < st.range[1] && q.b > st.range[0], live = bar >= q.a && bar < q.b, name = x.name || "BLN-1 picks";
        return <button key={k} type="button" data-block={k} aria-pressed={!!on} aria-label={`${name}, bars ${q.a + 1} to ${q.b}: select them`} title={x.walks ? "BLN-1 picks the chords (Evolution, on the right)" : `${name}: ${q.b - q.a} bars. Click: select them. How long: Change, in Evolution`} onClick={(e) => { if (!e.detail) { pickBlock(c, k); select([q.a, q.b]); onPick(); } }}
          className={cn("absolute inset-y-0 flex items-baseline gap-2 overflow-hidden whitespace-nowrap rounded-[3px] border border-transparent bg-[#22303a] pl-2 text-left font-display text-[14px] font-medium leading-6 text-white", on && "border-[#7cb7e0] bg-[#355468]", live && "bg-[#4a7894]")} style={{ left: at(a, n), width: `calc(${(b - a) / n * 100}% - 2px)` }}>
          {name}{x.known && <span className="font-mono text-[11px] font-normal text-[#d6e6f0]">{x.pcs.map((i) => NOTE[i]).join(" ")}</span>}</button>;
      })}
    </div>
  );
}
export function Top({ p, c, n, columns, onPick }) {
  useStudio();
  const all = Object.values(LANES).every((k) => side[k]);
  return (
    <div className={cn("sticky top-0 z-[3] grid shrink-0 items-center gap-y-[3px] bg-ground pb-[3px] pt-1.5", columns)}>
      {c.total > n && <><span className="text-[11px] text-muted">Whole song</span><Overview p={p} c={c} n={n} /></>}
      <button type="button" id="lanes-all" title={all ? "Close every lane" : "Open every lane"} onClick={() => lay(Object.fromEntries(Object.values(LANES).map((k) => [k, !all])))} className="text-left text-[11px] text-muted hover:text-ink">{all ? "▾ Close all" : "▸ Open all"}</button><Ruler n={n} />
      <span className="font-display text-[14px] font-medium text-[#7cb7e0]">Chords</span><Chords p={p} c={c} n={n} onPick={onPick} />
    </div>
  );
}
// the lanes that open and close, as side.js keeps them
export const LANES = { Chord: "laneChord", Synth: "laneSynth", Pings: "lanePings", Bass: "laneBass", Drums: "laneDrums", Noise: "laneNoise" };
