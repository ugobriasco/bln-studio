// SPDX-License-Identifier: GPL-3.0-only
// Sixteen steps. On a lane they are quiet: a dot where nothing is, a block where a note is. In an instrument's window
// (boxed) each has its box. Orange is written; grey is BLN-1's own (home).
import { chordShown } from "../engine/chords.js";
import { clickStrike, isWritten, noiseCells, strikeCells } from "../engine/notes.js";
import { bump, st } from "../engine/state.js";
import * as M from "../studio/model.js";
import { cn } from "./bits.jsx";

const TONE = { on: "bg-accent", accent: "bg-accent shadow-[inset_0_0_0_2px_var(--color-ink)]", tie: "bg-[#a8401a]", home: "bg-[#8d8a84]", hometie: "bg-[#5a5853]" };
const BOX = { on: "border-accent bg-accent text-[#111]", accent: "border-3 border-ink bg-accent text-[#111]", tie: "border-[#a8401a] bg-[#a8401a]", home: "border-home bg-home text-[#111]", hometie: "border-hometie bg-hometie" };

// cells: { attack, tie, accent, fade }; text(cell): its name, said once till it changes; title(cell, s); onPress(s) or null
export function StepGrid({ cells, home, text, title, onPress, boxed }) {
  const tone = cells.map((c) => (c.attack ? (home ? "home" : c.accent ? "accent" : "on") : c.tie ? (home ? "hometie" : "tie") : ""));
  const names = cells.map((c) => (c.attack && text ? text(c) : "")), said = names.map((n, s) => (n && n !== names.slice(0, s).findLast(Boolean) ? n : ""));
  const El = onPress ? "button" : "span";
  return (
    <div className={cn("grid min-w-0 flex-1 grid-cols-16", boxed ? "h-[26px] gap-0.5" : "h-full")}>
      {cells.map((c, s) => {
        const t = tone[s], beat = s % 4 === 0, name = title(c, s), more = cells[s + 1]?.tie && !cells[s + 1]?.attack;
        return (
          <El key={s} type={onPress ? "button" : undefined} title={name} aria-label={name} data-step={t} onClick={onPress ? () => onPress(s) : undefined}
            className={cn("relative flex min-w-0 items-center overflow-hidden font-display text-[11px] font-medium leading-none", c.fade && "opacity-45",
              boxed ? cn("justify-center border border-[#2a2a28] bg-cell", beat && "bg-beat", BOX[t]) : cn("justify-center", onPress && "hover:bg-[#262625]"))}>
            {boxed ? said[s] : t
              ? <span className={cn("absolute inset-x-0.5 top-1/2 flex h-[22px] -translate-y-1/2 items-center rounded-[3px] pl-1.5 text-[#111]", TONE[t], t.endsWith("tie") && "left-0 rounded-l-none", more && "right-0 rounded-r-none")}>{said[s]}</span>
              : <span className={cn("rounded-full", beat ? "size-[5px] bg-[#75726b]" : "size-[3px] bg-[#45443f]")} />}
          </El>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------- what the instruments' windows show
// 1 | 2 …: which bar is shown
export const Pager = ({ names, at, onPick, title }) => names.map((n, i) => (
  <button key={i} type="button" title={title(n, i)} onClick={(e) => { e.stopPropagation(); onPick(i); }} className={cn("ml-1 px-1 py-px text-[11px] text-muted", i === at && "font-semibold text-accent")}>{n}</button>));
export const BarPager = ({ of, bars }) => bars > 1 && <Pager names={Array.from({ length: bars }, (_, i) => i + 1)} at={Math.min(st.page[of], bars - 1)} onPick={(i) => { st.page[of] = i; bump(); }} title={(n) => `Bar ${n}`} />;
export function ChordSteps({ p, boxed }) {
  const mine = isWritten(p, "Chord"), name = chordShown(p);
  return <StepGrid cells={strikeCells(p)} home={!mine} boxed={boxed} text={() => name} onPress={M.hasNotes() ? (s) => clickStrike(p, s) : null}
    title={(c, s) => `Chord, step ${s + 1}: ${c.attack ? (name || "struck") + (c.accent ? ", accent" : "") : "rest"}${mine || !M.hasNotes() ? "" : ". Click to write these strikes."}`} />;
}
export const NoiseSteps = ({ p, boxed }) => <StepGrid cells={noiseCells(p)} home boxed={boxed}
  title={(c, s) => `Noise, bar ${(st.page.noise & 1) + 1} step ${s + 1}: ${c.attack ? "a hit" : "rest"}. BLN-1 turns and nudges these each phrase.`} />;
