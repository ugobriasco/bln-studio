// SPDX-License-Identifier: GPL-3.0-only
// A clip's window: its drums, its notes from the root, or its chords and their strikes, changed as they are pressed (Undo takes
// it back), and Play: BLN-1 plays it alone, with the open song's sounds.
import { useRef } from "react";
import { clipById, editNow, homeOf, songName, tryClip } from "../engine/clips.js";
import { KINDS as CHORD_KINDS, TYPES } from "../engine/chords.js";
import { bump, piece, st, useStudio } from "../engine/state.js";
import { ivName, NOTE } from "../engine/tracks.js";
import * as C from "../studio/clips.js";
import * as M from "../studio/model.js";
import { Btn, Cap, cn, Icon, Row, Seg, Select } from "./bits.jsx";
import { Playhead } from "./Playhead.jsx";
import { Title, Win } from "./Win.jsx";

const S16 = Array.from({ length: 16 }, (_, s) => s), COLS = "grid-cols-[62px_repeat(16,minmax(0,1fr))] gap-0.5", says = ["off", "on", "accent"];
const FOOT = { drums: "The pattern only: a song plays it with its own drums.", chords: "In a song they move to its key.", notes: "From the root: in a song it follows its key and chords." };
const tone = (v, s, h = "h-[26px]") => cn(h, "bg-cell", s % 4 === 0 && "bg-beat", v > 0 && "bg-accent", v === 2 && "shadow-[inset_0_0_0_2px_var(--color-ink)]");
const Head16 = ({ name }) => <span className="self-center text-[#c9c6bf]">{name}</span>;

function Drums({ c, bar }) {
  return (
    <div className={cn("relative grid", COLS)}>
      {M.LANES.flatMap((l, d) => [<Head16 key={l} name={l} />, ...S16.map((s) => { const i = bar * 16 + s, v = C.steps(c.lanes[d][i])[0]; return <button key={`${l}.${s}`} type="button" data-cell={`${d}.${s}`} aria-label={`${l}, step ${s + 1}: ${says[v]}`} title={`${l}, step ${s + 1}`} onClick={() => editNow((x) => C.pressDrum(x, d, i))} className={tone(v, s)} />; })])}
      {st.trying && <Playhead columns={COLS} />}
    </div>
  );
}
function Chords({ c }) {
  const full = C.lasts(c) >= C.SLOTS, set = (i, more) => editNow((x) => ({ ...x, chords: x.chords.map((q, k) => (k === i ? { ...q, ...more } : q)) })), small = "h-7 px-0.5";
  return (
    <>
      <div className="flex flex-wrap gap-1.5">
        {c.chords.map((q, i) => { const most = C.SLOTS - C.lasts(c) + q.n; return (
          <div key={i} data-chord={i} className="flex items-center gap-1 border border-rule p-1.5">
            <Select aria-label="Root" className={small} value={q.r} onChange={(e) => set(i, { r: +e.target.value })}>{NOTE.map((n, k) => <option key={n} value={k}>{n}</option>)}</Select>
            <Select aria-label="Kind" className={small} value={q.q} onChange={(e) => set(i, { q: +e.target.value })}>{CHORD_KINDS.map((n, k) => <option key={n} value={k + 1}>{n}</option>)}</Select>
            <Select aria-label="Type" className={small} value={q.x} onChange={(e) => set(i, { x: +e.target.value })}>{TYPES.map((n, k) => <option key={n} value={k}>{n}</option>)}</Select>
            <Select aria-label="How many changes it lasts" title="How many changes it lasts" className={small} value={q.n} onChange={(e) => set(i, { n: +e.target.value })}>{S16.slice(1, most + 1).map((n) => <option key={n} value={n}>×{n}</option>)}</Select>
            <button type="button" aria-label="Take this chord out" title="Take this chord out" disabled={c.chords.length < 2} onClick={() => editNow((x) => ({ ...x, chords: x.chords.filter((_, k) => k !== i) }))} className="size-6 text-muted enabled:hover:text-accent disabled:opacity-40">✕</button>
          </div>); })}
        <Btn className="h-auto" disabled={full} title={full ? "Eight changes, as many as a song has" : "One more chord"} onClick={() => editNow((x) => ({ ...x, chords: [...x.chords, { ...x.chords[x.chords.length - 1], n: 1 }] }))}>+ Chord</Btn>
      </div>
      <div className={cn("relative grid", COLS)}>
        <Head16 name="Strikes" />
        {S16.map((s) => { const v = c.hits ? C.steps(c.hits[s])[0] : 0; return <button key={s} type="button" data-cell={`0.${s}`} aria-label={`Strike on step ${s + 1}: ${says[v]}`} title={`Step ${s + 1}${c.hits ? "" : ". None written: BLN-1 strikes them itself"}`} onClick={() => editNow((x) => C.pressHit(x, s))} className={tone(v, s)} />; })}
        {st.trying && <Playhead columns={COLS} />}
      </div>
    </>
  );
}
function Notes({ c, bar }) {
  const drag = useRef(null), semis = c.notes.map((n) => n[2]), hi = Math.max(15, ...semis), lo = Math.min(-2, ...semis);
  const cellAt = (e) => { const x = document.elementFromPoint(e.clientX, e.clientY)?.closest?.("[data-semi]"); return x && e.currentTarget.contains(x) ? { i: bar * 16 + +x.dataset.s, semi: +x.dataset.semi } : null; };
  // a cell pressed: a note, dragged to the right to hold it; one that's there: gone
  const down = (e) => {
    const at = cellAt(e);
    if (!at || e.button) return;
    e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId);
    const n = C.noteAt(c, at.i, at.semi);
    if (n) { editNow((x) => C.dropNote(x, n)); return; }
    drag.current = { ...at, rest: c, len: 1 };
    editNow((x) => C.putNote(x, [at.i, 1, at.semi]));
  };
  const move = (e) => {
    const d = drag.current, at = d && cellAt(e), len = at ? Math.max(1, at.i - d.i + 1) : 0;
    if (!len || len === d.len) return;
    d.len = len; editNow(() => C.putNote(d.rest, [d.i, len, d.semi]), true);
  };
  const up = () => { drag.current = null; };
  return (
    <div id="clip-roll" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} className={cn("relative grid touch-none", COLS)} aria-label="Click a step: a note, dragged to hold it; click a note: gone">
      {Array.from({ length: hi - lo + 1 }, (_, k) => hi - k).flatMap((semi) => [<span key={semi} className={cn("text-[10px] leading-[14px] text-muted", semi % 12 === 0 && "text-accent")}>{ivName(semi)}</span>,
        ...S16.map((s) => { const i = bar * 16 + s, n = C.noteAt(c, i, semi); return <i key={`${semi}.${s}`} data-s={s} data-semi={semi} title={`${ivName(semi)}, step ${s + 1}`} className={cn(tone(n ? 1 : 0, s, "h-[14px]"), "cursor-pointer", semi % 12 === 0 && !n && "bg-[#2b211c]", n && n[0] !== i && "-ml-0.5 bg-[#a8401a]")} />; })])}
      {st.trying && <Playhead columns={COLS} />}
    </div>
  );
}
export function ClipWindow() {
  useStudio();
  const c = clipById(st.clip);
  if (!c || !st.open.clip) return <Win id="clip" label="Clip" />;
  const bars = c.kind === "chords" ? 0 : c.bars, bar = Math.min(st.clipBar, bars - 1), on = !!st.trying, p = piece();
  const head = <><span aria-hidden="true" className="tracking-[-2px] text-muted">⋮⋮</span><Title className="normal-case">{c.name}</Title><Cap>{C.KINDS[c.kind]}</Cap><span className="flex-1" />
    {bars > 0 && <><Select aria-label="How many bars" className="h-7" value={bars} onChange={(e) => { st.clipBar = 0; editNow((x) => C.setBars(x, +e.target.value)); }}>{[1, 2, 4].map((n) => <option key={n} value={n}>{n} bar{n > 1 ? "s" : ""}</option>)}</Select>
      {bars > 1 && <Seg value={bar} onPick={(b) => { st.clipBar = b; bump(); }} options={S16.slice(0, bars).map((b) => ({ value: b, label: b + 1, title: `Bar ${b + 1}` }))} />}</>}
    <Btn id="clip-play" aria-pressed={on} disabled={!p || st.emuStarting} onClick={tryClip} title={p ? `Hear it alone, with the sounds of ${songName(p)} (its ${C.PARTS[homeOf(c)]})` : "Open a set first"} className="flex h-7 items-center gap-1.5"><Icon size={11} fill d={on ? "M2 2h7v7H2z" : "M2 1l8 4.5L2 10z"} />{on ? "Stop" : "Play"}</Btn></>;
  return (
    <Win id="clip" label={`Edit ${c.name}`} head={head} className="w-[min(760px,96vw)]" first={(w) => ({ x: Math.max(8, Math.min(276, innerWidth - w - 8)), y: 66 })}>
      <div className="flex flex-col gap-2.5 p-3">
        {c.kind === "drums" ? <Drums c={c} bar={bar} /> : c.kind === "chords" ? <Chords c={c} /> : <Notes c={c} bar={bar} />}
        <Row><Cap className="normal-case tracking-normal">{FOOT[c.kind]}</Cap></Row>
      </div>
    </Win>
  );
}
