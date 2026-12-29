// SPDX-License-Identifier: GPL-3.0-only
// The grid: bars selected and zoomed, its notes and chords changed there, repeated, cleared, kept as a clip, and the lanes closed.
import { check, run } from "./app.js";
import { gridSong, P } from "./gridsong.js";

await run("grid", {}, async (t) => {
  const { page, js, is, shot } = t, { box, drag, names } = await gridSong(t), text = () => page.locator("#range").innerText();
  // the chords, over the bars; the notes named, a repeat and a note out of the chord told apart
  check(await names() === "Am7,Fmaj7", `the chords over the four bars in view (${await names()})`);
  const bass = await page.locator("[data-notes=Bass] [data-step]").evaluateAll((l) => l.map((e) => e.textContent + (e.dataset.step === "repeat" ? "'" : "")).join(" "));
  check(/^A E C A +F' C' Ab' F'/.test(bass), `the bass by its notes, along with each chord (${bass})`); await shot("grid");
  await page.click("#degrees"); check((await page.locator("[data-notes=Bass] [data-step]").first().innerText()) === "R", "R 3 5: its place over the root"); await page.click("text='A C E'");

  // bars selected: a drag on the ruler, on a lane, a chord clicked, an end moved, Esc
  await drag("#ruler", 1, 2, 4); check(await text() === "Bars 2–3", `dragged on the ruler (${await text()})`);
  const r = await box("#ruler"); await page.mouse.move(r.x + r.width * .75 - 2, r.y + 12); await page.mouse.down(); await page.mouse.move(r.x + r.width * .95, r.y + 12, { steps: 4 }); await page.mouse.up(); check(await text() === "Bars 2–4", `its end dragged (${await text()})`);
  await drag("[data-track=Kick] [data-bars]", 0, 1, 4); check(await text() === "Bars 1–2", "dragged on a lane");
  check(await js(`studio.M.stepState(${P}, 0, 0, 1)`) === 0, "no step written by it");
  await page.click("[data-block='1']"); check(await text() === "Bars 3–4" && await js("studio.st.track") === 0, "a chord clicked: its bars"); await shot("grid-chord");
  await page.keyboard.press("Escape"); check(await text() === "All bars", "Esc: none");

  // zoom, the whole song's strip
  await page.click("[aria-label='More bars']"); check(await names() === "Am7,Fmaj7,C,G" && await page.locator("#overview").count() === 0, "eight bars: the whole song");
  await drag("#ruler", 4, 5, 8); await page.click("#zoom-range"); check(await names() === "C" && await js("studio.st.view.from") === 4, "Fit: the bars selected"); 
  await drag("#overview", 5, 0, 8); check(await js("studio.st.view.from") === 0, "the strip dragged: the first bars"); await page.click("[aria-label='More bars']"); await page.click("[aria-label='More bars']");

  // the chords changed there
  await page.click("[data-block='2']"); await page.click("[data-chord=Dm]"); check(await names() === "Am7,Fmaj7,Dm,G", `another chord for those bars (${await names()})`); await page.click("#undo"); check(await names() === "Am7,Fmaj7,C,G", "Undo");
  await page.click("[data-block='3']"); await page.click("#range-clear"); check(await names() === "Am7,Fmaj7,C,Am7", `taken out of the loop (${await names()})`); await page.click("#undo");

  // a part's bars: again, cleared, kept
  await page.click("[data-track=Bass] [data-name]"); await drag("#ruler", 0, 1, 8); await page.click("#range-dup");
  check(await js(`studio.M.noteBars(${P}, "Bass")`) === 4 && await js(`studio.M.noteList(${P}, "Bass").length`) === 10, "Duplicate: the bass's two bars, now four"); check(await text() === "Bars 3–4", "the new ones selected");
  await page.click("#range-clear"); check(await js(`studio.M.noteList(${P}, "Bass").map((n) => n.s).join()`) === "0,6,12,16,20", "Clear: those gone"); await page.click("#undo"); await page.click("#undo"); check(await js(`studio.M.noteBars(${P}, "Bass")`) === 2, "undone, both");
  await drag("#ruler", 1, 1, 8); await page.click("[data-take=bass]"); check(await js(`(() => { const c = studio.st.clips[0]; return c.bars + ":" + JSON.stringify(c.notes); })()`) === "1:[[0,2,0],[4,1,1]]", "+ Clip: bar 2 only");

  // the synth's recording: a note moved, one put in, one taken out
  const rec = () => js(`JSON.stringify(studio.M.recording(${P}).notes)`), sy = async (s) => { const b = await box("#synth-rec"); return b.x + (s + .5) / 128 * b.width; };
  await page.evaluate('document.getElementById("synth-rec").scrollIntoView({ block: "center" })'); const nb = await page.locator("#synth-rec [data-step]").first().boundingBox(), y = nb.y + nb.height / 2;
  await page.mouse.move(await sy(1), y); await page.mouse.down(); await page.mouse.move(await sy(3), y, { steps: 5 }); await page.mouse.up(); check(await rec() === "[[2,4,60],[8,4,64],[18,6,67]]", `a synth note dragged (${await rec()})`);
  await page.mouse.dblclick(await sy(3), y); check(await rec() === "[[8,4,64],[18,6,67]]", `double-clicked: gone (${await rec()})`); await page.click("#undo"); await page.click("#undo"); check(await rec() === "[[0,4,60],[8,4,64],[18,6,67]]", "undone");

  // the lanes closed and opened, one or all, and kept so
  const tall = async (t) => Math.round((await box(`[data-track=${t}] [data-bars]`)).height), open0 = await tall("Bass");
  await page.click("[data-fold=Bass]"); check(await tall("Bass") < open0 && await page.locator("[data-notes=Bass] [data-step]").count() > 0, "a lane closed: a strip of its notes");
  await page.click("[data-fold=Drums]"); check(await page.locator("[data-track=Kick]").count() === 0, "the five drums as one"); await shot("grid-folded");
  await page.click("#lanes-all"); check(await page.locator("[data-fold][aria-expanded=true]").count() === 6, "all opened"); await shot("grid-open"); await page.click("#lanes-all"); check(await page.locator("[data-fold][aria-expanded=false]").count() === 6, "all closed"); await shot("grid-closed");
  await js("studio.st.dirty = false"); await page.reload(); await is("window.studio && studio.st.set", "opened again", 15000); check(await page.locator("[data-fold][aria-expanded=false]").count() === 6, "still closed");
});
