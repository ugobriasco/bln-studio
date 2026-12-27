// SPDX-License-Identifier: GPL-3.0-only
// An instrument's window on a simulated FM-1: its keys play it, REC writes them into the bar, KNOB 1-4 turn its knobs.
import { check, run, sleep } from "./app.js";
import { HOST, need } from "./bln1.js";

if (!need(HOST, "host/build_host.sh in bln-1")) process.exit(0);
await run("instrument", { fm1: "wait 900\n" }, async ({ page, js, is, link, shot }) => {
  await page.click("#dev-connect");
  await page.click("aside button >> text=Settings");   // (Live is there)
  await is(`!document.getElementById("live").disabled`, "Connect: the FM-1 answers", 15000);
  // (the FM-1 as itself, not the app's controls, which stopped it: dongle.app.js has those)
  await is("studio.fm.on && studio.mir.last", "it controls the app", 20000);
  await page.click("#pn-remote"); await is("!studio.fm.on", "switched off: it is itself again");
  await sleep(300); await link.cmd("tap PLAY"); await link.cmd("wait 200");
  const bass = () => js(`Array.from({ length: 16 }, (_, s) => studio.M.noteStep(studio.st.set.pieces[studio.st.piece], "Bass", s))`);
  check((await bass()).every((b) => !b), "the bass: no written notes to start with");
  await page.hover("[data-track=Bass]"); await page.click("[data-track=Bass] [data-open]");
  await is(`document.getElementById("rack-inst").open && document.getElementById("in-title").textContent === "BASS"`, "the Bass's window opens");
  await is(`studio.st.ph.step >= 0 && studio.st.fmStep < 16`, "its playhead follows the FM-1's sixteenth");
  await link.cmd("key 16 down"); await link.cmd("wait 80"); await link.cmd("key 16 up");
  await is(`document.getElementById("in-last").textContent === "3"`, "an FM-1 key (A4, +3) shows in the window");
  check((await bass()).every((b) => !b), "REC off: nothing written");
  const knob = () => js(`document.querySelector("#in-knobs [role=slider]").getAttribute("aria-valuenow")`), k0 = await knob();
  await link.cmd("turn K1 2 60"); await sleep(400);
  check(await knob() !== k0, `KNOB 1 turns the window's first knob (${k0} to ${await knob()})`);
  await page.click("#in-rec");
  await is("studio.st.fmStep < 8", "(from the bar's first half: a hold ends with the bar)");
  await link.cmd("key 12 down"); await link.cmd("wait 300"); await link.cmd("key 12 up"); await link.cmd("wait 200");
  await link.cmd("key 19 down"); await link.cmd("wait 60"); await link.cmd("key 19 up");
  await sleep(600);
  const got = await bass(), on = got.filter((b) => b && b !== 0x7f).map((b) => (b & 0x7f) - 64);
  check(on.includes(0) && on.includes(7), `REC: the FM-1's keys written as notes (${got.join(" ")})`);
  check(got.includes(0x7f), "the root held a while: its holds written too");
  await page.click("#in-rec");
  check(await js(`document.querySelectorAll("[data-track=Bass] [data-step=on]").length`) >= 2, "the lane shows them as written steps");
  await shot("instrument-bass");
  await page.click("#rack-inst [data-close]");
  await sleep(1000);
  await js(`studio.st.lastNote = "-"`);
  await link.cmd("key 14 down"); await link.cmd("wait 60"); await link.cmd("key 14 up"); await sleep(500);
  check(await js(`studio.st.lastNote === "-"`), "the window closed: the FM-1's keys no longer reach it");
});
