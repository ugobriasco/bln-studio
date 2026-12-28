// SPDX-License-Identifier: GPL-3.0-only
// The lanes: the open song's tracks, a quiet row each (Ugo, 2026-12-23), 16 steps to a bar. M, S, the level and the window's
// button show on the row chosen or pointed at.
import { useRef, useState } from "react";
import { FITS } from "../studio/clips.js";
import { canTake, clipById, takeClip, takeTip } from "../engine/clips.js";
import { grab, useDrag } from "../engine/drag.js";
import { chordChoices, chordPage, chordShown, soundingChord } from "../engine/chords.js";
import { openInst, pickTrack } from "../engine/lanes.js";
import { clickStrike, homeBars, homeNotes, from, isWritten, justWrote, noiseCells, putNotes, strikeCells, writeHome } from "../engine/notes.js";
import { dropRecording } from "../engine/synth.js";
import { sendLive, showPage, toggleMute, toggleSolo } from "../engine/panel.js";
import { bump, edited, piece, st, useStudio } from "../engine/state.js";
import { ivName, partOf, TRACKS, trackOff } from "../engine/tracks.js";
import * as M from "../studio/model.js";
import * as N from "../studio/panel.js";
import { cn } from "./bits.jsx";
import { Playhead } from "./Playhead.jsx";
import { StepGrid } from "./StepGrid.jsx";

const COLUMNS = "grid-cols-[124px_minmax(0,1fr)_236px]";
const quiet = "h-[22px] bg-transparent px-1.5 text-[11px] text-muted aria-pressed:text-accent";
const S16 = Array.from({ length: 16 }, (_, s) => s);

// 1 | 2 … under a grey lane's name: which bar, or which chord, it shows
export const Pager = ({ names, at, onPick, title }) => names.map((n, i) => (
  <button key={i} type="button" title={title(n, i)} onClick={(e) => { e.stopPropagation(); onPick(i); }} className={cn("ml-1 px-1 py-px text-[11px] text-muted", i === at && "font-semibold text-accent")}>{n}</button>));
export const BarPager = ({ of, bars }) => bars > 1 && <Pager names={S16.slice(0, bars).map((i) => i + 1)} at={Math.min(st.page[of], bars - 1)} onPick={(i) => { st.page[of] = i; bump(); }} title={(n) => `Bar ${n}`} />;
function ChordPager({ p }) {
  const names = chordChoices(p), live = soundingChord(p);
  return names.length > 1 && <Pager names={names} at={live ? live.index : chordPage(p)} onPick={(i) => { st.page.chord = i; bump(); }} title={(n) => `${n}: show it on the strikes`} />;
}

export function ChordSteps({ p, boxed }) {
  const mine = isWritten(p, "Chord"), name = chordShown(p);
  return <StepGrid cells={strikeCells(p)} home={!mine} boxed={boxed} text={() => name} onPress={M.hasNotes() ? (s) => clickStrike(p, s) : null}
    title={(c, s) => `Chord, step ${s + 1}: ${c.attack ? (name || "struck") + (c.accent ? ", accent" : "") : "rest"}${mine || !M.hasNotes() ? "" : ". Click to write these strikes."}`} />;
}
export const NoiseSteps = ({ p, boxed }) => <StepGrid cells={noiseCells(p)} home boxed={boxed}
  title={(c, s) => `Noise, bar ${(st.page.noise & 1) + 1} step ${s + 1}: ${c.attack ? "a hit" : "rest"}. BLN-1 turns and nudges these each phrase.`} />;
function DrumSteps({ p, t }) {
  const v = S16.map((s) => M.stepState(p, t.lane, st.bar, s));
  return <StepGrid cells={v.map((x) => ({ attack: x > 0, accent: x === 2, tie: false }))} title={(c, s) => `${t.name} bar ${st.bar + 1} step ${s + 1}: ${["off", "on", "accent"][v[s]]}`}
    onPress={(s) => { M.setStep(p, t.lane, st.bar, s, (v[s] + 1) % 3); edited(); }} />;
}

// written notes as bars, a note and its holds. An empty step clicked: a note (the last one played); a bar clicked: gone;
// dragged: moved; its right edge: longer or shorter, past the lane's end into the next bar. None left: BLN-1 plays the part
// again. Of 2 or 4 bars, the one shown. The bass where nothing is written: BLN-1's own, grey, and the first press writes it
function NoteBars({ p, tr }) {
  const box = useRef(null), drag = useRef(null), [, redraw] = useState(0), at0 = from(p, tr), end = 16 * M.noteBars(p, tr), home = !isWritten(p, tr);
  const stepOf = (e, last = 15) => { const r = box.current.getBoundingClientRect(); return at0 + Math.max(0, Math.min(last, Math.floor((e.clientX - r.left) / r.width * 16))); };
  // its right edge as shown, the gap after it too: easy to take on a note of one step
  const edgeOf = (e, n) => { const r = box.current.getBoundingClientRect(), w = r.width / 16; return r.left + Math.min(16, n.s + n.len - at0) * w - e.clientX <= Math.min(14, .45 * w); };
  const down = (e) => {
    if (e.button || !M.hasNotes() || justWrote()) return;
    if (home) writeHome(p, tr);
    const s = stepOf(e), all = M.noteList(p, tr), n = all.find((x) => s >= x.s && s < x.s + x.len);
    if (!n && home) return;
    if (!n) { putNotes(p, tr, [...all, { s, len: 1, b: M.NOTE_ROOT + st.lastSemi }]); edited(); return; }
    drag.current = { n, cur: n, rest: all.filter((x) => x !== n), at: s, edge: edgeOf(e, n), moved: home };   // (a grey note only clicked: written, not gone)
    box.current.setPointerCapture(e.pointerId);
  };
  const move = (e) => {
    const d = drag.current;
    if (!d) return;
    const to = stepOf(e, d.edge ? end - at0 - 1 : 15), by = to - d.at, n = d.n;
    if (!by && d.cur === n) return;
    const c = d.edge ? { ...n, len: Math.max(1, to + 1 - n.s) } : { ...n, s: Math.max(0, Math.min(end - n.len, n.s + by)) };
    if (c.s === d.cur.s && c.len === d.cur.len) return;
    d.moved = true; d.cur = c;
    putNotes(p, tr, [...d.rest.filter((x) => x.s + x.len <= c.s || x.s >= c.s + c.len), c]);
    redraw((x) => x + 1);
  };
  const up = () => { const d = drag.current; if (!d) return; drag.current = null; if (!d.moved) putNotes(p, tr, d.rest); edited(); };
  const shown = (home ? homeNotes(p) : M.noteList(p, tr)).map((n) => ({ ...n, a: Math.max(0, n.s - at0), z: Math.min(16, n.s + n.len - at0) })).filter((n) => n.z > n.a);
  return (
    <div ref={box} aria-label={home ? `${tr}: BLN-1's notes. Click or drag one to write the bar` : `${tr}: your notes. Click a step: a note; click a note: gone; drag it to move it, its right edge to hold it longer`} data-notes={tr}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onDoubleClick={(e) => e.stopPropagation()} className="grid h-full min-w-0 flex-1 touch-none grid-cols-16 items-center">
      {S16.map((s) => <span key={s} className={cn("row-start-1 justify-self-center rounded-full", s % 4 ? "size-[3px] bg-[#45443f]" : "size-[5px] bg-[#75726b]")} style={{ gridColumn: s + 1 }} />)}
      {shown.map((n) => { const name = ivName((n.b & 0x7f) - M.NOTE_ROOT); return (
        <span key={n.s} data-step={home ? "home" : "on"} title={`${name}, step ${n.s % 16 + 1}, ${n.len} step${n.len > 1 ? "s" : ""}. ${home ? "Density leaves some of these out. Click to write this bar" : "Drag its right edge to hold it longer"}`} style={{ gridColumn: `${n.a + 1} / span ${n.z - n.a}` }}
          className={cn("relative z-[1] row-start-1 mx-0.5 flex h-[22px] cursor-grab items-center overflow-hidden rounded-[3px] pl-1.5 font-display text-[11px] font-medium text-[#111]", home ? "bg-home" : "bg-accent", n.b & M.NOTE_ACC && "shadow-[inset_0_0_0_2px_var(--color-ink)]")}>
          {name}<span className="absolute inset-y-0 right-0 w-[min(12px,40%)] cursor-ew-resize bg-white/15" /></span>); })}
    </div>
  );
}

const Says = ({ hush, className, ...p }) => <button type="button" className={cn("size-full pl-1 text-left font-display text-[13px] text-muted", hush && "opacity-0 focus-visible:opacity-100 group-hover:opacity-100", className)} {...p} />;
// the synth's recording: a bar of it, each note as high as it sounds. Kept with the song, on this computer only
function Recording({ r, k }) {
  const bar = Math.min(st.page.synth, r.bars - 1), len = r.bars * 16, all = r.notes.map((n) => n[2]), lo = Math.min(...all), span = Math.max(1, Math.max(...all) - lo);
  const shown = r.notes.flatMap(([s, l, n]) => { const from = s - bar * 16; return [from, from - len].map((a) => [Math.max(0, a), Math.min(16, a + l), n]); }).filter(([a, b]) => b > a);
  return (
    <button type="button" id="synth-rec" title={`Recorded: ${all.length} note${all.length > 1 ? "s" : ""}, ${r.bars} bar${r.bars > 1 ? "s" : ""}. Kept with the song on this computer, not on the FM-1`} onClick={() => pickTrack(k)} className="relative h-full min-w-0 flex-1">
      {shown.map(([a, b, n], i) => <span key={i} data-note={n} className="absolute h-1 rounded-sm bg-accent" style={{ left: `${a / 16 * 100}%`, width: `calc(${(b - a) / 16 * 100}% - 2px)`, bottom: `calc(4px + (100% - 12px) * ${(n - lo) / span})` }} />)}
    </button>
  );
}
function Lane({ p, t, k }) {
  if (t.synth) { const r = M.recording(p); return st.listening && st.listening.p === p ? <Says className="text-accent" title="Play the synth's keys, below" onClick={() => pickTrack(k)}>Listening. REC again to loop what you played</Says> : r ? <Recording r={r} k={k} /> : <Says title="The Play synth: its page and keys, below" onClick={() => pickTrack(k)}>Press REC below, play, press REC again: it loops</Says>; }
  if (t.lane !== undefined) return M.drumBars(p) ? <DrumSteps p={p} t={t} />
    : <Says hush={t.lane > 0} title="Write the drums yourself: 1 bar from a plain pattern" onClick={() => { M.setDrumBars(p, 1); edited(); }}>{t.lane ? "Click to write them" : "BLN-1 plays the drums. Click to write them"}</Says>;
  if (t.sound === 0) return <ChordSteps p={p} />;
  if (t.sound === 2) return <NoteBars p={p} tr="Bass" />;
  if (t.sound === 5) return <NoiseSteps p={p} />;
  if (isWritten(p, "Pings")) return <NoteBars p={p} tr="Pings" />;
  return <Says title="Write the pings' notes yourself: a bar, from the chord's root" onClick={() => { if (M.hasNotes()) { writeHome(p, "Pings"); openInst(k); } }}>BLN-1 plays this part. Click to write it</Says>;
}

function Tools({ p, t, k, shy }) {
  const ms = "h-[26px] w-6 text-[11px] font-semibold text-muted hover:text-ink aria-pressed:opacity-100", hide = shy && "opacity-0 group-focus-within:opacity-100 group-hover:opacity-100";
  const part = partOf(t), synthLevel = (v) => { st.pn.v.level = v; if (N.buttonOf(st.pn.page) !== "SEL" || st.pn.page === "Arrangement") showPage("Play"); sendLive("level"); bump(); };
  const level = t.level !== undefined ? { lo: M.info(t.level).lo, hi: M.info(t.level).hi, v: p.par[t.level], text: M.show(t.level, p.par[t.level]), set: (v) => { M.setPar(p, t.level, v); edited(); } }
    : t.synth ? { lo: 0, hi: 100, v: st.pn.v.level, text: st.pn.v.level, set: synthLevel } : null;
  return (
    <div className="flex items-center gap-0.5 pl-3 pr-2.5">
      <button type="button" aria-pressed={st.mute.has(k)} aria-label={`Mute ${t.name}`} title="Mute (only in the app, not saved)" onClick={() => toggleMute(k)} className={cn(ms, "aria-pressed:text-accent", hide)}>M</button>
      <button type="button" aria-pressed={st.solo === k} aria-label={`Solo ${t.name}`} title="Solo (only in the app, not saved)" onClick={() => toggleSolo(k)} className={cn(ms, "aria-pressed:text-good", hide)}>S</button>
      {level ? <><input type="range" aria-label={`${t.name} level`} title="Level" min={level.lo} max={level.hi} value={level.v} onChange={(e) => level.set(+e.target.value)} className={cn("min-w-0 flex-1 accent-muted", hide)} />
        <output className={cn("w-6 text-right text-[11px] text-muted", hide)}>{level.text}</output></> : <span className="flex-1" />}
      {t.synth && M.recording(p) && <button type="button" title="Delete the recording" aria-label="Delete the synth's recording" onClick={() => dropRecording(p)} className={cn(ms, hide)}>✕</button>}
      {part && (t.lane || 0) === 0 && <button type="button" data-take={part} disabled={!canTake(part)} title={takeTip(part, t.name)} aria-label={takeTip(part, t.name)} onClick={() => takeClip(part)}
        className="mx-1 h-[22px] shrink-0 whitespace-nowrap border border-rule px-1.5 text-[10px] font-semibold uppercase tracking-[.03em] text-muted enabled:text-[#c9c6bf] enabled:hover:border-[#ff7a47] enabled:hover:text-[#ff7a47] disabled:opacity-40">+ Clip</button>}
      {!t.synth && <button type="button" data-open="" title={`Open ${t.name}'s window: its notes, keys and REC`} aria-label={`Open ${t.name}'s window`} onClick={() => openInst(k)} className={cn(ms, hide)}>⤢</button>}
    </div>
  );
}
function soundName(p, t) {
  if (t.synth) return N.LIVE.voice.text(st.pn.v.voice);
  if (t.lane !== undefined) return M.KITS[(M.laneSound(p, t.lane) || p.par[M.PAR.KIT] + 1) - 1];
  const v = M.SOUNDS[t.sound].voice;
  return v !== null ? M.show(v, p.par[v]) : "";
}
function Track({ p, t, k }) {
  const part = partOf(t), sel = st.track === k, name = (e) => (e.detail > 1 ? openInst(k) : pickTrack(k));
  return (
    <div data-track={t.name} onDoubleClick={(e) => { if (!e.target.closest("button, input, select")) openInst(k); }}
      className={cn("group relative grid max-h-12 min-h-[30px] flex-1 items-center rounded-md", COLUMNS, sel && "bg-[#1f1f1e]")}>
      <div className="flex h-full min-w-0 items-center overflow-hidden pl-3">
        <button type="button" title={`${t.name}, ${soundName(p, t)}: its knobs, below; twice: its window${part && `. Drag it into Clips to keep ${part === "drums" ? "the five drums" : "it"}`}`} onClick={name}
          onPointerDown={part ? (e) => grab({ at: "lane", id: part, name: part === "drums" ? "Drums" : t.name }, e) : undefined} className={cn("h-full touch-none text-left font-display text-[15px] font-medium", trackOff(k) && "opacity-35")}>{t.name}</button>
        <span className={cn("ml-1 truncate", !sel && "opacity-0 group-hover:opacity-100")}>{t.sound === 0 && t.lane === undefined ? <ChordPager p={p} /> : t.sound === 2 ? <BarPager of="bass" bars={isWritten(p, "Bass") ? M.noteBars(p, "Bass") : homeBars(p, "bass")} /> : t.sound === 1 ? <BarPager of="pings" bars={M.noteBars(p, "Pings")} /> : t.sound === 5 ? <BarPager of="noise" bars={2} /> : t.synth && M.recording(p) ? <BarPager of="synth" bars={M.recording(p).bars} /> : null}</span>
      </div>
      <div className={cn("flex h-full min-w-0 items-center", trackOff(k) && "opacity-35")}><Lane p={p} t={t} k={k} /></div>
      <Tools p={p} t={t} k={k} shy={!sel} />
    </div>
  );
}
// the lanes of a part: where a clip is dropped (the five drums take it together)
const GROUPS = TRACKS.reduce((out, t, k) => { const part = partOf(t), last = out[out.length - 1]; if (last && part && last.part === part) last.ks.push(k); else out.push({ part, ks: [k] }); return out; }, []);
function Part({ p, part, ks }) {
  const drag = useDrag(), clip = drag && drag.o.at === "clip" && clipById(drag.o.id), fits = clip && FITS[clip.kind].includes(part), over = fits && drag.over && drag.over.k === "lane" && drag.over.part === part;
  return (
    <div data-drop={part ? `lane:${part}` : undefined} style={{ flex: ks.length, minHeight: 30 * ks.length, maxHeight: 48 * ks.length }}
      className={cn("flex flex-col rounded-md", clip && !fits && "opacity-35", fits && "bg-[#1f1814] outline-1 -outline-offset-2 outline-dashed outline-[#ff7a47]", over && "bg-[#33211a] outline-2 outline-solid outline-accent")}>
      {ks.map((k) => <Track key={k} p={p} t={TRACKS[k]} k={k} />)}
    </div>
  );
}
export function Lanes() {
  useStudio();
  const p = piece();
  if (!p) return <main className="min-h-0 flex-1 px-3 py-1.5"><p className="text-muted">Open a set from the library.</p></main>;
  const bars = M.drumBars(p);
  return (
    <main aria-label="The open song's tracks" className="flex min-h-0 min-w-0 flex-1 overflow-auto px-3 py-1.5">
      <div className="relative flex min-w-[600px] flex-1 flex-col">
        <div className={cn("grid h-6 shrink-0 items-center text-[11px] text-muted", COLUMNS)}>
          <select aria-label="The drums: BLN-1's, or yours" title="The drums: BLN-1 plays them, or your own 1, 2 or 4 bars" value={bars} onChange={(e) => { M.setDrumBars(p, +e.target.value); edited(); }} className={cn(quiet, "ml-1.5 justify-self-start")}>
            {M.BARS.map((b) => <option key={b} value={b} className="bg-panel">{b ? `Drums ${b} bar${b > 1 ? "s" : ""}` : "Drums auto"}</option>)}</select>
          <div className="grid grid-cols-16">{S16.map((i) => <span key={i} className="pl-1">{i % 4 ? "" : i / 4 + 1}</span>)}</div>
          <div className="pl-1.5">{bars > 1 && S16.slice(0, bars).map((b) => <button key={b} type="button" aria-pressed={st.bar === b} title={`The drums' bar ${b + 1}`} onClick={() => { st.bar = b; bump(); }} className={quiet}>{b ? b + 1 : "Bar 1"}</button>)}</div>
        </div>
        {GROUPS.map((g) => <Part key={g.ks[0]} p={p} {...g} />)}
        <Playhead columns="grid-cols-[124px_repeat(16,minmax(0,1fr))_236px]" line />
      </div>
    </main>
  );
}
