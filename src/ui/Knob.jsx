// SPDX-License-Identifier: GPL-3.0-only
// A knob: turned by dragging up and down (Shift: finer), the wheel, or the arrow keys; double-click: its default.
import { useEffect, useRef } from "react";
import { put } from "../engine/knob.js";
import { cn } from "./bits.jsx";

export function Dial({ k, size = "[--s:44px]", hardware }) {
  const ref = useRef(null), now = useRef(k), drag = useRef(null);
  useEffect(() => { now.current = k; });
  useEffect(() => {                                // (React's own wheel listener can't stop the page scrolling)
    const el = ref.current, wheel = (e) => { e.preventDefault(); if (e.deltaY) put(now.current, now.current.get() + (e.deltaY < 0 ? 1 : -1)); };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);
  const v = k.get(), f = k.hi > k.lo ? (v - k.lo) / (k.hi - k.lo) : 0, deg = f * 270;
  const down = (e) => {
    if (e.button) return;
    e.currentTarget.setPointerCapture(e.pointerId); e.currentTarget.focus();
    drag.current = { y: e.clientY, v, per: Math.max((k.hi - k.lo) / 160, 1 / 24) };
  };
  const move = (e) => { const d = drag.current; if (d) put(now.current, d.v + (d.y - e.clientY) * d.per * (e.shiftKey ? .2 : 1)); };
  const up = () => { drag.current = null; };
  const keys = (e) => {
    const big = Math.max(1, Math.round((k.hi - k.lo) / 10));
    const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: big, PageDown: -big }[e.key];
    if (d) put(k, v + d); else if (e.key === "Home") put(k, k.lo); else if (e.key === "End") put(k, k.hi); else return;
    e.preventDefault();
  };
  return (
    <div ref={ref} role="slider" tabIndex={0} aria-label={k.label} aria-valuemin={k.lo} aria-valuemax={k.hi} aria-valuenow={v} aria-valuetext={k.text(v)} title={k.help || k.label}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={keys} onDoubleClick={() => { if (k.def !== null && k.def !== undefined) put(k, k.def); }}
      className={cn("relative size-(--s) shrink-0 cursor-ns-resize touch-none rounded-full border-2", size, hardware ? "border-[#17181a]" : "border-[#3a3a38]")}
      style={{ background: hardware ? `conic-gradient(from 225deg, rgba(255,90,31,.75) 0 ${deg}deg, #1f2124 0)` : `conic-gradient(from 225deg, rgba(255,90,31,.28) 0 ${deg}deg, #111 0 270deg, transparent 0)` }}>
      {hardware && <span className="absolute inset-1 rounded-full bg-[#1f2124]" />}
      <span className="absolute left-[calc(50%-1px)] top-[3px] h-[calc(var(--s)*.32)] w-0.5 origin-[1px_calc(var(--s)/2-5px)] bg-accent" style={{ transform: `rotate(${deg - 135}deg)` }} />
    </div>
  );
}
export const Knob = ({ k, size, label = k.label }) => (
  <div className="flex min-w-0 flex-col items-center gap-[3px]">
    <Dial k={k} size={size} />
    <span className="max-w-full truncate text-center text-[10px] text-muted">{label}</span>
    <span className="whitespace-nowrap text-[11px] font-semibold">{k.text(k.get())}</span>
  </div>
);
