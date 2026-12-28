// SPDX-License-Identifier: GPL-3.0-only
// The FM-1 as the app's controls (Ugo, 2026-12-27: "in dongle mode the device shall not play its own music or change its state
// at all"), end to end: what's pressed and turned on the simulated FM-1 is done by the app's emulator and kept in its set:
// pages, knobs, song, strips, steps, saving, PLAY, the mutes, dub hold, the synth's keys; nothing changes on the FM-1.
import fs from "node:fs";
import path from "node:path";
import { check, run, SHOTS, sleep } from "./app.js";
import { HOST, need } from "./bln1.js";

if (!need(HOST, "host/build_host.sh in bln-1")) process.exit(0);
await run("dongle", { fm1: "wait 900\n" }, async ({ page, js, is, until, link, shot, tmp }) => {
  const fm = async (...l) => { for (const x of l) await link.cmd(x); await sleep(250); };
  // (a line is echoed as it starts: the next one's echo says it is done)
  const own = async (what, v) => { const n = link.log.length; await link.cmd(`expect ${what} ${v}`); await link.cmd("wait 1"); return !link.log.slice(n).some((l) => /FAIL/.test(l)); };
  const dump = async (n) => { const f = path.join(tmp, n); await link.cmd(`pardump ${f}`); await link.cmd("wait 1"); return fs.readFileSync(f, "utf8"); };
  const SONG = "studio.st.set.pieces[studio.st.piece]", par = async (name) => `${SONG}.par[${await js(`studio.M.T.params.findIndex((q) => q.name === ${JSON.stringify(name)})`)}]`;
  const all = () => js(`JSON.stringify(${SONG}.par)`), changed = (was) => `JSON.stringify(${SONG}.par) !== ${JSON.stringify(was)}`;
  const screen = async (n) => { await link.cmd(`shot fm1-${n}.png`); await link.cmd("wait 1"); const f = path.join(tmp, `fm1-${n}.png`); if (SHOTS) fs.copyFileSync(f, path.join(SHOTS, `fm1-${n}.png`)); return fs.readFileSync(f); };
  const button = `document.getElementById("play").getAttribute("aria-label")`, lit = `[...document.querySelectorAll("#panel [data-press]")].map((e) => e.dataset.pad ?? e.dataset.k).join()`;

  await js(`document.getElementById("dev-connect").click()`);
  await is("studio.fm.on && studio.mir.last", "connected: the FM-1 controls the app, its BLN-1 on", 20000);
  const before = await dump("before");
  check(await own("playing", 0), "the FM-1 is stopped");
  await is(`${button} === "Play"`, "the app waits for PLAY");
  await sleep(1500); const splash = await screen("splash");
  for (const [b, want] of [["ENV", "Chord"], ["ARP", "Pings"], ["ARP", "Pings voice"], ["SAVE", "Noise"], ["FX", "Dub"], ["LFO", "Bass"], ["SEQ", "Drums"], ["EDIT", "Chords"], ["GLO", "Set"], ["SEL", "Arrangement"], ["HOME", "Form"]]) {
    await fm(`tap ${b}`);
    await is(`studio.st.pn.page === ${JSON.stringify(want)}`, `${b}: ${want}`);
  }
  // every page's tab is in its button's round, Pages on Basic too (Ugo, 2026-12-28: HOME didn't come to Drop)
  check(await js("!(studio.st.set.glob.values & 2)"), "the set's Pages is Basic");
  for (const [b, want] of [["HOME", "Song"], ["HOME", "Key"], ["HOME", "Drop"], ["HOME", "Form"], ["EDIT", "Chords"], ["EDIT", "Walk"], ["GLO", "Set"], ["GLO", "Setup"]]) {
    await fm(`tap ${b}`);
    await is(`studio.st.pn.page === ${JSON.stringify(want)}`, `${b}: ${want}`);
  }
  await fm("turn K4 1"); await is("(studio.st.set.glob.values & 3) === 1", "Values turned on the FM-1: Pages stays the set's");
  await fm("turn K3 1"); await is("(studio.st.set.glob.values & 3) === 3", "Pages turned: the set's");
  await fm("turn K3 -1", "turn K4 -1"); await is("(studio.st.set.glob.values & 3) === 0", "and back");
  for (const want of ["Form", "Song", "Key", "Drop", "Form"]) { await fm("tap HOME"); await is(`studio.st.pn.page === "${want}"`, `HOME: ${want}`); }
  // what's used is lit
  await fm("press ENV"); await is(`${lit} === "ENV"`, "a button held on the FM-1: lit here, alone"); await shot("dongle-press");
  await fm("release ENV"); await is(`${lit} === ""`, "and let go"); await fm("tap HOME");
  await link.cmd("tap OCT+"); await is(`${lit} === "OCT+"`, "a tap: lit long enough to see"); await fm("tap OCT-");
  await link.cmd("turn K3 1"); await is(`document.getElementById("pn-knobs").children[2].dataset.turn`, "a knob turned: lit"); await is(`!document.querySelector("#panel [data-turn]")`, "and dark again");
  await link.cmd("turn K3 -1"); await sleep(300);
  // the knobs, the keys: in the set
  const vary = await par("Vary"), motion = await par("Motion"), v0 = await js(vary), other = await js(motion);
  await fm("turn K2 6 60"); await is(`${vary} > ${v0}`, "KNOB 2 on Form: Vary, in the set");
  const v1 = await js(vary);
  await sleep(700); check(await js(vary) === v1 && await js(motion) === other, "it stays; what wasn't touched too");
  await fm("turn K2 -6 60"); await is(`${vary} < ${v1}`, "and back down");
  await page.click("#pn-pads [data-pad=ENV]"); await sleep(400);
  const chord = await all();
  await fm("turn K1 -4 60"); await is(`studio.st.pn.page === "Chord" && ${changed(chord)}`, "a page chosen with the mouse: the FM-1's knobs are that page's");
  await fm("tap EDIT"); await is(`studio.st.pn.page === "Chords"`, "Chords");
  await js(`studio.st.slot = 3`);
  const slot = await all(), root = await par("Root 4"), r0 = await js(root);
  await fm("tapkey 3", "tapkey 6"); await is(`${changed(slot)} && ${root} !== ${r0} && studio.st.slot === 3`, "a slot chosen with the mouse: the FM-1's keys write that one");
  for (let n = 0; n < 5 && await js("studio.st.pn.page") !== "Pattern"; n++) await fm("tap SEQ");
  await is("studio.st.pn.page === 'Pattern'", "Pattern");
  const steps = await all();
  await fm("tapkey w5"); await is(changed(steps), "a white key on it: a step, in the set"); await fm("tapkey w5");
  await fm("key w4 down", "wait 100"); await is("studio.st.pn.page === 'Pattern' && studio.st.pn.step === 4", "a step's key held: its own knobs");
  await fm("key w4 up"); await is("studio.st.pn.step === -1", "and let go");
  await fm("tap SEL", "key w0 down", "wait 100"); await is("studio.st.pn.strip === 'Chord strip'", "SEL, the chord's key held: its strip");
  check(await js(`document.querySelectorAll("[data-k][data-press]").length`) === 1, "the key shows as down");
  await shot("dongle-strip");
  await fm("key w0 up"); await is("studio.st.pn.strip === ''", "and let go");
  // held long enough to open its knobs, a key goes dark again: from the FM-1, then with the mouse, let go over it, beside it,
  // and with the window left meanwhile
  const dark = `!document.querySelector("#panel [data-k][data-press]") && !studio.fm.keys`, stuck = [];
  for (const k of ["w0", "w1", "w2", "w3", "w4", "w5", "w6", "w7", "b8"]) {
    await link.cmd(`key ${k} down`); const on = await until(`document.querySelectorAll("#panel [data-k][data-press]").length === 1 && studio.st.pn.strip`, 2000);
    await link.cmd(`key ${k} up`); if (!on || !(await until(dark, 1500))) stuck.push(k);
  }
  check(!stuck.length, `keys held on the FM-1: lit, then dark${stuck.length ? "; not: " + stuck.join(" ") : ""}`);
  const noise = await js("[...document.querySelectorAll('#panel [data-k]')].find((e) => e.textContent === 'Noise').dataset.k"), box = await page.locator(`#panel [data-k='${noise}']`).boundingBox();
  for (const how of ["over it", "beside it", "the window left"]) {
    await page.mouse.move(box.x + 10, box.y + 10); await page.mouse.down(); await sleep(700);
    if (how === "beside it") await page.mouse.move(box.x + 210, box.y + 10);
    if (how === "the window left") await js(`window.dispatchEvent(new Event("blur"))`); else await page.mouse.up();
    await is(`${dark} && studio.st.pn.strip === "Noise strip" && !studio.st.pn.down.size`, `Noise held with the mouse, let go ${how}: dark, its knobs stay`, 1500);
    if (how === "the window left") await page.mouse.up();
    await page.click("#panel >> text=✕"); await sleep(200);
  }
  const song = await js("studio.st.piece");
  await fm("turn PRESET 1"); await is(`studio.st.piece !== ${song}`, "PRESETS: the song", 8000);
  await sleep(1200); check(await js("studio.st.piece === studio.mir.last.piece"), "the emulator on it too");
  await fm("press GLO"); await sleep(800); await fm("release GLO"); await is("!studio.st.dirty && studio.st.lib.length > 0", "GLO held: the set saved in the library");

  await fm("tap HOME", "tap SEL"); await is("studio.st.pn.page === 'Arrangement'", "the desk");
  await fm("tap PLAY"); await is(`${button} === "Stop"`, "PLAY: the app plays"); check(await own("playing", 0), "the FM-1 does not");
  if (await js("studio.dg.show.length")) {         // (its screen: an emulator synced before it has no bytes for it)
    check(!(await screen("play")).equals(splash), "its screen: what plays here"); await shot("dongle-screen");
  } else console.log("  SKIPPED: the FM-1's screen (public/emu is older)");
  await fm("tapkey w5"); await is("studio.mir.last.mutes !== 0", "white 6: a part muted"); check(await own("mutes", 0), "not on the FM-1"); await fm("tapkey w5"); await is("!studio.mir.last.mutes", "and back");
  await fm("tap REC"); await is("studio.st.emuRec === 1", "REC: dub hold"); await fm("tap REC"); await is("studio.st.emuRec === 0", "and off");
  const bpm = await par("Tempo"), t0 = await js(bpm);
  await fm("tap OCT+"); await is(`${bpm} === ${t0} + 1`, "OCT+: the tempo");
  // a part muted with the app's own M: what the emulator is given for it is not the set's
  const level = await par("Bass"), l0 = await js(level);
  await js(`document.querySelector("[data-track=Bass] button[aria-label*=ute]").click()`); await sleep(900);
  await fm("tap HOME", "turn K2 2"); check(l0 > 0 && await js(level) === l0, `M on the Bass, then a knob: its level stays the set's (${l0})`);
  await js(`document.querySelector("[data-track=Bass] button[aria-label*=ute]").click()`); await sleep(600);
  await fm("tap SEL", "tap SEL"); await is("studio.st.pn.page === 'Play'", "SEL again: the Play page");
  await fm("key 12 down"); check(await js("!!(studio.fm.keys >>> 12 & 1)"), "a key played on the FM-1 is down here"); await fm("key 12 up"); await is("!studio.fm.keys", "and up");
  await fm("turn K2 5 60"); await is("studio.st.pn.v.cut !== 60 && studio.synth.known.cut === studio.st.pn.v.cut", "KNOB 2: the synth's Cutoff");
  // an instrument's window: the keys play it and are written with REC, KNOB 1-4 are its own
  await page.hover("[data-track=Bass]"); await page.click("[data-track=Bass] [data-open]");
  await is(`document.getElementById("rack-inst").open && document.getElementById("in-title").textContent === "BASS"`, "the Bass's window opens");
  await fm("key 15 down"); await is(`document.getElementById("in-last").textContent === "b3"`, "an FM-1 key shows in it"); check(await js("!studio.fm.keys"), "and is not the panel's meanwhile"); await fm("key 15 up");
  const k1 = `document.querySelector("#in-knobs [role=slider]").getAttribute("aria-valuenow")`, d0 = await js(k1);
  await fm("turn K1 -3"); await is(`${k1} !== "${d0}"`, "KNOB 1: the window's first");
  await page.click("#in-rec"); const n0 = await all();
  await fm("key 12 down", "key 12 up"); await is(changed(n0), "REC: the key written");
  await page.click("#rack-inst [data-close]");
  await fm("master 4096"); await is("studio.st.pn.master === 64", "MASTER: the volume");
  await shot("dongle-play");
  await fm("tap PLAY"); await is(`${button} === "Play"`, "PLAY: stopped"); await sleep(1500); check(await js(button) === "Play", "and stays so");
  check((await screen("stopped")).equals(splash), "the FM-1's screen: the splash again");

  check(await dump("after") === before && await own("piece", 0) && await own("dirty", 0), "nothing changed on the FM-1");
  await page.click("#pn-remote"); await sleep(400);
  const at = await js("studio.st.pn.page"); await fm("tap ENV"); check(await js("studio.st.pn.page") === at && await own("view", 1), "switched off: the FM-1's buttons are its own");
  await page.click("#pn-remote"); await is("studio.fm.on && studio.mir.last", "on again");
  await page.click("aside button >> text=Settings");   // (Live is there)
  await page.click("#live"); await is("studio.st.live && !studio.fm.on && !studio.st.pn.remote", "Live: the FM-1 is the sound, not the controls");
  await page.click("#pn-remote"); await is("!studio.st.live && studio.fm.on", "and the controls again: Live off");
});
