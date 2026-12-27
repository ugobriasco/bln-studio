// SPDX-License-Identifier: GPL-3.0-only
// The Play synth's recording kept with its song: recorded in the emulator, saved to the disk, there again when the app opens
// again and on its own song only, deleted; and the check before a Sync, on a simulated FM-1.
import fs from "node:fs";
import path from "node:path";
import { check, run, sleep } from "./app.js";
import { HOST, need } from "./bln1.js";

if (!need(HOST, "host/build_host.sh in bln-1")) process.exit(0);
await run("synth", { fm1: "wait 600\n" }, async ({ page, js, is, link, shot, tmp }) => {
  const rec = () => js("JSON.stringify(studio.M.recording(studio.st.set.pieces[studio.st.piece]))"), lib = path.join(tmp, "library"), name = await js("studio.st.item.name");
  const hold = async (k, ms) => { const b = await page.locator(`[data-k="${k}"]`).boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height - 6); await page.mouse.down(); await sleep(ms); await page.mouse.up(); };
  const pad = (n) => page.click(`[data-pad="${n}"]`);
  await page.click("[data-track=Synth] button >> nth=0"); check(/REC there keeps it/.test(await page.locator("[data-track=Synth]").innerText()) && await rec() === "null", "the Synth lane: nothing recorded");
  await pad("PLAY"); await is("studio.st.playing", "it plays", 12000); await sleep(600);
  check(!await js("studio.st.dirty"), "nothing changed by that");
  await pad("REC"); await sleep(2600); await hold(3, 350); await sleep(150); await hold(7, 250);
  await is("studio.M.recording(studio.st.set.pieces[0])", "REC on the Play page: the recording is the song's", 12000);
  const got = JSON.parse(await rec());
  check(got.notes.length === 2 && got.notes[1][2] > got.notes[0][2] && got.bars === 2 && await js("studio.st.dirty"), `both notes, two bars, not saved yet (${JSON.stringify(got.notes)})`);
  check(await page.locator("#synth-rec").count() === 1, "shown on its lane"); await shot("synth-recorded");
  await page.locator("#pn-knobs [role=slider]").nth(1).focus(); for (let i = 0; i < 5; i++) await page.keyboard.press("ArrowUp"); await sleep(1200);
  const cut = await js("studio.st.pn.v.cut"), now = JSON.parse(await rec());
  check(cut > 60 && now.sound.cut === cut && JSON.stringify(now.notes) === JSON.stringify(got.notes), `its sound too, as the knobs are turned (Cutoff ${now.sound.cut})`);
  await page.keyboard.press("Control+s"); await is("!studio.st.dirty", "saved");
  check(fs.readFileSync(path.join(lib, `${name}.bln1`)).includes('"synth":{"bars":2'), "in the set's file");

  // another song has none, and back: the same. Nothing of that is a change
  await js("document.querySelectorAll('#timeline [role=tab]')[1].click()"); await is("studio.st.piece === 1", "the next song"); await sleep(1500);
  check(await rec() === "null" && await page.locator("#synth-rec").count() === 0, "it has none");
  await js("document.querySelectorAll('#timeline [role=tab]')[0].click()"); await sleep(1500);
  check(await rec() === JSON.stringify(now) && !await js("studio.st.dirty"), "back: its own, nothing changed");

  // the app opened again: it's there, and the emulator loops it
  await page.reload(); await is("window.studio && studio.st.set && studio.M.recording(studio.st.set.pieces[0])", "opened again: it's there", 9000);
  check(await rec() === JSON.stringify(now) && await js("studio.st.pn.v.cut") === cut, "with all its notes and its sound");
  await page.click("[data-track=Synth] button >> nth=0"); await pad("PLAY"); await is("studio.st.playing", "it plays", 12000);
  await is("studio.st.btn >> 11 & 1", "REC's light: it loops", 6000); check(!await js("studio.st.dirty") && await rec() === JSON.stringify(now), "still as it was saved");

  // Sync: checked first, what stays here is said
  await page.click("#dev-connect"); await is("studio.st.slots", "the FM-1 connected", 20000);
  const quietly = (f) => js(`(async () => { const st = studio.st; st.devOp++; try { await st.pollP; return await (${f})(st.dev); } finally { st.devOp--; } })()`);   // (the FM-1 asked, the app's own polling aside)
  const stored = () => quietly("async (d) => (await d.list()).filter((e) => e.kind === 2).length");
  const put = (i, bytes, name) => js(`(() => { const st = studio.st, it = st.lib.find((x) => x.name === ${JSON.stringify(name)}); st.want = st.want.map((w, i) => (i === ${i} ? { from: ${bytes ? "null" : "it.id"}, name: it.name, bytes: ${bytes || "it.bytes"} } : w)); st.rev++; studio.bump(); })()`);
  await js("studio.st.slots = studio.st.slots.map(() => null), studio.st.want = studio.st.slots");
  const n0 = await stored();
  await put(4, "it.bytes.map((b, i) => (i === 700 ? b ^ 1 : b))", name); await page.click("#sync");
  await is(`document.querySelector("#ask p")?.textContent.includes("didn't pass the check")`, "a damaged set: said, not sent"); await shot("sync-wrong");
  check(await page.locator("#ask button").count() === 1, "nothing to go on with"); await page.click("#ask button");
  await is("!studio.st.asking", "closed"); check(await stored() === n0, "nothing written");
  await put(4, "", name); await page.click("#sync");
  await is(`document.querySelector("#ask p")?.textContent.includes("its synth recording (2 notes)")`, "a set with a recording: what stays here is said"); await shot("sync-check");
  await page.click("#ask button >> text=Sync"); await is("studio.st.asking && /Store set 5/.test(studio.st.asking.title)", "then the FM-1's question", 15000);
  await sleep(300); await link.cmd("tap GLO"); await is("!studio.st.asking && /^In sync/.test(studio.st.msg.text)", "stored", 20000);
  check(await quietly(`async (d) => !new TextDecoder("latin1").decode(await d.read(2, 4)).includes("STUD")`), "without the Studio's own");
  check(await js("!!studio.M.recording(studio.M.openSet(studio.st.lib.find((x) => x.name === studio.st.item.name).bytes).pieces[0])"), "the library still has it");

  // deleted
  await page.hover("[data-track=Synth]"); await page.click(`[aria-label="Delete the synth's recording"]`); check(await rec() === "null" && await js("studio.st.dirty"), "deleted: not saved yet");
  await sleep(1500); check(await rec() === "null", "gone from the emulator too");
});
