// SPDX-License-Identifier: GPL-3.0-only
// The FM-1 over USB: found among the MIDI ports, its sets read, stored and deleted (src/bln1/bln1sets.js, the set protocol),
// and Live: the song playing on it follows the one open here.
import { bundle } from "../bln1/bln1container.js";
import { DELETE, findDevice, S_YES, SET, SetError, STATE_TEXT, WORK } from "../bln1/bln1sets.js";
import * as M from "../studio/model.js";
import { checkSets } from "./check.js";
import { formatThere, NSLOTS, plugged, same, slots, thereNow, unplugged, waiting } from "./slots.js";
import { ask, bump, piece, say, st, whenEdited, whenOpened } from "./state.js";

const connected = [];
export const whenConnected = (f) => { connected.push(f); };
// HELLO's byte 15: 2 takes Live (PARAM), 16 can be the controls here, and nothing else meanwhile (DONGLE)
export const takesLive = () => !!(st.dev && st.dev.info.extras & 2), dongles = () => !!(st.dev && st.dev.info.extras & 16);

export async function connect() {
  if (!navigator.requestMIDIAccess) { say("MIDI isn't available here.", true); return; }
  if (st.dev || st.devTone === "busy") return;
  st.devTone = "busy"; bump();
  try {
    const midi = await navigator.requestMIDIAccess({ sysex: true }), dev = await findDevice(midi);
    await st.pollP;
    st.dev = dev;
    st.remoteOk = null; st.sent = null;            // (a newer BLN-1 may take REMOTE now)
    st.devTone = "ok"; st.devText = `FM-1 · ${dev.info.version}`;
    midi.onstatechange = () => { if (st.dev === dev && dev.link.lost) gone(); };
    bump();
    linkLoop();
    for (const f of connected) f();
    const f = dev.info.format, list = await readAll();
    if (st.dev !== dev) return;
    plugged(list);
    if (f > M.FORMAT) say(`This FM-1 runs a newer BLN-1 (format ${f}) than this BLN Studio knows (${M.FORMAT}): sets read from it can't be opened here until BLN Studio is updated.`, true);
    else if (!M.canWrite(f)) say(`This FM-1 runs an old BLN-1 (format ${f}): update it to send sets from BLN Studio.`, true);
    else say("FM-1 connected. Its 8 slots are read.");
  } catch (e) {
    if (st.dev) say(`The FM-1's sets could not be read: ${e.message || e}`, true);
    else { st.devTone = "warn"; st.devText = "FM-1 not found"; say(e.message || String(e), true); }
  }
}
function gone() {
  unplugged();
  Object.assign(st, { dev: null, work: null, asking: null, live: false, sent: null, remoteOk: null, devTone: "", devText: "FM-1 not connected" });
  say("The FM-1 was unplugged.");
}

// one request at a time on the wire: the polling waits for these, these for it
async function exclusive(fn) { st.devOp++; try { await st.pollP; return await fn(); } finally { st.devOp--; } }
export const request = async (cmd, body, tries) => { if (!st.dev) throw new SetError("lost", "The FM-1 was disconnected."); return st.dev.request(cmd, body, tries); };

// ---------------------------------------------------------------- its 8 sets
async function list() {
  const l = await st.dev.list(), w = l.find((e) => e.kind === WORK);
  st.work = w ? `${w.pieces} song${w.pieces === 1 ? "" : "s"}${w.name ? " · " + w.name : ""}` : null;
  return Array.from({ length: NSLOTS }, (_, i) => l.find((e) => e.kind === SET && e.index === i) || null);
}
const readSlot = async (e) => ({ from: null, name: e.name || "(no name)", bytes: await st.dev.read(SET, e.index) });
// (each on its own: the FM-1's buttons are heard in between)
async function readAll() {
  const out = [];
  for (const e of await exclusive(list)) out.push(e && await exclusive(() => readSlot(e)));
  return out;
}

// what differs, from here to there: every set to store with one question on the FM-1, then one for each slot emptied
export async function sync() {
  if (st.asking || !waiting().length) return;
  const put = waiting().filter((x) => x.to), out = waiting().filter((x) => !x.to), f = st.dev.info.format;
  const dev = st.dev, now = [...st.slots];
  const asking = (title, about) => () => { st.asking = { title, about }; say("Answer on the FM-1: GLO yes, any other button no."); };
  const done = (i, w) => { now[i] = w; thereNow([...now]); };
  let missed = "";                                 // (why the rest wasn't done)
  st.asking = { title: "Syncing…", about: "" }; bump();
  try {
    if (put.length && !M.canWrite(Math.min(f, M.FORMAT))) throw new SetError("refused", `This FM-1's BLN-1 is too old for BLN Studio (format ${f}): update it first.`);
    // checked first, all of them: one that is wrong and nothing is written; what the FM-1 won't have is said, and asked
    const { sets, wrong, left } = await checkSets(put, formatThere(), f);
    if (wrong.length) { say("Not synced: a set didn't pass the check. Nothing was written."); await ask({ text: `Not synced, nothing written. These didn't pass the check:\n\n${wrong.join("\n")}` }); return; }
    if (st.dirty && put.some((x) => x.to.from === st.item.id)) left.push(`${st.item.name}, changes you haven't saved`);
    if (left.length && !await ask({ text: `Checked: ${sets.length === 1 ? "the set fits" : `all ${sets.length} sets fit`} the FM-1.\nIt won't have:\n\n${left.join("\n")}`, ok: "Sync" })) { say("Not synced."); return; }
    await exclusive(async () => {
      // stored or deleted on the FM-1 itself since it was read: shown first, not written over
      const there = await list(), touched = [];
      for (const { i } of [...put, ...out]) {
        const is = there[i] && await readSlot(there[i]);
        if (!same(is, now[i])) { touched.push(i + 1); now[i] = is; }
      }
      if (touched.length) { thereNow([...now]); throw new SetError("no", `Slot ${touched.join(", ")} changed on the FM-1 meanwhile. Look, then Sync again.`); }
      if (sets.length) {
        const names = sets.map((x) => `${x.i + 1} ${x.to.name}`).join(", "), one = sets.length === 1;
        const onAsk = asking(one ? `Store set ${sets[0].i + 1}?` : `Store ${sets.length} sets?`, names);
        let state, kept = sets;
        if (one) state = await dev.sendSet(sets[0].i, sets[0].bytes, { onAsk });
        else try {
          state = (await dev.restore(bundle(sets.map((x) => ({ kind: SET, index: x.i, bytes: x.bytes }))), { onAsk })).state;
        } catch (e) {
          if (e.code !== "stopped") throw e;
          kept = sets.filter((x) => e.done.some((d) => d.index === x.i)); state = S_YES; missed = e.message;
        }
        if (state !== S_YES) throw new SetError("no", `Not stored: ${STATE_TEXT[state] || state}.`);
        for (const x of kept) done(x.i, { from: x.to.from, name: x.to.name, bytes: x.bytes });
        if (missed) throw new SetError("stopped", missed);
      }
      for (const { i, is } of out) {
        const { state } = await dev.askOp(DELETE, i, { onAsk: asking(`Delete set ${i + 1}?`, is.name) });
        if (state !== S_YES) throw new SetError("no", `Slot ${i + 1} not emptied: ${STATE_TEXT[state] || state}.`);
        done(i, null);
      }
    });
    const open = st.dirty && slots().some((x) => x.home && x.home.id === st.item.id);
    say(open ? `In sync. “${st.item.name}” has changes not saved: Save, then Sync again.` : "In sync with the FM-1.");
  } catch (e) { say(e.message || String(e), true); }
  finally { st.asking = null; bump(); if (st.dev === dev) exclusive(list).then(bump, () => {}); }
}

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
