// SPDX-License-Identifier: GPL-3.0-only
// REC on a Play page from nothing: BLN-1 off, or stopped; and what ends it other than REC: PLAY's stop, another song.
import { check, run, sleep } from "./app.js";

await run("loop", {}, async ({ page, js, is, until }) => {
  const R = "studio.M.recording(studio.st.set.pieces[0])", step = (n) => until(`studio.st.ph.step === ${n}`, 6000);
  const hold = async (k) => { const b = await page.locator(`[data-k="${k}"]`).boundingBox(); await page.mouse.move(b.x + 10, b.y + b.height - 6); await page.mouse.down(); await sleep(200); await page.mouse.up(); };
  await page.click("[data-track=Synth] button >> nth=0");
  await page.click('[data-pad="REC"]'); await is("studio.st.playing && studio.st.listening?.on", "REC with BLN-1 off: on, playing, listening", 12000);
  await step(3); await hold(3); await step(9); await hold(8); await step(14);
  await page.click("#play"); await is(`${R}?.notes.length === 2 && !studio.st.playing`, "stopped while listening: looped");
  await page.click('[data-pad="REC"]'); await is("studio.st.playing && studio.st.listening?.on", "REC while stopped: it plays, and listens", 9000);
  await step(5); await hold(12); await js("document.querySelectorAll('#timeline [role=tab]')[1].click()");
  await is(`${R}?.notes.length === 3 && !studio.st.listening`, "another song opened: kept with the one it was played on");
  await sleep(800); check(await js("studio.M.recording(studio.st.set.pieces[1])") === null, "not with the other");
});
