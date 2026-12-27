// SPDX-License-Identifier: GPL-3.0-only
// BLN-1 in this app: the firmware as WebAssembly in an AudioWorklet (public/emu, from bln-1: npm run sync). It hears the
// open set after every edit; its buttons and keys are pressed as masks.
import * as M from "../studio/model.js";
import { clockLoop } from "./clock.js";
import { bump, say, sleep, st, whenEdited, whenOpened } from "./state.js";
import { TRACKS, trackOff } from "./tracks.js";

export const BIT = { FX: 0, SEL: 1, ENV: 2, LFO: 3, EDIT: 4, GLO: 5, HOME: 6, SAVE: 7, ARP: 8, SEQ: 9, PLAY: 10, REC: 11, "OCT-": 12, "OCT+": 13 };
// what else follows it: ready (it's on, its set in), off, said (what its screen tells a screen reader)
const hooks = { ready: [], off: [], said: [] };
export const whenEmu = (what, f) => { hooks[what].push(f); };

let node = null, ac = null, starting = null, btnMask = 0, keyMask = 0, hearT = 0;
let loaded = null;                                 // (the answer to the last set sent)
let wantPlay = false, pressT = 0;                  // (a press then a set loaded before PLAY's light came on: not pressed again, which would stop it)
export const post = (m, transfer = []) => { if (node) node.port.postMessage(m, transfer); };
export const buttonsNow = () => btnMask, keysNow = () => keyMask;
export function btn(bit, down) { const m = down ? btnMask | 1 << bit : btnMask & ~(1 << bit); if (m !== btnMask) { btnMask = m; post({ type: "buttons", mask: m }); } }
export function key(k, down) { const m = down ? keyMask | 1 << k : keyMask & ~(1 << k); if (m !== keyMask) { keyMask = m; post({ type: "keys", mask: m }); } }
export function press(bit, ms = 120) { if (!node) return; if (bit === BIT.PLAY) pressT = performance.now(); btn(bit, true); setTimeout(() => btn(bit, false), ms); }

function heard(m) {
  if (m.type === "setloaded") { if (loaded) loaded(m.rc); loaded = null; return; }
  if (m.type !== "frame") return;
  st.frames++;
  if (m.bars !== undefined) st.emuBars = m.bars;
  if (m.said) for (const f of hooks.said) f(m.said);
  const on = !!(m.buttons >> BIT.PLAY & 1), rec = m.buttons >> BIT.REC & 1;
  if (on === st.playing && rec === st.emuRec && m.keys === st.emuKeys) return;
  const started = on && !st.playing;
  st.playing = on; st.emuRec = rec; st.emuKeys = m.keys;
  if (started) clockLoop();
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
    await new Promise((res) => {
      n.port.onmessage = (e) => { if (e.data.type === "ready") { st.emuMirror = !!e.data.mirror; res(); } else if (node === n) heard(e.data); };
      n.port.postMessage({ type: "load", wasm, store: {}, master: st.pn.master * 64 }, [wasm]);
    });
    await ctx.resume();
    node = n;
    st.emuOn = true; st.emuStarting = false;
    say("BLN-1 is on. Every change is heard a moment later.");
    post({ type: "reader", on: true });            // (what its screen says: the panel's line, the synth's values)
    for (const f = st.frames, t0 = performance.now(); st.frames === f && performance.now() - t0 < 2000;) await sleep(10);   // (does it play already, as it boots: else PLAY pressed would stop it)
    await hear();
    if (node === n) for (const f of hooks.ready) f();
  } catch (e) {
    if (ctx) ctx.close().catch(() => {});
    node = ac = null; st.emuOn = false; wantPlay = false;
    say("The emulator could not start: " + (e.message || e), true);
  } finally { st.emuStarting = false; bump(); }
}
export function emuOff() {
  if (ac) ac.close();
  node = ac = null; wantPlay = false; btnMask = keyMask = 0;
  if (loaded) loaded(null);
  loaded = null;
  Object.assign(st, { emuOn: false, playing: false, emuBars: null, emuView: "", emuKeys: 0, emuRec: 0, emuMirror: false });
  st.pn.said = "";
  for (const f of hooks.off) f();
  say("BLN-1 is off."); clockLoop();
}
export const emuPower = () => (node ? emuOff() : emuOn());

// what it plays: the open set, its open song first, with M and S applied (levels, drum lanes): never saved
let format = M.FORMAT;
function hearBytes() {
  const s = M.clone(st.set), [p] = s.pieces.splice(st.piece, 1);
  s.pieces.unshift(p);
  TRACKS.forEach((t, k) => {
    if (!trackOff(k)) return;
    if (t.level !== undefined) p.par[t.level] = 0;
    else if (t.lane !== undefined) { if (!M.drumBars(p)) M.setDrumBars(p, 1); for (let b = 0; b < 4; b++) for (let i = 0; i < 16; i++) M.setStep(p, t.lane, b, i, 0); }
  });
  return M.saveSet(s, format);
}
async function hear() {
  if (!node || !st.set) return;
  let bytes;
  try { bytes = hearBytes(); } catch (e) { say(e.message, true); return; }
  if (loaded) loaded(null);                        // (a newer set overtakes the one before)
  const done = new Promise((r) => { loaded = r; });
  post({ type: "setload", bytes: bytes.slice().buffer });
  const rc = await done;
  if (!node || rc === null) return;
  if (rc === -6 && format > M.OLDEST) { format--; await hear(); return; }   // (an older emulator: the format it reads)
  if (rc < 0) say(`The emulator did not take it (${rc}).`, true);
  else if (!st.playing && wantPlay && performance.now() - pressT > 800) press(BIT.PLAY);
}
export function hearSoon() { clearTimeout(hearT); hearT = setTimeout(hear, 350); }
whenEdited(hearSoon);
whenOpened(hearSoon);

export async function playStop() {
  if (!st.set) return;
  if (st.emuOn) { wantPlay = !st.playing; press(BIT.PLAY); return; }
  wantPlay = true;                                 // (off: switched on first, then played as its set is in: hear)
  await emuOn();
}
export function startPlaying() { if (st.emuOn && !st.playing) { wantPlay = true; press(BIT.PLAY); } }
export const dontPlay = () => { wantPlay = false; };
