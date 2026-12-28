// SPDX-License-Identifier: GPL-3.0-only
// Songs in the sidebar: those of the open set, and the library's, all there are (Ugo, 2026-12-28), a row each with its main chord
// and tempo, to be dragged into a set (engine/drag.js, engine/songs.js).
import { useMemo, useRef, useState } from "react";
import { mainChord } from "../engine/chords.js";
import { grab, useDrag } from "../engine/drag.js";
import { openPiece, renamePiece } from "../engine/library.js";
import { side } from "../engine/side.js";
import { isSel } from "../engine/slots.js";
import { copySong, exportSong, newSong, removePiece, removeSong, renameSong, songIntoOpen } from "../engine/songs.js";
import { bump, st } from "../engine/state.js";
import * as M from "../studio/model.js";
import { setsWith, songsIn } from "../studio/songs.js";
import { Btn, cn } from "./bits.jsx";
import { Head, Info, NameInput, RowIcons } from "./Section.jsx";

const bpm = (p) => M.show(M.PAR.TEMPO, p.par[M.PAR.TEMPO]);
const DELETE = "M4 4l8 8M12 4l-8 8", ABOVE = "shadow-[inset_0_3px_var(--color-accent)]", BELOW = "shadow-[inset_0_-3px_var(--color-accent)]";

export function SetSongs() {
  const [naming, setNaming] = useState(-1), ps = st.set ? st.set.pieces : [], drag = useDrag(), z = drag && drag.over, at = z && z.k === "into" ? z.i : -1;
  return (
    <div id="timeline" role="tablist" aria-label="The set's songs" aria-orientation="vertical" className="flex shrink-0 flex-col gap-px px-2.5 py-[7px]">
      {ps.map((p, k) => {
        const name = p.name || `song ${k + 1}`, chord = mainChord(p), open = k === st.piece;
        return k === naming ? <NameInput key={k} value={p.name} label={`Song ${k + 1}'s name`} className="h-[25px] shrink-0 px-2 text-[12px]" onDone={(t) => { setNaming(-1); if (t !== null) renamePiece(k, t); }} />
          : <div key={k} role="presentation" data-drop={`song:${k}`} onPointerDown={(e) => grab({ at: "piece", id: k }, e)} className={cn("relative flex h-[25px] shrink-0", drag && drag.o.at === "piece" && drag.o.id === k && "opacity-40", z && z.k === "song" && z.i === k && "outline-2 outline-ink",
            (at === k || (at === ps.length && k === at - 1)) && "after:pointer-events-none after:absolute after:inset-x-0 after:h-[3px] after:bg-accent", at === k ? "after:top-0" : "after:bottom-0")}>
            <Btn role="tab" aria-selected={open} title={`${name}: ${chord}, ${bpm(p)} BPM. Double-click: rename. Drag: move it, or onto another set`} onClick={() => openPiece(k)} onDoubleClick={() => setNaming(k)} onKeyDown={(e) => { if (e.key === "F2") setNaming(k); else if (e.key === "Delete" || e.key === "Backspace") removePiece(k); }}
              className="flex h-[25px] min-w-0 flex-1 items-center gap-2 border-0 bg-[#1d1d1c] px-2 text-left text-[12px] normal-case tracking-normal">
              <span data-grip="" className="w-[1em] touch-none font-normal opacity-70">{k + 1}</span><span className="flex-1 truncate">{name}</span><span className="w-11 font-normal">{chord}</span><span className="w-[26px] text-right font-normal tabular-nums">{bpm(p)}</span></Btn>
            {ps.length > 1 && <span className="flex w-[18px] shrink-0 items-center justify-end">{open && !drag && <RowIcons onUse={() => {}} list={[{ d: DELETE, tip: `Take ${name} out of the set`, go: () => removePiece(k) }]} />}</span>}</div>;
      })}
    </div>
  );
}

const ICONS = [
  ["M2 8h9M7.5 4.5L11 8l-3.5 3.5M14 3v10", () => "Add it to the open set", (s) => songIntoOpen(s)],
  ["M3 13l.7-3L11 2.7 13.3 5 6 12.3zM9.5 4.2l2.3 2.3", () => "Rename it (or double-click)", (s, rename) => rename()],
  ["M6 6h7.5v7.5H6zM10 6V2.5H2.5V10H6", () => "Duplicate it", copySong],
  ["M8 2v8M4.8 7L8 10.2 11.2 7M2.5 10.5v3h11v-3", () => "Save it as a .bln1 file", exportSong],
  [DELETE, (s) => `Delete ${s.name}`, removeSong],
];
function SongRow({ s, last, sets, chord, tempo }) {
  const drag = useDrag(), [naming, setNaming] = useState(false), used = useRef(false), o = { at: "song", id: s.id }, on = isSel("song", s.id), z = drag && drag.over, rename = () => setNaming(true);
  const above = z && z.k === "own" && z.before === s.id, below = last && z && z.k === "own" && z.before === null;
  const twice = (e) => { if (!naming && !(used.current && e.target.closest("[data-act]"))) rename(); };
  return (
    <div data-drop={`own:${s.id}`} title={`${s.name}: ${chord}, ${tempo} BPM. ${sets ? `In ${sets}` : "In no set"}. Drag it into a set`} onPointerDown={(e) => grab(o, e)} onDoubleClick={twice}
      className={cn("flex h-7 items-center gap-[5px] border-b border-[#2a2a29] pr-[5px]", on && "bg-[#33211a]", above && ABOVE, below && BELOW, drag && drag.o.at === "song" && drag.o.id === s.id && "opacity-40")}>
      <span data-grip="" aria-hidden="true" className="cursor-grab touch-none px-[3px] py-1 text-[#8d8a83]">⠿</span>
      {naming ? <NameInput value={s.name} label="The library song's name" onDone={(t) => { setNaming(false); if (t !== null) renameSong(s, t); }} /> : <>
        <button type="button" aria-pressed={on} onClick={() => { used.current = false; st.sel = o; bump(); }}
          onKeyDown={(e) => { if (e.key === "F2") rename(); else if (e.key === "Delete" || e.key === "Backspace") removeSong(s); }} className="min-w-0 flex-1 cursor-grab truncate text-left text-[13px] font-semibold">{s.name}</button>
        {on && !drag ? <RowIcons onUse={() => { used.current = true; }} list={ICONS.map(([d, tip, go]) => ({ d, tip: tip(s), go: () => go(s, rename) }))} />
          : <span className="w-11 shrink-0 text-[11px] text-muted">{chord}</span>}
        <span className="w-[26px] shrink-0 text-right text-[11px] tabular-nums text-muted">{tempo}</span></>}
    </div>
  );
}
const HINTS = ["Every song of every set, and those in no set.", "Drag a song into the open set, or onto a set. The set gets a copy.",
  "Change it there and Save: the song here is brought up to date, its version before kept. Other sets keep theirs.", "Deleting a song here leaves the sets as they are."];
export function Songs() {
  const [find, setFind] = useState(""), all = st.songs, lib = st.lib, q = find.trim().toLowerCase();
  const about = useMemo(() => new Map(all.map((s) => { const [own] = songsIn(s.bytes); return [s.id, { sets: setsWith(s, lib).map((x) => x.name).join(", "), chord: own ? mainChord(own.p) : "", tempo: own ? bpm(own.p) : "" }]; })), [all, lib]);
  const rows = q ? all.filter((s) => `${s.name} ${about.get(s.id).sets}`.toLowerCase().includes(q)) : all;
  return (
    <>
      <Head k="songs" title="Songs" className="bg-ground pl-5"><span className="flex-1" /><Info label="About songs" lines={HINTS} /><span className="tracking-normal text-muted">{all.length}</span></Head>
      {side.songs && <section aria-label="Songs" data-drop="own" className="flex shrink-0 flex-col border-b border-rule">
        <div className="flex gap-1 px-2.5 pb-[5px] pt-[7px]">
          <input id="find-song" aria-label="Find a song, also by its set" placeholder="Find" value={find} onChange={(e) => setFind(e.target.value)} className="h-6 min-w-0 flex-1 border border-[#444] bg-panel px-[7px] outline-none focus:border-accent" />
          <Btn id="new-song" className="h-6 px-1.5 text-[10px] tracking-[.03em]" title="A new song, in no set yet" onClick={() => { setFind(""); newSong(); }}>New</Btn>
        </div>
        <div className="px-2.5 pb-2">
          {rows.map((s) => <SongRow key={s.id} s={s} {...about.get(s.id)} last={s === all[all.length - 1]} />)}
          {!rows.length && <p className="my-2 text-muted">{q ? "No song matches." : "No songs."}</p>}
        </div>
      </section>}
    </>
  );
}
