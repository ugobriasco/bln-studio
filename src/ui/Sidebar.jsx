// SPDX-License-Identifier: GPL-3.0-only
// The left sidebar: everything to choose from (Ugo, 2026-12-23). The open set's songs, all the sets, the FM-1 they go to, the
// library (songs and clips, Ugo, 2026-12-28), settings: one block hanging from the top, each part as tall as what's in it, folded whole or by section, scrolling as one
// (Ugo, 2026-12-27: "The sections in the side menu should be together as a block, no hidden scroll").
import { takesLive, toggleLive } from "../engine/device.js";
import { hint, useDrag } from "../engine/drag.js";
import { openKeys } from "../engine/lanes.js";
import { showPage } from "../engine/panel.js";
import { lay, side } from "../engine/side.js";
import { waiting } from "../engine/slots.js";
import { st, useStudio } from "../engine/state.js";
import { openWindow } from "../engine/windows.js";
import { Btn, cn, Row } from "./bits.jsx";
import { Clips } from "./Clips.jsx";
import { Fm1 } from "./Fm1.jsx";
import { Head, RailItem } from "./Section.jsx";
import { Sets } from "./Sets.jsx";
import { SetSongs, Songs } from "./Songs.jsx";

const SITE = "https://ugobriasco.github.io/bln-1/";
function Rail() {
  const n = waiting().length;
  const open = (k, title, tip, mark) => <RailItem title={title} tip={tip} mark={mark} onClick={() => lay({ slim: false, [k]: true })} />;
  return (
    <aside aria-label="Sidebar, folded" className="flex w-9 shrink-0 flex-col border-r border-rule">
      <button type="button" aria-label="Open the sidebar" title="Open the sidebar" onClick={() => lay({ slim: false })} className="h-[26px] border-b border-rule text-muted">»</button>
      {open("set", "Set", st.set ? st.set.name || st.item.name : "Nothing open")}{open("sets", "Sets", `${st.lib.length} sets`)}
      {open("fm", "FM-1", !st.dev ? "Not connected" : n ? `${n} waiting for Sync` : "Connected", !st.dev ? "bg-[#77756f]" : n ? "bg-accent" : "bg-good")}
      {open("lib", "Library", `${st.songs.length} songs, ${st.clips.length} clips`)}
    </aside>
  );
}
function Ghost() {                                  // what's dragged, by the pointer
  const drag = useDrag();
  return drag && <div style={{ left: drag.x + 14, top: drag.y + 10 }} className="pointer-events-none fixed z-50 bg-accent px-2.5 py-1 leading-snug text-[#111] shadow-[0_8px_24px_rgba(0,0,0,.5)]"><b className="text-[13px]">{drag.name}</b><div className="text-[11px]">{hint(drag)}</div></div>;
}
function OpenSet() {                              // (in sight while a song or a clip is dragged up from the library, however far down that is)
  const drag = useDrag(), stay = drag && (drag.o.at === "song" || drag.o.at === "clip");
  return (
    <div className={cn("shrink-0 bg-ground", stay && "sticky top-0 z-10 shadow-[0_8px_24px_rgba(0,0,0,.6)]")}>
      <Head k="set" title="Set" name={<span id="open-name" className="min-w-0 truncate text-[13px] normal-case tracking-normal text-[#ff7a47]">{st.set ? st.set.name || st.item.name : "nothing open"}</span>} />
      {side.set && <SetSongs />}
    </div>
  );
}
function Library() {                              // (a lane dragged: its clips open for it)
  const drag = useDrag(), lane = drag && drag.o.at === "lane", open = side.lib || lane;
  return <><Head k="lib" title="Library" open={open} />{open && <><Songs /><Clips /></>}</>;
}
export function Sidebar() {
  useStudio();
  if (side.slim) return <Rail />;
  const old = st.dev && !takesLive();
  return (
    <aside aria-label="Sets, FM-1, library, settings" data-scroll="" className="flex w-[264px] shrink-0 flex-col overflow-x-hidden overflow-y-scroll border-r border-rule [scrollbar-color:#8d8a83_#1d1d1c]">
      <Btn title="Fold the sidebar" onClick={() => lay({ slim: true })} className="h-[26px] shrink-0 border-0 border-b text-left font-normal tracking-[.06em] text-muted">« Fold</Btn>
      <OpenSet />
      <Sets />
      <Fm1 />
      <Library />
      <Head k="settings" title="Settings" />
      {side.settings && <Row className="shrink-0 border-b border-rule px-2.5 pb-3 pt-2">
        <Btn id="live" aria-pressed={st.live} disabled={!takesLive()} onClick={toggleLive} title={old ? "Live needs BLN-1 0.1.0.5 or newer on the FM-1"
          : "Live: the song playing on the FM-1 takes this one, then every change you make (sounds, levels, steps, keys). Mute and solo stay in BLN Studio."}>Live</Btn>
        <Btn title="Tune, MIDI, Pages, Values, Lights: GLO's second page, on the panel" onClick={() => showPage("Setup")}>Setup page</Btn>
        <Btn title="The sound keys U1-U3 and the Wail, all their knobs at once" onClick={openKeys}>Sound keys</Btn>
        <Btn id="lib-folder" title={`Your sets, songs and clips are files here: ${st.libDir}`} onClick={() => window.disk.show()}>Library folder</Btn>
        <Btn id="about" title="The app's version and its updates" onClick={() => openWindow("about")}>About BLN Studio</Btn></Row>}
      <Head k="site" title="BLN-1 site" />
      {side.site && <div className="flex shrink-0 flex-wrap gap-x-3 gap-y-0.5 border-b border-rule px-2.5 pb-3 pt-2">
        {["Emulator", "Install", "Sets", "Sounds", "Manual", "Guide"].map((x) => <a key={x} href={`${SITE}${{ Emulator: "emu" }[x] || x.toLowerCase()}/`} target="_blank" rel="noreferrer" className="underline decoration-accent decoration-2 underline-offset-3 hover:text-accent">{x}</a>)}</div>}
      <Ghost />
    </aside>
  );
}
