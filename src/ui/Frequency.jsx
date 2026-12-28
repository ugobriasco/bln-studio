// SPDX-License-Identifier: GPL-3.0-only
// Frequency (Ugo, 2026-12-28: "so that i can visualize effects like envelope, low pass filter on chord and synth"): the filter over
// the sound's frequencies, at rest and as far as a note opens it; under it, one note in time. While BLN-1 plays, both move with
// the notes, over the sound itself. Drawn on canvases, a frame at a time: engine/shape.js has the numbers.
import { useEffect, useMemo, useRef, useState } from "react";
import { heardNow, liveNow, partShown, shapeOf, showPart } from "../engine/shape.js";
import { bump, st, useStudio } from "../engine/state.js";
import * as S from "../studio/shape.js";
import { cn, Seg } from "./bits.jsx";

const LO = 40, HI = 16000, TOP = 20, BOTTOM = -42, FH = 132, EH = 76;
const COL = { rule: "#2b2b2a", text: "#a8a49c", sound: "#45443f", accent: "#ff5a1f", sweep: "rgba(255,90,31,.16)", ink: "#e8e6e1" };
const xOf = (f, w) => Math.log(f / LO) / Math.log(HI / LO) * w, fOf = (x, w) => LO * (HI / LO) ** (x / w), yOf = (db) => (TOP - Math.min(TOP, db)) / (TOP - BOTTOM) * FH;
const hz = (f) => (f < 1000 ? `${Math.round(f / 10) * 10} Hz` : `${(f / 1000).toFixed(1)} kHz`), time = (t) => (t < 1 ? `${Math.round(t * 1000)} ms` : `${t.toFixed(1)} s`);

function pen(canvas, h) {                          // the canvas cleared, at the screen's own resolution: [its 2D context, its width]
  const w = canvas.clientWidth, r = window.devicePixelRatio || 1, g = canvas.getContext("2d");
  if (canvas.width !== Math.round(w * r) || canvas.height !== Math.round(h * r)) { canvas.width = Math.round(w * r); canvas.height = Math.round(h * r); }
  g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h); g.lineJoin = "round"; g.font = "10px 'IBM Plex Mono', monospace"; g.fillStyle = COL.text;
  return [g, w];
}
function line(g, points, color, width = 2, dash = []) {
  g.beginPath(); points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.setLineDash(dash); g.strokeStyle = color; g.lineWidth = width; g.stroke(); g.setLineDash([]);
}
function area(g, points, color) { g.beginPath(); points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = color; g.fill(); }

function drawFilter(canvas, s, now, heard) {
  const [g, w] = pen(canvas, FH), rest = S.cutoff(s), peak = S.cutoff(s, 1);
  const curve = (cut) => Array.from({ length: Math.ceil(w / 2) + 1 }, (_, i) => [2 * i, yOf(S.gainAt(s, fOf(2 * i, w), cut))]);
  for (const f of [100, 1000, 10000]) { const x = Math.round(xOf(f, w)) + .5; line(g, [[x, 0], [x, FH]], COL.rule, 1); }
  line(g, [[0, yOf(0)], [w, yOf(0)]], COL.rule, 1);
  if (heard) {                                     // the sound: the loudest band under each point, -95 to -25 dB
    const y = (x) => {
      const a = fOf(x, w) / heard.width, b = Math.max(a + 1, fOf(x + 2, w) / heard.width);
      let db = -200; for (let i = Math.floor(a); i < b && i < heard.db.length; i++) db = Math.max(db, heard.db[i]);
      return FH * (1 - Math.max(0, Math.min(1, (db + 95) / 70)));
    };
    area(g, [[0, FH], ...Array.from({ length: Math.ceil(w / 2) + 1 }, (_, i) => [2 * i, y(2 * i)]), [w, FH]], COL.sound);
  }
  const a = curve(rest), b = curve(peak);
  if (peak !== rest) { area(g, [...a, ...b.toReversed()], COL.sweep); line(g, b, COL.accent, 1.5, [4, 4]); }
  line(g, a, COL.accent);
  if (now && now.amp > .002) line(g, curve(S.cutoff(s, now.f)), COL.ink);
}
function drawNote(canvas, env, now) {
  const [g, w] = pen(canvas, EH), x = (i) => i / (env.points.length - 1) * w, y = (v) => 5 + (1 - v) * (EH - 6);
  const level = env.points.map((p, i) => [x(i), y(p.level)]);
  if (env.held !== null) { const at = Math.round(env.held / env.secs * w) + .5; line(g, [[at, 0], [at, EH]], COL.rule, 1); if (w - at > 52) g.fillText("let go", at + 4, 10); }
  area(g, [[0, EH], ...level, [w, EH]], COL.sweep); line(g, level, COL.accent);
  if (env.points[0].open) line(g, env.points.map((p, i) => [x(i), y(p.open)]), COL.text, 1.5, [4, 4]);
  if (now && now.amp > .002) {
    const t = env.held === null ? now.secs : now.held ? Math.min(now.secs, env.held) : env.held + now.secs, at = Math.min(w - 5, Math.max(5, t / env.secs * w));
    g.beginPath(); g.arc(at, y(Math.min(1, now.amp / .9)), 4, 0, 7); g.fillStyle = COL.ink; g.fill();
  }
}

const Key = ({ dash, color, children, title }) => <span title={title} className="inline-flex items-center gap-1.5"><svg width="16" height="8" aria-hidden="true"><path d="M0 4h16" stroke={color} strokeWidth="2" strokeDasharray={dash ? "4 3" : undefined} /></svg>{children}</span>;

export function Frequency() {
  useStudio();
  const part = partShown(), s = shapeOf(part), key = JSON.stringify(s), env = useMemo(() => S.envelope(JSON.parse(key)), [key]);
  const filter = useRef(null), note = useRef(null), last = useRef(null), [over, setOver] = useState(null);
  useEffect(() => { last.current = { part, s, env }; });
  useEffect(() => {                                // (drawn at each change; while BLN-1 is on, as it sounds)
    const draw = () => { const c = last.current, now = st.emuOn ? liveNow(c.part, c.s) : null; drawFilter(filter.current, c.s, now, heardNow()); drawNote(note.current, c.env, now); };
    let t = 0;
    const loop = () => { draw(); t = st.emuOn ? requestAnimationFrame(loop) : 0; };
    loop();
    const ro = new ResizeObserver(draw); ro.observe(filter.current);
    return () => { cancelAnimationFrame(t); ro.disconnect(); };
  }, [key, part, st.emuOn]);
  const rest = S.cutoff(s), peak = S.cutoff(s, 1), opens = peak > rest * 1.02;
  const what = `${s.kind} ${hz(rest)}${opens ? `, a note opens it to ${hz(peak)}` : ""}`, strip = s.strip && `${s.strip.low ? "Low-pass" : "High-pass"} ${hz(s.strip.hz)} on the chord's strip`;
  const move = (e) => { const r = e.currentTarget.getBoundingClientRect(), f = fOf(Math.max(0, Math.min(r.width, e.clientX - r.left)), r.width); setOver({ x: xOf(f, r.width), f }); };
  return (
    <section id="frequency" className="flex shrink-0 flex-col gap-2.5 border-b border-rule px-3.5 py-3">
      <Seg fill value={part} onPick={(x) => { showPart(x); bump(); }} options={[{ value: "chord", label: "Chord" }, { value: "synth", label: "Synth", title: "The Play synth" }]} />
      <div>
        <div id="freq-text" className="mb-1.5 text-[11px]"><b className="font-semibold">{s.kind}</b> {hz(rest)}{opens && <span title="How far a note opens it: Env"> → {hz(peak)}</span>}{strip && <div className="text-muted">{strip}</div>}</div>
        <div className="relative bg-panel" onPointerMove={move} onPointerLeave={() => setOver(null)}>
          <canvas ref={filter} role="img" aria-label={`The ${part}'s filter: ${what}${strip ? `. ${strip}` : ""}`} style={{ height: FH }} className="block w-full" />
          {over && <><i className="pointer-events-none absolute inset-y-0 w-px bg-muted" style={{ left: over.x }} />
            <span className={cn("pointer-events-none absolute top-1 bg-ground px-1 text-[10px]", over.x < 130 ? "right-1" : "left-1")}>{hz(over.f)} · {S.gainAt(s, over.f, rest).toFixed(0).replace("-0", "0")} dB</span></>}
        </div>
        <div aria-hidden="true" className="relative h-4 text-[10px] text-muted">{[[100, "100"], [1000, "1k"], [10000, "10k"]].map(([f, t]) => <span key={f} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${xOf(f, 100)}%` }}>{t}</span>)}</div>
        <div className="mt-1 flex flex-wrap gap-x-3 text-[10px] text-muted">
          <Key color={COL.accent} title="The filter with no note playing">At rest</Key>{opens && <Key dash color={COL.accent} title="As a note strikes, before the filter's envelope closes it">Struck</Key>}
          <Key color={COL.ink} title="The filter now, while a note sounds">Now</Key>
          <span title="All that BLN-1 plays. Press S on the lane to see it alone" className="inline-flex items-center gap-1.5"><i className="size-2" style={{ background: COL.sound }} />Sound</span></div>
      </div>
      <div>
        <div className="mb-1.5 flex justify-between text-[11px]"><b className="font-semibold">Envelope</b><span className="text-muted">{time(env.secs)}</span></div>
        <canvas ref={note} role="img" aria-label={`One note of the ${part}, over ${time(env.secs)}`} style={{ height: EH }} className="block w-full bg-panel" />
        <div className="mt-1.5 flex gap-x-3 text-[10px] text-muted"><Key color={COL.accent}>Level</Key>{s.open > 0 && <Key dash color={COL.text} title="How far the filter is still open">Filter</Key>}</div>
      </div>
    </section>
  );
}
