// SPDX-License-Identifier: GPL-3.0-only
// The right sidebar: how BLN-1 grows the seed over time. Nothing here is in the lanes or the instruments (Ugo, 2026-12-15).
import { parKnob } from "../engine/knob.js";
import { isWritten } from "../engine/notes.js";
import { bump, edited, piece, st, useStudio } from "../engine/state.js";
import { PI } from "../engine/tracks.js";
import * as M from "../studio/model.js";
import { Btn, Cap, cn, Seg, Slim } from "./bits.jsx";
import { Knob } from "./Knob.jsx";

const Section = ({ title, children }) => (
  <section className="flex flex-col gap-2.5 border-b border-rule px-3.5 py-3"><h3 className="font-display text-[14px] font-bold uppercase leading-none tracking-[.08em]">{title}</h3>{children}</section>
);
const Knobs = ({ names }) => <div className="grid grid-cols-4 gap-x-1.5 gap-y-3">{names.filter(([n]) => PI(n) >= 0).map(([n, label, help]) => <Knob key={n} k={parKnob(PI(n), label, help)} />)}</div>;
export const PLAYS = [{ value: "Hold", title: "Your first chord, held" }, { value: "Loop", title: "Your chords, round" }, { value: "Walk", title: "Your chords first, then BLN-1 walks on from them" }];

export function Evolution() {
  useStudio();
  const p = piece(), folded = st.evoFolded;
  // a part's vary takes its written bar too (amb.c note_evolve)
  const vary = (n, label) => [n, label, isWritten(p, label) ? `${(M.info(PI(n)).at[0] || [])[2] || ""}. Your written notes too: some left out, an octave up, the phrase's end filled` : undefined];
  return (
    <aside id="evolution" aria-label="Evolution" className={cn("shrink-0 overflow-y-auto border-l border-rule bg-bar", folded ? "w-9" : "w-[300px] narrow:w-[250px]")}>
      <Btn aria-expanded={!folded} title="Fold the evolution: how BLN-1 grows your seed" onClick={() => { st.evoFolded = !folded; bump(); }} className={folded ? "mx-[3px] mt-1.5 w-7 px-0" : "ml-2.5 mt-2.5"}>{folded ? "«" : "Evolution »"}</Btn>
      {folded && <Cap className="mx-auto mt-2.5 block rotate-180 [writing-mode:vertical-rl]">Evolution</Cap>}
      {!folded && p && (
        <>
          <Section title="Character"><Seg fill value={M.profileOf(p)} onPick={(k) => { M.applyProfile(p, k); edited(); }} options={M.PROFILES.map((x, k) => ({ value: k, label: x.name.replace(" walk", ""), title: x.about }))} /></Section>
          <Section title="Chords">
            <Seg fill value={M.chordPlay(p)} onPick={(x) => { M.setChordPlay(p, x); edited(); }} options={PLAYS} />
            {M.chordPlay(p) === "Walk" && <Seg fill value={M.walk(p)} onPick={(x) => { M.setChordPlay(p, "Walk", x); edited(); }} options={M.WALKS.map((value) => ({ value }))} />}
            <Slim k={parKnob(PI("Change"))} />
          </Section>
          <Section title="Each part's variation"><Knobs names={[vary("Chord vary", "Chord"), vary("Pings vary", "Pings"), vary("Bass vary", "Bass"), ["Drums vary", "Drums"], ["Noise vary", "Noise"], ["Pickup", "Pickup"]]} /></Section>
          <Section title="Form"><Knobs names={[["Vary", "Loop"], ["Motion", "Arrange"], ["Drift", "Sound"], ["Shape", "Shape"]]} /></Section>
          <Section title="Song"><Knobs names={[["Intro"], ["Main"], ["Outro"], ["Intro kind"]]} />{PI("Song mode") >= 0 && <Slim k={parKnob(PI("Song mode"), "Mode")} />}</Section>
        </>
      )}
    </aside>
  );
}
