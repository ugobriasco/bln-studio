// SPDX-License-Identifier: GPL-3.0-only
// The FM-1's own controls, asked for every 40 ms while it's connected:
//  - DONGLE (setwire.c; Ugo, 2026-12-27: "in dongle mode the device shall not play its own music or change its state at all ...
//    it needs to control studio only"): the FM-1 is stopped, silent and does nothing of its own; it says what's pressed, held
//    and turned. That goes to BLN-1 here (the emulator, the same firmware, so every press, hold and turn means what it does on
//    an FM-1), and what it did comes back with each frame (N.readMirror) and is done in the set and on the panel. The
//    FM-1's lights are the emulator's, its screen what the emulator plays: the bars to come and the spectrum, the splash
//    while it's stopped (N.dongleAsk);
//  - REMOTE, with an older BLN-1 or with that switched off: with an instrument's or the sound-keys window open, KNOB 1-4 turn
//    that window's four knobs and the keys play the instrument. A BLN-1 that refuses it (0.1.0): off till the next Connect.
import { SetError } from "../bln1/bln1sets.js";
import * as N from "../studio/panel.js";
import { BIT, emuOn, fm, hearSoon, playPressed, post, recHere, sendBtns, sendKeys, waitForPlay, whenEmu } from "./emulator.js";
import { dongles, request, toggleLive, whenConnected } from "./device.js";
import { instKnobs, play } from "./instrument.js";
import { nudge, sirenKnobs } from "./knob.js";
import { openPiece, save } from "./library.js";
import { recDown, recUp } from "./loop.js";
import { ctx, emuFollow, emuPage, flash, fourKnobs, place, pressed, setMaster, showPage, synth, synthMuteIs } from "./panel.js";
import { bump, edited, say, sleep, st } from "./state.js";
import { fitBar, instrumentOf } from "./tracks.js";

const REMOTE = 0x40, DONGLE = 0x42;
function remoteKnobs() {                           // the four the FM-1's KNOB 1-4 turn (null: they turn BLN-1's)
  if (st.open.inst) return instKnobs().map((x) => x.knob);
  if (st.open.keys && st.set && st.set.glob) return sirenKnobs(st.key);
  return st.pn.remote && st.set && !dongles() ? fourKnobs().map((k) => (k && !k.go ? k : null)) : null;   // (an older BLN-1: KNOB 1-4 alone)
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
async function askDongle(on) {
  const a = await request(DONGLE, on ? N.dongleAsk(st.btn | (st.listening ? 1 << BIT.REC : 0), st.emuKeys, dg.show) : [0]), d = on && a.cmd === DONGLE ? N.readDongle(a.body) : null;
  if (d) dg.run = dg.run.then(() => dongleDo(d)).catch((e) => console.error(e));
}
export async function remoteLoop() {
  if (st.polling) return;
  st.polling = true;
  try {
    let was = false, wasFull = false;              // (asked before: told once that it's over)
    for (;;) {
      const full = dongles() && st.pn.remote && !!st.set, knobs = !full && st.dev && st.remoteOk !== false ? remoteKnobs() : null;
      if (full && !wasFull) dongleStart();
      if (!knobs && !was && !full && !wasFull) break;
      if (!st.devOp) {
        const ins = knobs && st.open.inst ? instrumentOf(st.track) + 1 : 0;   // (the window's instrument: the FM-1's keys play it)
        st.pollP = Promise.resolve(st.pollP).then(async () => {
          if (knobs || was) await askRemote(knobs, ins);
          if (full || wasFull) await askDongle(full);
        }).catch((e) => { if (!(e instanceof SetError)) console.error(e); });
        await st.pollP;
        was = !!knobs; wasFull = full;
        if (!full) dongleEnd();
        shown(full || (was && !!st.remoteOk));
        if (!knobs && !full) break;
      }
      await sleep(40);
    }
  } finally { st.polling = false; shown(false); dongleEnd(); }
}
whenConnected(remoteLoop);
export function toggleRemote() {
  st.pn.remote = !st.pn.remote;
  bump(); remoteLoop();
}

// ---------------------------------------------------------------- the FM-1 as the controls
export const dg = { at: {}, run: Promise.resolve(), master: -1, told: 0, show: [] };   // (show: for its screen, as the emulator gives it)
export const mir = { last: null, place: "", held: false };   // (what the emulator last said of itself; held: a strip or a step's knobs opened by the FM-1's key)
async function dongleStart() {
  if (fm.on) return;
  Object.assign(fm, { on: true, btn: 0, keys: 0 }); Object.assign(dg, { at: {}, master: -1, show: [] });
  Object.assign(mir, { last: null, place: "", held: false });
  if (st.live) toggleLive();   // (Live makes the FM-1 the sound: the one or the other)
  say("The FM-1 controls the Studio now. Its own songs wait, as they are.");
  const cold = !st.emuOn;
  await emuOn();
  if (!fm.on) return;
  if (!st.emuOn) { st.pn.remote = false; bump(); return; }
  if (cold) waitForPlay();
  await emuFollow();
  if (fm.on) post({ type: "follow", on: true });
}
function dongleEnd() {
  if (!fm.on) return;
  Object.assign(fm, { on: false, btn: 0, keys: 0 });
  sendBtns(); sendKeys(); post({ type: "follow", on: false });
  mir.last = null; downShow(); emuFollow();
}
whenEmu("show", (b) => { dg.show = b; });
whenEmu("off", () => { mir.last = null; dg.show = []; if (dongles() && st.pn.remote) st.pn.remote = false; });   // (nothing here for the FM-1 to control)
function downShow() {                              // what's down on the FM-1, lit here
  for (const [n, b] of Object.entries(BIT)) pressed(n, !!(fm.btn >> b & 1));
  for (let k = 0; k < 27; k++) pressed(k, !!(fm.keys >>> k & 1));
}
async function dongleDo(d) {                       // what was done on the FM-1 since the last answer, in its order
  if (fm.on && st.emuFollows && !fm.keys && (d.events.length || d.enc.some(Boolean)) && (place.slot !== st.slot || place.lane !== st.pn.lane)) emuPage(st.pn.page);   // (the slot or the lane chosen here meanwhile)
  for (const e of d.events) {
    if (!fm.on) return;
    const id = e.btn ?? e.key, wait = 40 - (performance.now() - (dg.at[id] ?? -1e9));
    if (wait > 0) await sleep(wait);               // (a press quicker than the emulator looks)
    dg.at[id] = performance.now();
    if (e.btn) {
      const bit = 1 << BIT[e.btn];
      if (e.btn === "PLAY" && e.down && !(fm.btn >> BIT.HOME & 1)) playPressed();
      if (e.btn === "REC" && (recHere() || !e.down)) { if (e.down) recDown(); else recUp(recHere()); }
      fm.btn = e.down ? fm.btn | bit : fm.btn & ~bit; sendBtns();
    } else if (st.open.inst) play(e.key - 12, e.down);   // (its window: the keys play the instrument)
    else { fm.keys = e.down ? fm.keys | 1 << e.key : fm.keys & ~(1 << e.key); sendKeys(); }
    downShow();
  }
  if (!fm.on) return;
  const keys = st.open.inst ? 0 : d.keys;          // (as it stands: a press lost on the way doesn't stay down)
  if (fm.btn !== d.btn) { fm.btn = d.btn; sendBtns(); downShow(); }
  if (fm.keys >>> 0 !== keys) { fm.keys = keys; sendKeys(); downShow(); }
  const win = st.open.inst || st.open.keys ? remoteKnobs() : null;
  d.enc.forEach((n, role) => {
    if (!n) return;
    flash("K" + [1, 3, 2, 4, 5, 6, 7][role], 450);
    if (role >= 3 && win) { if (win[role - 3]) nudge(win[role - 3], n); return; }
    if (role >= 3 && ["Store", "Load"].includes(N.LABELS[st.pn.page][role - 3])) {   // (the emulator has no sets of yours)
      if (performance.now() - dg.told > 3000) say("Sets are opened and saved in the library here. GLO held saves this one.");
      dg.told = performance.now(); return;
    }
    if (role >= 3 && N.LABELS[st.pn.page][role - 3] === "Pages") { nudge(fourKnobs()[role - 3], n); return; }   // (the set's: the emulator's stays on All)
    post({ type: "enc", role, n });
  });
  // MASTER: the volume here, once it's turned (its reading trembles by one)
  if (dg.master < 0) dg.master = d.master;
  else if (Math.abs(d.master - dg.master) > 1 || (d.master !== dg.master && (d.master === 0 || d.master === 64))) { flash("K0", 450); dg.master = d.master; setMaster(d.master); }
}
// what the emulator did, done here. The state is absolute; the values are those changed on it since the last frame
whenEmu("did", (b) => { const m = fm.on && st.set ? N.readMirror(b) : null; if (m) mirrorApply(m); });
function mirrorApply(m) {
  const was = mir.last, at = N.mirrorPlace(m), here = JSON.stringify([m.view, m.part, m.slot, m.lane, m.step, m.bar]);
  mir.last = m;
  if (!was) { mir.place = here; return; }
  st.fmStep = m.beat; st.fmT = performance.now();
  if (m.piece !== was.piece) {
    if (m.piece < st.set.pieces.length) openPiece(m.piece, !st.mute.size && st.solo < 0);   // (M and S are put in as it's sent)
    else { say(`This set has ${st.set.pieces.length} song${st.set.pieces.length > 1 ? "s" : ""}.`); hearSoon(); }
  }
  // the page, and where on it. A strip or a step's knobs opened by a key held on the FM-1 close with it (the mouse's stay)
  if (at && here !== mir.place) {
    const other = st.pn.page !== at.page, own = at.strip || at.step >= 0;
    if (st.slot !== m.slot) { st.slot = m.slot; st.held = []; }
    st.bar = m.bar; fitBar(); st.pn.lane = m.lane;
    Object.assign(place, { slot: m.slot, lane: m.lane });
    st.emuView = at.page;
    if (other) showPage(at.page);
    if (own ? fm.keys : mir.held || other) { st.pn.strip = at.strip; st.pn.step = at.step; mir.held = !!own; }
    bump();
  }
  mir.place = here;
  // the values
  let kept = false;
  for (const [i, v] of m.piece === st.piece ? m.values : []) {
    if (st.masked.has(i)) continue;                // (muted here by M or S: the set keeps its own)
    const id = N.MIRROR_LIVE[i - 0x4000];
    if (id) { synth.known[id] = v; if (synth.busy) continue; }   // (busy: on its way to the value asked for here)
    if (N.mirrorValue(ctx, i, v) === "set") kept = true;
  }
  if (kept) edited(true); else if (m.values.length) bump();
  for (const e of m.events) {
    if (e.did === "saved") save();
    else if (e.did === "reset") { say("This song is back to its preset."); setTimeout(hearSoon, 250); }
  }
  if (m.synthMuted !== synth.muted) synthMuteIs(m.synthMuted);
}
