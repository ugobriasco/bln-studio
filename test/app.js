// SPDX-License-Identifier: GPL-3.0-only
// The app itself for the tests (Playwright's Electron): dist/ as built, a library of its own. fm1: a simulated FM-1 on its
// Web MIDI (test/hostlink.js), started with that script.
import { _electron } from "playwright";
import electron from "electron";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ROOT } from "./bln1.js";
import { HostLink } from "./hostlink.js";

export const SHOTS = process.env.SHOTS || "";
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
export const check = (ok, what) => { console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) { failed++; process.exitCode = 1; } return ok; };

// one port, "FM-1": what the page sends goes to __sx (to the simulator), __in(bytes) is MIDI in from it
const FAKE = () => {
  const ls = new Set();
  const input = { id: "in", name: "FM-1", state: "connected", open: async () => {}, addEventListener: (t, f) => ls.add(f), removeEventListener: (t, f) => ls.delete(f) };
  const output = { id: "out", name: "FM-1", state: "connected", open: async () => {}, send: (b) => window.__sx(Array.from(b)) };
  const access = { inputs: new Map([["in", input]]), outputs: new Map([["out", output]]), onstatechange: null };
  navigator.requestMIDIAccess = async () => access;
  window.__in = (b) => { const ev = { data: new Uint8Array(b), target: input }; ls.forEach((f) => f(ev)); };
};

export async function run(name, { fm1 }, body) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bln-studio-")), errors = [];
  const env = { ...process.env, BLN_DEV_URL: "", BLN_LIBRARY: path.join(tmp, "library") };
  delete env.NODE_OPTIONS;
  const app = await _electron.launch({ executablePath: electron, args: [...(process.getuid?.() === 0 ? ["--no-sandbox"] : []), `--user-data-dir=${tmp}/data`, ROOT], env });
  const page = await app.firstWindow();
  page.on("pageerror", (e) => errors.push(e.stack || String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  let link = null;
  const over = setTimeout(() => { console.log("  FAIL timed out"); app.process().kill("SIGKILL"); process.exit(1); }, 150000);
  try {
    if (fm1) {
      await page.exposeFunction("__sx", (b) => { link.send(b); });
      await page.addInitScript(FAKE);
      link = new HostLink(fm1, tmp, (f) => { page.evaluate((b) => window.__in && window.__in(b), f).catch(() => {}); });
      await link.ready;
      await page.reload();
    }
    const js = (expr) => page.evaluate(expr);
    const until = async (expr, ms = 15000) => { for (const t0 = Date.now(); Date.now() - t0 < ms; await sleep(60)) if (await js(expr)) return true; return false; };
    const is = async (expr, what, ms = 4000) => check(await until(`!!(${expr})`, ms), what);
    const shot = async (n) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, `${n}.png`) }); } };
    await is("window.studio && studio.st.set", "a set opens", 15000);
    await body({ app, page, js, until, is, shot, link, tmp, errors });
    check(!errors.length, "nothing went wrong in the page" + (errors.length ? `:\n    ${errors.slice(0, 5).join("\n    ")}` : ""));
  } catch (e) { check(false, e.stack || String(e)); }
  await page.evaluate("studio.st.dirty = false").catch(() => {});   // (else closing asks)
  await app.close();
  if (link) await link.close();
  clearTimeout(over);
  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  console.log(failed ? `${name}: ${failed} failed` : `${name}: all ok`);
  process.exit(failed ? 1 : 0);
}
