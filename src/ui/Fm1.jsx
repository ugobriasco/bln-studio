// SPDX-License-Identifier: GPL-3.0-only
// The FM-1's window: its 8 sets (load, read, delete), sending the open one, its storage.
import { deleteSet, loadSet, readSet, readWork, sendSet } from "../engine/device.js";
import { bump, st, useStudio } from "../engine/state.js";
import { Btn, Cap, cn, Row, Select } from "./bits.jsx";
import { Frames, TONE, useStorage } from "./Storage.jsx";
import { Title, Win } from "./Win.jsx";

const KEY = [["work", "pieces"], ["set", "a set"], ["new", "to be sent"], ["prep", "kept erased"], ["free", "free"]];
function Body() {
  const s = useStorage(), small = "h-6 px-1.5 text-[10px]";
  return (
    <div className="flex flex-col gap-3.5 px-4 pb-[18px] pt-3.5">
      <div id="slots" className="grid grid-cols-4 gap-1.5">{s.sets.map((x) => (
        <div key={x.index} className={cn("flex min-h-[92px] flex-col gap-1.5 border border-[#3a3a38] p-2", !x.length && "border-dashed border-rule")}>
          <Cap>Set {x.index + 1}{x.incoming > 0 && " · incoming"}</Cap><span className="text-[14px] font-bold uppercase leading-tight tracking-[.04em]">{x.length ? x.name || "(no name)" : st.list ? "empty" : "?"}</span><span className="text-muted">{x.length > 0 && `${(x.length / 1024).toFixed(1)} KB`}</span>
          <Row className="mt-auto gap-[3px]"><Btn className={small} disabled={!st.dev || !x.length} title="Load it into the FM-1's pieces" onClick={() => loadSet(x.index)}>Load</Btn><Btn className={small} disabled={!st.dev || !x.length} title="Read it into your library" onClick={() => readSet(x.index)}>Read</Btn>
            <Btn className={small} disabled={!st.dev || !x.length} aria-label={`Delete set ${x.index + 1}`} title="Delete it on the FM-1" onClick={() => deleteSet(x.index)}>✕</Btn></Row>
        </div>))}</div>
      <Row><Cap>Send the open set to</Cap><Select id="send-slot" aria-label="The FM-1's set it goes to" value={st.sendSlot} onChange={(e) => { st.sendSlot = +e.target.value; bump(); }}>{s.sets.map((x) => <option key={x.index} value={x.index}>set {x.index + 1}{x.length ? ` (replaces ${x.name || "it"})` : st.list ? " (empty)" : ""}</option>)}</Select>
        <Btn id="send" disabled={!st.set || !st.dev || !s.fits} onClick={sendSet} className="border-accent bg-accent text-[#111]">Send</Btn><Btn disabled={!st.dev} onClick={readWork}>Read its pieces into the library</Btn></Row>
      <div><Cap className="mb-1.5 block">Storage · 17 frames of 16 KB</Cap><Frames frames={s.frames} />
        <Row className="mt-1.5 gap-x-3.5 gap-y-1">{KEY.map(([k, name]) => <Cap key={k}><i className={cn("mr-1 inline-block size-2.5 align-[-1px]", TONE[k])} />{name}</Cap>)}</Row>
        <p className={cn("mb-1 mt-2.5 font-semibold", s.fits ? "text-good" : "text-accent")}>{s.fits ? `Fits: ${s.free} of 17 frames free after sending.` : "Too big: a set holds 16 KB at most."}</p>
        <ul className="list-disc pl-[18px] text-muted">{s.advice.map((t) => <li key={t}>{t}</li>)}</ul></div>
    </div>
  );
}
export function Fm1Window() {
  useStudio();
  return <Win id="fm1" label="The FM-1's sets" head={<><Title>FM-1</Title><span className="flex-1 text-muted">{st.work ? `Its pieces now: ${st.work}` : st.dev ? "" : "Not connected: Connect, in the sidebar."}</span></>}><Body /></Win>;
}
