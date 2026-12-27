// SPDX-License-Identifier: GPL-3.0-only
// What the sidebar's sections are made of: a head that folds it, the handle that sizes it, a hint under an (i), a name
// edited in place.
import { useRef, useState } from "react";
import { lay, side, sizeBy, sizeDrag, sizeOwn } from "../engine/side.js";
import { cn } from "./bits.jsx";

const HEAD = "flex shrink-0 items-center gap-2 border-b border-rule bg-bar px-2.5 py-[7px] text-[11px] font-semibold uppercase tracking-[.14em]";
// k: side.js's section; children: between its title and the sign
export function Head({ k, title, name, open = side[k], className, children }) {
  const fold = () => lay({ [k]: !side[k] });
  return (
    <div className={cn(HEAD, className)}>
      <button type="button" aria-expanded={open} onClick={fold} className={cn("flex min-w-0 items-center gap-[9px] text-left uppercase", !children && "flex-1")}><span>{title}</span>{name}</button>
      {children}
      <button type="button" tabIndex={-1} aria-hidden="true" onClick={fold} className="text-muted">{open ? "–" : "+"}</button>
    </div>
  );
}
export const Bar = ({ k, label }) => (
  <button type="button" aria-label={label} title="Drag to resize, double-click for its own size" onPointerDown={(e) => sizeDrag(k, e)} onDoubleClick={() => sizeOwn(k)}
    onKeyDown={(e) => { const d = { ArrowUp: -20, ArrowDown: 20 }[e.key]; if (d) { e.preventDefault(); sizeBy(k, d); } }}
    className="relative z-[2] my-[-3px] h-[7px] shrink-0 cursor-ns-resize touch-none after:absolute after:left-1/2 after:top-0.5 after:h-[3px] after:w-7 after:-translate-x-1/2 after:bg-[#6d6b66] hover:after:w-full hover:after:bg-accent active:after:w-full active:after:bg-accent" />
);
export function Info({ label, lines }) {
  const [at, setAt] = useState(null), hide = () => setAt(null);
  const show = (e) => { const r = e.currentTarget.getBoundingClientRect(); setAt({ left: 260, top: Math.max(8, Math.min(r.top - 8, innerHeight - 190)) }); };
  return (
    <>
      <button type="button" aria-label={label} onMouseEnter={show} onMouseLeave={hide} onFocus={show} onBlur={hide} className="size-[18px] shrink-0 cursor-help rounded-full border border-[#8d8a83] text-[11px] leading-none normal-case tracking-normal text-[#d3d2ce]">i</button>
      {at && <div role="tooltip" style={at} className="pointer-events-none fixed z-50 flex w-[290px] flex-col gap-1.5 bg-ink px-3 py-2.5 text-[12px] font-normal normal-case leading-normal tracking-normal text-[#111] shadow-[0_8px_24px_rgba(0,0,0,.6)]">{lines.map((t) => <div key={t}>{t}</div>)}</div>}
    </>
  );
}
// 12 characters, the FM-1's. Enter or a click elsewhere keeps it, Esc doesn't
export function NameInput({ value, label, onDone, className }) {
  const [text, setText] = useState(value), over = useRef(false);
  const done = (t) => { if (!over.current) { over.current = true; onDone(t); } };   // (taken off the page, it blurs once more)
  const keys = (e) => { if (e.key === "Enter") e.currentTarget.blur(); else if (e.key === "Escape") done(null); };
  return <input autoFocus onFocus={(e) => e.target.select()} value={text} maxLength={12} aria-label={label} onChange={(e) => setText(e.target.value)} onKeyDown={keys} onBlur={() => done(text)}
    className={cn("h-6 w-full min-w-0 border border-accent bg-ground px-1.5 text-[13px] font-semibold outline-none", className)} />;
}
