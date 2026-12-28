// SPDX-License-Identifier: GPL-3.0-only
// The right sidebar, in sections as the left one (Ugo, 2026-12-28): Frequency, what the chord's and the synth's filter and
// envelope do; Evolution, how BLN-1 grows the seed. Frequency first: short, so both are in sight.
import { lay, side } from "../engine/side.js";
import { piece, useStudio } from "../engine/state.js";
import { Btn } from "./bits.jsx";
import { Evolution } from "./Evolution.jsx";
import { Frequency } from "./Frequency.jsx";
import { Head, RailItem } from "./Section.jsx";

export function RightSidebar() {
  useStudio();
  const open = (k) => () => lay({ right: true, [k]: true });
  if (!side.right) return (
    <aside aria-label="Right sidebar, folded" className="flex w-9 shrink-0 flex-col border-l border-rule">
      <button type="button" aria-label="Open the right sidebar" title="Open the right sidebar" onClick={() => lay({ right: true })} className="h-[26px] border-b border-rule text-muted">«</button>
      <RailItem title="Frequency" tip="The chord's and the synth's filter and envelope" onClick={open("freq")} />
      <RailItem title="Evolution" tip="How BLN-1 grows your seed" onClick={open("evo")} />
    </aside>
  );
  return (
    <aside id="right" aria-label="Frequency, Evolution" className="flex w-[300px] shrink-0 flex-col overflow-x-hidden overflow-y-auto border-l border-rule narrow:w-[250px]">
      <Btn title="Fold the right sidebar" onClick={() => lay({ right: false })} className="h-[26px] shrink-0 border-0 border-b text-right font-normal tracking-[.06em] text-muted">Fold »</Btn>
      <Head k="freq" title="Frequency" />
      {side.freq && piece() && <Frequency />}
      <Head k="evo" title="Evolution" />
      {side.evo && <Evolution />}
    </aside>
  );
}
