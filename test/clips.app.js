// SPDX-License-Identifier: GPL-3.0-only
// Clips in the app: kept from every lane while BLN-1 plays, what it plays by itself too; dragged into songs and back; changed
// and tried in their window; undone; there again when the app opens again. And the sidebar, one block that scrolls as one.
import fs from "node:fs";
import path from "node:path";
import { check, run, sleep } from "./app.js";

await run("clips", {}, async ({ page, js, is, shot, tmp, until }) => {
  page.setDefaultTimeout(5000);
  const dir = path.join(tmp, "library/Clips"), files = () => (fs.existsSync(dir) ? fs.readdirSync(dir).sort().join() : ""), names = () => js("studio.st.clips.map((c) => c.name).join()"), P = "studio.st.set.pieces[studio.st.piece]";
  const row = (n) => page.locator(`[data-drop^="clip:"]`, { hasText: n }).first(), lane = (part) => page.locator(`[data-drop="lane:${part}"]`), clip = (n) => js(`studio.st.clips.find((c) => c.name === ${JSON.stringify(n)})`);
  const icon = async (n, what) => { await row(n).locator("button").first().click({ position: { x: 8, y: 8 } }); await row(n).locator(`[aria-label^="${what}"]`).click(); };
  // onto: a place, held there till it's looked at
  const drag = async (from, to, { dy = 0, look = null } = {}) => {
    await from.scrollIntoViewIfNeeded();
    const a = await from.boundingBox(), x = a.x + Math.min(40, a.width / 2), y = a.y + a.height / 2;
    await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 14, y + 6, { steps: 3 });
    const b = await to.boundingBox(); await page.mouse.move(b.x + Math.min(60, b.width / 2), b.y + b.height / 2 + dy, { steps: 6 }); await sleep(60);
    if (look) await look();
    await page.mouse.up(); await sleep(80);
  };
  check(await page.locator("aside >> text=None yet").count() === 1, "none at first");
  const scrollers = () => js(`[...document.querySelectorAll("aside *")].filter((e) => e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY)).length`);
  check(await scrollers() === 0 && await js(`getComputedStyle(document.querySelector("aside")).overflowY`) === "scroll", "the sidebar: nothing in it scrolls by itself, all of it does");
  // (+ Clip is over the lanes, for the one chosen)
  const NAME = { drums: "Kick", bass: "Bass", pings: "Pings", chord: "Chord", synth: "Synth" }, take = async (part) => { await page.click(`[data-track=${NAME[part]}] [data-name]`); await page.click(`[data-take=${part}]`); };
  for (const x of Object.keys(NAME)) { await page.click(`[data-track=${NAME[x]}] [data-name]`); check(await page.locator(`[data-take=${x}]`).count() === 1 && (x !== "drums" || await page.locator("[data-take=drums]").isDisabled()), `+ Clip for ${x}${x === "drums" ? "; off where nothing was heard yet" : ""}`); }

  // while it plays: what BLN-1 plays by itself, the last bars of it
  await js(`(() => { const p = ${P}, i = (n) => studio.M.T.params.findIndex((q) => q.name === n); p.par[i("Tempo")] = 180; p.par[studio.M.P_SMODE] = 0; p.par[i("Pings")] = 60; for (const n of ["Vary", "Bass vary"]) p.par[i(n)] = 0; studio.st.dirty = true; })()`);
  await page.click("#play"); await is("studio.st.playing", "it plays", 20000);
  await is("['bass','chord','drums','pings'].every((x) => studio.st.heardAny.split(',').includes(x))", "the parts are heard", 20000);
  await until("studio.st.emuBars > 84", 20000);
  for (const x of ["drums", "bass", "pings", "chord"]) { await take(x); await sleep(60); }
  const song = await js(`${P}.name`), d = await clip(`${song} drums`), b = await clip(`${song} bass`), pn = await clip(`${song} pings`), ch = await clip(`${song} chords`);
  check(d && d.bars === 4 && d.lanes[0] === "x...".repeat(16), `drums kept while it plays: 4 bars, a kick on every beat (${d && d.lanes[0]})`);
  check(b && b.notes.length > 1 && b.from === "bass" && pn && pn.notes.length > 0, `bass and pings (${b && b.notes.length}, ${pn && pn.notes.length} notes)`);
  check(ch && ch.chords.length > 0 && ch.key === await js(`${P}.par[studio.M.PAR.ROOT]`), `the chords it went through (${JSON.stringify(ch && ch.chords)})`);
  check(await js("studio.st.playing") && await page.locator("aside input[aria-label=\"The clip's name\"]").count() === 0, "still playing, nothing asked"); await shot("clips-kept");
  // the synth, by hand, without REC
  await page.click("[data-track=Synth] [data-name]"); const k = await page.locator('[data-k="5"]').boundingBox(); await page.mouse.move(k.x + 8, k.y + k.height - 6);
  await until("[1, 2, 3, 4].includes((studio.st.emuBars - 1) & 15)");   // (early in a bar: a clip ends with its bar, and would cut a note begun on its last step)
  await page.mouse.down(); await sleep(400); await page.mouse.up();
  await is("studio.st.heardAny.includes('synth')", "a key played on the synth: heard"); await take("synth");
  const sy = await clip(`${song} synth`); check(sy && sy.notes.length === 1 && sy.notes[0][1] > 1, `kept without REC (${JSON.stringify(sy && sy.notes)})`);
  await take("drums"); check((await names()).startsWith(`${song} drums 2,`), "again: a name of its own");
  await sleep(200); check(files().split(",").length === 6 && files().includes(`${song} drums.json`), `a file each (${files()})`);

  // into a song: only the lanes that take it; 4 bars of bass, all heard; undone
  await drag(row(`${song} bass`), lane("bass"), { look: async () => {
    check(await page.locator("[data-drop^='lane:'].outline-dashed, [data-drop^='lane:'].outline-solid").count() === 3 && /put it in .*'s bass/.test(await page.locator("body").innerText()), "dragged: the three lanes that take notes are marked"); await shot("clips-drag"); } });
  const bars = await js(`studio.M.noteBars(${P}, "Bass")`); check(bars === b.bars && await js(`studio.M.noteList(${P}, "Bass").length`) > 0 && await js("studio.st.dirty"), `dropped on Bass: its ${bars} bars are the song's`);
  await is("studio.st.playing", "still playing"); await page.click("#undo"); check(!await js(`studio.M.written(${P}, "Bass")`), "Undo: BLN-1's own again");
  await js(`studio.st.clips = studio.st.clips.map((c) => (c.name === "${song} bass" ? { ...c, bars: 4, notes: [[0, 1, 0], [16, 1, 3], [32, 1, 5], [48, 1, 7]] } : c)); studio.bump()`);
  await icon(`${song} bass`, "Put it in"); check(await js(`studio.M.noteBars(${P}, "Bass")`) === 4, "its arrow: into the open song, where it came from"); await sleep(700);
  const t0 = await js("studio.st.emuBars"); await until(`studio.st.emuBars > ${t0 + 84}`, 20000); await js(`(() => { const p = ${P}; window.keep = p.studio.bass; })()`);
  check(await page.locator("[data-track=Bass] [data-step]").count() === 4, "its four bars on the lane");
  const heardBass = await js(`(async () => { const p = ${P}; const was = [p.par.slice(), p.studio]; studio.M.clearNotes(p, "Bass"); studio.bump(); return was; })()`);
  await take("bass"); const h = await clip(`${song} bass 2`); await js(`(() => { const p = ${P}; p.studio = { ...p.studio, bass: window.keep }; studio.M.setNoteStep(p, "Bass", 0, 64); studio.bump(); })()`);
  check(heardBass && h && h.bars === 4 && [0, 3, 5, 7].every((x) => h.notes.some((n) => n[2] === x && n[0] % 16 === 0)) && h.notes.length === 4, `BLN-1 played all four bars (${JSON.stringify(h && h.notes)})`);
  await drag(row(`${song} drums`), lane("bass")); check(await js(`studio.M.noteBars(${P}, "Bass")`) === 4 && !await js(`studio.M.drumBars(${P})`), "drums on Bass: nothing");
  await drag(row(`${song} drums`), lane("drums")); check(await js(`studio.M.drumBars(${P})`) === 4, "on any drum lane: all five");
  const n0 = await js("studio.M.recording(studio.st.set.pieces[1])"); await drag(row(`${song} synth`), page.locator("#timeline [role=tab] >> nth=1"));
  check(n0 === null && await js("studio.M.recording(studio.st.set.pieces[1]).notes.length") === 1 && await js("studio.st.piece") === 0, "a synth take on a song of the set: in its Synth");
  await page.click("[data-track=Synth] [data-name]"); await drag(row(`${song} synth`), lane("synth")); await is("studio.st.btn >> 11 & 1", "on Synth: it loops there", 6000); check(await js("studio.M.recording(studio.st.set.pieces[0]).notes.length") === 1, "the song's recording");
  await page.click("#play"); await is("!studio.st.playing", "stopped");
  await drag(row(`${song} chords`), lane("chord")); check(await js(`studio.M.written(${P}, "Chord")`) || !ch.hits, "chords on Chord");

  // a lane's name into the clips; reordered; renamed; duplicated; deleted
  await drag(page.locator("[data-track=Pings] [data-name]"), row(`${song} chords`), { dy: -8, look: () => shot("clips-lane-drag") });
  const l = (await names()).split(","); check(l.indexOf(`${song} pings 2`) === l.indexOf(`${song} chords`) - 1, "a lane's name dragged between two clips: kept there");
  await drag(row(`${song} pings 2`), row(l[0]), { dy: -8 }); check((await names()).startsWith(`${song} pings 2`), "a clip dragged to the top");
  await row(`${song} pings 2`).dblclick({ position: { x: 60, y: 10 } }); await page.keyboard.type("Drip"); await page.keyboard.press("Enter"); check((await names()).startsWith("Drip,"), "double-clicked: renamed");
  await icon("Drip", "Duplicate"); check((await names()).startsWith("Drip,Drip 2,"), "duplicated, below it"); await icon("Drip 2", "Delete"); check(!(await names()).includes("Drip 2"), "deleted");
  await page.click("#undo"); check((await names()).includes("Drip 2"), "Undo: there again");
  await page.click("[aria-label='Show drums']"); check(await page.locator(`[data-drop^="clip:"]`).count() === 2, "only the drums shown"); await page.click("[aria-label='Show all']");

  // its window: drums, notes, chords; tried alone, then the song as it was
  const make = async (kind) => { await page.click("#new-clip"); await page.click(`[data-drop=clips] >> text="${kind}"`); }, now = () => js("studio.st.clips.find((c) => c.id === studio.st.clip)");
  await make("Drums"); await page.click("#rack-clip [data-cell='4.4']"); await page.click("#rack-clip [data-cell='4.4']"); check((await now()).lanes[4] === "....X...........", "a new drums clip: a step pressed twice, accented");
  await page.selectOption("#rack-clip [aria-label='How many bars']", "2"); check((await now()).bars === 2 && (await now()).lanes[4][20] === "X", "2 bars"); await shot("clip-drums");
  const was = await js(`JSON.stringify([${P}.par, ${P}.studio])`); await page.click("#clip-play"); await is("studio.st.playing && studio.st.trying", "Play: heard alone", 9000); await is("studio.st.ph.step > 2", "it goes round", 6000);
  await page.click("#rack-clip [data-cell='3.2']"); await sleep(600); check(await js("studio.st.playing"), "changed while it plays");
  await page.click("#clip-play"); await is("!studio.st.playing && !studio.st.trying", "stopped"); check(await js(`JSON.stringify([${P}.par, ${P}.studio])`) === was, "the song as it was");
  await page.click("#undo"); check((await now()).lanes[3] === ".".repeat(32), "Undo: the step gone"); await page.click("#rack-clip [data-close]");
  await make("Notes"); const cell = async (s, semi) => { const q = await page.locator(`#clip-roll [data-s='${s}'][data-semi='${semi}']`).boundingBox(); return [q.x + q.width / 2, q.y + q.height / 2]; };
  await page.mouse.move(...await cell(2, 7)); await page.mouse.down(); await page.mouse.move(...await cell(5, 7), { steps: 5 }); await page.mouse.up(); await page.mouse.click(...await cell(2, 0));
  check(JSON.stringify((await now()).notes) === "[[2,1,0],[2,4,7]]", `notes: one dragged to hold, one under it (${JSON.stringify((await now()).notes)})`); await shot("clip-notes");
  await page.click("#rack-clip [data-close]"); await page.click("[data-track=Synth] [data-name]"); await icon("New notes", "Edit"); await js("studio.st.clips.find((c) => c.id === studio.st.clip).from = 'synth'"); const rec = await js(`JSON.stringify(studio.M.recording(${P}))`);
  await page.click("#clip-play"); await is("studio.st.playing && studio.st.btn >> 11 & 1", "tried on the synth", 9000); await sleep(1500); await page.keyboard.press("Escape"); await is("!studio.st.playing", "the window closed: stopped"); await sleep(500);
  check(await js(`JSON.stringify(studio.M.recording(${P}))`) === rec, "the song's own recording untouched");
  await make("Chords"); await page.click("#rack-clip >> text=+ Chord"); await page.locator("#rack-clip [aria-label=Root]").nth(1).selectOption({ label: "F" }); await page.locator("#rack-clip [aria-label=Kind]").nth(1).selectOption({ label: "major" }); await page.locator("#rack-clip [aria-label='How many changes it lasts']").first().selectOption("2");
  check(JSON.stringify((await now()).chords) === `[{"r":9,"q":2,"x":0,"n":2},{"r":5,"q":1,"x":0,"n":1}]`, "chords: another, its root, kind and length"); await shot("clip-chords"); await page.click("#rack-clip [data-close]");

  // there again when the app opens again; the song's 4 bars too
  await page.keyboard.press("Control+s"); await is("!studio.st.dirty", "saved"); const all = await names();
  await page.reload(); await is("window.studio && studio.st.set && studio.st.clips.length", "opened again", 15000);
  check(await names() === all && await js(`studio.M.noteBars(${P}, "Bass")`) === 4, "the same clips in the same order; the song has its 4 bars of bass");
  const box = await js(`(() => { const a = document.querySelector("aside"); a.scrollTop = 1e6; return [a.scrollHeight > a.clientHeight, ${"a.scrollTop"} > 0]; })()`); check(box[0] && box[1] && await scrollers() === 0, "the sidebar scrolls as one");
  await page.click("aside >> text=« Fold").catch(() => {}); await is("document.querySelector('aside [title$=\" clips\"]')", "folded: Clips on the rail");
});
