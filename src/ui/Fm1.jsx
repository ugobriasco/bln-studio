// SPDX-License-Identifier: GPL-3.0-only
// The FM-1 in the sidebar: connected or not, its memory, its 8 slots, and only Clear and Sync (Ugo, 2026-12-27). What waits
// for Sync is orange (engine/slots.js).
import { useState } from "react";
import { connect, sync } from "../engine/device.js";
import { grab, useDrag } from "../engine/drag.js";
import { side, sizeOf } from "../engine/side.js";
import { clearAll, clearSlot, isSel, renameSlot, slots } from "../engine/slots.js";
import { bump, st } from "../engine/state.js";
import * as M from "../studio/model.js";
import { Btn, cn } from "./bits.jsx";
import { aboutOf } from "./Library.jsx";
import { Bar, Head, Info, NameInput } from "./Section.jsx";

const TONE = { work: "bg-white", set: "bg-[#a5a39d]", new: "bg-accent", prep: "bg-[repeating-linear-gradient(-45deg,#77797d_0_2px,#26282c_2px_4px)]", free: "bg-well" };
const HINTS = ["Drag sets in and out, or from slot to slot.", "Orange waits for Sync. Then answer GLO on the FM-1.", "Clear empties the slot you clicked, or all 8.",
  "Memory bar: white is what is loaded, grey a stored set, orange one waiting for Sync, striped always kept free."];

function stateOf({ is, to, home, changed }) {
  if (!changed) return !to ? "" : home ? aboutOf(to).bpm : "only here";
  if (!is) return "new";
  return to && (to.name === is.name || (is.from && is.from === to.from)) ? "update" : `was ${is.name}`;
}
function Slot({ x }) {
  const { i, to, changed } = x, drag = useDrag(), [naming, setNaming] = useState(false), o = { at: "slot", id: i }, on = isSel("slot", i);
  const over = drag && drag.over && drag.over.k === "slot" && drag.over.i === i;
  return (
    <div data-drop={`slot:${i}`} title={`Slot ${i + 1}: ${to ? `${to.name}: ${aboutOf(to).songs}` : "empty"}${changed ? " (not on the FM-1 yet)" : ""}`} onPointerDown={(e) => grab(o, e)}
      className={cn("flex h-[26px] shrink-0 items-center gap-[7px] border border-dashed border-[#7b7e84] px-[7px]", to && "border-solid border-well bg-well", changed && "border-solid border-accent",
        on && "outline-2 outline-ink", over && "bg-[#4a2d21] outline-2 outline-accent", drag && drag.o.at === "slot" && drag.o.id === i && "opacity-40")}>
      <span data-grip="" aria-hidden="true" className="touch-none px-0.5 text-[#c4c3bf]">{i + 1}</span>
      {naming && to ? <NameInput value={to.name} label="The set's name" className="h-5" onDone={(t) => { setNaming(false); if (t !== null) renameSlot(i, t); }} />
        : <button type="button" aria-pressed={on} onClick={() => { st.sel = on ? null : o; bump(); }} onDoubleClick={() => { st.sel = o; setNaming(true); bump(); }}
          onKeyDown={(e) => { if (e.key === "F2") setNaming(true); else if ((e.key === "Delete" || e.key === "Backspace") && to) clearSlot(i); }}
          className={cn("flex min-w-0 flex-1 items-center gap-2 text-left", to && "cursor-grab")}>
          <b className={cn("shrink-0 text-[13px] text-[#b5b4b0]", to && "text-white")}>{to ? to.name : "empty"}</b>
          <span className={cn("flex-1 truncate text-right text-[11px] text-[#c4c3bf]", changed && "text-[#ff9a73]")}>{stateOf(x)}</span></button>}
    </div>
  );
}
function Foot({ all }) {
  const drag = useDrag(), n = all.filter((x) => x.changed).length, pick = st.sel && st.sel.at === "slot" ? st.sel.id : -1, btn = "h-[30px] border-[#6d7076] text-[10px] tracking-[.03em]";
  if (drag) { const z = drag.over && drag.over.k === "bin"; return <div data-drop="bin" className={cn("flex flex-1 items-center justify-center border-2 border-dashed border-[#c4c3bf] bg-well font-semibold text-[#c4c3bf]", z && "border-[#ff7a47] text-[#ff7a47]")}>{drag.o.at === "slot" ? "Drop to empty the slot" : "Drop to delete the set"}</div>; }
  if (st.asking) return (
    <div id="asking" title={st.asking.about} className="flex min-w-0 flex-1 flex-col justify-center bg-black px-2 text-[11px] leading-[14px]"><b className="truncate">{st.asking.title}</b>{st.asking.about && <span className="truncate text-[#ff9a73]">On the FM-1: GLO yes, others no</span>}</div>);
  const what = (x) => `${x.i + 1}: ${x.to ? x.to.name : `${x.is.name} deleted`}`;
  return (
    <>
      <Btn id="clear" className={btn} disabled={pick < 0 ? !all.some((x) => x.to) : !all[pick].to} title={pick < 0 ? "Empty all 8 slots. Click a slot to clear that one" : `Empty slot ${pick + 1}`} onClick={() => (pick < 0 ? clearAll() : clearSlot(pick))}>{pick < 0 ? "Clear all" : `Clear ${pick + 1}`}</Btn>
      <Btn id="sync" className={cn(btn, "flex-1", n > 0 && "border-accent bg-accent text-[#111]")} disabled={!n} title={n ? all.filter((x) => x.changed).map(what).join("\n") : "The FM-1 has what you see here"} onClick={sync}>{n ? `Sync ${n} change${n > 1 ? "s" : ""}` : "In sync"}</Btn>
    </>
  );
}
export function Fm1() {
  const drag = useDrag(), all = slots(), open = side.fm || !!(drag && all), used = all ? all.filter((x) => x.to).length : 0, mem = M.storage(used, all ? all.filter((x) => x.to && x.changed).length : 0);
  return (
    <>
      <section aria-label="FM-1" data-size="fm" style={sizeOf("fm", open && !!all)} className="flex flex-col border-b border-rule bg-case">
        <Head k="fm" title="FM-1" open={open} className="border-0 bg-transparent">
          <Info label="About the FM-1's slots" lines={HINTS} />
          <span className="flex min-w-0 flex-1 items-center justify-end gap-1.5 normal-case tracking-normal"><i className={cn("size-2 shrink-0 bg-[#77756f]", st.dev && "bg-good")} /><span className="truncate">{st.dev ? st.dev.info.version : "not connected"}</span></span>
        </Head>
        {open && <div className="flex min-h-0 flex-auto flex-col px-2.5 pb-2.5 pt-0.5">
          {!st.dev ? <Btn id="dev-connect" className="h-8 border-accent bg-accent text-[#111]" disabled={st.devTone === "busy"} onClick={connect}>{st.devTone === "busy" ? "Connecting…" : "Connect"}</Btn>
            : !all ? <p className="text-[11px] text-[#d3d2ce]">Reading its sets…</p> : <>
              <div className="mb-[7px] shrink-0 text-[11px] text-[#d3d2ce]"><div className="truncate">Loaded: {st.work || "?"}</div>
                <div aria-hidden="true" className="my-[3px] grid grid-cols-17 gap-0.5">{mem.frames.map((f, i) => <div key={i} data-frame={f} className={cn("h-2", TONE[f])} />)}</div>
                <div className="flex justify-between"><span>{used} of 8 sets</span><span>{mem.free} KB free</span></div></div>
              <div className="mb-[9px] flex h-[30px] shrink-0 gap-1"><Foot all={all} /></div>
              <div id="slots" className="-m-0.5 flex min-h-[42px] flex-auto flex-col gap-0.5 overflow-y-auto p-0.5 [scrollbar-color:#77797d_transparent]">{all.map((x) => <Slot key={x.i} x={x} />)}</div></>}
        </div>}
      </section>
      {open && all && <Bar k="fm" label="Resize the FM-1 part" />}
    </>
  );
}
