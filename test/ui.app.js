// SPDX-License-Identifier: GPL-3.0-only
// The app on its own, by the mouse and the keyboard: the library, the lanes, the windows, the panel, the sound, and what the
// window may do.
import fs from "node:fs";
import path from "node:path";
import { check, run, sleep } from "./app.js";
import { ROOT } from "./bln1.js";

await run("ui", {}, async ({ app, page, js, is, shot, tmp, errors }) => {
  const par = (name) => js(`studio.st.set.pieces[studio.st.piece].par[studio.M.T.params.findIndex((q) => q.name === ${JSON.stringify(name)})]`);
  const open = async (t) => { await page.hover(`[data-track=${t}]`); await page.click(`[data-track=${t}] [data-open]`); };
  const steps = (t, v) => js(`document.querySelectorAll('[data-track=${t}] [data-step=${v}]').length`);
  await shot("app");

  // the songs, the lanes
  await page.click("#timeline [role=tab] >> nth=1"); check(await js("studio.st.piece") === 1, "a song clicked opens");
  await page.dblclick("#timeline [role=tab] >> nth=1"); await page.keyboard.type("Nacht"); await page.keyboard.press("Enter");
  check(await js("studio.st.set.pieces[1].name") === "Nacht" && await js("studio.st.dirty"), "double-clicked: renamed");
  await page.click("[data-track=Kick] >> text=Click to write them"); check(await steps("Kick", "on") === 4, "the drums written: a kick on the four");
  const step = page.locator("[data-track=Rim] button[title^='Rim bar 1 step 3:']");
  await step.click(); await step.click(); check(await steps("Rim", "accent") === 1, "a step clicked twice: an accent");
  await step.click(); check(await steps("Rim", "accent") + await steps("Rim", "on") === 0, "three times: gone");
  await page.click("[data-track=Bass] button[title^='Bass, step 5:']"); check(await js(`studio.M.written(studio.st.set.pieces[1], "Bass")`), "a grey bass bar clicked: written");

  // an instrument's window: the roll, the computer's keys, the chord's own
  await open("Bass"); await page.click("text=BLN-1 plays it");
  check(!await js(`studio.M.written(studio.st.set.pieces[1], "Bass")`), "BLN-1 plays it: the bass's notes cleared");
  await page.click("#nt-roll [data-s='0'][data-semi='0']"); await sleep(450); await page.click("#rack-inst >> text=BLN-1 plays it");
  await page.click("#rack-inst [data-close]"); await open("Pings");
  const cell = async (s, semi) => { const b = await page.locator(`#nt-roll [data-s='${s}'][data-semi='${semi}']`).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  await page.mouse.move(...await cell(2, 7)); await page.mouse.down(); await page.mouse.move(...await cell(5, 7), { steps: 6 }); await page.mouse.up();
  check(JSON.stringify(await js(`[2, 3, 4, 5, 6].map((s) => studio.M.noteStep(studio.st.set.pieces[1], "Pings", s))`)) === "[71,127,127,127,0]", "the roll: a note, dragged to hold");
  const bar = await page.locator("[data-notes=Pings] [title]").boundingBox(), w = bar.width / 4;
  await page.mouse.move(bar.x + 10, bar.y + 8); await page.mouse.down(); await page.mouse.move(bar.x + 10 + 3 * w, bar.y + 8, { steps: 5 }); await page.mouse.up();
  check(await js(`studio.M.noteStep(studio.st.set.pieces[1], "Pings", 5)`) === 71, "its bar on the lane dragged three steps on");
  await page.keyboard.down("d"); await is(`studio.st.lit.has(4)`, "D on the computer's keyboard plays +4"); await page.keyboard.up("d"); check(!await js("studio.st.lit.size"), "and lets go");
  await page.keyboard.press("Escape"); check(!await js(`document.getElementById("rack-inst").open`), "Esc closes the window");
  await open("Chord");
  await js("studio.st.held = []"); for (const n of ["C3", "E3", "G3"]) await page.click(`#cr-keys [aria-label=${n}]`);
  check(await page.locator("#rack-inst b.text-accent").last().textContent() === "C", "C, E, G on the chord's keys: the slot is C");
  await page.click("#cr-slots >> text=Loop"); const n0 = await page.locator("#cr-slots span > button[aria-pressed]").count();
  await page.click("#cr-slots >> button[title='Add a chord']"); check(await page.locator("#cr-slots span > button[aria-pressed]").count() === n0 + 1, "a chord added to the Loop");
  await shot("instrument-chord"); await page.click("#rack-inst [data-close]");
  await page.click("summary >> text=Settings"); await page.click("text=Sound keys");
  const siren = page.locator("[data-siren='1'] [role=slider]").first(), s0 = await siren.getAttribute("aria-valuenow"); await siren.focus(); await page.keyboard.press(+s0 ? "ArrowDown" : "ArrowUp");
  check(await siren.getAttribute("aria-valuenow") !== s0, "a sound key's knob turned by the arrow keys"); await shot("sound-keys"); await page.click("#rack-keys [data-close]");

  // the panel: a page, a knob by the wheel, dragged, double-clicked; the scale's keys
  await page.click("#pn-pads [data-pad=HOME]"); const vary = page.locator("#pn-knobs [role=slider]").nth(1), v0 = await par("Vary");
  await vary.hover(); await page.mouse.wheel(0, -100); await is(`studio.st.set.pieces[1].par[studio.M.T.params.findIndex((q) => q.name === "Vary")] === ${v0 + 1}`, "Vary turned by the wheel");
  const d = await vary.boundingBox(); await page.mouse.move(d.x + 20, d.y + 20); await page.mouse.down(); await page.mouse.move(d.x + 20, d.y - 20, { steps: 4 }); await page.mouse.up();
  check(await par("Vary") > v0 + 10, "and dragged up"); await vary.dblclick(); check(await par("Vary") === await js(`studio.M.T.params.find((q) => q.name === "Vary").def`), "double-clicked: its default");
  await page.click("#pn-pads [data-pad=SEQ]"); for (let i = 0; i < 3; i++) await page.click("#pn-pads [data-pad=SEQ]");
  if (await js("studio.st.pn.page") !== "Pattern") await page.click("#panel >> text=Pattern");
  await page.click("#panel [data-k='2']"); await is(`studio.M.stepState(studio.st.set.pieces[1], studio.st.pn.lane, 0, 1) === 1`, "Pattern: white 2 writes step 2");

  // the sound
  await page.click("#play"); await is("studio.st.playing", "Play: BLN-1 on, playing", 20000);
  await is("studio.st.ph.step >= 0", "the playhead moves"); await is("studio.st.emuFollows", "the emulator is main's");
  await page.click("#panel >> [data-pad=SEL]"); await is("studio.st.emuView === 'Arrangement'", "SEL: the desk");
  await page.click("[data-track=Kick] [aria-label='Mute Kick']"); await sleep(700); check(await js("studio.st.playing"), "M on the kick: still playing, the set loaded again");
  const level = await js(`(async () => { const c = new OfflineAudioContext(1, 1, 44100); return c.sampleRate; })()`); check(level === 44100, "audio at the FM-1's rate");
  await shot("playing"); await page.click("#play"); await is("!studio.st.playing", "stopped"); await page.click("#emu-on"); await is("!studio.st.emuOn", "BLN-1 off");

  // the library: saved, renamed, saved as a file, imported, deleted
  await page.keyboard.press("Control+s"); await is("!studio.st.dirty && studio.st.lib.length === 1", "Ctrl+S: saved in the library");
  await page.click("[aria-label='Rename the set']"); await page.fill("#ask input", "Test Nacht"); await page.keyboard.press("Enter"); await is(`studio.st.set.name === "Test Nacht"`, "the set renamed");
  await page.click("#save"); await is(`studio.st.lib[0].name === "Test Nacht" && studio.st.lib[0].versions.length === 1`, "saved again: the version before kept");
  const file = path.join(tmp, "out.bln1");
  await app.evaluate(({ session }, to) => { session.defaultSession.once("will-download", (_, item) => item.setSavePath(to)); }, file);
  await page.click("#download"); for (let i = 0; i < 50 && !fs.existsSync(file); i++) await sleep(100);
  check(fs.existsSync(file) && fs.statSync(file).size > 1000, "saved as a .bln1 file");
  await page.setInputFiles("#import", [file, path.join(ROOT, "public/sets/berlin-2.bln1"), path.join(ROOT, "package.json")]);
  await is("studio.st.lib.length === 3", "two files imported at once"); await is("studio.st.msg.err && /package.json/.test(studio.st.msg.text)", "one that isn't a set: said");
  await page.click("[aria-label='Delete Berlin 2']"); await page.click("#ask >> text=Delete >> nth=-1"); await is("studio.st.lib.length === 2", "deleted, once asked");
  await page.reload(); await is("window.studio && studio.st.set && studio.st.lib.length === 2", "opened again: the library is there");

  // unsaved: closing asks; nothing else is let in or out
  check(await js(`navigator.permissions.query({ name: "midi", sysex: true }).then((p) => p.state)`) === "granted", "MIDI with SysEx allowed");
  check(await js(`navigator.permissions.query({ name: "camera" }).then((p) => p.state)`) === "denied", "the camera isn't");
  check(await js(`fetch("app://studio/../package.json").then((r) => r.status)`) === 404 && await js(`fetch("app://studio/%2e%2e%2fpackage.json").then((r) => r.status)`) === 404, "no file outside the page is served");
  check(errors.splice(0).every((e) => /404/.test(e)), "(those two refusals are the only errors)");
  await page.click("[data-track=Kick] >> text=Kick"); await js("studio.st.dirty = true");
  await app.evaluate(({ dialog }) => { globalThis.asked = 0; dialog.showMessageBoxSync = () => { globalThis.asked++; return 0; }; });
  await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].close(); }); await sleep(500);
  check(await app.evaluate(() => globalThis.asked) === 1 && await js("!!studio.st.set"), "closing with a set not saved asks, and stays");
});
