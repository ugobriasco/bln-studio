// SPDX-License-Identifier: GPL-3.0-only
// An instrument's window (Ugo, 2026-12-16): one header row (its name, its FM-1 pages, REC); the FM-1 on the left (its screen,
// KNOB 1-4, its sound), the instrument on the right, over the FM-1's 27 keys. Pings and Bass: a bar of notes; Chord: its
// slots and strikes; a drum: the five lanes; Noise: its hits.
import { useRef, useState } from "react";
import { addChord, addToWalk, changeBars, chordCells, CQ, CR, CX, holdNote, loopEvents, loopLength, pickSlot, removeChord, setEventBars, setSlot, setSlotPart, slotName, slotOf, soundingChord } from "../engine/chords.js";
import { takesLive } from "../engine/device.js";
import { copySound, copySources, instKnobs, instPage, play, recToggle, trackTitle } from "../engine/instrument.js";
import { parKnob } from "../engine/knob.js";
import { barsOf, bassCells, clearNotes, homeBars, isWritten, noteAt, pressRoll, stretch, writtenCells } from "../engine/notes.js";
import { showEvolution } from "../engine/side.js";
import { bump, edited, piece, st, useStudio } from "../engine/state.js";
import { instrumentOf, ivName, NOTE, PI, soundPages, TRACKS } from "../engine/tracks.js";
import * as M from "../studio/model.js";
import { Btn, Cap, cn, Row, Seg, Select } from "./bits.jsx";
import { PLAYS } from "./Evolution.jsx";
import { Knob } from "./Knob.jsx";
import { Playhead } from "./Playhead.jsx";
import { BarPager, ChordSteps, NoiseSteps } from "./StepGrid.jsx";
import { Title, Win } from "./Win.jsx";

const S16 = Array.from({ length: 16 }, (_, s) => s);
export const Linked = ({ children, title }) => st.remoteShown && <Cap className="whitespace-nowrap text-good" title={title}>● {children}</Cap>;

// ---------------------------------------------------------------- the FM-1, on the left
function Screen({ p }) {
  const page = instPage();
  return (
    <div aria-label="As the FM-1's screen shows it" className="min-h-[150px] rounded border border-black bg-[#0a0a0a] px-2.5 py-2 text-[11px]">
      <div className="flex justify-between text-[9px] tracking-[.12em] text-muted">{takesLive() ? <b className="font-semibold text-accent">BLN-1 STUDIO</b> : <span>{p.name || "BLN-1"}</span>}<span>{M.show(M.PAR.TEMPO, p.par[M.PAR.TEMPO])} BPM</span></div>
      <div className="mb-1 mt-0.5 font-semibold uppercase tracking-[.08em]">{page}</div>
      {instKnobs().map((x) => <div key={x.n} className="flex justify-between"><span className="text-muted">{x.label}</span><span>{x.knob ? x.knob.text(x.knob.get()) : "·"}</span></div>)}
      <div className="min-h-[26px] text-right text-[22px] leading-[1.2] text-accent">{st.lastNote}</div>
    </div>
  );
}
function Voice({ p, t }) {
  const s = M.SOUNDS[st.sound], drum = t.lane !== undefined;
  if (!drum && s.voice === null) return null;
  const vi = drum ? null : M.info(s.voice), names = drum ? [`Kit (${M.show(M.PAR.KIT, p.par[M.PAR.KIT])})`, ...M.KITS] : vi.text, lo = drum ? 0 : vi.lo;
  const set = (v) => { if (drum) M.setLaneSound(p, t.lane, v); else M.setPar(p, s.voice, v); edited(); };
  return <div className="flex items-center gap-1"><Cap>Sound</Cap><Select aria-label="Its sound" className="min-w-0 flex-1" value={drum ? M.laneSound(p, t.lane) : p.par[s.voice]} onChange={(e) => set(+e.target.value)}>{names.map((n, j) => <option key={j} value={lo + j}>{n}</option>)}</Select></div>;
}
function Copy() {
  const [from, setFrom] = useState(0), list = copySources();
  return <div className="flex items-center gap-1"><Select aria-label="Another song's sound" title="Start from another song's sound" className="min-w-0 flex-1" value={Math.min(from, list.length - 1)} onChange={(e) => setFrom(+e.target.value)}>{list.map((x, k) => <option key={k} value={k}>{x.label}</option>)}</Select>
    <Btn disabled={!list.length} onClick={() => copySound(from)}>Copy</Btn></div>;
}
function Device({ p, t }) {
  return (
    <div aria-label="The FM-1, as this instrument" className="flex w-[270px] shrink-0 flex-col gap-2.5 rounded-[10px] border border-case bg-[#2a2c30] p-3">
      <Screen p={p} />
      <div id="in-knobs" className="grid grid-cols-2 gap-x-1.5 gap-y-2">
        {instKnobs().map((x) => (x.knob ? <Knob key={x.n} k={x.knob} size="[--s:54px]" /> : (
          <button key={x.n} type="button" title={`${x.label}: how BLN-1 grows the seed. In Evolution, on the right`} onClick={showEvolution}
            className="min-h-[82px] border border-dashed border-rule px-1 py-2 text-center text-[10px] text-muted opacity-45">{x.n} · {x.label}<br />in Evolution</button>)))}
      </div>
      <Voice p={p} t={t} />
      <Copy />
    </div>
  );
}

// ---------------------------------------------------------------- Pings, Bass: the roll
function Roll({ p, tr }) {
  const drag = useRef(null), mine = isWritten(p, tr), home = tr === "Bass" && !mine;
  const cells = home ? bassCells(p) : writtenCells(p, tr);
  const lit = {};                                  // step -> the note it holds, and how
  let last = null;
  cells.forEach((c, s) => { if (c.attack) { last = c.semi; lit[s] = { semi: last, how: c.accent ? "accent" : "on" }; } else if (c.tie && last !== null) lit[s] = { semi: last, how: "tie" }; });
  const cellAt = (e) => { const c = document.elementFromPoint(e.clientX, e.clientY)?.closest?.("[data-semi]"); return c && e.currentTarget.contains(c) ? { s: +c.dataset.s, semi: +c.dataset.semi } : null; };
  // a note already there: dragged, it is held up to the pointer; only clicked, it goes (on up, as till then it may be a drag)
  const down = (e) => {
    const c = cellAt(e);
    if (!c || e.button) return;
    e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId);
    const n = !e.shiftKey && noteAt(p, tr, c.s, c.semi);
    if (n) drag.current = { s: n.s, semi: c.semi, to: c.s, click: c };
    else if (pressRoll(p, tr, c.s, c.semi, e.shiftKey)) drag.current = { ...c, to: c.s };
  };
  // past the roll's right end: the next bar's steps, where there is one
  const past = (e) => { const r = e.currentTarget.getBoundingClientRect(), w = (r.width - 34) / 16; return e.clientX > r.right ? 16 + Math.floor((e.clientX - r.right) / w) : null; };
  const move = (e) => {
    const d = drag.current;
    if (!d) return;
    const c = cellAt(e), to = past(e) ?? (c && c.semi === d.semi ? c.s : d.to);
    if (to !== d.to) { d.to = to; d.click = null; stretch(p, tr, d.s, to); }
  };
  const up = (e) => { const d = drag.current; drag.current = null; if (d && d.click && e.type === "pointerup") pressRoll(p, tr, d.click.s, d.semi, false); };
  const tone = { on: home ? "bg-home" : "bg-note", accent: "bg-note shadow-[inset_0_0_0_2px_#c9b8a8]", tie: home ? "bg-hometie" : "bg-tie" };
  return (
    <div>
      <Row className="mb-2"><Cap><b className="font-semibold text-ink">Bar</b> · {home ? "BLN-1's groove, from the chord's root" : "from the chord's root"}</Cap><BarPager of={tr.toLowerCase()} bars={home ? homeBars(p, "bass") : barsOf(p, tr)} /><span className="flex-1" />
        <Btn disabled={!mine} title="Clear your notes: BLN-1 plays this part again" onClick={() => clearNotes(tr)}>BLN-1 plays it</Btn></Row>
      <div id="nt-roll" aria-label="A bar, 16 steps: click: a note, or gone; drag right to hold it, shift-click an accent" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} className="relative grid touch-none grid-cols-[34px_repeat(16,minmax(0,1fr))] gap-px">
        {Array.from({ length: 25 }, (_, r) => 12 - r).flatMap((semi) => [
          <span key={semi} className={cn("pr-1 text-right text-[10px] leading-[15px] text-muted", semi % 12 === 0 && "text-accent")}>{ivName(semi)}</span>,
          ...S16.map((s) => <i key={`${semi}.${s}`} data-s={s} data-semi={semi} title={`${ivName(semi)}, step ${s + 1}${home ? ". BLN-1 plays this. Click to write the bar" : ""}`}
            className={cn("h-[15px] cursor-pointer bg-cell", s % 4 === 0 && "bg-beat", semi % 12 === 0 && "bg-[#2b211c]", lit[s] && lit[s].semi === semi && tone[lit[s].how])} />)])}
        <Playhead columns="grid-cols-[34px_repeat(16,minmax(0,1fr))] gap-px" />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Chord: the progression, the slot's keys, the strikes
const chip = "h-[30px] border border-rule px-2.5 text-[11px] font-semibold aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-[#111]", tiny = "size-[22px] border border-rule text-[11px] enabled:hover:border-ink disabled:opacity-40";
const Event = ({ on, now, name, onPick, children }) => <span title={now ? "Sounding" : undefined} className={cn("inline-flex items-center gap-0.5 border border-rule p-0.5", on && "border-accent", now && "bg-accent text-[#111]")}><button type="button" aria-pressed={on} onClick={onPick} className={chip}>{name}</button>{children}</span>;
const Arrow = ({ children = "→", title }) => <span title={title} className="text-muted">{children}</span>;
function Progression({ p }) {
  const how = M.chordPlay(p), cells = chordCells(p), events = loopEvents(p), step = changeBars(p), used = loopLength(events), live = soundingChord(p), ch = M.info(M.PAR.CHANGE);
  const first = cells.find((s) => s.how !== "gap") || cells[0], gap = cells.some((s) => s.how === "gap");
  return (
    <div id="cr-slots" aria-label="The chords in turn" className="flex flex-col items-start gap-2">
      <Row><Seg value={how} onPick={(x) => { M.setChordPlay(p, x); edited(); }} options={PLAYS} />
        <Row><Cap>Change</Cap><Select aria-label="How long a chord lasts" title="How long each step of a chord lasts" value={p.par[M.PAR.CHANGE]} onChange={(e) => { M.setPar(p, M.PAR.CHANGE, +e.target.value); edited(); }}>{ch.text.map((t, j) => <option key={j} value={ch.lo + j}>{t}</option>)}</Select></Row></Row>
      <Row className="gap-1">
        {how === "Hold" && <><button type="button" aria-pressed="true" onClick={() => pickSlot(first.slot)} className={chip}>{slotName(first)}</button><span className="text-muted">The others wait.</span></>}
        {how === "Walk" && <>{cells.map((s, i) => [i > 0 && <Arrow key={`a${i}`} />, <Event key={i} on={st.slot === i} name={slotName(s)} onPick={() => pickSlot(i)}>
          {s.how !== "gap" && <button type="button" title="Clear this slot" onClick={() => { setSlot(p, i, null); pickSlot(st.slot === i ? 0 : st.slot); }} className={tiny}>×</button>}</Event>])}
          <button type="button" disabled={!gap} title={gap ? "Add a chord in the next empty slot" : "The eight slots are full"} onClick={() => addToWalk(p)} className={cn(chip, "disabled:opacity-40")}>+</button></>}
        {how === "Loop" && <>{events.map((e, i) => {
          const last = i === events.length - 1, grow = !last && used < 8;
          return [i > 0 && <Arrow key={`a${i}`} />, <Event key={i} on={st.slot === e.slot} now={live && live.index === i} name={slotName(e)} onPick={() => pickSlot(e.slot)}>
            <button type="button" title="One step shorter" disabled={e.bars <= 1} onClick={() => setEventBars(p, i, e.bars - 1)} className={tiny}>−</button>
            <span title={step ? `${e.bars} × ${step} bars` : "Change is Hold, so the chord stays"} className="min-w-[1.6em] text-center text-[11px]">{step ? e.bars * step : e.bars}</span>
            <button type="button" title={grow ? "One step longer" : last ? "The last chord is one step. A chord after it lets this one hold." : "The eight slots are full"} disabled={!grow} onClick={() => setEventBars(p, i, e.bars + 1)} className={tiny}>+</button>
            <button type="button" title="Take it out of the loop" onClick={() => removeChord(p, i)} className={tiny}>×</button></Event>];
        })}{events.length > 0 && <Arrow title="Back to the first">↺</Arrow>}
          <button type="button" disabled={used >= 8} title={used < 8 ? "Add a chord" : "The eight slots are full"} onClick={() => addChord(p)} className={cn(chip, "disabled:opacity-40")}>+</button></>}
      </Row>
    </div>
  );
}
const KEYS2 = Array.from({ length: 24 }, (_, i) => ({ n: 48 + i, black: [1, 3, 6, 8, 10].includes(i % 12), w: Array.from({ length: i }, (_, j) => j).filter((j) => ![1, 3, 6, 8, 10].includes(j % 12)).length }));
function ChordKeys({ p }) {
  const press = (n) => { if (st.rec) { play(0, true); setTimeout(() => play(0, false), 120); } else holdNote(p, n); };
  return (
    <div id="cr-keys" className="relative grid grid-cols-14 gap-0.5">
      {KEYS2.map(({ n, black, w }) => <button key={n} type="button" aria-pressed={st.held.includes(n)} aria-label={NOTE[n % 12] + (n < 60 ? "3" : "4")} onClick={() => press(n)} style={black ? { left: `calc(${w / 14 * 100}% - 2.2%)` } : { gridColumn: w + 1 }}
        className={cn("row-start-1 flex items-end justify-center pb-1 text-[9px]", black ? "absolute top-0 z-[1] h-14 w-[4.4%] border border-[#3a3a38] bg-panel text-ink" : "h-[90px] bg-[#d6d3cc] text-[#111]", "aria-pressed:bg-accent aria-pressed:text-[#111]")}>{n % 12 ? "" : n < 60 ? "C3" : "C4"}</button>)}
    </div>
  );
}
function Chord({ p }) {
  const k = st.slot, c = slotOf(p, k);
  const part = (i, label) => { const q = M.info(i), mine = c.how === "mine"; return <Row><Cap>{label}</Cap><Select aria-label={label} value={mine ? p.par[i] : ""} onChange={(e) => setSlotPart(p, k, i, +e.target.value)}>{!mine && <option value="" disabled>–</option>}{q.text.map((x, j) => <option key={j} value={q.lo + j}>{x}</option>)}</Select></Row>; };
  return (
    <>
      <Progression p={p} />
      <div className="flex items-baseline gap-3"><Cap title="Play notes on these keys: the chord they make goes in the slot">This slot</Cap><b className="text-[20px] text-accent">{c.how === "mine" ? c.name : c.how === "walk" ? "BLN-1 walks it" : "Empty"}</b></div>
      <ChordKeys p={p} />
      <Row>{part(CR(k), "Root")}{part(CQ(k), "Kind")}{part(CX(k), "Type")}
        <Btn title="BLN-1 writes this one, walking on from yours" onClick={() => { st.held = []; setSlot(p, k, "walk"); }}>Let BLN-1 walk it</Btn>
        <Btn title="Empty: in Loop, the chord before holds" onClick={() => { st.held = []; setSlot(p, k, null); }}>Empty</Btn></Row>
      <div className="flex items-center gap-2.5"><Cap title="When the chord strikes: BLN-1's stabs, or yours (click: on, accent, off)">Strikes</Cap><ChordSteps p={p} boxed /><Btn disabled={!isWritten(p, "Chord")} title="Let BLN-1 strike the chords again" onClick={() => clearNotes("Chord")}>BLN-1</Btn></div>
    </>
  );
}

// ---------------------------------------------------------------- a drum: the five lanes, its own lit; Noise
function Drums({ p, t }) {
  const bars = M.drumBars(p);
  const press = (d, s) => { if (!M.drumBars(p)) M.setDrumBars(p, 1); M.setStep(p, d, st.bar, s, (M.stepState(p, d, st.bar, s) + 1) % 3); edited(); };
  return (
    <>
      <Row><Cap>Drums</Cap><Seg value={bars} onPick={(b) => { M.setDrumBars(p, b); edited(); }} options={M.BARS.map((b) => ({ value: b, label: b || "Auto", title: b ? `Your steps, ${b} bar${b > 1 ? "s" : ""}` : "BLN-1 writes the drums" }))} />
        {bars > 1 && <><Cap className="ml-2.5">Bar</Cap><Seg value={st.bar} onPick={(b) => { st.bar = b; bump(); }} options={S16.slice(0, bars).map((b) => ({ value: b, label: b + 1 }))} /></>}</Row>
      <div id="dr-grid" className="relative grid grid-cols-[58px_repeat(16,minmax(0,1fr))] gap-0.5">
        {M.LANES.flatMap((l, d) => [<span key={l} className={cn("text-[10px] uppercase leading-[22px] tracking-[.08em] text-muted", d === t.lane && "font-semibold text-ink")}>{l}</span>,
          ...S16.map((s) => { const v = bars ? M.stepState(p, d, st.bar, s) : 0; return <button key={`${l}.${s}`} type="button" data-s={s} title={`${l}, step ${s + 1}`} aria-label={`${l}, step ${s + 1}: ${["off", "on", "accent"][v]}`} onClick={() => press(d, s)}
            className={cn("h-[22px] bg-cell", s % 4 === 0 && "bg-beat", v > 0 && (d === t.lane ? "bg-note" : "bg-[#8f8b84]"), v === 2 && "shadow-[inset_0_0_0_2px_var(--color-ink)]")} />; })])}
        <Playhead columns="grid-cols-[58px_repeat(16,minmax(0,1fr))] gap-0.5" />
      </div>
    </>
  );
}
const Amount = ({ name, label }) => { const k = parKnob(PI(name), label); return <label title={k.help} className="flex min-w-0 flex-1 items-center gap-1.5 text-[10px] uppercase tracking-[.1em] text-muted">{label}<input type="range" min={k.lo} max={k.hi} value={k.get()} onChange={(e) => k.set(+e.target.value)} className="min-w-10 flex-1" /><output className="min-w-[3.2em] normal-case tracking-normal text-ink">{k.text(k.get())}</output></label>; };
const Noise = ({ p }) => <><Row><Cap>Hits</Cap><BarPager of="noise" bars={2} /></Row><div className="flex"><NoiseSteps p={p} boxed /></div><div className="flex items-center gap-2 border border-[#2a2a28] bg-cell px-2 py-2.5"><Amount name="Noise density" label="Density" /><Amount name="Air" label="Air" /><Amount name="Noise tone" label="Tone" /></div></>;

// ---------------------------------------------------------------- the FM-1's 27 keys, F3 to G5: F4 the root
const BLACK = (k) => [1, 3, 6, 8, 10].includes((k + 5) % 12), WHITES = Array.from({ length: 27 }, (_, k) => k).filter((k) => !BLACK(k)), W = 100 / WHITES.length;
function Keys27() {
  const down = useRef(null);
  const press = (e) => { const c = e.target.closest("[data-k]"); if (!c || e.button) return; e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); down.current = +c.dataset.k - 12; play(down.current, true); };
  const up = () => { if (down.current !== null) play(down.current, false); down.current = null; };
  return (
    <div id="in-keys" aria-label="The FM-1's 27 keys, F3 to G5: F4 plays the root" onPointerDown={press} onPointerUp={up} onPointerCancel={up} className="relative mt-1 h-[74px] touch-none">
      {Array.from({ length: 27 }, (_, k) => { const black = BLACK(k), w = WHITES.filter((x) => x < k).length, nm = NOTE[(k + 5) % 12] + (3 + Math.floor((k + 5) / 12)); return (
        <div key={k} data-k={k} title={`${nm}: ${ivName(k - 12)}`} style={black ? { left: `calc(${w * W}% - ${W * .3}%)`, width: `${W * .6}%` } : { left: `${w * W}%`, width: `${W}%` }}
          className={cn("absolute top-0 flex cursor-pointer items-end justify-center border border-[#111] pb-1 text-[9px]", black ? "z-[1] h-11 bg-panel text-muted" : "h-[74px] bg-[#d6d3cc] text-[#111]", k === 12 && "font-bold", st.lit.has(k - 12) && "bg-note text-ink")}>{k === 12 ? "R" : !black && (k + 5) % 12 === 0 ? nm : ""}</div>); })}
    </div>
  );
}

export function Instrument() {
  useStudio();
  const p = piece(), t = TRACKS[st.track];
  if (!p || t.synth) return <Win id="inst" label="Instrument" />;
  const ins = instrumentOf(st.track), pages = soundPages(st.sound), page = instPage(), short = (x) => x.replace(new RegExp(`^${M.SOUNDS[st.sound].name.split(" ")[0]}s? `, "i"), "") || x;
  const head = <>
    <span aria-hidden="true" className="tracking-[-2px] text-muted">⋮⋮</span><Title id="in-title" className="min-w-[5em]">{trackTitle()}</Title>
    <div role="tablist" aria-label="Its pages, as on the FM-1" className="flex border border-rule">{pages.map((x, k) => <Btn key={x} role="tab" aria-selected={x === page} onClick={() => { st.rackPage = k; bump(); }} className="h-7 border-0 border-r px-3 last:border-r-0">{short(x)}</Btn>)}</div>
    <Cap id="in-last" title="The last note played" className="min-w-[5em] text-ink">{st.lastNote}</Cap><span className="flex-1" />
    <Linked title="The FM-1's KNOB 1-4 turn these knobs, its keys play this instrument (F4: the root)">FM-1</Linked>
    {ins >= 0 && <Btn id="in-rec" aria-pressed={st.rec} onClick={recToggle} title="REC: one bar, round and round. What you play lands on the step playing: the FM-1's keys, the keys below, or A to K on your keyboard" className="h-7 aria-pressed:border-[#a8401a] aria-pressed:bg-[#a8401a] aria-pressed:text-ink">● REC</Btn>}</>;
  return (
    <Win id="inst" label={`${t.name}'s window`} head={head} className="w-[min(1080px,97vw)]" first={(w, h) => ({ x: Math.max(8, Math.min(270, innerWidth - w - 8)), y: Math.max(60, innerHeight - h - 56) })}>
      <div className="flex items-start gap-3.5 p-3">
        <Device p={p} t={t} />
        <div className="flex min-w-0 flex-1 flex-col gap-2.5">
          {ins === 0 ? <Chord p={p} /> : ins === 1 || ins === 2 ? <Roll key={st.sound} p={p} tr={st.notes} /> : ins >= 3 ? <Drums p={p} t={t} /> : <Noise p={p} />}
          {ins > 0 && <Keys27 />}
        </div>
      </div>
    </Win>
  );
}
