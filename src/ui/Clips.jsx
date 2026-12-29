// SPDX-License-Identifier: GPL-3.0-only
// The clips in the sidebar (engine/clips.js), a row each: dragged onto a lane or a song, renamed in place, and what else can
// be done to the one chosen as icons in its row.
import { useRef, useState } from "react";
import { about, copyClip, editClip, intoSong, intoTip, newClip, removeClip, renameClip } from "../engine/clips.js";
import { grab, useDrag } from "../engine/drag.js";
import { side } from "../engine/side.js";
import { isSel } from "../engine/slots.js";
import { bump, st } from "../engine/state.js";
import { KINDS, NAME_MAX, steps } from "../studio/clips.js";
import { Btn, cn } from "./bits.jsx";
import { Head, Info, NameInput, RowIcons } from "./Section.jsx";

const KIND_ICON = { drums: "M3 3h3v3H3zM10 3h3v3h-3zM3 10h3v3H3zM10 10h3v3h-3z", chords: "M2.5 4h11M2.5 8h11M2.5 12h11", notes: "M2 12h4M6 8h4M10 4h4" };
const ABOUT = { drums: "Kick, shaker, open hat, rim and clap: 1, 2 or 4 bars", chords: "Up to 8 chords, and the steps they are struck on", notes: "A line of notes: a synth recording, a bass line, pings" };
const HINTS = ["Drums, chords or notes to use again in any song.", "Drag a clip onto a lane, or onto a song of the set.", "+ Clip on a lane keeps it, also while it plays. Where BLN-1 plays by itself, you get its last 4 bars.",
  "A song gets a copy, in its own key and with its own sounds. Changing the clip later leaves the song as it is."];

const rect = (x, y, w, h) => `M${x.toFixed(1)} ${y.toFixed(1)}h${Math.max(.8, w).toFixed(1)}v${h}h-${Math.max(.8, w).toFixed(1)}z`, W = 64;
function picture(c) {                              // (what's in it, small)
  const w = W / (16 * c.bars);
  if (c.kind === "drums") return c.lanes.map((t, d) => steps(t).map((v, s) => (v ? rect(s * w, d * 3, w - .8, 2) : "")).join("")).join("") || "M0 7h64v1h-64z";
  const semis = c.notes.map((n) => n[2]), lo = Math.min(...semis), k = 12 / Math.max(6, Math.max(...semis) - lo);
  return c.notes.map(([s, l, n]) => rect(s * w, 12.5 - (n - lo) * k, l * w - .6, 2)).join("") || "M0 7h64v1h-64z";
}
function ClipRow({ c, last }) {
  const drag = useDrag(), [naming, setNaming] = useState(false), used = useRef(false), o = { at: "clip", id: c.id }, on = isSel("clip", c.id), z = drag && drag.over, rename = () => setNaming(true);
  const above = z && z.k === "clips" && z.before === c.id, below = last && z && z.k === "clips" && z.before === null;
  const twice = (e) => { if (!naming && !(used.current && e.target.closest("[data-act]"))) rename(); };
  const icons = [{ d: "M2 8h9M7.5 4.5L11 8l-3.5 3.5M14 3v10", tip: intoTip(c).replace(/^p/, "P"), go: () => intoSong(c) }, { d: "M2.5 2.5h11v11h-11zM2.5 6.2h11M2.5 9.8h11M6.2 2.5v11M9.8 2.5v11", tip: "Edit it", go: () => editClip(c) },
    { d: "M3 13l.7-3L11 2.7 13.3 5 6 12.3zM9.5 4.2l2.3 2.3", tip: "Rename it (or double-click)", go: rename }, { d: "M6 6h7.5v7.5H6zM10 6V2.5H2.5V10H6", tip: "Duplicate it", go: () => copyClip(c) }, { d: "M4 4l8 8M12 4l-8 8", tip: `Delete ${c.name}`, go: () => removeClip(c) }];
  return (
    <div data-drop={`clip:${c.id}`} title={`${c.name}: ${KINDS[c.kind].toLowerCase()}, ${about(c)}. Drag it onto a lane or a song`} onPointerDown={(e) => grab(o, e)} onDoubleClick={twice}
      className={cn("flex h-7 items-center gap-[5px] border-b border-[#2a2a29] pr-[5px]", on && "bg-[#33211a]", above && "shadow-[inset_0_3px_var(--color-accent)]", below && "shadow-[inset_0_-3px_var(--color-accent)]", drag && drag.o.at === "clip" && drag.o.id === c.id && "opacity-40")}>
      <span data-grip="" aria-hidden="true" className="cursor-grab touch-none px-[3px] py-1 text-[#8d8a83]">⠿</span>
      <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" className="shrink-0 text-muted"><path d={KIND_ICON[c.kind]} /></svg>
      {naming ? <NameInput value={c.name} max={NAME_MAX} label="The clip's name" onDone={(t) => { setNaming(false); if (t !== null) renameClip(c, t); }} /> : <>
        <button type="button" aria-pressed={on} onClick={() => { used.current = false; st.sel = o; bump(); }}
          onKeyDown={(e) => { if (e.key === "F2") rename(); else if (e.key === "Delete" || e.key === "Backspace") removeClip(c); }} className="min-w-0 flex-1 cursor-grab truncate text-left text-[13px] font-semibold">{c.name}</button>
        {on && !drag ? <RowIcons list={icons} onUse={() => { used.current = true; }} />
          : c.kind === "chords" ? <span className="max-w-[78px] shrink-0 truncate text-[11px] text-muted">{about(c)}</span>
            : <svg width={W} height="15" viewBox={`0 0 ${W} 15`} fill="currentColor" aria-hidden="true" className="shrink-0 text-muted"><path d={picture(c)} /></svg>}</>}
    </div>
  );
}
export function Clips() {
  const drag = useDrag(), [choosing, setChoosing] = useState(false), lane = drag && drag.o.at === "lane", all = st.clips, open = side.clips || lane, rows = st.clipsOf === "all" ? all : all.filter((c) => c.kind === st.clipsOf);
  const small = "h-6 px-[5px] text-[10px] tracking-[.03em]";
  return (
    <>
      <Head k="clips" title="Clips" open={open} className="bg-ground pl-5"><span className="flex-1" /><Info label="About clips" lines={HINTS} /><span className="tracking-normal text-muted">{all.length}</span></Head>
      {open && <section aria-label="Clips" data-drop="clips" className={cn("flex shrink-0 flex-col border-b border-rule", lane && "bg-[#1f1814]", lane && drag.over && "bg-[#33211a]")}>
        <div className="flex gap-1 px-2.5 pb-[5px] pt-[7px]">
          {choosing ? <>{Object.entries(KINDS).map(([k, name]) => <Btn key={k} title={ABOUT[k]} onClick={() => { setChoosing(false); newClip(k); }} className={cn(small, "flex-1 border-accent bg-accent text-[#111]")}>{name}</Btn>)}
            <Btn aria-label="No new clip" onClick={() => setChoosing(false)} className={small}>×</Btn></>
            : <>{Object.entries({ all: "All", ...KINDS }).map(([k, name]) => <Btn key={k} aria-label={`Show ${name.toLowerCase()}`} onClick={() => { st.clipsOf = k; bump(); }} className={cn(small, "border-transparent text-muted", st.clipsOf === k && "border-accent text-[#ff7a47]")}>{name}</Btn>)}
              <span className="flex-1" /><Btn id="new-clip" title="A new clip" onClick={() => setChoosing(true)} className={small}>New</Btn></>}
        </div>
        <div className="px-2.5 pb-2">
          {rows.map((c) => <ClipRow key={c.id} c={c} last={c === rows[rows.length - 1]} />)}
          {!rows.length && <p className="my-2 text-muted">{all.length ? "None of these." : "None yet. Press + Clip on a lane, or New."}</p>}
        </div>
      </section>}
    </>
  );
}
