// SPDX-License-Identifier: GPL-3.0-only
// The sound keys' window: the Wail and U1-U3 on the Arrangement page's keys, all their knobs at once. Kept with the set.
import { sirenKnobs } from "../engine/knob.js";
import { bump, st, useStudio } from "../engine/state.js";
import * as M from "../studio/model.js";
import * as N from "../studio/panel.js";
import { cn } from "./bits.jsx";
import { Linked } from "./Instrument.jsx";
import { Knob } from "./Knob.jsx";
import { Title, Win } from "./Win.jsx";

function Body() {
  const sir = M.T.sirens, pick = (s) => { st.key = s; bump(); };
  return (
    <div className="flex flex-col gap-3.5 px-4 pb-[18px] pt-3.5">
      <div className="relative h-[110px] w-full">
        <div className="absolute inset-0 grid grid-cols-16 gap-0.5">{N.WHITE.map((k, i) => <span key={k} className="flex items-end justify-center bg-[#d6d3cc] pb-1 text-[9px] font-semibold text-[#111]">{i + 1}</span>)}</div>
        {N.BLACK_AFTER.map((w, b) => { const s = b - 7; return (   // (black 8: siren 0, the Wail)
          <button key={b} type="button" disabled={s < 0} aria-pressed={st.key === s} aria-label={`Black ${b + 1}${s >= 0 ? ": " + sir[s].name : ""}`} onClick={() => pick(s)} style={{ left: `calc(${(w + 1) / 16 * 100}% - 2.1%)` }}
            className={cn("absolute top-0 flex h-[62px] w-[4.2%] items-end justify-center border border-[#111] bg-panel pb-1 text-[9px] font-semibold text-ink disabled:text-muted aria-pressed:bg-accent aria-pressed:text-[#111]", s >= 1 && "bg-[#5a3220]")}>{s >= 0 ? sir[s].name : b + 1}</button>); })}
      </div>
      {!st.set.glob ? <p className="text-muted">This file has no set-wide settings: the keys can&apos;t be set here.</p> : (
        <div className="grid grid-cols-2 gap-2.5">{sir.map((sr, s) => (
          <div key={s} data-siren={s} className={cn("flex flex-col gap-2.5 border border-rule p-2.5", st.key === s && "border-accent")}>
            <h3 className="font-display text-[12px] font-bold uppercase tracking-[.1em]">{sr.name} · Black {8 + s}</h3><div className="grid grid-cols-4 gap-x-1.5 gap-y-3">{sirenKnobs(s).map((k) => <Knob key={k.label} k={k} />)}</div></div>))}</div>)}
      <div className="border border-dashed border-accent px-2.5 py-2 text-[11px] text-muted"><b className="font-semibold tracking-[.1em] text-accent">NEW FIRMWARE.</b> Your own samples on U1-U3.</div>
    </div>
  );
}
export function SoundKeys() {
  useStudio();
  return <Win id="keys" label="The sound keys" head={<><Title>Keys</Title><span className="flex-1 text-muted">The live panel (SEL, the Arrangement page). Kept with the set.</span><Linked title="Turn the FM-1's KNOB 1-4 to turn these">FM-1 knobs</Linked></>}>{st.set && <Body />}</Win>;
}
