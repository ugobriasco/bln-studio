// SPDX-License-Identifier: GPL-3.0-only
// The FM-1 over USB: found among the MIDI ports, its sets listed, sent, loaded, read and deleted (src/bln1/bln1sets.js, the
// set protocol), and Live: the song playing on it follows the one open here.
import { APPLY, DELETE, findDevice, S_YES, SET, SetError, STATE_TEXT, WORK } from "../bln1/bln1sets.js";
import * as M from "../studio/model.js";
import { libPut, openItem } from "./library.js";
import { ask, bump, piece, say, st, whenEdited, whenOpened } from "./state.js";

const connected = [];
export const whenConnected = (f) => { connected.push(f); };
// HELLO's byte 15: 2 takes Live (PARAM), 16 can be the controls here, and nothing else meanwhile (DONGLE)
export const takesLive = () => !!(st.dev && st.dev.info.extras & 2), dongles = () => !!(st.dev && st.dev.info.extras & 16);

export async function connect() {
  if (!navigator.requestMIDIAccess) { say("MIDI isn't available here.", true); return; }
  try {
    const dev = await findDevice(await navigator.requestMIDIAccess({ sysex: true }));
    await st.pollP;
    st.dev = dev;
    st.remoteOk = null; st.sent = null;            // (a newer BLN-1 may take REMOTE now)
    st.devTone = "ok"; st.devText = `FM-1 · ${dev.info.version}`;
    bump();
    linkLoop();
    for (const f of connected) f();
    const f = dev.info.format;
    if (f > M.FORMAT) say(`This FM-1 runs a newer BLN-1 (format ${f}) than this BLN Studio knows (${M.FORMAT}): sets read from it can't be opened here until BLN Studio is updated.`, true);
    else if (!M.canWrite(f)) say(`This FM-1 runs an old BLN-1 (format ${f}): update it to send sets from BLN Studio.`, true);
    await refresh();
  } catch (e) { st.devTone = "warn"; st.devText = "FM-1 not found"; say(e.message || String(e), true); }
}

// one request at a time on the wire: the polling waits for these, these for it
async function exclusive(fn) { st.devOp++; try { await st.pollP; return await fn(); } finally { st.devOp--; } }
export const request = (cmd, body, tries) => st.dev.request(cmd, body, tries);
const asking = () => say("Answer on the FM-1: GLO yes, any other button no.");
async function list() {
  if (!st.dev) return;
  try {
    st.list = await st.dev.list();
    const w = st.list.find((e) => e.kind === WORK);
    st.work = w ? `${w.pieces} pieces${w.name ? " · " + w.name : ""}` : null;
  } catch (e) { say(e.message, true); }
  bump();
}
const refresh = () => exclusive(list);
const onDevice = (fn) => exclusive(async () => { try { await fn(); } catch (e) { say(e.message, true); } await list(); });

export async function sendSet() {
  const slot = st.sendSlot;
  try {
    const f = Math.min(st.dev.info.format, M.FORMAT);
    if (!M.canWrite(f)) throw new SetError("refused", `This FM-1's BLN-1 is too old for BLN Studio (format ${st.dev.info.format}): update it first.`);
    const lost = M.losses(st.set, f);
    if (lost.length && !await ask({ text: `This FM-1 runs an older BLN-1. Sent as it reads sets:\n${lost.join("\n")}\nSend anyway?`, ok: "Send" })) return;
    const bytes = M.saveSet(st.set, f), name = st.set.name;
    await onDevice(async () => {
      say(`Sending “${name}” to set ${slot + 1}…`);
      const state = await st.dev.sendSet(slot, bytes, { onAsk: asking });
      say(state === S_YES ? `Set ${slot + 1} is now “${name}” on the FM-1.` : `Not stored: ${STATE_TEXT[state] || state}.`, state !== S_YES);
    });
  } catch (e) { say(e.message, true); }
}
export const loadSet = (i) => onDevice(async () => {
  const r = await st.dev.askOp(APPLY, i, { onAsk: asking });
  say(r.state === S_YES ? `Set ${i + 1} loaded into the FM-1's pieces.` : `Not loaded: ${STATE_TEXT[r.state]}.`, r.state !== S_YES);
});
export async function deleteSet(i) {
  if (!await ask({ text: `Delete set ${i + 1} on the FM-1? Its pieces in your library stay.`, ok: "Delete" })) return;
  await onDevice(async () => {
    const r = await st.dev.askOp(DELETE, i, { onAsk: asking });
    say(r.state === S_YES ? `Set ${i + 1} deleted on the FM-1.` : `Not deleted: ${STATE_TEXT[r.state]}.`, r.state !== S_YES);
  });
}
const read = (kind, i, name, origin) => exclusive(async () => {
  try {
    const it = M.newItem(await st.dev.read(kind, i), origin, name);
    await libPut(it);
    openItem(it);
    say(`“${it.name}” is in your library.`);
  } catch (e) { say(e.message, true); }
});
export const readSet = (i) => read(SET, i, (st.list.find((e) => e.kind === SET && e.index === i) || {}).name || `Set ${i + 1}`, `read from the FM-1's set ${i + 1}`);
export const readWork = () => read(WORK, 0, M.fitName("FM-1 pieces"), "read from the FM-1's pieces");

// ---------------------------------------------------------------- Live (setwire.c's PARAM)
// While connected, a PARAM every second (none to take) keeps "BLN-1 STUDIO" on the FM-1's screen. With Live on, the open
// song's values and the keys' knobs that differ from what the FM-1 last took go to the song it is playing (60 at a time)
const PARAM = 0x41;
let kick = null;
const liveSoon = () => { if (st.live && kick) kick(); };
whenEdited(liveSoon); whenOpened(liveSoon);
function liveValues() {
  const m = new Map(), p = piece();
  if (!p) return m;
  p.par.forEach((v, i) => m.set(i, v));
  if (st.set.glob) st.set.glob.sir.forEach((v, i) => m.set(0x8000 + i, v));
  return m;
}
async function linkLoop() {
  if (st.linking) return;
  st.linking = true;
  try {
    let beat = 0;
    while (takesLive()) {
      const now = Date.now(), todo = st.live ? [...liveValues()].filter(([k, v]) => !st.sent || st.sent.get(k) !== v).slice(0, 60) : [];
      if (!st.devOp && (todo.length || now - beat >= 1000)) {
        const body = [todo.length];
        for (const [k, v] of todo) body.push(k & 255, k >> 8 & 255, v & 255, v >> 8 & 255);
        let took = 0;
        st.pollP = Promise.resolve(st.pollP).then(() => request(PARAM, body, 1)).then((a) => {
          if (a.cmd !== PARAM) return;
          st.sent ||= new Map();
          took = a.body[0];
          for (const [k, v] of todo.slice(0, took)) st.sent.set(k, v);
        }, () => {});
        await st.pollP;
        beat = now;
        if (took) continue;                        // (none taken, a cable pulled say: a moment, then again)
      }
      await new Promise((r) => { kick = r; setTimeout(r, todo.length ? 40 : 250); });
      kick = null;
    }
  } finally { st.linking = false; }
}
export function toggleLive() {
  st.live = !st.live; st.sent = null;
  if (st.live && st.pn.remote && dongles()) st.pn.remote = false;   // (Live: the FM-1 plays; else it only controls)
  say(st.live ? "Live: the FM-1's song playing now follows this one." : "Live off: the FM-1 keeps what it has.");
  liveSoon();
}
