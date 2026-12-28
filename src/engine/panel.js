// SPDX-License-Identifier: GPL-3.0-only
// The panel at work: src/studio/panel.js says what every knob and key does on every page; here they are turned and pressed.
// What the set keeps is written into the open song (heard as every edit); what is only for playing goes to the emulator
// at once (sendLive, key). The Play synth has no MIDI controller: its encoders are clicked till the emulator says the value.
import * as M from "../studio/model.js";
import * as N from "../studio/panel.js";
import { BIT, btn, emuOn, fm, hearSoon, key, keysNow, playStop, post, press, recHere, sendBtns, whenEmu } from "./emulator.js";
import { recDown, recUp } from "./loop.js";
import { openPiece, save } from "./library.js";
import { bump, edited, piece, say, sleep, st, whenOpened } from "./state.js";
import { SYNTH, TRACKS, trackOff } from "./tracks.js";

// what studio/panel.js reads and writes: the set, the song, the playing knobs, where the panel stands
export const ctx = { get set() { return st.set; }, get p() { return piece(); }, get v() { return st.pn.v; }, u: {
  get slot() { return st.slot; }, set slot(v) { st.slot = v; st.held = []; }, get bar() { return st.bar; }, set bar(v) { st.bar = v; },
  get piece() { return st.piece; }, set piece(k) { openPiece(k); },
  get lane() { return st.pn.lane; }, set lane(v) { st.pn.lane = v; }, get step() { return st.pn.step; }, get strip() { return st.pn.strip; } } };

export function letGoHeld() {                      // a strip or a step's own knobs, let go
  if (st.pn.strip) for (let k = 0; k < 27; k++) if (N.stripOf(k) === st.pn.strip) { key(k, false); st.pn.down.delete(k); }
  st.pn.strip = ""; st.pn.step = -1;
  bump();
}
export function showPage(page) { letGoHeld(); st.pn.page = page; emuFollow(); bump(); }
export const turnPage = (d) => showPage(N.PAGES[(N.PAGES.indexOf(st.pn.page) + d + N.PAGES.length) % N.PAGES.length]);
export const heldName = () => st.pn.strip || (st.pn.step >= 0 ? `${M.LANES[st.pn.lane]} step ${st.pn.step + 1}` : "");

// what's being used, lit on the panel (Ugo, 2026-12-27: "as visual feedback"): a button by its name, a key 0..26, a knob K0..K7
// (MASTER, SELECT, PRESETS, ALGORITHM, KNOB 1-4). As long as it's down, and a tap or a click long enough to be seen
const PRESS_MS = 220, used = new Map();
let usedT = 0;
export const inUse = (id) => { const u = used.get(id); return !!u && (u.down || performance.now() < u.until); };
function usedShow() {
  bump(); clearTimeout(usedT);
  const now = performance.now();
  let next = Infinity;
  for (const [id, u] of used) if (!u.down) { if (now < u.until) next = Math.min(next, u.until - now); else used.delete(id); }
  if (next < Infinity) usedT = setTimeout(usedShow, next + 5);
}
export function pressed(id, down) {
  const u = used.get(id);
  if (!!(u && u.down) === down) return;
  if (down) used.set(id, { down, until: performance.now() + PRESS_MS }); else u.down = false;
  usedShow();
}
export function flash(id, ms = PRESS_MS) { used.set(id, { down: !!used.get(id)?.down, until: performance.now() + ms }); usedShow(); }

// ---------------------------------------------------------------- the knobs
// one of studio/panel.js's, made to do what follows its turn; a place to go to ({ go }) and null as they are
function live(k) {
  if (!k || k.go) return k;
  if (k.pick) return songKnob(k);
  return { ...k, set: (v) => {
    k.set(v);
    if (k.live) { sendLive(k.live); bump(); return; }
    if (k.i !== undefined) quick(k.i, v, k);
    if (k.label !== "Slot" && k.label !== "Lane") edited(); else bump();
  } };
}
let songT = 0;
function songKnob(k) {                             // PRESETS: the song it stops on opens, a moment after the last click
  return { ...k, get: () => st.pn.song ?? k.get(), set: (v) => {
    st.pn.song = v; clearTimeout(songT); bump();
    songT = setTimeout(() => { st.pn.song = null; if (st.set && v < st.set.pieces.length) k.set(v); bump(); }, 400);
  } };
}
whenOpened(() => { clearTimeout(songT); st.pn.song = null; });
export const fourKnobs = () => N.knobs(ctx, st.pn.page).map(live);
export const leftKnobs = () => [
  { label: "Volume", help: "The volume here", lo: 0, hi: 64, def: 44, get: () => st.pn.master, set: (v) => setMaster(v), text: (v) => `${Math.round(v / .64)}%` },
  live(N.select(ctx)), live(N.presets(ctx, st.pn.page)), live(N.algorithm(ctx, st.pn.page))];
export function setMaster(v) { st.pn.master = v; post({ type: "master", value: v * 64 }); bump(); }

export const octaveOf = () => N.octave(ctx, st.pn.page);
export function pressOctave(name) {
  const o = octaveOf();
  if (!o) return;
  flash(name);
  if (o.emu) { if (st.emuOn) press(BIT[name]); else emuOn(); return; }
  const bar = st.bar;
  o.step(name === "OCT-" ? -1 : 1);
  if (o.what === "Bar") { if (st.bar !== bar) bump(); } else edited();
}

// ---------------------------------------------------------------- the 12 buttons
let padT = 0, long = false;
export function padDown(n) {
  long = false; clearTimeout(padT); pressed(n, true);
  if (n === "REC") { if (recHere()) recDown(); else btn(BIT.REC, true); }
  if (n === "GLO") padT = setTimeout(() => { long = true; save(); }, 500);
  if (n === "EDIT") padT = setTimeout(() => { long = true; if (st.emuOn) press(BIT.EDIT, 650); else emuOn(); }, 500);
}
export function padUp(n) { clearTimeout(padT); pressed(n, !!(fm.btn >> BIT[n] & 1)); if (n === "REC") { recUp(false); setTimeout(() => btn(BIT.REC, false), 80); } }
export function padClick(n, byKeyboard) {
  if (long) { long = false; return; }
  if (n === "PLAY") playStop();
  else if (n === "REC") { if (recHere()) recUp(); else if (!st.emuOn) emuOn(); else if (byKeyboard) press(BIT.REC); }
  else showPage(N.press(st.pn.page, n));
}

// ---------------------------------------------------------------- the 27 keys
// On the Arrangement and Play pages the emulator's, down as long as they are held (Shift: kept down till pressed again); a
// strip's held 0.3 s opens its knobs, which stay (a mouse has one hand) till closed. Elsewhere the set's
const emuKeys = () => ["desk", "synth"].includes(N.keysMode(st.pn.page));
const bed = { k: -1, at: 0, held: false, t: 0 };   // (the key the pointer holds; at: when it went down, as a click quicker than the emulator looks is held 80 ms)
const mark = (k, on) => { if (on) st.pn.down.add(k); else st.pn.down.delete(k); bump(); };
export function keyDown(k, shift) {
  Object.assign(bed, { k, at: performance.now(), held: false });
  mark(k, true); flash(k);
  if (emuKeys()) {
    if (!st.emuOn) { emuOn(); return; }
    const strip = st.pn.strip, isDown = keysNow() >>> k & 1;
    if (strip) letGoHeld();
    if (strip && N.stripOf(k) === strip) { bed.k = -1; mark(k, false); return; }
    if (shift) { key(k, !isDown); bed.k = -1; mark(k, !isDown); return; }
    if (isDown) { key(k, false); bed.k = -1; mark(k, false); return; }
    key(k, true);
    if (st.pn.page === "Arrangement" && N.stripOf(k)) bed.t = setTimeout(() => { bed.held = true; st.pn.strip = N.stripOf(k); bump(); }, 320);
  } else if (st.pn.page === "Pattern" && N.WHITE.includes(k)) bed.t = setTimeout(() => { bed.held = true; st.pn.step = N.WHITE.indexOf(k); bump(); }, 300);
}
export function keyUp(k, shift, cancelled = false) {
  if (bed.k !== k) return;
  clearTimeout(bed.t); bed.k = -1; mark(k, false);
  if (emuKeys()) {                                 // (the synth's strip: its knobs are the emulator's, so its key stays down)
    if (!(bed.held && st.pn.strip === "Synth strip")) setTimeout(() => key(k, false), Math.max(0, 80 - (performance.now() - bed.at)));
    return;
  }
  if (bed.held || cancelled) return;
  const no = N.keyPress(ctx, st.pn.page, k, shift);
  if (no) say(no, true); else edited();
}

export const letGoKey = () => { if (bed.k >= 0) keyUp(bed.k, false, true); };   // (the window left with a key held: its release is never told)

// ---------------------------------------------------------------- the emulator's side of it
export function quick(i, v, k) {                    // a value with a MIDI controller of its own: heard at once, the set follows
  const cc = N.PAR_CC[i], level = TRACKS.some((t) => t.level === i);
  if (cc && !(level && (st.mute.size || st.solo >= 0))) post({ type: "midi", st: 0xb0, d1: cc, d2: N.ccOf(k.lo, k.hi, v) });
}
export function sendLive(id) {
  const d = N.LIVE[id];
  if (!st.emuOn && !d.cc && M.recording(piece())) { const r = M.recording(piece()); M.setRecording(piece(), { ...(id === "loop" ? { bars: 1 << st.pn.v.loop } : {}), sound: { ...r.sound, [id]: st.pn.v[id] } }); edited(true); }   // (off: synth.js isn't told)
  if (d.cc) post({ type: "midi", st: 0xb0, d1: d.cc, d2: N.ccOf(d.lo, d.hi, st.pn.v[id]) }); else synthPush();
}
// the emulator stands on the Arrangement page (its keys are the desk's), on the Play pages while the panel does; with the
// FM-1 the controls, on the panel's page, whichever: what is pressed and turned there means what it does here
const SEL_PAGES = N.BUTTONS.SEL.pages;
let follow = Promise.resolve();
export const place = { slot: 0, lane: 0 };         // (the emulator's, as last sent or said)
export function emuPage(page) { st.emuView = page; Object.assign(place, { slot: st.slot, lane: st.pn.lane }); post({ type: "page", v: N.VIEWS.indexOf(page), ...place }); }
// its buttons step through every page, as the panel's do: Setup's Pages, KNOB 3, on All (it starts on Basic, and takes no
// Pages from a set)
let allPages = false;
async function pagesAll() {
  allPages = true;
  emuPage("Setup"); await sleep(70);
  post({ type: "enc", role: 5, n: 1 }); await sleep(70);
}
export function emuFollow() {
  return follow = follow.then(async () => {
    const want = fm.on || SEL_PAGES.includes(st.pn.page) ? st.pn.page : "Arrangement", tap = async (b) => { btn(b, true); await sleep(70); btn(b, false); await sleep(70); };
    if (!st.emuOn) return;
    if (st.emuFollows && !allPages) await pagesAll();
    if (!st.emuOn) return;
    if (st.emuView === want) { await synthMute(); return; }
    if (st.emuFollows) { emuPage(want); await synthMute(); synthPush(); return; }   // (an older one: by its buttons)
    if (!st.emuView) await tap(BIT.HOME);           // (from anywhere: HOME leaves the desk, SEL comes back to its first page)
    const n = SEL_PAGES.length, from = SEL_PAGES.indexOf(st.emuView);
    for (let j = st.emuView ? (SEL_PAGES.indexOf(want) - from + n) % n : SEL_PAGES.indexOf(want) + 1; j > 0; j--) await tap(BIT.SEL);
    if (st.emuOn) st.emuView = want;
    await synthMute();
    synthPush();
  }).catch((e) => console.error(e));
}

// M and S on a track: heard in the emulator only
export function toggleMute(k) { if (st.mute.has(k)) st.mute.delete(k); else st.mute.add(k); hearSoon(); emuFollow(); bump(); }
export function toggleSolo(k) { st.solo = st.solo === k ? -1 : k; hearSoon(); emuFollow(); bump(); }

// ---------------------------------------------------------------- the Play synth
export const synth = { known: N.liveDefaults(), said: 0, busy: false, muted: false, asked: false };
export function synthMuteIs(muted) { synth.muted = muted; if (muted) st.mute.add(SYNTH); else st.mute.delete(SYNTH); bump(); }
// its M and S: the firmware's own mute, white 2 on the Arrangement page, OCT- and OCT+ together on the Play pages
async function synthMute() {
  const both = 1 << BIT["OCT-"] | 1 << BIT["OCT+"], at = st.emuView, away = !!at && !SEL_PAGES.includes(at), desk = away || at === "Arrangement";
  const tap = async () => {
    if (desk) key(N.WHITE[1], true); else sendBtns(both);
    await sleep(90);
    if (desk) key(N.WHITE[1], false); else sendBtns();
    await sleep(200);
  };
  if (!st.emuOn || keysNow() | fm.keys || trackOff(SYNTH) === synth.muted) return;
  synth.asked = true;
  if (away) { emuPage("Arrangement"); await sleep(40); }
  await tap();
  if (st.emuOn && trackOff(SYNTH) !== synth.muted && desk) await tap();   // (an older emulator: that key was another's; back as it was)
  if (away && st.emuOn && st.emuView === "Arrangement") emuPage(st.pn.page);
  synth.asked = false;
}
async function synthPush() {
  if (synth.busy) return;
  synth.busy = true;
  try {
    for (let n = 0; st.emuOn && n < 300; n++) {
      const v = N.shown(ctx, st.pn.page), route = N.SYN_ENC[v];
      if (!route || (v !== "Synth strip" && st.emuView !== v)) break;
      const id = Object.keys(route).find((x) => Math.abs(st.pn.v[x] - synth.known[x]) >= route[x][1]);
      if (!id) break;
      const [enc, by] = route[id], d = N.LIVE[id], err = st.pn.v[id] - synth.known[id], far = Math.abs(err);
      const a = d.names ? 1 : Math.min(3, Math.floor(far / by)), was = synth.said;
      post({ type: "enc", role: enc, n: Math.sign(err) * a });
      await sleep(far > 30 && !d.names ? 80 : 70 * a);   // (slow enough and a click is a step: ui.c accel)
      if (synth.said === was) synth.known[id] = Math.max(d.lo, Math.min(d.hi, synth.known[id] + Math.sign(err) * a * by));
    }
  } finally { synth.busy = false; }
}
// what BLN-1's screen says (announce.c's SAY, F0 7D 53 52 10 flags text F7): the panel's line, the synth's values
whenEmu("said", (b) => {
  for (let i = 0; i < b.length; i++) {
    if (b[i] !== 0xf0) continue;
    let j = i + 1;
    while (j < b.length && b[j] !== 0xf7) j++;
    if (b[i + 1] === 0x7d && b[i + 2] === 0x53 && b[i + 3] === 0x52 && b[i + 4] === 16) {
      const text = String.fromCharCode(...b.slice(i + 6, j).filter((x) => x && x < 128));
      const mute = /^SYNTH (MUTED|ON)$/i.exec(text);
      if (mute) { const muted = /muted/i.test(mute[1]); if (synth.asked) synth.muted = muted; else synthMuteIs(muted); }   // (its key pressed on the panel)
      const s = N.SYN_ENC[N.shown(ctx, st.pn.page)] && N.heardSynth(text);
      if (s) { synth.known[s.id] = s.v; synth.said++; }
      if (text.length < 44 && !/ page/.test(text)) { st.pn.said = text; bump(); }
    }
    i = j;
  }
});
whenEmu("ready", () => { for (const id of Object.keys(N.LIVE)) if (st.pn.v[id] !== N.LIVE[id].def) sendLive(id); emuFollow(); });
whenEmu("off", () => { allPages = false; Object.assign(synth, { known: N.liveDefaults(), muted: false }); });
