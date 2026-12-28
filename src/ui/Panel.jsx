// SPDX-License-Identifier: GPL-3.0-only
// The FM-1 without its screen (Ugo, 2026-12-23): its knobs, 12 buttons and 27 keys, each with what it does on the page shown.
// What they do: src/studio/panel.js; what follows a turn or a press: src/engine/panel.js.
import { dongles } from "../engine/device.js";
import { ctx, fourKnobs, heldName, inUse, keyDown, keyUp, leftKnobs, letGoHeld, octaveOf, padClick, padDown, padUp, pressOctave, showPage, turnPage } from "../engine/panel.js";
import { toggleRemote } from "../engine/remote.js";
import { recHere } from "../engine/emulator.js";
import { piece, st, useStudio } from "../engine/state.js";
import { showFm1 } from "../engine/side.js";
import * as N from "../studio/panel.js";
import { cn } from "./bits.jsx";
import { Dial } from "./Knob.jsx";

const ACC = "text-accent";
// being pressed or turned, here or on the FM-1 (Ugo, 2026-12-27)
const PRESSED = "translate-y-px border-[#eafff2] bg-good text-[#0c1a11] shadow-[0_0_0_2px_rgba(95,211,138,.45),0_0_14px_rgba(95,211,138,.7)]", TURNED = "shadow-[0_0_0_3px_#5fd38a,0_0_14px_rgba(95,211,138,.7)]";
function Pager() {
  const pn = st.pn, b = N.buttonOf(pn.page), held = heldName();
  const tab = "h-[30px] shrink-0 whitespace-nowrap px-2.5 text-[12px] font-semibold tracking-[.02em] text-muted hover:text-ink";
  return (
    <div className="flex h-[30px] items-stretch overflow-hidden">
      <button type="button" title="The page before" aria-label="The page before" onClick={() => turnPage(-1)} className={cn(tab, "w-7 px-0 text-ink")}>‹</button>
      <span className={cn("min-w-12 self-center pl-1 pr-2 text-right font-bold tracking-[.08em]", ACC)}>{b}</span>
      <div role="tablist" aria-label={`${b}'s pages`} className="flex min-w-0 overflow-x-auto [scrollbar-width:none]">
        {N.BUTTONS[b].pages.map((x) => <button key={x} type="button" role="tab" aria-selected={x === pn.page} title={N.ALL.has(x) ? `${x}: on the FM-1 only with Pages on All (GLO, Setup)` : x} onClick={() => showPage(x)}
          className={cn(tab, "aria-selected:text-ink aria-selected:shadow-[inset_0_-2px_var(--color-accent)]")}>{x}{N.ALL.has(x) && " ·"}</button>)}
      </div>
      {held && <button type="button" title="Let go: back to the page's knobs" onClick={letGoHeld} className={cn(tab, "bg-ink text-[#111] hover:text-[#111]")}>{held} ✕</button>}
      <button type="button" title="The next page" aria-label="The next page" onClick={() => turnPage(1)} className={cn(tab, "w-7 px-0 text-ink")}>›</button>
      <span id="pn-said" title="What BLN-1's screen says" className="ml-auto min-w-0 self-center truncate px-2 text-[11px]">{pn.said}</span>
      {st.dev && <button id="pn-remote" type="button" aria-pressed={pn.remote} onClick={toggleRemote} title={dongles() ? "On: the FM-1 is silent and all its buttons, knobs and keys control the Studio only; its own songs stay as they are. Off: it is itself again" : "On: the FM-1's own KNOB 1-4 turn these four. Off: they turn BLN-1's. (Update the FM-1's BLN-1 to control everything here with it)"}
        className="h-5 shrink-0 self-center border border-rule px-2.5 text-[10px] font-semibold aria-pressed:border-good aria-pressed:bg-good aria-pressed:text-[#111]">{dongles() ? "FM-1 controls Studio" : "FM-1 knobs"}</button>}
    </div>
  );
}

// a knob of the FM-1's: its name there, what it is on this page; a place to go to; or nothing
function HwKnob({ name, id, k, big }) {
  const turn = !!k && inUse(id);
  const size = big ? "[--s:48px] low:[--s:38px]" : "[--s:38px] low:[--s:32px]", label = cn("max-w-full truncate leading-[1.35] text-[#d2cfc8]", big ? "text-[12px] font-semibold text-white" : "text-[11px]", turn && "text-good");
  const value = cn("whitespace-nowrap font-semibold leading-[1.35] text-white", big ? "text-[13px] text-[#ff9a70]" : "text-[11px]", turn && "text-good");
  return (
    <div data-turn={turn || undefined} className="flex min-w-0 flex-col items-center gap-px">
      <span className="font-display text-[9px] font-semibold leading-[1.3] tracking-[.1em] text-[#a8a6a0]">{name}</span>
      {!k ? <><div className={cn("size-(--s) rounded-full border-2 border-[#17181a] bg-[#1f2124] opacity-35", size)} /><span className={label}>·</span><span className={value}>&nbsp;</span></>
        : k.go ? <><button type="button" title={k.help} aria-label={`${k.label}: ${k.help}`} onClick={showFm1} className={cn("size-(--s) rounded-full border-2 border-dashed border-[#6b6e73] bg-[#1f2124] text-[16px]", size)}>▸</button><span className={label}>{k.label}</span><span className={value}>on the FM-1</span></>
        : <><Dial k={k} size={cn(size, turn && TURNED)} hardware /><span className={label}>{k.label}</span><span className={value}>{k.text(k.get())}</span></>}
    </div>
  );
}
const PAD = "flex h-8 flex-col items-center justify-center rounded-md border border-[#4a4d52] bg-[#2e3135] px-0.5 text-[11px] font-semibold uppercase leading-[1.15] tracking-[.06em] text-[#e8e8ea] enabled:hover:border-ink disabled:opacity-40 low:h-[27px]";
const PAD_HELP = { PLAY: "Play / stop", REC: "Dub hold: the echo repeats what it holds; held, only while held", EDIT: "Chords, Walk; held: the next chord", GLO: "Set, Setup; held: save" };
function Pad({ n }) {
  const d = N.BUTTONS[n], loop = n === "REC" && recHere(), on = n === N.buttonOf(st.pn.page) || (n === "PLAY" && st.playing) || (n === "REC" && (loop ? !!st.listening : st.emuOn && !!st.emuRec)), press = inUse(n);
  return (
    <button type="button" data-pad={n} data-press={press || undefined} title={loop ? "Listens to what you play; again: that's the song's loop. Held: the loop deleted" : PAD_HELP[n] || d.pages.join(", ")} onClick={(e) => padClick(n, !e.detail)}
      onPointerDown={() => padDown(n)} onPointerUp={() => padUp(n)} onPointerLeave={() => padUp(n)} onPointerCancel={() => padUp(n)} className={cn(PAD, on && "border-accent bg-accent text-[#111]", press && PRESSED)}>
      {n}<small className={cn("text-[9px] font-normal normal-case tracking-normal text-muted", (on || press) && "text-[#111]")}>{d ? d.about : n === "PLAY" ? "stop" : loop ? (st.listening ? "listening" : "loop") : "hold"}</small></button>
  );
}
function Octave() {
  const o = octaveOf(), b = (n, dir) => <button type="button" data-pad={n} data-press={inUse(n) || undefined} disabled={!o} title={o ? `${o.what} ${dir}` : "Nothing on this page"} onClick={() => pressOctave(n)} className={cn(PAD, "h-6 low:h-6", inUse(n) && PRESSED)}>{n.replace("-", "−")}</button>;
  return <div className="col-span-full grid grid-cols-[1fr_auto_1fr] items-center gap-1.5 rounded-[9px] bg-well p-[5px]">{b("OCT-", "down")}<span className="min-w-[3.6em] text-center text-[10px] text-muted">{o ? (o.text ? o.text() : o.what) : ""}</span>{b("OCT+", "up")}</div>;
}

function Key({ i, k, lit, black, style }) {
  const press = st.pn.down.has(i) || inUse(i);
  // the keyboard, a screen reader: a short press. A pointer's own click is told by its detail
  const click = (e) => { if (e.detail) return; const shift = e.shiftKey; keyDown(i, false); setTimeout(() => keyUp(i, shift), 120); };
  return (
    <button type="button" data-k={i} data-press={press || undefined} data-lit={lit || undefined} title={k.help} aria-label={k.help} aria-pressed={lit} style={style} onClick={click}
      onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); keyDown(i, e.shiftKey); }} onPointerUp={(e) => keyUp(i, e.shiftKey)} onPointerCancel={() => keyUp(i, false, true)} onLostPointerCapture={() => keyUp(i, false, true)}
      className={cn("min-w-0 touch-none overflow-hidden rounded-[10px] border-2 border-transparent bg-[#d9dadc] px-px font-key text-[11.5px] font-semibold leading-[1.05] text-[#1a1a1a] hover:border-[#111]", black ? "absolute top-0 h-[38px] w-[5.7%] bg-[#b4b6ba] low:h-7" : "mx-[7%] h-[50px] low:h-[38px]",
        lit && (black ? "bg-[#22b8a6]" : "bg-[#ff8a4c]"), k.acc && "shadow-[inset_0_0_0_3px_#fff]", k.root && "border-white", press && PRESSED)}>{k.label}</button>
  );
}
function Keys() {
  const page = st.pn.page, ks = N.keys(ctx, page), emu = ["desk", "synth"].includes(N.keysMode(page));
  const lit = (i) => (emu ? !!(st.emuKeys >>> i & 1) : !!ks[i].lit);
  return (
    <div className="relative mt-2.5 rounded-[10px] bg-well px-2 pb-[9px] pt-2 low:mt-1.5 low:py-1.5">
      <div className="relative mb-1.5 h-[38px] low:mb-1 low:h-7">{N.BLACK.map((i, n) => <Key key={i} i={i} k={ks[i]} lit={lit(i)} black style={{ left: `calc(${(N.BLACK_AFTER[n] + 1) / 16 * 100}% - 2.85%)` }} />)}</div>
      <div className="grid grid-cols-16">{N.WHITE.map((i) => <Key key={i} i={i} k={ks[i]} lit={lit(i)} />)}</div>
    </div>
  );
}
export function Panel() {
  useStudio();
  if (!piece()) return null;
  const left = leftKnobs(), four = fourKnobs();
  return (
    <section id="panel" aria-label="The BLN-1's panel" className="shrink-0 border-t-2 border-accent bg-bar px-3 pb-2.5">
      <Pager />
      <div className="mx-auto max-w-[1100px] rounded-[14px] bg-case px-3.5 pb-3 pt-2.5 low:px-3 low:pb-2 low:pt-1.5">
        <div className="grid grid-cols-[minmax(150px,3fr)_minmax(0,7fr)] items-stretch gap-4">
          <div className="grid grid-cols-2 content-between gap-x-1.5 gap-y-1">{["MASTER", "SELECT", "PRESETS", "ALGORITHM"].map((n, i) => <HwKnob key={n} name={n} id={`K${i}`} k={left[i]} />)}<Octave /></div>
          <div>
            <div id="pn-knobs" className="mb-2 grid grid-cols-4 gap-1.5">{four.map((k, i) => <HwKnob key={i} name={`KNOB ${i + 1}`} id={`K${i + 4}`} k={k} big />)}</div>
            <div id="pn-pads" className="grid grid-cols-6 gap-[5px] rounded-[9px] bg-well p-1.5">{N.ROWS.flat().map((n) => <Pad key={n} n={n} />)}</div>
          </div>
        </div>
        <Keys />
      </div>
    </section>
  );
}
