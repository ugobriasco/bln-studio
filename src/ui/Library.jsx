// SPDX-License-Identifier: GPL-3.0-only
// The library in the sidebar: every set, a row each, to be dragged (engine/drag.js), renamed in place, and what else can be
// done to the one chosen as icons in its row.
import { useRef, useState } from "react";
import { grab, useDrag } from "../engine/drag.js";
import { copySet, exportSet, importFiles, newSet, openItem, readyBack, readyGone, removeSet, renameSet } from "../engine/library.js";
import { side, sizeOf } from "../engine/side.js";
import { isSel, same, slots } from "../engine/slots.js";
import { ask, bump, st } from "../engine/state.js";
import * as M from "../studio/model.js";
import { Btn, cn } from "./bits.jsx";
import { Bar, Head, Info, NameInput } from "./Section.jsx";

const about = new WeakMap();                       // (a set's line: its bytes read once)
export function aboutOf({ bytes }) {
  if (!about.has(bytes)) {
    let a = { bpm: "", songs: "This BLN Studio can't open it" };
    try {
      const ps = M.openSet(bytes).pieces, t = ps.map((p) => p.par[M.PAR.TEMPO]), lo = Math.min(...t), hi = Math.max(...t);
      a = { bpm: lo === hi ? `${lo}` : `${lo}–${hi}`, songs: ps.map((p, k) => p.name || `song ${k + 1}`).join(", ") };
    } catch { /* as it says */ }
    about.set(bytes, a);
  }
  return about.get(bytes);
}
async function open(it) {
  if (st.dirty && it !== st.item && !await ask({ text: `“${st.set.name || st.item.name}” has changes that aren't saved. Open “${it.name}” without them?`, ok: "Open" })) return;
  openItem(it);
}
const ICONS = [
  ["M2 13V3h4l2 2h6v8zM5.5 9h5M8.5 7l2 2-2 2", () => "Open it in the grid", open],
  ["M3 13l.7-3L11 2.7 13.3 5 6 12.3zM9.5 4.2l2.3 2.3", () => "Rename it (or double-click)", (it, rename) => rename()],
  ["M6 6h7.5v7.5H6zM10 6V2.5H2.5V10H6", () => "Copy it", copySet],
  ["M8 2v8M4.8 7L8 10.2 11.2 7M2.5 10.5v3h11v-3", () => "Save it as a .bln1 file", exportSet],
  ["M4 4l8 8M12 4l-8 8", (it) => `Delete ${it.name}`, removeSet],
];
function Row({ it, last }) {
  const drag = useDrag(), [naming, setNaming] = useState(false), used = useRef(false);
  const o = { at: "lib", id: it.id }, on = isSel("lib", it.id), { bpm, songs } = aboutOf(it), z = drag && drag.over;
  const at = (slots() || []).filter((x) => x.home === it), nums = at.map((x) => x.i + 1).join(" "), waits = at.some((x) => x.changed), rename = () => setNaming(true);
  // (a double-click's second click may land on an icon that has just appeared: it renames, as on the rest of the row)
  const act = (go) => (e) => { if (e.detail > 1) return; used.current = true; go(it, rename); };
  const twice = (e) => { if (!naming && !(used.current && e.target.closest("[data-act]"))) rename(); };
  const above = z && z.k === "lib" && z.before === it.id, below = last && z && z.k === "lib" && z.before === null;
  return (
    <div data-drop={`row:${it.id}`} title={`${it.name}${bpm && ` (${bpm} BPM${nums && `, FM-1 slot ${nums}`})`}: ${songs}`} onPointerDown={(e) => grab(o, e)} onDoubleClick={twice}
      className={cn("flex h-[29px] items-center gap-[5px] border-b border-[#2a2a29] pr-[5px]", on && "bg-[#33211a]", above && "shadow-[inset_0_3px_var(--color-accent)]", below && "shadow-[inset_0_-3px_var(--color-accent)]",
        drag && drag.o.at === "lib" && drag.o.id === it.id && "opacity-40")}>
      <span data-grip="" aria-hidden="true" className="cursor-grab touch-none px-[3px] py-1 text-[#8d8a83]">⠿</span>
      {naming ? <NameInput value={it.name} label="The set's name" onDone={(t) => { setNaming(false); if (t !== null) renameSet(it, t); }} /> : <>
        <button type="button" aria-pressed={on} onClick={() => { used.current = false; st.sel = o; bump(); }}
          onKeyDown={(e) => { if (e.key === "F2") rename(); else if (e.key === "Delete" || e.key === "Backspace") removeSet(it); }}
          className={cn("min-w-0 flex-1 cursor-grab truncate text-left text-[13px] font-semibold", st.item && st.item.id === it.id && "text-[#ff7a47]")}>{it.name}</button>
        {on && !drag ? <span className="flex shrink-0">{ICONS.map(([d, tip, go]) => (
          <button key={d} type="button" data-act="" title={tip(it)} aria-label={tip(it)} onClick={act(go)} className="flex h-[26px] w-4 items-center justify-center text-[#c9c6bf] hover:text-[#ff7a47]">
            <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d={d} /></svg></button>))}</span>
          : nums && <span title={`On the FM-1, slot ${nums}${waits ? ": waiting for Sync" : ""}`} className={cn("shrink-0 border border-current px-1 text-[10px] font-semibold leading-[15px] text-muted", waits && "text-[#ff7a47]")}>{nums}</span>}
        <span className="min-w-[47px] shrink-0 text-right text-[11px] text-muted">{bpm}</span></>}
    </div>
  );
}
const HINTS = ["Drag a set onto an FM-1 slot to send it, or up and down to reorder.", "Double-click a set to rename it.", "The small number is its slot on the FM-1, orange while it waits for Sync.", "Your sets are .bln1 files on this computer: Settings, Library folder."];
export function Library() {
  const drag = useDrag(), [find, setFind] = useState(""), [files, setFiles] = useState(false), n = st.lib.length;
  const q = find.trim().toLowerCase(), rows = q ? st.lib.filter((it) => `${it.name} ${aboutOf(it).songs}`.toLowerCase().includes(q)) : st.lib;
  const into = files || (drag && drag.o.at === "slot" && drag.over && drag.over.k === "lib"), hasFiles = (e) => e.dataTransfer.types.includes("Files");
  return (
    <>
      <Head k="lib" title="Library"><span className="flex-1" /><Info label="About the library" lines={HINTS} /><span className="tracking-normal text-muted">{n} set{n === 1 ? "" : "s"}</span></Head>
      {side.lib && <>
        <section aria-label="Library" data-drop="lib" data-size="lib" style={sizeOf("lib")} className={cn("flex flex-col", into && "bg-[#1f1814]")}
          onDragOver={(e) => { if (hasFiles(e)) { e.preventDefault(); setFiles(true); } }} onDragLeave={() => setFiles(false)}
          onDrop={(e) => { if (hasFiles(e)) { e.preventDefault(); setFiles(false); importFiles([...e.dataTransfer.files]); } }}>
          <div className="flex shrink-0 gap-1 px-2.5 pb-[5px] pt-[7px]">
            <input id="find" aria-label="Find a set or a song" placeholder="Find" value={find} onChange={(e) => setFind(e.target.value)} className="h-6 min-w-0 flex-1 border border-[#444] bg-panel px-[7px] outline-none focus:border-accent" />
            <Btn className="h-6 px-1.5 text-[10px] tracking-[.03em]" title="A new set, with one song" onClick={() => { setFind(""); newSet(); }}>New</Btn>
            <label title=".bln1 files, one or many: what the web Studio's Download gave you too. Or drop them here" className="h-6 cursor-pointer border border-rule px-1.5 text-[10px] font-semibold uppercase leading-[22px] tracking-[.03em] hover:border-ink">Import
              <input id="import" type="file" accept=".bln1,.dub1" multiple hidden onChange={(e) => { const got = [...e.target.files]; e.target.value = ""; importFiles(got); }} /></label>
          </div>
          <div data-scroll="" className="min-h-0 flex-auto overflow-y-auto px-2.5 pb-2">
            {rows.map((it) => <Row key={it.id} it={it} last={it === st.lib[n - 1]} />)}
            {!rows.length && <p className="my-2 text-muted">{q ? "No set matches." : "No sets."}</p>}
            {readyGone().length > 0 && <Btn className="mt-2 h-6 px-1.5 text-[10px] tracking-[.03em]" onClick={readyBack}>Restore ready-made sets</Btn>}
          </div>
        </section>
        <Bar k="lib" label="Resize the library" />
      </>}
    </>
  );
}
