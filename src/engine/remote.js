// SPDX-License-Identifier: GPL-3.0-only
// The FM-1's own controls, asked for every 40 ms while it's connected:
//  - REMOTE (setwire.c): with an instrument's or the sound-keys window open, its KNOB 1-4 turn that window's four knobs and
//    its keys play the instrument. An older BLN-1 (0.1.0) refuses it: off till the next Connect;
//  - MIRROR (Ugo, 2026-12-27: "all knobs and keys, so that the actions on the fm1 are mirrored in studio"): what's done on it
//    is done here too: its page, the slot, lane, bar and step it is on, every value turned (as it stands there), the song,
//    PLAY, REC, OCT, saving, and its keys. The state is absolute, so nothing drifts; what differed before stays till it's
//    touched. The emulator, when on, gets the mutes, solos, moves and effects as a state, and the keys that start something
//    as presses (N.DESK_RAW, the Play pages' keys).
import { SetError } from "../bln1/bln1sets.js";
import * as M from "../studio/model.js";
import * as N from "../studio/panel.js";
import { BIT, btn, dontPlay, key, playStop, post, press, whenEmu } from "./emulator.js";
import { mirrors, request, whenConnected } from "./device.js";
import { instKnobs, play } from "./instrument.js";
import { nudge, sirenKnobs } from "./knob.js";
import { openPiece, save } from "./library.js";
import { ctx, fourKnobs, quick, sendLive, setMaster, showPage, synth, synthMuteIs, whenViewed } from "./panel.js";
import { bump, edited, say, sleep, st } from "./state.js";
import { fitBar, instrumentOf } from "./tracks.js";

const REMOTE = 0x40, MIRROR = 0x42;
function remoteKnobs() {                           // the four the FM-1's KNOB 1-4 turn (null: they turn BLN-1's)
  if (st.open.inst) return instKnobs().map((x) => x.knob);
  if (st.open.keys && st.set && st.set.glob) return sirenKnobs(st.key);
  return st.pn.remote && st.set && !mirrors() ? fourKnobs().map((k) => (k && !k.go ? k : null)) : null;   // (an older BLN-1: KNOB 1-4 alone)
}
function shown(on) { if (on !== st.remoteShown) { st.remoteShown = on; bump(); } }

async function askRemote(knobs, ins) {
  const a = await request(REMOTE, [knobs ? 1 : 0, ins], 1);
  st.remoteOk = a.cmd === REMOTE;
  if (!st.remoteOk) return;
  if (knobs) a.body.slice(0, 4).forEach((b, k) => { if (b !== 64 && knobs[k]) nudge(knobs[k], b - 64); });
  const n = a.body.length > 5 ? a.body[4] : 0;     // (BLN-1 after 0.1.0.5: its keys, the sixteenth playing)
  if (a.body.length > 5 + 2 * n) { st.fmStep = a.body[5 + 2 * n]; st.fmT = performance.now(); }
  for (let i = 0; i < n && ins; i++) { const kb = a.body[5 + 2 * i]; play((kb & 0x7f) - 12, !!(kb & 0x80), a.body[6 + 2 * i]); }
}
async function askMirror(on) {
  const a = await request(MIRROR, [on ? 1 : 0]), m = on && a.cmd === MIRROR ? N.readMirror(a.body) : null;
  if (m) mirrorApply(m);
}
export async function remoteLoop() {
  if (st.polling) return;
  st.polling = true;
  try {
    let was = false, wasFull = false;              // (asked before: told once that it's over)
    for (;;) {
      const knobs = st.dev && st.remoteOk !== false ? remoteKnobs() : null, full = mirrors() && st.pn.remote && !!st.set;
      if (!knobs && !was && !full && !wasFull) break;
      if (!st.devOp) {
        const ins = knobs && st.open.inst ? instrumentOf(st.track) + 1 : 0;   // (the window's instrument: the FM-1's keys play it)
        st.pollP = Promise.resolve(st.pollP).then(async () => {
          if (knobs || was) await askRemote(knobs, ins);
          if (full || wasFull) await askMirror(full);
        }).catch((e) => { if (!(e instanceof SetError)) console.error(e); });
        await st.pollP;
        was = !!knobs; wasFull = full;
        if (!full) mirrorEnd();
        shown(was && !!st.remoteOk);
        if (!knobs && !full) break;
      }
      await sleep(40);
    }
  } finally { st.polling = false; shown(false); mirrorEnd(); }
}
whenConnected(remoteLoop);
export function toggleMirror() { st.pn.remote = !st.pn.remote; bump(); remoteLoop(); }

// ---------------------------------------------------------------- the mirror
export const mir = { last: null, place: "", master: -1, sent: "", held: new Set(), at: {}, down: {} };
function mirrorEnd() {
  if (!mir.last) return;
  mir.last = null; mir.place = ""; mir.master = -1; mir.sent = "";
  for (const k of [...mir.held]) mirrorKey(k, false);
  btn(BIT.REC, false);
  st.fmDown = { btn: 0, keys: 0 };
  bump();
}
function mirrorKey(k, down) {                      // a key to the emulator, down 80 ms at least (a press shorter than it looks)
  clearTimeout(mir.at[k]?.t);
  if (down) { mir.held.add(k); mir.at[k] = { from: performance.now() }; key(k, true); return; }
  mir.held.delete(k);
  mir.at[k] = { ...mir.at[k], t: setTimeout(() => key(k, false), Math.max(0, 80 - (performance.now() - (mir.at[k]?.from ?? 0)))) };
}
function mirrorEmu() {                             // the mutes, solos, moves, effects, dub hold, Lock and octave
  const m = mir.last;
  if (!m || !st.emuOn || !st.emuMirror || !st.set) return;
  const s = { type: "mirror", mutes: m.mutes, solo: m.solo, moves: m.moves, pfx: m.pfx, flags: m.flags, oct: m.oct, drop: (st.set.glob ? st.set.glob.values : 0) >> 2 & 3 }, is = JSON.stringify(s);
  if (is === mir.sent) return;
  mir.sent = is; post(s);
  if (m.synthMuted !== synth.muted) synthMuteIs(m.synthMuted);
}
whenViewed(() => { mir.sent = ""; mirrorEmu(); });
whenEmu("ready", mirrorEmu);
whenEmu("off", () => { mir.sent = ""; mir.held.clear(); mir.at = {}; });
async function combo(bits, ms) {                   // buttons held together, the last pressed last
  if (!st.emuOn) return;
  for (const b of bits) { btn(b, true); await sleep(50); }
  await sleep(ms);
  for (const b of [...bits].reverse()) btn(b, false);
}
function mirrorApply(m) {
  const was = mir.last, at = N.mirrorPlace(m);
  mir.last = m;
  st.fmStep = m.beat; st.fmT = performance.now();
  if (was && m.piece !== was.piece) openPiece(m.piece);
  // the page, and where on it; also when something is touched there while the Studio shows another
  const touched = m.values.length || m.events.length, place = JSON.stringify([m.view, m.part, m.slot, m.lane, m.step, m.bar]), moved = place !== mir.place;
  if (at && (moved || (touched && st.pn.page !== at.page))) {
    if (st.slot !== m.slot) { st.slot = m.slot; st.held = []; }
    st.bar = m.bar; fitBar(); st.pn.lane = m.lane;
    if (st.pn.page !== at.page) showPage(at.page);
    st.pn.strip = at.strip; st.pn.step = at.step;
  }
  mir.place = place;
  // the values
  let kept = false;
  for (const [i, v] of m.values) {
    const what = N.mirrorValue(ctx, i, v);
    if (what === "set") {
      kept = true;
      if (st.sent && (i < 0x4000 || i >= 0x8000)) st.sent.set(i, v);   // (Live: the FM-1 has it)
      if (i < 0x4000) quick(i, v, M.info(i));
    } else if (what) sendLive(what);
  }
  if (kept) edited();
  mirrorEvents(m, was, at);
  mirrorEmu();
  // PLAY: here as there, once it changes (Live: the FM-1 is the sound, so BLN-1 here is not switched on for it)
  if (was && m.playing !== was.playing) {
    if (m.playing !== (st.emuOn && st.playing)) { if (st.emuOn || !st.live) playStop(); }
    else if (!m.playing) dontPlay();               // (stopped while BLN-1 here was still switching on)
  }
  // MASTER: the volume here, once it's turned (its reading trembles by one)
  if (mir.master < 0) mir.master = m.master;
  else if (Math.abs(m.master - mir.master) > 1 || (m.master !== mir.master && (m.master === 0 || m.master === 64))) { mir.master = m.master; setMaster(m.master); }
  st.fmDown = { btn: m.btn, keys: m.keys };
  if (!was || touched || moved || m.btn !== was.btn || m.keys !== was.keys || m.litKeys !== was.litKeys) bump();
}
function mirrorEvents(m, was, at) {                // the presses, in their order
  let btns = was ? was.btn : m.btn, keys = was ? was.keys : m.keys;
  const synthPage = /^Play( \d)?$/.test(at ? at.page : ""), desk = m.perf && !synthPage;
  for (const e of m.events) {
    if (e.did === "saved") save();
    else if (e.did === "reset") say("The FM-1's song is back to its preset. The song here is kept as it is.");
    else if (e.btn) {
      const bit = BIT[e.btn], held = performance.now() - (mir.down[e.btn] ?? performance.now());
      btns = e.down ? btns | 1 << bit : btns & ~(1 << bit);
      if (e.down) mir.down[e.btn] = performance.now();
      if (e.btn === "PLAY" && e.down && btns >> BIT.HOME & 1) combo([BIT.HOME, BIT.PLAY], 60);   // (the outro)
      if (e.btn === "EDIT" && !e.down && held >= 480) press(BIT.EDIT, held < 1480 ? 650 : 1650);   // (the next chord; new chords)
      if (e.btn === "REC" && st.emuOn && (synthPage || !e.down)) {   // (the Play pages' loop; elsewhere dub hold is in the state)
        if (e.down) btn(BIT.REC, true); else setTimeout(() => btn(BIT.REC, false), Math.max(0, 80 - held));
      }
    } else if (e.key !== undefined && !st.open.inst) {
      keys = e.down ? keys | 1 << e.key : keys & ~(1 << e.key);
      const w = N.WHITE.indexOf(e.key), raw = synthPage || (desk && (N.DESK_RAW.has(e.key) || (keys >>> N.BLACK[5] & 1 && w >= 0 && w < 4)));
      if (e.down ? raw && st.emuOn : mir.held.has(e.key)) mirrorKey(e.key, e.down);
    }
  }
}
