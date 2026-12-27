// SPDX-License-Identifier: GPL-3.0-only
// The left sidebar: everything to choose from (Ugo, 2026-12-23). The set and its songs, the library, the FM-1, settings.
import { useState } from "react";
import { connect, takesLive, toggleLive } from "../engine/device.js";
import { openKeys } from "../engine/lanes.js";
import { fork, importFiles, openItem, openPiece, remove, renamePiece, renameSet } from "../engine/library.js";
import { showPage } from "../engine/panel.js";
import { bump, st, useStudio } from "../engine/state.js";
import { openWindow } from "../engine/windows.js";
import { describe } from "../bln1/bln1sets.js";
import * as M from "../studio/model.js";
import { Btn, Cap, cn, Row } from "./bits.jsx";
import { Frames, useStorage } from "./Storage.jsx";

const SITE = "https://ugobriasco.github.io/bln-1/";
const Group = ({ title, open = true, children }) => (
  <details open={open} className="group border-b border-rule">
    <summary className="flex cursor-pointer justify-between bg-bar px-2.5 py-[7px] text-[11px] font-semibold uppercase tracking-[.14em] after:text-muted after:content-['+'] group-open:after:content-['–']">{title}</summary>
    <div className="px-2.5 pb-3 pt-2">{children}</div>
  </details>
);
const bpm = (p) => M.show(M.PAR.TEMPO, p.par[M.PAR.TEMPO]);

function SongName({ k, name, onDone }) {            // a song's name, edited in place: 12 characters, the FM-1's
  const [text, setText] = useState(name);
  const keys = (e) => { if (e.key === "Enter") e.currentTarget.blur(); else if (e.key === "Escape") onDone(); };
  return <input autoFocus onFocus={(e) => e.target.select()} value={text} maxLength={12} aria-label={`Song ${k + 1}'s name`} onChange={(e) => setText(e.target.value)} onKeyDown={keys}
    onBlur={() => { renamePiece(k, text); onDone(); }} className="h-[25px] w-full border border-accent bg-ground px-2 tracking-[.04em] outline-none" />;
}
function Songs() {
  const [renaming, setRenaming] = useState(-1), ps = st.set ? st.set.pieces : [];
  return (
    <>
      <div className="text-[10px] text-muted">{ps.length > 0 && `${ps.length} song${ps.length > 1 ? "s" : ""} · ${bpm(ps[0])} → ${bpm(ps[ps.length - 1])} BPM`}</div>
      <div id="timeline" role="tablist" aria-label="The set's songs" aria-orientation="vertical" className="mt-1.5 flex flex-col gap-px">
        {ps.map((p, k) => (k === renaming ? <SongName key={k} k={k} name={p.name || ""} onDone={() => setRenaming(-1)} /> : (
          <div key={k} className="group/song relative">
            <Btn role="tab" aria-selected={k === st.piece} title={`${p.name || "song " + (k + 1)} · ${bpm(p)} BPM · double-click: rename`} onClick={() => openPiece(k)} onDoubleClick={() => setRenaming(k)}
              className="flex h-[25px] w-full items-center gap-2 border-0 bg-[#1d1d1c] px-2 text-left tracking-[.04em]">
              <span className="w-[1.2em] opacity-60">{k + 1}</span><span className="flex-1 truncate">{p.name || "song"}</span><span className="font-normal opacity-70">{bpm(p)}</span></Btn>
            {k === st.piece && <button type="button" aria-label="Rename this song" title="Rename this song" onClick={() => setRenaming(k)} className="absolute right-9 top-0.5 text-[#111]">✎</button>}
          </div>)))}
      </div>
    </>
  );
}

const about = new WeakMap();                       // (a library item's line: read once)
function aboutOf(it) {
  if (it.about) return it.about;
  if (!about.has(it)) {
    let s = it.origin;
    try { s = `${describe(it.bytes).pieces.length} pieces · ${(it.bytes.length / 1024).toFixed(1)} KB · ${it.origin}`; } catch { /* its origin alone */ }
    about.set(it, s);
  }
  return about.get(it);
}
function Item({ it }) {
  const cur = st.item && st.item.id === it.id, small = "h-[22px] px-[5px] text-[9px] tracking-[.04em]";
  return (
    <div className={cn("flex items-center justify-between gap-1 border-b border-[#262625] p-1", cur && "bg-[#1f1a17] shadow-[inset_3px_0_var(--color-accent)]")}>
      <div className="min-w-0 pl-[3px] leading-[1.35]"><div className="truncate font-semibold">{it.name}</div><div className="truncate text-[10px] text-muted" title={aboutOf(it)}>{aboutOf(it)}</div></div>
      <div className="flex gap-[3px]">
        <Btn className={small} title={`Open “${it.name}”`} onClick={() => openItem(it)}>Open</Btn>
        <Btn className={small} title={`Start your own set from “${it.name}”`} onClick={() => fork(it)}>Fork</Btn>
        {!it.id.startsWith("ready:") && <Btn className={small} aria-label={`Delete ${it.name}`} title="Delete" onClick={() => remove(it)}>✕</Btn>}
      </div>
    </div>
  );
}
function Library() {
  return (
    <>
      <Cap className="mb-[3px] block">My sets</Cap>
      {st.lib.length ? st.lib.map((it) => <Item key={it.id} it={it} />) : <p className="my-1 text-muted">Fork a ready-made set to start.</p>}
      <label className="mb-1.5 mt-2 inline-block cursor-pointer border border-rule px-2 py-[3px] text-[10px] uppercase leading-normal tracking-[.14em] text-muted hover:border-ink" title=".bln1 files, one or many: what the web Studio's Download gave you too">Import sets
        <input id="import" type="file" accept=".bln1,.dub1" multiple hidden onChange={(e) => { const files = [...e.target.files]; e.target.value = ""; importFiles(files); }} /></label>
      <Cap className="mb-[3px] mt-1 block">Ready-made</Cap>
      {st.readyFailed ? <p className="text-muted">The ready-made sets could not be loaded.</p> : st.ready.map((it) => <Item key={it.id} it={it} />)}
    </>
  );
}
function Fm1() {
  const s = useStorage(), old = st.dev && !takesLive();
  return (
    <>
      <Row><Btn id="dev-connect" onClick={connect}>Connect</Btn>
        <Btn id="live" aria-pressed={st.live} disabled={!takesLive()} onClick={toggleLive} title={old ? "Live needs BLN-1 0.1.0.5 or newer on the FM-1"
          : "Live: the song playing on the FM-1 takes this one, then every change you make (sounds, levels, steps, keys). Mute and solo stay in BLN Studio."}>Live</Btn></Row>
      <Cap className="mb-[3px] mt-2 block">Its sets</Cap>
      <Row className="gap-[3px]">{s.sets.map((x) => <Btn key={x.index} onClick={() => openWindow("fm1")} title={`Set ${x.index + 1}${x.length ? ": " + (x.name || "(no name)") : ""}`}
        className={cn("h-6 px-[7px] text-[10px] font-normal text-muted", x.length > 0 && "text-ink")}>{x.index + 1}{x.length > 0 && ` ${x.name || "set"}`}</Btn>)}</Row>
      <Frames frames={s.frames} className="my-2 w-40" />
      <Btn onClick={() => openWindow("fm1")}>Send, load, read ▸</Btn>
    </>
  );
}
export function Sidebar() {
  useStudio();
  const folded = st.libFolded, fold = () => { st.libFolded = !folded; bump(); };
  return (
    <aside aria-label="Sets, library, FM-1, settings" className={cn("shrink-0 overflow-x-hidden overflow-y-auto border-r border-rule", folded ? "w-9" : "w-[236px] narrow:w-[210px]")}>
      <Btn aria-expanded={!folded} title="Fold the sidebar" onClick={fold} className="h-[26px] w-full border-0 border-b text-left text-muted">{folded ? "»" : "« Fold"}</Btn>
      {folded ? <Cap className="mx-auto mt-2.5 block rotate-180 [writing-mode:vertical-rl]">Sets · library · FM-1</Cap> : (
        <>
          <Group title="Set">
            <div className="flex items-center gap-1 text-[14px]"><b id="open-name" className="min-w-0 flex-1 truncate">{st.set ? st.set.name || st.item.name : "nothing open"}</b>
              <button type="button" aria-label="Rename the set" title="Rename the set" disabled={!st.set} onClick={renameSet} className="w-6 text-[11px]">✎</button></div>
            <Songs />
          </Group>
          <Group title="Library"><Library /></Group>
          <Group title="FM-1"><Fm1 /></Group>
          <Group title="Settings" open={false}><Row>
            <Btn title="Tune, MIDI, Pages, Values, Lights: GLO's second page, on the panel" onClick={() => showPage("Setup")}>Setup page</Btn>
            <Btn title="The sound keys U1-U3 and the Wail, all their knobs at once" onClick={openKeys}>Sound keys</Btn></Row></Group>
          <Group title="BLN-1 site" open={false}><div className="flex flex-wrap gap-x-3 gap-y-0.5">
            {["Emulator", "Install", "Sets", "Sounds", "Manual", "Guide"].map((x) => <a key={x} href={`${SITE}${{ Emulator: "emu" }[x] || x.toLowerCase()}/`} target="_blank" rel="noreferrer" className="underline decoration-accent decoration-2 underline-offset-3 hover:text-accent">{x}</a>)}</div></Group>
        </>
      )}
    </aside>
  );
}
