// SPDX-License-Identifier: GPL-3.0-only
// Songs in the app: every set's in the library, dragged into the open set and onto others, moved, taken out, changed and saved,
// files on the disk.
import fs from "node:fs";
import path from "node:path";
import { check, run, sleep } from "./app.js";

await run("songs", {}, async ({ page, js, is, shot, tmp }) => {
  const dir = path.join(tmp, "library/Songs"), files = () => fs.readdirSync(dir).filter((x) => x.endsWith(".bln1"));
  const songs = () => js("studio.st.songs.map((s) => s.name).join()"), inSet = () => js("studio.st.set.pieces.map((p) => p.name).join()"), setHas = (n) => js(`studio.M.openSet(studio.st.lib.find((x) => x.name === ${JSON.stringify(n)}).bytes).pieces.map((p) => p.name).join()`);
  const song = (n) => page.locator(`[data-drop^="own:"]`, { hasText: n }).first(), set = (n) => page.locator(`[data-drop^="row:"]`, { hasText: n }).first(), mine = (k) => page.locator(`[data-drop="song:${k}"]`);
  const pick = (n) => song(n).locator("button").first().click({ position: { x: 12, y: 8 } }), icon = async (n, what) => { await pick(n); await song(n).locator(`[aria-label="${what}"]`).click(); };
  const seen = (to) => to.evaluate((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; });
  // (scrolled on the way, as the sidebar does at its edges, where the two are further apart than the window is high)
  const drag = async (from, to, dy = 0) => {
    await from.scrollIntoViewIfNeeded(); const a = await from.boundingBox(); await page.mouse.move(a.x + 30, a.y + a.height / 2); await page.mouse.down(); await page.mouse.move(a.x + 45, a.y + a.height / 2 + 8, { steps: 3 });
    if (!await seen(to)) { await to.evaluate((e) => e.scrollIntoView({ block: "center" })); await sleep(40); }
    const b = await to.boundingBox(); await page.mouse.move(b.x + 60, b.y + b.height / 2 + dy, { steps: 5 }); await sleep(60); await shot("song-drag"); await page.mouse.up(); await sleep(80);
  };
  await is("studio.st.songs.length > 8", "the library has the songs of every set");
  const n0 = await js("studio.st.songs.length"), every = await js("new Set(studio.st.lib.flatMap((x) => studio.M.openSet(x.bytes).pieces.map((p) => p.name))).size");
  check(n0 >= every && files().length === n0, `${n0} songs, a file each`); await shot("songs");
  const heads = await js(`[...document.querySelectorAll("aside[data-scroll] button[aria-expanded]")].map((b) => b.querySelector("span").textContent).join()`);
  check(heads === "Set,Sets,FM-1,Library,Songs,Clips,Settings,BLN-1 site", `Sets of its own, the Library with Songs and Clips (${heads})`);

  // a new set filled with songs
  await page.click("aside >> text=New"); await page.locator(`[aria-label="Open it in the grid"]`).click(); await is("studio.st.set.pieces.length === 1", "a new set: one song");
  const [a, b] = (await songs()).split(",");
  await drag(song(a), mine(0), 8); check(await inSet() === `Song 1,${a}` && await js("studio.st.piece === 1 && studio.st.dirty"), "a song dragged under it: in, open, not saved yet");
  await icon(b, "Add it to the open set"); check(await inSet() === `Song 1,${a},${b}`, "its icon: at the end");
  await drag(mine(2), mine(0), -8); check(await inSet() === `${b},Song 1,${a}` && await js("studio.st.piece === 0"), "dragged up in the set");
  await page.click("#undo"); check(await inSet() === `Song 1,${a},${b}`, "Undo");
  await mine(0).locator("[role=tab]").click(); await mine(0).locator("[data-act]").click(); check(await inSet() === `${a},${b}`, "Song 1 taken out"); await shot("songs-in-set");
  check(await js("studio.st.songs.length") === n0, "the library's songs as they were");
  await page.dblclick("[data-drop='song:0'] [role=tab]"); await page.keyboard.type("Umbau"); await page.keyboard.press("Enter"); await page.keyboard.press("Control+s"); await is("!studio.st.dirty", "saved");
  check((await songs()).startsWith(`Umbau,${b}`) && await js("studio.st.songs[0].versions.length === 1") && files().includes("Umbau.bln1") && files().length === n0, "the library's song follows, its version before kept");
  check(!(await setHas("Hauptraum")).includes("Umbau"), "the other sets keep theirs");
  await drag(song("Umbau"), set("Morgengrauen")); const full = (await setHas("Morgengrauen")).split(",").length;
  check((await setHas("Morgengrauen")).endsWith(",Umbau") || (full === 8 && await js("/full/.test(studio.st.msg.text)")), `onto another set: added, or full (${full})`);
  await page.locator(`[data-drop^="own:"]`).first().scrollIntoViewIfNeeded(); await drag(mine(1), set("Berlin 1")); const f1 = (await setHas("Berlin 1")).split(",").length;
  check((await setHas("Berlin 1")).endsWith(`,${b}`) || (f1 === 8 && await js("/full/.test(studio.st.msg.text)")), `a song of the open set onto another (${f1})`);

  // the library's own: new, renamed, duplicated, moved, found, deleted
  await page.click("#new-song"); await is(`studio.st.songs[0].name === "New song"`, "a new song"); await song("New song").locator("button").first().dblclick({ position: { x: 12, y: 8 } }); await page.keyboard.type("Skizze"); await page.keyboard.press("Enter");
  await is(`studio.st.songs[0].name === "Skizze"`, "renamed"); await icon("Skizze", "Duplicate it"); check((await songs()).startsWith("Skizze,Skizze 2,Umbau"), "duplicated");
  await drag(song("Skizze 2"), song("Umbau"), 9); check((await songs()).startsWith("Skizze,Umbau,Skizze 2"), "moved");
  await page.fill("#find-song", "umb"); check(await page.locator(`[data-drop^="own:"]`).count() === 1, "found"); await page.fill("#find-song", "");
  await icon("Skizze 2", "Delete Skizze 2"); await icon("Umbau", "Delete Umbau"); check((await songs()).startsWith(`Skizze,${b}`) && await inSet() === `Umbau,${b}`, "deleted: the set keeps it");
  const before = await songs(); await sleep(200); await page.reload(); await is("window.studio && studio.st.set", "opened again", 15000);
  check(await songs() === before, "the same songs, in the same order: one deleted stays so"); check(files().length === (await songs()).split(",").length, "a file each");
  await page.locator(`[data-drop^="row:"]`, { hasText: "New set" }).locator("button").first().click(); await page.keyboard.press("Delete"); check(await songs() === before, "a set deleted: its songs stay");
});
