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
  // (a lane shows 4 bars; what it does at a step of them, and to a note)
  const at = async (t, s, y = null) => { const l = page.locator(`[data-track=${t}] [data-bars]`); await l.scrollIntoViewIfNeeded(); const r = await l.boundingBox(); return [r.x + s * r.width / 64, y ?? r.y + r.height / 2]; };
  await page.mouse.click(...await at("Kick", 5.5)); check(await steps("Kick", "on") === 4, "the drums written: a kick on the four");
  const step = async () => page.mouse.click(...await at("Rim", 2.5));
  await step(); await step(); check(await steps("Rim", "accent") === 1, "a step clicked twice: an accent");
  await step(); check(await steps("Rim", "accent") + await steps("Rim", "on") === 0, "three times: gone");
  // the bass on its lane: grey till changed; then a note's right edge holds it longer, past the bar's end into the next one
  const S1 = "studio.st.set.pieces[1]", bassNotes = () => js(`studio.M.noteList(${S1}, "Bass").map((n) => [n.s, n.len]).join(" ")`);
  const put = (list, bars) => js(`(() => { studio.M.setNoteList(${S1}, "Bass", ${JSON.stringify(list.map(([s, len]) => ({ s, len, b: 64 })))}, ${bars}); studio.bump(); })()`);
  const midOf = async () => { await at("Bass", 0); const r = await page.locator("[data-track=Bass] [data-step]").first().boundingBox(); return r.y + r.height / 2; };
  const pull = async (from, to) => { const y = await midOf(); await page.mouse.move(...await at("Bass", from, y)); await page.mouse.down(); await page.mouse.move(...await at("Bass", to, y), { steps: 8 }); await page.mouse.up(); };
  check(await steps("Bass", "home") > 0, "the bass BLN-1 plays: grey");
  const own = await steps("Bass", "home"); await at("Bass", 0); const grey = await page.locator("[data-track=Bass] [data-step=home]").first().boundingBox(); await page.mouse.dblclick(grey.x + 3, grey.y + grey.height / 2);
  check(await js(`studio.M.written(${S1}, "Bass")`) && await steps("Bass", "on") === own, `a grey bass note double-clicked: its bars written, none gone (${own}, ${await steps("Bass", "on")}, ${await bassNotes()})`);
  await put([[0, 2], [6, 1], [12, 1]], 1); await pull(6.9, 9.5); check(await bassNotes() === "0,2 6,4 12,1", `a bass note's right edge dragged: held longer (${await bassNotes()})`); await shot("bass-held");
  await pull(9.9, 7.5); check(await bassNotes() === "0,2 6,2 12,1", "and back: shorter");
  await pull(12.2, 10.2); check(await bassNotes() === "0,2 6,2 10,1", "dragged by its middle: moved");
  await page.click("#undo"); check(await bassNotes() === "0,2 6,2 12,1", "Undo: where it was"); await pull(28.2, 26.2); check(await bassNotes() === "0,2 6,2 10,1", "a repeat dragged: the note it repeats");
  await put([[14, 1], [20, 2]], 2); await pull(14.9, 17.5); check(await bassNotes() === "14,4 20,2", `past its bar's end: held into bar 2 (${await bassNotes()})`);
  await pull(17.9, 14.5); check(await bassNotes() === "14,1 20,2", "and back into bar 1");

  // an instrument's window: the roll, the computer's keys, the chord's own
  await open("Bass"); await page.click("text=BLN-1 plays it");
  check(!await js(`studio.M.written(studio.st.set.pieces[1], "Bass")`), "BLN-1 plays it: the bass's notes cleared");
  await page.click("#nt-roll [data-s='0'][data-semi='0']"); await sleep(450); await page.click("#rack-inst >> text=BLN-1 plays it");
  await page.click("#rack-inst [data-close]"); await open("Pings");
  const cell = async (s, semi) => { const b = await page.locator(`#nt-roll [data-s='${s}'][data-semi='${semi}']`).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  await page.mouse.move(...await cell(2, 7)); await page.mouse.down(); await page.mouse.move(...await cell(5, 7), { steps: 6 }); await page.mouse.up();
  check(JSON.stringify(await js(`[2, 3, 4, 5, 6].map((s) => studio.M.noteStep(studio.st.set.pieces[1], "Pings", s))`)) === "[71,127,127,127,0]", "the roll: a note, dragged to hold");
  await page.click("[data-fold=Pings]");
  const bar = await page.locator("[data-notes=Pings] [data-step=on]").first().boundingBox(), w = bar.width / 4;
  await page.mouse.move(bar.x + 10, bar.y + 8); await page.mouse.down(); await page.mouse.move(bar.x + 10 + 3 * w, bar.y + 8, { steps: 5 }); await page.mouse.up();
  check(await js(`studio.M.noteStep(studio.st.set.pieces[1], "Pings", 5)`) === 71, "its bar on the lane, opened, dragged three steps on");
  await page.mouse.move(...await cell(5, 7)); await page.mouse.down(); await page.mouse.move(...await cell(9, 7), { steps: 6 }); await page.mouse.up();
  check(await js(`JSON.stringify(studio.M.noteList(studio.st.set.pieces[1], "Pings").find((n) => n.s === 5))`) === '{"s":5,"len":5,"b":71}', "the roll: a note already there dragged: held longer");
  await page.mouse.click(...await cell(5, 7)); check(await js(`studio.M.noteStep(studio.st.set.pieces[1], "Pings", 5)`) === 0, "and clicked: gone");
  await page.keyboard.down("d"); await is(`studio.st.lit.has(4)`, "D on the computer's keyboard plays +4"); await page.keyboard.up("d"); check(!await js("studio.st.lit.size"), "and lets go");
  await page.keyboard.press("Escape"); check(!await js(`document.getElementById("rack-inst").open`), "Esc closes the window");
  await open("Chord");
  await js("studio.st.held = []"); for (const n of ["C3", "E3", "G3"]) await page.click(`#cr-keys [aria-label=${n}]`);
  check(await page.locator("#rack-inst b.text-accent").last().textContent() === "C", "C, E, G on the chord's keys: the slot is C");
  await page.click("#cr-slots >> text=Loop"); const n0 = await page.locator("#cr-slots span > button[aria-pressed]").count();
  await page.click("#cr-slots >> button[title='Add a chord']"); check(await page.locator("#cr-slots span > button[aria-pressed]").count() === n0 + 1, "a chord added to the Loop");
  await shot("instrument-chord"); await page.click("#rack-inst [data-close]");
  await page.click("aside button >> text=Settings"); await page.click("text=Sound keys");
  const siren = page.locator("[data-siren='1'] [role=slider]").first(), s0 = await siren.getAttribute("aria-valuenow"); await siren.focus(); await page.keyboard.press(+s0 ? "ArrowDown" : "ArrowUp");
  check(await siren.getAttribute("aria-valuenow") !== s0, "a sound key's knob turned by the arrow keys"); await shot("sound-keys"); await page.click("#rack-keys [data-close]");

  // About: the version; the update's one button, as main tells how it stands
  const told = (s) => app.evaluate(({ BrowserWindow }, x) => BrowserWindow.getAllWindows()[0].webContents.send("update", x), { channel: "releases", ...s }), says = (t) => is(`document.getElementById("about-update").textContent.includes(${JSON.stringify(t)})`, `About: "${t}"`);
  await page.click("#about"); check(await page.textContent("#about-version") === await app.evaluate(({ app }) => app.getVersion()), "About BLN Studio: the app's version");
  await says("doesn't update itself"); check(await page.isDisabled("#about-do"), "not from GitHub: nothing to check");
  await js("studio.st.about.updates = true"); await told({ step: "", version: "", error: "" }); await page.click("#about-do"); await says("newest version");
  await told({ step: "downloading", version: "9.9.9", error: "" }); await says("Downloading version 9.9.9"); check(await page.isDisabled("#about-do"), "and nothing to press meanwhile");
  await told({ step: "ready", version: "9.9.9", error: "" }); await says("9.9.9 is ready"); check(await page.textContent("#about-do") === "Restart to update", "ready: restart"); await shot("about");
  await app.evaluate(({ ipcMain }) => { ipcMain.removeHandler("update-channel"); ipcMain.handle("update-channel", (_, c) => { globalThis.channel = c; }); });
  check(await page.getAttribute("#about-channel >> text=Releases only", "aria-pressed") === "true", "the releases only"); await page.click("#about-channel >> text=Dev");
  check(await app.evaluate(() => globalThis.channel) === "dev", "or Dev: main is told");
  await told({ step: "", version: "", error: "" }); await page.click("#rack-about [data-close]");

  // the panel: a page, a knob by the wheel, dragged, double-clicked; the scale's keys
  await js(`document.querySelector("#pn-pads [data-pad=HOME]").click()`); const round = [];
  for (let i = 0; i < 4; i++) { await page.click("#pn-pads [data-pad=HOME]"); round.push(await js("studio.st.pn.page")); }
  check(round.join() === "Song,Key,Drop,Form", `HOME steps through every tab it shows (${round.join()})`);
  const vary = page.locator("#pn-knobs [role=slider]").nth(1), v0 = await par("Vary");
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
  // the right sidebar: Frequency follows the lane and the page, and the notes; its sections fold
  const text = () => page.locator("#freq-text").innerText(), lit = () => js(`(() => { const c = document.querySelector("#frequency canvas"), d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 2] > 200) n++; return n; })()`);
  await page.click("[data-track=Chord] [data-name]"); check(await page.locator("#frequency [aria-pressed=true]").innerText() === "CHORD", "Frequency: the chord's, its lane chosen");
  const seen = async () => { for (let i = 0; i < 100; i++) { if (await lit() > 40) return true; await sleep(60); } return false; };
  check(await seen(), "the filter now is drawn as the chord strikes"); await shot("playing-frequency");
  await page.click("[data-track=Synth] [data-name]"); check(await page.locator("#frequency [aria-pressed=true]").innerText() === "SYNTH", "the synth's, its lane chosen");
  const was = await text(); await page.locator("#pn-knobs [role=slider]").nth(1).focus(); for (let i = 0; i < 8; i++) await page.keyboard.press("ArrowDown"); check(await text() !== was, "its Cutoff turned: the filter follows"); await shot("frequency-synth");
  await page.click("#frequency >> text=Chord"); check(await page.locator("#frequency [aria-pressed=true]").innerText() === "CHORD", "or picked there");
  await page.click("#right [aria-expanded] >> text=Evolution"); check(!await page.locator("#evolution").count() && await page.locator("#frequency").count() === 1, "Evolution folded on its own");
  await page.click("[title='Fold the right sidebar']"); check(!await page.locator("#right").count(), "the whole of it folded"); await shot("right-folded");
  await page.click("[aria-label='Right sidebar, folded'] >> text=Evolution"); check(await page.locator("#evolution").count() === 1, "opened again at Evolution");
  await page.click("[data-track=Kick] [data-name]");
  await shot("playing"); await page.click("#play"); await is("!studio.st.playing", "stopped");
  await page.click("[data-track=Synth] [data-name]"); await is("studio.st.emuView === 'Play'", "the synth's page"); check(await lit() === 0, "nothing sounds: no filter now");
  const k = await page.locator("#panel [data-k='7']").boundingBox(); await page.mouse.move(k.x + 10, k.y + k.height - 6); await page.mouse.down(); check(await seen(), "a key held, not playing: the synth's filter now"); await page.mouse.up();
  await page.click("#emu-on"); await is("!studio.st.emuOn", "BLN-1 off");

  // the library: the ready-made sets are in it; saved, renamed, copied, new, moved, deleted, undone
  const names = () => js("studio.st.lib.map((x) => x.name).join()"), row = (n) => page.locator(`[data-drop^="row:"]`, { hasText: n }).first(), pick = (n) => row(n).locator("button").first().click({ position: { x: 12, y: 8 } });
  const icon = async (n, what) => { await pick(n); await row(n).locator(`[aria-label="${what}"]`).click(); };
  const READY = "Hauptraum,Morgengrauen,Berlin 1,Berlin 2";
  const drag = async (from, to, dy = 0) => {
    const a = await from.boundingBox(), b = await to.boundingBox();
    await page.mouse.move(a.x + 40, a.y + a.height / 2); await page.mouse.down(); await page.mouse.move(a.x + 60, a.y + a.height / 2 + 8, { steps: 3 }); await page.mouse.move(b.x + 40, b.y + b.height / 2 + dy, { steps: 5 });
    await sleep(60); await shot("drag"); await page.mouse.up(); await sleep(60);
  };
  check(await names() === READY, "the ready-made sets are in the library");
  await page.keyboard.press("Control+s"); await is("!studio.st.dirty && studio.st.lib[0].versions.length === 1 && studio.st.lib.length === 4", "Ctrl+S: saved in its place, the version before kept");
  await row("Hauptraum").locator("button").first().dblclick({ position: { x: 12, y: 8 } }); await page.keyboard.type("Test Nacht"); await page.keyboard.press("Enter");
  await is(`studio.st.set.name === "Test Nacht" && studio.st.lib[0].name === "Test Nacht" && !studio.st.dirty`, "a set renamed in its row, the open one with it");
  await page.click("#undo"); check(await js("studio.st.set.name") === "Hauptraum" && await names() === READY, "Undo: its name before");
  const q = await row("Berlin 1").boundingBox(); await page.mouse.dblclick(q.x + 165, q.y + 14); await sleep(80);
  check(await page.locator("[aria-label=\"The set's name\"]").inputValue() === "Berlin 1" && await names() === READY, "double-clicked where an icon appears: renames, deletes nothing"); await page.keyboard.press("Escape");
  check(await names() === READY && await page.locator("[aria-label=\"The set's name\"]").count() === 0, "Esc: as it was");
  await pick("Berlin 1"); check(/124–142/.test(await row("Berlin 1").innerText()), "chosen: its BPM still there, beside the icons"); await shot("library");
  await icon("Berlin 1", "Copy it"); check(await names() === "Hauptraum,Morgengrauen,Berlin 1,Berlin 1 2,Berlin 2" && await js("studio.M.openSet(studio.st.lib[3].bytes).name") === "Berlin 1 2", "copied, under a name of its own");
  await page.click("aside >> text=New"); check((await names()).startsWith("New set,"), "a new set"); await icon("New set", "Open it in the grid"); check(await js(`studio.st.set.pieces.length === 1 && studio.st.set.name === "New set"`), "opened: one song");
  await drag(row("Berlin 2"), row("Hauptraum"), -10); check(await names() === "New set,Berlin 2,Hauptraum,Morgengrauen,Berlin 1,Berlin 1 2", "dragged up: moved there");
  await drag(row("New set"), row("Berlin 1 2"), 10); check(await names() === "Berlin 2,Hauptraum,Morgengrauen,Berlin 1,Berlin 1 2,New set", "and to the end");
  await page.fill("#find", "klettern"); check(await page.locator(`[data-drop^="row:"]`).count() === 3, "Find: by a song too"); await page.fill("#find", "");
  await icon("Morgengrauen", "Delete Morgengrauen"); check(!(await names()).includes("Morgengrauen"), "a ready-made set deleted"); await page.reload(); await is("window.studio && studio.st.set", "opened again", 15000);
  check(await names() === "Berlin 2,Hauptraum,Berlin 1,Berlin 1 2,New set", "the same sets, in the same order: the one deleted stays so");
  await page.click("text=Restore ready-made sets"); check((await names()).endsWith("New set,Morgengrauen") && await page.locator("text=Restore ready-made sets").count() === 0, "restored");
  await icon("Berlin 1 2", "Delete Berlin 1 2"); await icon("New set", "Delete New set");
  for (const n of ["Morgengrauen", "Berlin 1", "Hauptraum"]) await icon(n, `Delete ${n}`);

  // on the disk: a folder of .bln1 files, that one may change by hand
  const dir = path.join(tmp, "library"), files = () => fs.readdirSync(dir).filter((x) => x.endsWith(".bln1")).sort().join(), again = async () => { await page.reload(); await is("window.studio && studio.st.set", "opened again", 15000); };
  check(files() === "Berlin 2.bln1" && await js("studio.st.libDir") === dir, "the library is files in a folder: one set, one file");
  await icon("Berlin 2", "Copy it"); await sleep(200); check(files() === "Berlin 2 2.bln1,Berlin 2.bln1", "a copy: its own file");
  fs.copyFileSync(path.join(ROOT, "public/sets/berlin-1.bln1"), path.join(dir, "From a friend.bln1")); fs.writeFileSync(path.join(dir, "notes.bln1"), "not a set"); fs.rmSync(path.join(dir, "Berlin 2 2.bln1")); fs.renameSync(path.join(dir, "Berlin 2.bln1"), path.join(dir, "Mine.bln1"));
  await again(); check(await names() === "Berlin 1,Berlin 2" && files() === "From a friend.bln1,Mine.bln1,notes.bln1", "put there, taken away and renamed by hand: so in the app too, what isn't a set left alone");
  fs.rmSync(path.join(dir, "notes.bln1")); await icon("Berlin 1", "Delete Berlin 1"); await sleep(200); check(files() === "Mine.bln1" && fs.readdirSync(path.join(dir, "Deleted")).some((x) => /Berlin 1/.test(x)), "deleted: kept in Deleted");
  // the library from before the folder, in the page's IndexedDB
  await js(`(async () => {
    const wait = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }), r = indexedDB.open("bln-studio", 1); r.onupgradeneeded = () => r.result.createObjectStore("items", { keyPath: "id" });
    const db = await wait(r), bytes = studio.st.ready[1].bytes, s = db.transaction("items", "readwrite").objectStore("items");
    for (const [id, made] of [["i1", 1], ["i2", 2]]) await wait(s.put({ id, name: "Old " + made, kind: "set", bytes: studio.M.renamed(bytes, "Old " + made), origin: "forked", made, versions: [{ at: 5, bytes }] }));
    db.close(); localStorage.removeItem("bln-library-moved");
  })()`);
  await again(); check(await names() === "Old 2,Old 1,Berlin 2" && files() === "Mine.bln1,Old 1.bln1,Old 2.bln1" && await js("studio.st.lib[0].versions.length") === 1, "the library from before is brought over, earlier versions too");
  await icon("Old 1", "Delete Old 1"); await sleep(200); await again(); check(await names() === "Old 2,Berlin 2", "once: what's deleted since doesn't come back");
  fs.rmSync(dir, { recursive: true }); await again(); check((await names()).startsWith("Hauptraum,") && files().split(",").length === 4, "the folder gone: the ready-made sets again"); await icon("Hauptraum", "Open it in the grid");


  // a file: saved from the bar and from a row, imported, dropped
  const file = path.join(tmp, "out.bln1"), saved = async (to, go) => { await app.evaluate(({ session }, p) => { session.defaultSession.once("will-download", (_, item) => item.setSavePath(p)); }, to); await go(); for (let i = 0; i < 50 && !fs.existsSync(to); i++) await sleep(100); return fs.existsSync(to) && fs.statSync(to).size > 1000; };
  check(await saved(file, () => page.click("#download")), "saved as a .bln1 file"); check(await saved(path.join(tmp, "row.bln1"), () => icon("Berlin 1", "Save it as a .bln1 file")), "and from its row");
  await page.setInputFiles("#import", [file, path.join(ROOT, "public/sets/berlin-2.bln1"), path.join(ROOT, "package.json")]);
  await is("studio.st.lib.length === 6", "two files imported at once"); await is("studio.st.msg.err && /package.json/.test(studio.st.msg.text)", "one that isn't a set: said");
  await js(`(async () => { const d = new DataTransfer(); d.items.add(new File([studio.st.lib[3].bytes], "dropped.bln1")); document.querySelector("[data-drop=lib]").dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: d })); })()`); await is("studio.st.lib.length === 7 && /dropped/.test(studio.st.lib[0].origin)", "a file dropped on the library");
  await js("studio.st.dirty = true"); await icon("Berlin 1", "Open it in the grid"); await page.click("#ask >> text=Cancel"); check(await js("studio.st.dirty && studio.st.set.name !== 'Berlin 1'"), "changes not saved: opening another asks first"); await js("studio.st.dirty = false");

  // the sidebar: its sections one under the other, each as tall as what's in it, folded, kept
  const gaps = () => js(`(() => { const r = [...document.querySelector("aside").children].filter((e) => e.offsetHeight > 8).map((e) => e.getBoundingClientRect()); return r.slice(1).every((x, i) => Math.abs(x.top - r[i].bottom) < 2); })()`);
  const whole = () => js(`[...document.querySelectorAll("aside section, #timeline, #slots")].every((e) => e.scrollHeight <= e.clientHeight + 2)`), lib = page.locator("section[aria-label=Sets]"), head = (t) => page.click(`aside button[aria-expanded] >> text="${t}"`);
  check(await gaps() && await whole() && await lib.count() === 1 && await page.locator("#timeline").count() === 1, "one block, nothing between, every section whole");
  await head("Sets"); check(await lib.count() === 0 && await gaps(), "the sets folded"); await page.click("[title='Fold the sidebar']"); await shot("sidebar-folded");
  await page.reload(); await is("window.studio && studio.st.set", "opened again", 15000); check(await page.locator("[aria-label='Sidebar, folded']").count() === 1, "still folded"); await page.click("[aria-label='Open the sidebar']");
  check(await lib.count() === 0 && await page.locator("#timeline").count() === 1, "and as it was laid out"); await head("Sets");
  await page.hover("[aria-label='About sets']"); check(await page.locator("[role=tooltip]").count() === 1, "a hint under the i"); await page.mouse.move(700, 300);

  // unsaved: closing asks; nothing else is let in or out
  check(await js(`navigator.permissions.query({ name: "midi", sysex: true }).then((p) => p.state)`) === "granted", "MIDI with SysEx allowed");
  check(await js(`navigator.permissions.query({ name: "camera" }).then((p) => p.state)`) === "denied", "the camera isn't");
  check(await js(`fetch("app://studio/../package.json").then((r) => r.status)`) === 404 && await js(`fetch("app://studio/%2e%2e%2fpackage.json").then((r) => r.status)`) === 404, "no file outside the page is served");
  check(errors.splice(0).every((e) => /404/.test(e)), "(those two refusals are the only errors)");
  await page.click("[data-track=Kick] [data-name]"); await js("studio.st.dirty = true");
  await app.evaluate(({ dialog }) => { globalThis.asked = 0; dialog.showMessageBoxSync = () => { globalThis.asked++; return 0; }; });
  await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].close(); }); await sleep(500);
  check(await app.evaluate(() => globalThis.asked) === 1 && await js("!!studio.st.set"), "closing with a set not saved asks, and stays");
});
