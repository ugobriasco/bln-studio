// SPDX-License-Identifier: GPL-3.0-only
// Before a Sync, each set that would go is checked (model.js's checkSet), and tried in a BLN-1 of its own that nobody hears:
// the emulator once more, whose answer is the firmware's.
import * as M from "../studio/model.js";

let bln = null;
async function start() {
  let ex = null;
  const at = () => new DataView(ex.memory.buffer), none = () => 0;
  const wasi = { clock_time_get: (id, p, out) => { at().setBigUint64(out, 0n, true); return 0; }, fd_write: (fd, iov, n, out) => { at().setUint32(out, 0, true); return 0; } };
  const any = (o) => new Proxy(o, { get: (t, k) => (k in t ? t[k] : none) });
  const { instance } = await WebAssembly.instantiate(await (await fetch("emu/amb.wasm")).arrayBuffer(), { wasi_snapshot_preview1: any(wasi), env: any({}) });
  ex = instance.exports;
  if (ex._initialize) ex._initialize();
  ex.web_boot();
  return (bytes) => {
    if (bytes.length > M.FRAME) return -1;
    new Uint8Array(ex.memory.buffer, ex.web_set_buf(), bytes.length).set(bytes);
    return ex.web_set_load(bytes.length);
  };
}
// [{ i, to }] (slots.js) in format f, for an FM-1 that reads up to reads -> { sets: [{ i, to, bytes }], wrong: [text], left: [text] }
export async function checkSets(put, f, reads) {
  const takes = await (bln ||= start().catch((e) => { bln = null; throw e; })), wrong = [], left = [];
  const sets = put.map(({ i, to }) => {
    const r = M.checkSet(to.bytes, f, takes, reads), says = (t) => `${to.name}, ${t}`;
    wrong.push(...r.wrong.map(says)); left.push(...r.left.map(says));
    return { i, to, bytes: r.bytes };
  });
  return { sets, wrong, left };
}
