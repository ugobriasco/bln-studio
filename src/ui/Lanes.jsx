// SPDX-License-Identifier: GPL-3.0-only
// The lanes: the open song's parts under its chords, bar by bar (Timeline.jsx has what is over them). Each opens and closes
// (Ugo, 2026-12-29). Open, a part's notes stand on the rows of the song's scale, those of the chord sounding tinted, a note out
// of it dashed; closed, a strip. What is written is bright, its repeats dim, BLN-1's own grey.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { FITS } from "../studio/clips.js";
import { clipById } from "../engine/clips.js";
import { grab, useDrag } from "../engine/drag.js";
import { openInst, pickTrack } from "../engine/lanes.js";
import { allHome, clickStrike, isWritten, putNotes, strikeCells } from "../engine/notes.js";
import { lay, side } from "../engine/side.js";
import { changeSong } from "../engine/songact.js";
import { dropRecording, keepRecording } from "../engine/synth.js";
import { sendLive, showPage, toggleMute, toggleSolo } from "../engine/panel.js";
import { bump, edited, piece, st, useStudio } from "../engine/state.js";
import { chordOfBlock, chords, look, select, shown, zoom } from "../engine/timeline.js";
import { ivName, NOTE, partOf, SYNTH, TRACKS, trackOff } from "../engine/tracks.js";
import * as M from "../studio/model.js";
import * as N from "../studio/panel.js";
import * as T from "../studio/timeline.js";
import { cn } from "./bits.jsx";
import { LANES, Now, Toolbar, Top, useRangeDrag, Wash } from "./Timeline.jsx";

const COLUMNS = "grid-cols-[164px_minmax(0,1fr)]", ROW = 12, STEP = 20;
// each part's colour: written, and its repeats
const TONE = { chord: ["#7cb7e0", "#4a7590"], synth: ["#ff6a33", "#672f1a"], pings: ["#cda3e6", "#4d3d57"], bass: ["#e6c255", "#594b22"], drums: ["#d3d0c9", "#45443f"], home: ["#8d8a84", "#4c4a46"] };
const mod = (n, m) => ((n % m) + m) % m;
const LINES = (n) => [[100 / n, "#57554f"], [100 / n / 4, "#2f2e2b"], ...(n <= 4 ? [[100 / n / 16, "#222120"]] : [])].map(([w, c]) => `linear-gradient(90deg,${c} 1px,transparent 1px) 0 0/${w}% 100%`).join();

// ---------------------------------------------------------------- the notes, as they are drawn
// a part's notes in view: { s, len (on the timeline), src: its item, rep: a repeat, m: its pitch, q: its chord }
function useSounding(p, c, n) {
  const all = c.blocks.map((_, k) => chordOfBlock(p, c, k)), under = (bar) => all[Math.max(0, T.blockAt(c.blocks, bar % c.total))];
  const key = p.par[M.PAR.ROOT];
  // (a chord's root for the notes over it: from the key's down a fourth to up a fifth)
  const root = (q) => 36 + key + mod(q.r - key + 5, 12) - 5;
  const spread = (list, bars, pitch) => {
    const out = [], len = 16 * bars, from = 16 * st.view.from, to = from + 16 * n;
    for (let r = Math.floor(from / len) * len - len; r < to; r += len) for (const it of list) { const s = r + it.s; if (s < to && s + it.len > from && s >= 0) for (const m of [pitch(it, under(s >> 4))].flat()) out.push({ s, len: it.len, src: it, rep: r > 0, m, q: under(s >> 4) }); }
    return out;
  };
  return { all, key, root, spread };
}
// the rows from the highest to the lowest: the song's scale, and whatever sounds
function rowsOf(p, notes, key, around = 1) {
  const used = new Set(notes.map((x) => x.m)), lo = Math.min(...used), hi = Math.max(...used), out = [];
  if (!used.size) return [];
  for (let m = hi + 2 * around; m >= lo - 2 * around; m--) if (used.has(m) || (around && p.chunk.pool >> mod(m - key, 12) & 1)) out.push(m);
  return out;
}
function Tones({ rows, c, all, n }) {
  const to = st.view.from + n;
  return c.blocks.map((q, k) => {
    const a = Math.max(q.a, st.view.from), b = Math.min(q.b, to), x = all[k];
    return b > a && rows.map((m, i) => x.pcs.includes(mod(m, 12)) && <span key={`${k}.${m}`} className="pointer-events-none absolute" style={{ left: `${(a - st.view.from) / n * 100}%`, width: `${(b - a) / n * 100}%`, top: i * ROW, height: ROW, background: mod(m, 12) === x.r ? "#2b3d4b" : "#1e2830" }} />);
  });
}
function Note({ x, n, px, top, h, tone, plain, step = "" }) {
  const from = 16 * st.view.from, a = Math.max(x.s, from), b = Math.min(x.s + x.len, from + 16 * n), w = (b - a) / (16 * n);
  if (b <= a) return null;
  const inside = plain || x.q.pcs.includes(mod(x.m, 12)), iv = plain ? "" : ivName(mod(x.m - x.q.r, 12)), name = side.degrees || (!plain && !x.q.known && x.rel) ? iv : NOTE[mod(x.m, 12)];
  return (
    <span data-step={step || (x.rep ? "repeat" : x.home ? "home" : "on")} title={plain ? undefined : `${NOTE[mod(x.m, 12)]}, ${iv} over ${x.q.name || "the chord"}${inside ? "" : ": not in the chord"}`}
      className={cn("pointer-events-none absolute flex items-center overflow-hidden rounded-[2px] border border-transparent font-mono text-[10px] font-semibold leading-none", w * px >= 7 * name.length + 5 ? "pl-[3px]" : "justify-center", inside || "border-dashed border-white", x.loud && "shadow-[inset_0_0_0_1.5px_var(--color-ink)]")}
      style={{ left: `${(a - from) / (16 * n) * 100}%`, width: `calc(${w * 100}% - 1px)`, top, height: h, background: TONE[x.home ? "home" : tone][x.rep ? 1 : 0], color: x.rep ? "#f2f0eb" : "#111" }}>
      {!plain && h >= 10 && w * px >= 6 * name.length + 1 && name}</span>
  );
}

// ---------------------------------------------------------------- a lane's bars
// down on a note: it is dragged (its right end: held); beside one: bars are selected. A press alone chooses the track, or is tap's
function Bars({ k, n, height, children, tap, note = null, onDouble, className, ...rest }) {
  const drag = useRangeDrag({ lazy: true, tap: (e) => { if (tap) tap(at(e)); if (st.track !== k) pickTrack(k); } });
  const box = useRef(null), at = (e) => { const r = box.current.getBoundingClientRect(); return { s: 16 * st.view.from + (e.clientX - r.left) / r.width * 16 * n, row: Math.floor((e.clientY - r.top) / ROW), px: r.width / 16 / n, y: e.clientY - r.top }; };
  const on = (what) => (e) => { if (note && note[what](at(e), e)) return; drag[{ down: "onPointerDown", move: "onPointerMove", up: "onPointerUp" }[what]](e); };
  return (
    <div ref={box} data-bars="" className={cn("relative touch-none overflow-hidden bg-[#171716]", trackOff(k) && "opacity-35", className)} style={{ height }} {...rest}
      onPointerDown={on("down")} onPointerMove={on("move")} onPointerUp={on("up")} onPointerCancel={(e) => { if (note) note.off(); drag.onPointerCancel(e); }}
      onDoubleClick={(e) => { e.stopPropagation(); if (onDouble) onDouble(at(e)); }}>
      {children(<span className="pointer-events-none absolute inset-0" style={{ background: LINES(n) }} />)}<Wash n={n} /><Now n={n} />
    </div>
  );
}
const RowNames = ({ rows }) => <div className="absolute right-1.5 top-0 text-right text-[10px] text-muted" aria-hidden="true">{rows.map((m) => <div key={m} style={{ height: ROW, lineHeight: `${ROW}px` }}>{NOTE[mod(m, 12)]}</div>)}</div>;
const Says = (p) => <button type="button" className="absolute inset-0 truncate pl-2 text-left text-[12px] text-muted" {...p} />;

// Bass, Pings and the synth's recording: a note double-clicked is gone, an empty place double-clicked has one; dragged, up and down
// too. What is shown is the song's when nothing is dragged
function NoteLane({ p, k, c, n, px, open }) {
  const t = TRACKS[k], part = partOf(t), tr = t.name, synth = !!t.synth, home = part === "bass" && !isWritten(p, tr), bars = T.partBars(p, part) || (home ? M.bassHome(p, 0).bars : 1);
  const { all, key, root, spread } = useSounding(p, c, n), hold = useRef(null), [moved, setMoved] = useState(null);
  const list = home ? allHome(p).map((x) => ({ s: x.s, len: x.len, x: x.b })) : T.items(p, part), now = moved || list;
  const over = part === "pings" ? 24 : 0, pitch = (it, q) => (synth ? it.x : root(q) + over + (it.x & 0x7f) - M.NOTE_ROOT);
  const notes = spread(now, bars, pitch).map((x) => ({ ...x, home, rel: !synth, loud: !synth && !!(x.src.x & M.NOTE_ACC) }));
  const wide = rowsOf(p, spread(list, bars, pitch), key), rows = open ? wide : rowsOf(p, notes, key, 0), height = !list.length ? 26 : open ? wide.length * ROW : 26, h = open ? ROW : 26 / Math.max(1, rows.length);
  const keep = (next, what) => {
    if (synth) { keepRecording(p, next.length ? { bars, notes: next.map((i) => [i.s, i.len, i.x]).sort((x, y) => x[0] - y[0] || x[2] - y[2]) } : null, what); return; }
    changeSong(p, () => { if (next.length) T.putItems(p, part, next, bars); else putNotes(p, tr, []); return what; });
  };
  const hit = (a) => notes.findLast((x) => a.s >= x.s && a.s < x.s + x.len && (!open || rows[a.row] === x.m));
  const note = {
    down: (a, e) => {
      const x = !e.button && M.hasNotes() && open && hit(a);
      if (!x) return false;
      e.currentTarget.setPointerCapture(e.pointerId);
      if (st.track !== k) pickTrack(k);
      hold.current = { i: list.indexOf(x.src), it: x.src, s: Math.floor(a.s), row: a.row, m: x.m, edge: (x.s + x.len - a.s) * a.px < Math.min(9, .4 * x.len * a.px) };
      return true;
    },
    move: (a) => {
      const d = hold.current;
      if (!d) return false;
      const by = Math.floor(a.s) - d.s, up = d.edge ? 0 : (wide[Math.max(0, Math.min(wide.length - 1, a.row))] ?? d.m) - d.m, { it } = d, end = 16 * bars;
      if (!by && !up && !d.next) return true;
      const x = synth ? Math.max(0, Math.min(127, it.x + up)) : (it.x & M.NOTE_ACC) | Math.max(1, Math.min(126, (it.x & 0x7f) + up));
      const q = d.edge ? { ...it, len: Math.max(1, Math.min(end - it.s, it.len + by)) } : { s: Math.max(0, Math.min(end - it.len, it.s + by)), len: it.len, x };
      // (Pings and Bass: one note at a time, so those it lies over go)
      d.next = [...list.filter((o, i) => i !== d.i && (synth ? o.x !== q.x || o.s !== q.s : o.s + o.len <= q.s || o.s >= q.s + q.len)), q];
      setMoved(d.next);
      return true;
    },
    up: () => { const d = hold.current; hold.current = null; if (d && d.next) { setMoved(null); keep(d.next, `${tr}: a note ${d.edge ? "held" : "moved"}.`); } return !!d; },
    off: () => { hold.current = null; setMoved(null); },
  };
  const twice = (a) => {
    if (!M.hasNotes() || (!open && list.length)) return;
    const x = hit(a), s = Math.floor(a.s) % (16 * bars), q = all[Math.max(0, T.blockAt(c.blocks, Math.floor(a.s / 16)))];
    if (x && home) { keep(list, `${tr}: written as BLN-1 plays it.`); return; }
    if (x) { keep(list.filter((o) => o !== x.src), `${tr}: a note taken out.`); return; }
    const m = rows[a.row] ?? (synth ? 60 + key : root(q) + over), v = synth ? m : M.NOTE_ROOT + Math.max(-63, Math.min(62, m - root(q) - over)), next = list.find((o) => o.s > s);
    if (!synth) st.lastSemi = v - M.NOTE_ROOT;
    // (over a held one: that ends here)
    keep([...list.map((o) => (!synth && o.s < s && o.s + o.len > s ? { ...o, len: s - o.s } : o)), { s, len: Math.min(2, 16 * bars - s, synth || !next ? 2 : next.s - s), x: v }], `${tr}: a note put in.`);
  };
  const empty = !list.length && (synth ? (st.listening && st.listening.p === p ? "Listening. REC again to loop what you played" : "Press REC below, play, press REC again: it loops") : "BLN-1 plays this part. Double-click to write it");
  return (
    <>
      {open && list.length > 0 && <RowNames rows={rows} />}
      <Bars k={k} n={n} height={height} note={note} onDouble={twice} data-notes={tr} id={synth && list.length ? "synth-rec" : undefined} aria-label={`${tr}: drag to select bars; double-click: a note, or gone; drag a note to move it, its right end to hold it`}>
        {(lines) => <>{open && list.length > 0 && <Tones rows={rows} c={c} all={all} n={n} />}{lines}
          {notes.map((x, i) => <Note key={i} x={x} n={n} px={px} tone={part} top={rows.indexOf(x.m) * h + (open ? .5 : 0)} h={Math.max(2, h - 1)} plain={!open} />)}
          {empty && <span className={cn("pointer-events-none absolute inset-0 truncate pl-2 text-[12px] leading-[26px] text-muted", st.listening && synth && "text-accent")}>{empty}</span>}</>}
      </Bars>
    </>
  );
}
// the chord as it is struck: its notes, on each strike; a step clicked: on, accented, off
function ChordLane({ p, k, c, n, px, open }) {
  const { all, key, spread } = useSounding(p, c, n), home = !isWritten(p, "Chord"), hits = strikeCells(p).flatMap((x, s) => (x.attack ? [{ s, len: 1, x }] : []));
  const next = (s) => (hits.find((o) => o.s > s) || { s: 16 }).s;
  const notes = spread(hits.map((i) => ({ ...i, len: Math.min(3, next(i.s) - i.s) })), 1, (_, q) => q.pcs.map((pc) => 48 + key + mod(pc - key, 12))).map((x) => ({ ...x, home, rel: true, loud: x.src.x.accent }));
  const rows = rowsOf(p, notes, key, 0), h = open ? ROW : 26 / Math.max(1, rows.length);
  return (
    <>
      {open && <RowNames rows={rows} />}
      <Bars k={k} n={n} height={open ? Math.max(26, rows.length * ROW) : 26} tap={open && M.hasNotes() ? (a) => clickStrike(p, Math.floor(a.s) & 15) : null} data-strikes="" className="cursor-pointer" aria-label="Chord: click a step to strike it, accent it or not; drag to select bars">
        {(lines) => <>{open && <Tones rows={rows} c={c} all={all} n={n} />}{lines}{notes.map((x, i) => <Note key={i} x={x} n={n} px={px} tone="chord" top={rows.indexOf(x.m) * h + (open ? .5 : 0)} h={Math.max(2, h - 1)} plain={!open} />)}</>}
      </Bars>
    </>
  );
}
// a drum: a step clicked, on, accented, off
function DrumLane({ p, k, n, d, height = STEP }) {
  const bars = M.drumBars(p), lanes = d === undefined ? M.LANES.map((_, i) => i) : [d], h = height / lanes.length;
  const press = d === undefined ? null : (a) => { if (!bars) { M.setDrumBars(p, 1); edited(); return; } const s = Math.floor(a.s) % (16 * bars); M.setStep(p, d, s >> 4, s & 15, (M.stepState(p, d, s >> 4, s & 15) + 1) % 3); edited(); };
  const notes = T.items(p, "drums").filter((i) => lanes.includes(i.x.d)), out = [];
  for (let r = Math.floor(st.view.from / (bars || 1)) * (bars || 1); bars && r < st.view.from + n; r += bars) for (const i of notes) out.push({ s: 16 * r + i.s, len: 1, m: 0, d: i.x.d, rep: r > 0, loud: i.x.v === 2 });
  const name = d === undefined ? "Drums" : M.LANES[d];
  return (
    <Bars k={k} n={n} height={height} tap={press} className={press && "cursor-pointer"} aria-label={`${name}: ${press ? "click a step: on, accent, off; " : ""}drag to select bars`}>
      {(lines) => <>{lines}{out.map((x, i) => <Note key={i} x={x} n={n} px={0} plain tone="drums" top={lanes.indexOf(x.d) * h + (h > 8 ? 2 : .5)} h={Math.max(2, h - (h > 8 ? 4 : 1))} step={x.rep ? "repeat" : x.loud ? "accent" : "on"} />)}
        {!bars && !d && <span className="pointer-events-none absolute inset-0 truncate pl-2 text-[12px] text-muted" style={{ lineHeight: `${height}px` }}>BLN-1 plays the drums. {press ? "Click to write them" : "Open to write them"}</span>}</>}
    </Bars>
  );
}
function NoiseLane({ p, k, n, open }) {
  const { pat, fade } = M.noiseHome(p), hits = Array.from({ length: 32 }, (_, i) => i).filter((i) => pat >>> i & 1), out = [];
  for (let r = Math.floor(st.view.from / 2) * 2; r < st.view.from + n; r += 2) for (const s of hits) out.push({ s: 16 * r + s, len: 1, m: 0, rep: r > 0 || s === fade, home: true });
  const h = open ? STEP : 14;
  return <Bars k={k} n={n} height={h} title="BLN-1 turns and nudges these each phrase" aria-label="Noise: BLN-1's own">{(lines) => <>{lines}{out.map((x, i) => <Note key={i} x={x} n={n} px={0} plain tone="home" top={2} h={h - 4} />)}</>}</Bars>;
}

// ---------------------------------------------------------------- a lane's head
const levelOf = (p, t) => {
  const synth = (v) => { st.pn.v.level = v; if (N.buttonOf(st.pn.page) !== "SEL" || st.pn.page === "Arrangement") showPage("Play"); sendLive("level"); bump(); };
  return t.level !== undefined ? { lo: M.info(t.level).lo, hi: M.info(t.level).hi, v: p.par[t.level], set: (v) => { M.setPar(p, t.level, v); edited(); } } : t.synth ? { lo: 0, hi: 100, v: st.pn.v.level, set: synth } : null;
};
function soundName(p, t) {
  if (t.synth) return N.LIVE.voice.text(st.pn.v.voice);
  if (t.lane !== undefined) return M.KITS[(M.laneSound(p, t.lane) || p.par[M.PAR.KIT] + 1) - 1];
  const v = M.SOUNDS[t.sound].voice;
  return v !== null ? M.show(v, p.par[v]) : "";
}
const MS = "h-5 w-5 shrink-0 text-[11px] font-semibold text-muted hover:text-ink aria-pressed:opacity-100";
const Fold = ({ name }) => { const key = LANES[name], open = side[key]; return <button type="button" data-fold={name} aria-expanded={open} aria-label={`${open ? "Close" : "Open"} ${name}`} title={open ? "Close this lane" : "Open this lane"} onClick={() => lay({ [key]: !open })} className="h-5 w-5 shrink-0 text-[12px] text-muted hover:text-ink">{open ? "▾" : "▸"}</button>; };
const Level = ({ p, t, className }) => { const l = levelOf(p, t); return l && <input type="range" aria-label={`${t.name} level`} title={`Level: ${l.v}`} min={l.lo} max={l.hi} value={l.v} onChange={(e) => l.set(+e.target.value)} className={cn("h-3 min-w-0 accent-muted", className)} />; };
function Head({ p, k, sub }) {
  const t = TRACKS[k], part = partOf(t), sel = st.track === k, hide = !sel && "opacity-0 group-focus-within:opacity-100 group-hover:opacity-100", tall = !sub && side[LANES[t.name]] && t.sound !== 5 && (t.sound !== 1 || isWritten(p, "Pings")) && (!t.synth || M.recording(p));
  return (
    <div className="flex min-w-0 flex-col pr-7">
      <div className="flex h-5 items-center">
        {sub ? <span className="w-5 shrink-0" /> : <Fold name={t.name} />}
        <button type="button" data-name="" title={`${t.name}, ${soundName(p, t)}: its knobs, below; twice: its window${part && `. Drag it into Clips to keep ${part === "drums" ? "the five drums" : "it"}`}`} onClick={(e) => (e.detail > 1 ? openInst(k) : pickTrack(k))}
          onPointerDown={part ? (e) => grab({ at: "lane", id: part, name: part === "drums" ? "Drums" : t.name }, e) : undefined} className={cn("min-w-0 flex-1 touch-none truncate text-left font-display font-medium", sub ? "text-[13px]" : "text-[14px]", trackOff(k) && "opacity-35")}>{t.name}</button>
        {sub && sel && <Level p={p} t={t} className="w-9" />}
        <button type="button" aria-pressed={st.mute.has(k)} aria-label={`Mute ${t.name}`} title="Mute (only in the app, not saved)" onClick={() => toggleMute(k)} className={cn(MS, "aria-pressed:text-accent", hide)}>M</button>
        <button type="button" aria-pressed={st.solo === k} aria-label={`Solo ${t.name}`} title="Solo (only in the app, not saved)" onClick={() => toggleSolo(k)} className={cn(MS, "aria-pressed:text-good", hide)}>S</button>
        {!t.synth && <button type="button" data-open="" title={`Open ${t.name}'s window: its notes, keys and REC`} aria-label={`Open ${t.name}'s window`} onClick={() => openInst(k)} className={cn(MS, hide)}>⤢</button>}
        {t.synth && M.recording(p) && <button type="button" title="Delete the recording" aria-label="Delete the synth's recording" onClick={() => dropRecording(p)} className={cn(MS, hide)}>✕</button>}
      </div>
      {tall && <Level p={p} t={t} className="ml-5 mt-1 w-[70px]" />}
    </div>
  );
}
function Track({ k, sub, children }) {
  const t = TRACKS[k], tone = TONE[partOf(t) || "home"][0];
  return (
    <div data-track={t.name} onDoubleClick={(e) => { if (!e.target.closest("button, input, select, [data-bars]")) openInst(k); }} className={cn("group relative grid shrink-0", COLUMNS, st.track === k && "bg-[#22211f]")}>
      {!sub && <i className="absolute left-0 top-0.5 h-4 w-[3px]" style={{ background: tone }} />}
      <Head p={piece()} k={k} sub={sub} />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
function DrumsTop({ p }) {
  const bars = M.drumBars(p);
  return (
    <div className="flex h-6 items-center"><Fold name="Drums" />
      <button type="button" title="The five drums. Drag it into Clips to keep them" onClick={() => pickTrack(FIRST_DRUM)} onPointerDown={(e) => grab({ at: "lane", id: "drums", name: "Drums" }, e)} className="touch-none text-left font-display text-[14px] font-medium">Drums</button>
      <select aria-label="The drums: BLN-1's, or yours" title="The drums: BLN-1 plays them, or your own 1, 2 or 4 bars" value={bars} onChange={(e) => { M.setDrumBars(p, +e.target.value); edited(); }} className="ml-1.5 h-5 bg-transparent text-[11px] text-muted">
        {M.BARS.map((b) => <option key={b} value={b} className="bg-panel">{b ? `${b} bar${b > 1 ? "s" : ""}` : "auto"}</option>)}</select>
    </div>
  );
}
const FIRST_DRUM = TRACKS.findIndex((t) => t.lane === 0);

// a part's lanes: where a clip is dropped (the five drums take it together)
function Part({ part, children }) {
  const drag = useDrag(), clip = drag && drag.o.at === "clip" && clipById(drag.o.id), fits = clip && FITS[clip.kind].includes(part), over = fits && drag.over && drag.over.k === "lane" && drag.over.part === part;
  return <div data-drop={part ? `lane:${part}` : undefined} className={cn("shrink-0 border-t border-[#222120] py-0.5", clip && !fits && "opacity-35", fits && "bg-[#1f1814] outline-1 -outline-offset-2 outline-dashed outline-[#ff7a47]", over && "bg-[#33211a] outline-2 outline-solid outline-accent")}>{children}</div>;
}
export function Lanes() {
  useStudio();
  const p = piece(), box = useRef(null), [wide, setWide] = useState(600), any = !!p;
  useLayoutEffect(() => {
    if (!box.current) return undefined;
    const o = new ResizeObserver(([e]) => setWide(Math.round(e.contentRect.width)));
    o.observe(box.current);
    return () => o.disconnect();
  }, [any]);
  // the wheel: sideways the bars, with Ctrl closer and further. (Not React's own: it can't keep the page from zooming)
  useEffect(() => {
    const el = box.current;
    let gone = 0;
    if (!el) return undefined;
    const turn = (e) => {
      const side1 = e.shiftKey ? e.deltaY || e.deltaX : e.deltaX;
      if (!e.ctrlKey && !e.metaKey && Math.abs(side1) <= (e.shiftKey ? 0 : Math.abs(e.deltaY))) return;
      e.preventDefault();
      gone += e.ctrlKey || e.metaKey ? e.deltaY : side1;
      const by = Math.trunc(gone / 60);
      if (!by) return;
      gone = 0;
      if (e.ctrlKey || e.metaKey) { const r = el.getBoundingClientRect(); zoom(Math.sign(by), st.view.from + Math.max(0, Math.min(1, (e.clientX - r.left - 164) / (r.width - 164))) * st.view.n); } else look(st.view.from + by);
    };
    el.addEventListener("wheel", turn, { passive: false });
    return () => el.removeEventListener("wheel", turn);
  }, [any]);
  // Esc: no bars selected (a window in front closes first: windows.js)
  useEffect(() => {
    const esc = (e) => { if (e.key === "Escape" && !e.defaultPrevented && !e.target.closest?.("input, select, dialog") && !Object.values(st.open).some(Boolean)) select(null); };
    window.addEventListener("keydown", esc, true);
    return () => window.removeEventListener("keydown", esc, true);
  }, []);
  if (!p) return <main className="min-h-0 flex-1 px-3 py-1.5"><p className="text-muted">Open a set from the library.</p></main>;
  const c = chords(p), n = shown(c), at = { p, c, n, px: Math.max(100, wide - 164) }, track = (name) => TRACKS.findIndex((t) => t.name === name), notes = (name) => <Track k={track(name)}><NoteLane {...at} k={track(name)} open={side[LANES[name]]} /></Track>;
  return (
    <main aria-label="The open song's tracks" className="flex min-h-0 min-w-0 flex-1 flex-col">
      <Toolbar />
      <div className="min-h-0 flex-1 scroll-pt-[84px] overflow-auto px-3 pb-2">
        <div ref={box} className="flex min-w-[560px] flex-col">
          <Top p={p} c={c} n={n} columns={COLUMNS} onPick={() => { if (st.track !== 0) pickTrack(0); }} />
          <Part part="chord"><Track k={0}><ChordLane {...at} k={0} open={side.laneChord} /></Track></Part>
          <Part part="synth">{notes(TRACKS[SYNTH].name)}</Part>
          <Part part="pings">{notes("Pings")}</Part>
          <Part part="bass">{notes("Bass")}</Part>
          <Part part="drums"><div className="relative"><i className="absolute left-0 top-1 h-4 w-[3px]" style={{ background: TONE.drums[0] }} />
            <div className={cn("grid", COLUMNS)}><DrumsTop p={p} />{!side.laneDrums && <DrumLane p={p} k={FIRST_DRUM} n={n} height={24} />}</div></div>
            {side.laneDrums && M.LANES.map((l, d) => <Track key={l} k={FIRST_DRUM + d} sub><DrumLane p={p} k={FIRST_DRUM + d} n={n} d={d} /></Track>)}</Part>
          <Part><Track k={track("Noise")}><NoiseLane p={p} k={track("Noise")} n={n} open={side.laneNoise} /></Track></Part>
        </div>
      </div>
    </main>
  );
}
