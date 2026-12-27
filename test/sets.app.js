// SPDX-License-Identifier: GPL-3.0-only
// The FM-1's 8 slots in the sidebar, on a simulated FM-1: read, sets dragged in and out, between slots, renamed, cleared, and
// put there by Sync, each question answered on the FM-1. What it really holds is read back over the set protocol.
import { check, run, sleep } from "./app.js";
import { HOST, need } from "./bln1.js";

if (!need(HOST, "host/build_host.sh in bln-1")) process.exit(0);
await run("sets", { fm1: "wait 600\n" }, async ({ page, js, is, link, shot }) => {
  const slot = (i) => page.locator(`[data-drop="slot:${i - 1}"]`), row = (n) => page.locator(`[data-drop^="row:"]`, { hasText: n }).first(), bin = () => page.locator("[data-drop=bin]"), text = async (l) => (await l.innerText()).replace(/\s+/g, " ").trim();
  const drag = async (from, to, dy = 0) => {
    await from.scrollIntoViewIfNeeded(); const a = await from.boundingBox(), x = a.x + 40, y = a.y + a.height / 2;
    await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 14, y + 8, { steps: 3 }); await sleep(40);
    let b = await to.boundingBox();
    const box = await page.locator("aside[data-scroll]").boundingBox(), seen = () => b.y > box.y + 34 && b.y + b.height < box.y + box.height - 34;   // (out of sight: held at the sidebar's edge till it scrolls there)
    if (!seen()) { await page.mouse.move(x, b.y < box.y + 9 ? box.y + 8 : box.y + box.height - 8, { steps: 3 }); for (let i = 0; i < 60 && !seen(); i++) { await sleep(30); b = await to.boundingBox(); } await page.mouse.move(x, box.y + box.height / 2); await sleep(80); b = await to.boundingBox(); }
    await page.mouse.move(b.x + 40, b.y + b.height / 2 + dy, { steps: 5 }); await sleep(40); await shot("sets-drag"); await page.mouse.up(); await sleep(60);
  };
  // (what is on the FM-1, asked of it again, not of the app)
  const there = () => js(`(async () => { studio.st.devOp++; try { await studio.st.pollP; return (await studio.st.dev.list()).filter((e) => e.kind === 2).map((e) => e.index + 1 + " " + e.name).join(); } finally { studio.st.devOp--; } })()`);
  const asked = (re, what) => is(`studio.st.asking && ${re}.test(studio.st.asking.title)`, what, 15000);
  const answer = async (b, then, what) => { await sleep(300); await link.cmd(`tap ${b}`); await is(then, what, 20000); };
  const SYNCED = "!studio.st.asking && /^In sync/.test(studio.st.msg.text)", lib = () => js("studio.st.lib.map((x) => x.name).join()");

  check(await page.locator("#slots").count() === 0, "not connected: Connect, no slots");
  await page.click("#dev-connect"); await is("studio.st.slots", "Connect: its slots read", 20000);
  const n0 = await there(); await shot("sets-connected");
  if (n0) { await page.click("#clear"); await page.click("#sync"); for (let i = 0; i < n0.split(",").length; i++) { await asked("/Delete/", "emptied first"); await answer("GLO", "studio.st.asking?.title !== undefined || true", "yes"); await sleep(700); } await is(SYNCED, "empty", 15000); }

  // three sets staged, stored with one question
  await drag(row("Hauptraum"), slot(1)); await drag(row("Berlin 1"), slot(3)); await drag(row("Berlin 2"), slot(4));
  check(await text(slot(1)) === "1 Hauptraum new" && await text(page.locator("#sync")) === "SYNC 3 CHANGES" && await there() === "", "dragged onto slots: they wait, nothing sent yet"); await shot("sets-waiting");
  await page.click("#sync"); await asked("/Store 3 sets/", "Sync: one question for three sets"); await shot("sets-asking");
  await answer("GLO", SYNCED, "GLO: stored"); check(await there() === "1 Hauptraum,3 Berlin 1,4 Berlin 2", "the FM-1 holds them");
  check(await text(slot(1)) === "1 Hauptraum 128–142" && await text(page.locator("#sync")) === "IN SYNC" && await page.locator("#sync").isDisabled(), "in sync");

  // swapped, renamed, answered no, undone
  await drag(slot(3), slot(4)); check(await text(slot(3)) === "3 Berlin 2 was Berlin 1" && await text(slot(4)) === "4 Berlin 1 was Berlin 2", "slot onto slot: swapped");
  await slot(1).locator("button").dblclick(); await page.keyboard.type("Keller"); await page.keyboard.press("Enter"); check(/^1 Keller/.test(await text(slot(1))), "a slot's set renamed");
  await page.click("#sync"); await asked("/Store 3 sets/", "asked"); await answer("REC", "!studio.st.asking && studio.st.msg.err && /answered no/.test(studio.st.msg.text)", "no on the FM-1: said");
  check(await there() === "1 Hauptraum,3 Berlin 1,4 Berlin 2" && await text(page.locator("#sync")) === "SYNC 3 CHANGES", "nothing changed there; they still wait");
  await page.click("#undo"); await page.click("#undo"); check(await page.locator("#sync").isDisabled(), "Undo, twice: in sync again");

  // out: into the library, a renamed one as its own
  await slot(3).locator("button").dblclick(); await page.keyboard.type("Keller"); await page.keyboard.press("Enter"); await page.click("#sync"); await asked("/Store set 3/", "one set: its own question"); await answer("GLO", SYNCED, "stored");
  check(await text(slot(3)) === "3 Keller only here", "not in the library: said"); await drag(slot(3), row("Hauptraum"), -10); check(await lib() === "Keller,Hauptraum,Morgengrauen,Berlin 1,Berlin 2" && await text(slot(3)) === "3 Keller 124–142", "dragged into the library: copied where it's dropped");
  await drag(slot(1), row("Berlin 1")); check(await lib() === "Keller,Hauptraum,Morgengrauen,Berlin 1,Berlin 2", "one that is there already isn't doubled");

  // a newer version in the library: Sync takes it over
  await row("Hauptraum").locator("button").first().click({ position: { x: 12, y: 8 } }); await row("Hauptraum").locator("[aria-label='Open it in the grid']").click();
  await js("studio.M.setPar(studio.st.set.pieces[0], studio.M.PAR.TEMPO, 120)"); await page.keyboard.press("Control+s");
  await is(`document.querySelector('[data-drop="slot:0"]').innerText.includes("update")`, "saved in the library: its slot is older now");
  await page.click("#sync"); await asked("/Store set 1/", "asked"); await answer("GLO", SYNCED, "stored"); check(await text(slot(1)) === "1 Hauptraum 120–142", "the new version is there");

  // emptied: the bin, Clear, all
  await drag(slot(4), slot(4)); await page.mouse.move(700, 300);
  { const a = await slot(4).boundingBox(); await page.mouse.move(a.x + 40, a.y + 12); await page.mouse.down(); await page.mouse.move(a.x + 50, a.y + 30, { steps: 3 }); await sleep(60); const b = await bin().boundingBox(); await page.mouse.move(b.x + 60, b.y + 12, { steps: 4 }); await sleep(60); await page.mouse.up(); await sleep(60); }
  check(await text(slot(4)) === "4 empty was Berlin 2", "dropped on the bin: to be emptied");
  await slot(3).locator("button").click(); check(await text(page.locator("#clear")) === "CLEAR 3", "a slot clicked: Clear is for it"); await page.click("#clear");
  await page.click("#sync"); await asked("/Delete set 3/", "a question for each emptied"); await answer("GLO", `studio.st.asking && /Delete set 4/.test(studio.st.asking.title)`, "and the next"); await answer("GLO", SYNCED, "emptied");
  check(await there() === "1 Hauptraum", "gone from the FM-1"); check((await lib()).startsWith("Keller,"), "the library untouched");

  // a new set, as the FM-1 takes it
  await page.click("aside >> text=New"); await drag(row("New set"), slot(8)); await page.click("#sync"); await asked("/Store set 8/", "a new set sent"); await answer("GLO", SYNCED, "taken"); check(await there() === "1 Hauptraum,8 New set", "and kept");
  await is("studio.st.dev", "connected"); await slot(8).locator("button").focus(); await page.keyboard.press("Delete"); await page.click("#sync"); await asked("/Delete set 8/", "the Delete key on a slot"); await answer("GLO", SYNCED, "emptied");

  // folded, it opens for a drag. Playing: refused, nothing lost. Unplugged and back: what waited still waits
  await page.click(`aside button[aria-expanded] >> text="FM-1"`); check(await page.locator("#slots").count() === 0, "the FM-1's part folded"); await drag(row("Morgengrauen"), slot(2)); check(await js("studio.st.want[1].name") === "Morgengrauen", "it opens while a set is dragged");
  await page.click(`aside button[aria-expanded] >> text="FM-1"`);
  await js("studio.st.dev.link.input.state = 'disconnected'; navigator.requestMIDIAccess().then((m) => m.onstatechange?.())"); await is("!studio.st.dev && !studio.st.slots", "unplugged: Connect again"); await shot("sets-unplugged");
  await js("navigator.requestMIDIAccess().then((m) => { m.inputs.get('in').state = 'connected'; })"); await page.click("#dev-connect"); await is("studio.st.want && studio.st.want[1] && studio.st.want[1].name === 'Morgengrauen'", "back: what waited still waits", 20000);
  await page.click("#clear"); await page.click("#undo"); check(await js("studio.st.want[0].name") === "Hauptraum", "Clear all, undone");
});
