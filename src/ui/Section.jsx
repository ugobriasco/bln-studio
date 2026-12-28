// SPDX-License-Identifier: GPL-3.0-only
// What the sidebars' sections are made of: a head that folds it, a hint under an (i), a name
// edited in place.
import { useRef, useState } from "react";
import { lay, side } from "../engine/side.js";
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
// a section's name on a sidebar folded; mark: a colour's class, for a dot
export const RailItem = ({ title, tip, mark, onClick }) => (
  <button type="button" title={tip} onClick={onClick} className="flex items-center justify-center gap-2 border-b border-rule bg-bar pb-3 pt-3 text-[11px] font-semibold uppercase tracking-[.14em] [writing-mode:vertical-rl] hover:text-[#ff7a47]">{title}{mark && <i className={cn("size-2", mark)} />}</button>
);
export function Info({ label, lines }) {
  const [at, setAt] = useState(null), hide = () => setAt(null);
  const show = (e) => { const r = e.currentTarget.getBoundingClientRect(); setAt({ left: 272, top: Math.max(8, Math.min(r.top - 8, innerHeight - 190)) }); };
  return (
    <>
      <button type="button" aria-label={label} onMouseEnter={show} onMouseLeave={hide} onFocus={show} onBlur={hide} className="size-[18px] shrink-0 cursor-help rounded-full border border-[#8d8a83] text-[11px] leading-none normal-case tracking-normal text-[#d3d2ce]">i</button>
      {at && <div role="tooltip" style={at} className="pointer-events-none fixed z-50 flex w-[290px] flex-col gap-1.5 bg-ink px-3 py-2.5 text-[12px] font-normal normal-case leading-normal tracking-normal text-[#111] shadow-[0_8px_24px_rgba(0,0,0,.6)]">{lines.map((t) => <div key={t}>{t}</div>)}</div>}
    </>
  );
}
// 12 characters, the FM-1's, or max. Enter or a click elsewhere keeps it, Esc doesn't
export function NameInput({ value, label, onDone, className, max = 12 }) {
  const [text, setText] = useState(value), over = useRef(false);
  const done = (t) => { if (!over.current) { over.current = true; onDone(t); } };   // (taken off the page, it blurs once more)
  const keys = (e) => { if (e.key === "Enter") e.currentTarget.blur(); else if (e.key === "Escape") done(null); };
  return <input autoFocus onFocus={(e) => e.target.select()} value={text} maxLength={max} aria-label={label} onChange={(e) => setText(e.target.value)} onKeyDown={keys} onBlur={() => done(text)}
    className={cn("h-6 w-full min-w-0 border border-accent bg-ground px-1.5 text-[13px] font-semibold outline-none", className)} />;
}
// what can be done to the row chosen, as icons in it: [{ d: its drawing, tip, go }]. A double-click's second click is not theirs
export const RowIcons = ({ list, onUse }) => (
  <span className="flex shrink-0">{list.map(({ d, tip, go }) => (
    <button key={d} type="button" data-act="" title={tip} aria-label={tip} onClick={(e) => { if (e.detail > 1) return; onUse(); go(); }} className="flex h-[26px] w-4 items-center justify-center text-[#c9c6bf] hover:text-[#ff7a47]">
      <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d={d} /></svg></button>))}</span>
);
