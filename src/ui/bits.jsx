// SPDX-License-Identifier: GPL-3.0-only
// The small parts every screen is made of.
import { twMerge } from "tailwind-merge";

export const cn = (...c) => twMerge(c.filter(Boolean).join(" "));

const BTN = "h-[30px] whitespace-nowrap border border-rule px-2.5 text-[11px] font-semibold uppercase tracking-[.1em] text-ink enabled:hover:border-ink disabled:opacity-40 "
  + "aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-[#111] aria-selected:border-accent aria-selected:bg-accent aria-selected:text-[#111]";
export const Btn = ({ className, ...props }) => <button type="button" className={cn(BTN, className)} {...props} />;
export const Cap = ({ className, ...props }) => <span className={cn("text-[10px] uppercase tracking-[.14em] text-muted", className)} {...props} />;
export const Row = ({ className, ...props }) => <div className={cn("flex flex-wrap items-center gap-1.5", className)} {...props} />;
export const Select = ({ className, ...props }) => <select className={cn("h-[30px] border border-rule bg-panel px-1.5 text-[11px] text-ink", className)} {...props} />;

// one of a few: [{ value, label, title }]
export const Seg = ({ options, value, onPick, className, fill }) => (
  <div className={cn("flex", className)}>
    {options.map((o, i) => <Btn key={o.value} aria-pressed={o.value === value} title={o.title} onClick={() => onPick(o.value)} className={cn(i > 0 && "border-l-0", fill && "flex-1 px-1")}>{o.label ?? o.value}</Btn>)}
  </div>
);
// a value as a slim bar: k is a knob (engine/knob.js)
export const Slim = ({ k }) => (
  <label className="grid grid-cols-[64px_minmax(0,1fr)_70px] items-center gap-2" title={k.help}>
    <span className="text-muted">{k.label}</span>
    <input type="range" min={k.lo} max={k.hi} value={k.get()} onChange={(e) => k.set(+e.target.value)} className="w-full" />
    <output className="text-right font-semibold">{k.text(k.get())}</output>
  </label>
);
export const Icon = ({ d, size = 12, fill }) => (
  <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true"><path d={d} fill={fill ? "currentColor" : "none"} stroke={fill ? "none" : "currentColor"} strokeWidth="1.5" /></svg>
);
