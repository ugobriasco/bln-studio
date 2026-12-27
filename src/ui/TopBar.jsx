// SPDX-License-Identifier: GPL-3.0-only
// The bar on top, slim (Ugo, 2026-12-23): the name, BLN-1 on or off, play, the tempo, save, download, the last message, the FM-1.
import { emuPower, playStop } from "../engine/emulator.js";
import { download, save, undo } from "../engine/library.js";
import { piece, st, useStudio } from "../engine/state.js";
import { askToken } from "../engine/updates.js";
import * as M from "../studio/model.js";
import { Btn, Cap, cn, Icon } from "./bits.jsx";

const B = ({ className, ...p }) => <Btn className={cn("inline-flex h-[29px] items-center justify-center gap-1.5 border-0 border-r px-3", className)} {...p} />;

export function TopBar() {
  useStudio();
  const p = piece(), { text, err } = st.msg;
  return (
    <header className="flex h-[30px] shrink-0 items-stretch border-b border-rule bg-bar">
      <span className="flex shrink-0 items-center bg-accent px-3.5 font-display text-[15px] font-bold tracking-[.06em] text-[#111]">BLN-1</span>
      <B id="emu-on" className="w-[38px] px-0" aria-pressed={st.emuOn} disabled={st.emuStarting} aria-label="Switch BLN-1 on" title={st.emuStarting ? "Starting…" : st.emuOn ? "BLN-1 is on: switch it off" : "Switch BLN-1 on: it runs in this app"} onClick={emuPower}>
        <Icon size={14} d="M7 1v6M3.5 3.5a5 5 0 1 0 7 0" /></B>
      <B id="play" className="w-[38px] px-0" disabled={!st.set} aria-label={st.playing ? "Stop" : "Play"} title="Play / stop the open song (switches BLN-1 on first)" onClick={playStop}>
        <Icon fill d={st.playing ? "M2 2h8v8H2z" : "M2 1l9 5-9 5z"} /></B>
      <span className="inline-flex items-center border-r border-rule px-3 font-semibold tabular-nums" title="The open song's tempo">{p ? M.show(M.PAR.TEMPO, p.par[M.PAR.TEMPO]) : "—"}</span>
      <B id="save" disabled={!st.set} title="Save in the library (earlier versions kept)" onClick={save}>Save</B>
      <B id="download" className="w-[38px] px-0" disabled={!st.set} title="Save the set as a .bln1 file" aria-label="Save as a .bln1 file" onClick={download}><Icon d="M6 1v7M3 5l3 3 3-3M1 11h10" /></B>
      <B id="undo" disabled={!st.past.length} title={st.past.length ? `Undo, in the library, the clips and the FM-1's slots: ${st.past[st.past.length - 1].msg}` : "Undo, in the library, the clips and the FM-1's slots"} onClick={undo}>Undo</B>
      {st.dirty && <Cap id="dirty" className="self-center px-2.5 text-accent">not saved</Cap>}
      <span id="msg" role="status" title={text} className={cn("min-w-0 flex-1 self-center truncate px-3 text-[11px] text-muted", err && "text-accent")}>{text}</span>
      {st.update.step === "ready" && <B id="update" className="border-l text-accent" title={`BLN Studio ${st.update.version} is ready. It also installs when you quit`} onClick={() => window.updates.restart()}>Restart to update</B>}
      {st.update.step === "locked" && <B id="update-token" className="border-l text-muted" title={`${st.update.error} Click to add one`} onClick={askToken}>Set up updates</B>}
      <span className="inline-flex items-center gap-[7px] border-l border-rule px-3.5 text-[11px] whitespace-nowrap">
        <span className={cn("size-[9px] bg-[#5a5a57]", st.devTone === "ok" && "bg-good", st.devTone === "warn" && "bg-accent")} /><span id="dev-text">{st.devText}</span></span>
    </header>
  );
}
