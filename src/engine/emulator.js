// SPDX-License-Identifier: GPL-3.0-only
// BLN-1 in this app: the firmware as WebAssembly in an AudioWorklet (public/emu, from bln-1: npm run sync). It hears the
// open set after every edit; its buttons and keys are pressed as masks.
import { trying } from "../studio/clips.js";
import * as M from "../studio/model.js";
import { keysMode } from "../studio/panel.js";
import { clockLoop } from "./clock.js";
import { bump, say, sleep, st, whenEdited, whenOpened } from "./state.js";
import { partOf, TRACKS, trackOff } from "./tracks.js";

export const BIT = { FX: 0, SEL: 1, ENV: 2, LFO: 3, EDIT: 4, GLO: 5, HOME: 6, SAVE: 7, ARP: 8, SEQ: 9, PLAY: 10, REC: 11, "OCT-": 12, "OCT+": 13 };
// what else follows it: ready (it's on, its set in), off, said (what its screen tells a screen reader), did (what was done
// on it since the last frame, once "follow" is posted), show (its song's place and spectrum, for the FM-1's screen, the
// same), set (the open set is in, on the open song), song (it went on to that one), syn (its Play synth's recording, or the
// synth's knobs, changed: synth.js), keys (those down on it), played (what the parts play, [when, note] by [when, note]:
// heard.js), stopped
const hooks = { ready: [], off: [], said: [], did: [], show: [], set: [], song: [], syn: [], keys: [], played: [], stopped: [] };
export const whenEmu = (what, f) => { hooks[what].push(f); };

let node = null, ac = null, ears = null, starting = null, btnMask = 0, keyMask = 0, hearT = 0;
let song = -1;                                     // (the one it plays)
let loaded = null;                                 // (the answer to the last set sent)
let wantPlay = false, pressT = 0;                  // (a press then a set loaded before PLAY's light came on: not pressed again, which would stop it)
export const post = (m, transfer = []) => { if (node) node.port.postMessage(m, transfer); };
export const keysNow = () => keyMask;
// the FM-1 as its controls (remote.js): on, the buttons and keys down there. They are pressed beside the ones pressed here
export const fm = { on: false, btn: 0, keys: 0 };
// (REC on the Play pages is the Studio's own, loop.js: not pressed there)
export const recHere = () => keysMode(st.pn.page) === "synth";
export const sendBtns = (more = 0) => post({ type: "buttons", mask: (btnMask | fm.btn | more) & ~(recHere() ? 1 << BIT.REC : 0) }), sendKeys = () => { const mask = keyMask | fm.keys; post({ type: "keys", mask }); for (const f of hooks.keys) f(mask); };
export const sound = () => ears;                   // (an AnalyserNode on all it plays, or null)
export function btn(bit, down) { const m = down ? btnMask | 1 << bit : btnMask & ~(1 << bit); if (m !== btnMask) { btnMask = m; sendBtns(); } }
export function key(k, down) { const m = down ? keyMask | 1 << k : keyMask & ~(1 << k); if (m !== keyMask) { keyMask = m; sendKeys(); } }
export function press(bit, ms = 120) { if (!node) return; if (bit === BIT.PLAY) pressT = performance.now(); btn(bit, true); setTimeout(() => btn(bit, false), ms); }

function heard(m) {
  if (m.type === "setloaded") { if (loaded) loaded(m.rc); loaded = null; return; }
  if (m.type !== "frame") return;
  st.frames++;
  if (m.bars !== undefined) st.emuBars = m.bars;
  if (m.said) for (const f of hooks.said) f(m.said);
  if (m.did) for (const f of hooks.did) f(m.did);
  if (m.show) for (const f of hooks.show) f(m.show);
  if (m.syn) for (const f of hooks.syn) f(m.syn);
  if (m.played) for (const f of hooks.played) f(m.played);
  if (m.song !== undefined && m.song !== song) { song = m.song; for (const f of hooks.song) f(song); }
  const on = !!(m.buttons >> BIT.PLAY & 1), rec = m.buttons >> BIT.REC & 1;
  st.btn = m.buttons;
  if (on === st.playing && rec === st.emuRec && m.keys === st.emuKeys) return;
  const started = on && !st.playing, stopped = !on && st.playing;
  st.playing = on; st.emuRec = rec; st.emuKeys = m.keys;
  if (started) clockLoop();
  if (stopped) for (const f of hooks.stopped) f();
  bump();
}
export const emuOn = () => (node && !starting ? Promise.resolve() : (starting ||= start().finally(() => { starting = null; })));
async function start() {
  st.emuStarting = true; bump();
  let ctx = null;
  try {
    ctx = ac = new AudioContext({ sampleRate: 44100, latencyHint: "interactive" });
    const r = await fetch("emu/amb.wasm");
    if (!r.ok) throw new Error("amb.wasm: " + r.status);
    const [wasm] = await Promise.all([r.arrayBuffer(), ctx.audioWorklet.addModule("emu/worklet.js")]);
    const n = new AudioWorkletNode(ctx, "amb", { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2] });
    n.connect(ctx.destination);
    const an = new AnalyserNode(ctx, { fftSize: 4096, smoothingTimeConstant: .75 });
    n.connect(an);
    await new Promise((res) => {
      n.port.onmessage = (e) => { if (e.data.type === "ready") { st.emuFollows = !!e.data.follows; res(); } else if (node === n) heard(e.data); };
      n.port.postMessage({ type: "load", wasm, store: {}, master: st.pn.master * 64 }, [wasm]);
    });
    await ctx.resume();
    node = n; ears = an;
    st.emuOn = true; st.emuStarting = false;
    say("BLN-1 is on. Every change is heard a moment later.");
    post({ type: "reader", on: true });            // (what its screen says: the panel's line, the synth's values)
    for (const f = st.frames, t0 = performance.now(); st.frames === f && performance.now() - t0 < 2000;) await sleep(10);   // (does it play already, as it boots: else PLAY pressed would stop it)
    post({ type: "listen", on: true });
    await hear();
    if (node === n) for (const f of hooks.ready) f();
  } catch (e) {
    if (ctx) ctx.close().catch(() => {});
    node = ac = ears = null; st.emuOn = false; wantPlay = false;
    say("The emulator could not start: " + (e.message || e), true);
  } finally { st.emuStarting = false; bump(); }
}
export function emuOff() {
  if (ac) ac.close();
  node = ac = ears = null; wantPlay = false; btnMask = keyMask = 0;
  if (loaded) loaded(null);
  loaded = null;
  Object.assign(st, { emuOn: false, playing: false, emuBars: null, emuView: "", emuKeys: 0, emuRec: 0, btn: 0, emuFollows: false });
  st.pn.said = "";
  for (const f of hooks.off) f();
  say("BLN-1 is off."); clockLoop();
}
export const emuPower = () => (node ? emuOff() : emuOn());

// what it plays: the open set, on its open song, with M and S applied (levels, drum lanes): never saved
let format = M.FORMAT;
// a range of bars played round and round (timeline.js): what it does to the copy, and to the synth's recording
export const shape = { song: null, synth: null, wait: null };
function hearBytes() {
  const s = M.clone(st.set), p = s.pieces[st.piece], was = p.par.slice(), test = st.trying;
  if (test) trying(p, test.clip, test.part, test.was); else if (shape.song) shape.song(p);
  TRACKS.forEach((t, k) => {
    if (!(test ? partOf(t) !== test.part : trackOff(k))) return;
    if (t.level !== undefined) p.par[t.level] = 0;
    else if (t.lane !== undefined) { if (!M.drumBars(p)) M.setDrumBars(p, 1); for (let b = 0; b < 4; b++) for (let i = 0; i < 16; i++) M.setStep(p, t.lane, b, i, 0); }
  });
  st.masked = new Set(was.flatMap((v, i) => (p.par[i] !== v ? [i] : [])));   // (what M and S changed there: not the set's)
  // pings and bass longer than a set's bar: beside it, song by song
  const more = s.pieces.flatMap((q, song) => [["Pings", 1], ["Bass", 2]].map(([t, track]) => { const bars = M.noteBars(q, t); return { song, track, bars, bytes: Uint8Array.from({ length: bars > 1 ? 16 * bars : 0 }, (_, i) => M.noteStep(q, t, i)) }; }));
  return { bytes: M.forFm1(s, format), more };
}
async function hear() {
  if (!node || !st.set) return;
  if (shape.wait) await shape.wait();
  if (!node || !st.set) return;
  let bytes, more;
  try { ({ bytes, more } = hearBytes()); } catch (e) { say(e.message, true); return; }
  if (loaded) loaded(null);                        // (a newer set overtakes the one before)
  const done = new Promise((r) => { loaded = r; });
  for (const x of more) post({ type: "notes", ...x, bytes: x.bytes.buffer });
  post({ type: "setload", piece: st.piece, bytes: bytes.slice().buffer });
  const on = st.piece, rc = await done;
  if (!node || rc === null) return;
  if (rc === -6 && format > M.OLDEST) { format--; await hear(); return; }   // (an older emulator: the format it reads)
  if (rc < 0) { say(`The emulator did not take it (${rc}).`, true); return; }
  song = on;
  for (const f of hooks.set) f(on);
  if (!st.playing && wantPlay && performance.now() - pressT > 800) press(BIT.PLAY);
}
export const hearNow = () => { clearTimeout(hearT); return hear(); };
export function hearSoon() { clearTimeout(hearT); hearT = setTimeout(hear, 350); }
const unheard = (heard) => { if (!heard) hearSoon(); };
whenEdited(unheard); whenOpened(unheard);

export async function playStop() {
  if (!st.set) return;
  if (st.emuOn) { wantPlay = !st.playing; press(BIT.PLAY); return; }
  wantPlay = true;                                 // (off: switched on first, then played as its set is in: hear)
  await emuOn();
}
export function startPlaying() {
  if (!st.emuOn || st.playing) return;
  const soon = pressT + 250 - performance.now();   // (PLAY just pressed, to stop: still down there, and a press now would be lost)
  if (soon > 0) { setTimeout(startPlaying, soon); return; }
  wantPlay = true; press(BIT.PLAY);
}
export function playPressed() { wantPlay = !st.playing; pressT = performance.now(); }   // (PLAY pressed on the FM-1)
export function waitForPlay() { if (st.playing && !wantPlay) press(BIT.PLAY); }          // (it plays as it boots)
