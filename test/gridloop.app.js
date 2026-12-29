// SPDX-License-Identifier: GPL-3.0-only
// The bars selected on the grid, played round and round: what BLN-1 plays is listened to. And the chords after an edit.
import { check, run, sleep } from "./app.js";
import { gridSong, P } from "./gridsong.js";

await run("gridloop", {}, async (t) => {
  const { page, js, is, shot, until } = t, { box, drag, names } = await gridSong(t);
  // played round: bars 3-4 (Fmaj7 alone), then 3-6 (over a change)
  const since = async (f) => js(`window.ev.filter((e) => e[0] >= ${await js("window.t0")}).filter(${f})`), mark = async (n) => { await js(`window.t0 = 16 * Math.ceil(studio.st.emuBars / 16) + 16`); const t = await js("window.t0"); await until(`studio.st.emuBars > ${t + 16 * n + 2}`, 25000); };
  await page.click("[aria-label='More bars']"); await page.click("[data-block='1']"); await page.click("#range-loop"); check(await js("studio.st.loop"), "Loop on");
  await page.click("#play"); await is("studio.st.playing", "it plays", 20000); await is("studio.st.emuBars > 2", "(from the top)", 20000);
  await mark(4); const ch = await since("(e) => e[1] === 0x92"), roots = [...new Set(ch.map((e) => `${Math.round(e[0]) % 32}:${e[2] % 12}`))].sort((a, b) => parseInt(a) - parseInt(b)).join(" ");
  check(roots === "0:5 6:0 12:8 16:5 20:6", `bars 3–4 round and round: the bass on F (${roots})`); check(await js("studio.st.chordNow.name") === "Fmaj7", "the chord sounding is Fmaj7");
  const syn = [...new Set((await since("(e) => e[1] === 0x9e")).map((e) => `${Math.round(e[0]) % 32}:${e[2]}`))].sort((a, b) => parseInt(a) - parseInt(b)).join(" "); check(syn === "0:60 8:64 18:67", `the synth's too (${syn})`);
  const bars = new Set(); for (let i = 0; i < 40; i++) { bars.add(await js(`document.querySelector("[data-now]")?.dataset.now`)); await sleep(60); } check([...bars].sort().join() === "2,3", `shown there (${[...bars]})`); await shot("grid-loop");
  await drag("#ruler", 3, 4, 8); await drag("#ruler", 2, 5, 8); await mark(8);
  // (the root on each bar's first step: runs of two bars; and the bar shown is one of the chord that sounds)
  const by = async () => { const roots = (await since("(e) => e[1] === 0x92")).filter((e) => Math.round(e[0]) % 16 === 0).slice(0, 8).map((e) => e[2] % 12); return roots.join(" "); }, two = /^(5 )?(0 0 5 5 ?)+|^(0 )?(5 5 0 0 ?)+/;
  const seq = await by(); check(seq.length >= 15 && two.test(seq) && !/[79]/.test(seq), `bars 3–6: F and C, two bars each (${seq})`);
  const pairs = async () => { const all = new Set(); for (let i = 0; i < 90; i++) { const [b, s, c] = await js(`[+document.querySelector("[data-now]")?.dataset.now, (studio.st.emuBars - 1) & 15, studio.st.chordNow?.name]`); if (s > 2 && s < 14) all.add(`${b + 1}:${c}`); await sleep(60); } return [...all].sort().join(" "); };
  const shown = await pairs(); check(shown === "3:Fmaj7 4:Fmaj7 5:C 6:C", `each bar under its chord (${shown})`);
  await js(`studio.M.setPar(${P}, studio.M.PAR.BASS, 80)`); await page.click("[data-track=Kick] [data-name]"); const kb = await box("[data-track=Rim] [data-bars]"); await page.mouse.click(kb.x + 5.5 / 128 * kb.width, kb.y + 8);
  await mark(8); const seq2 = await by(); check(two.test(seq2) && !/[79]/.test(seq2), `a step written meanwhile: still so (${seq2})`);
  check(await names() === "Am7,Fmaj7,C,G" && await js(`studio.M.noteBars(${P}, "Bass")`) === 2, "the song itself is as it was");
  await page.click("#range-loop"); await sleep(600); const rows = []; for (let i = 0; i < 5; i++) { const n = await js("studio.st.chordNow && studio.st.chordNow.name"); if (rows.at(-1) !== n) rows.push(n); await until(`studio.st.chordNow && studio.st.chordNow.name !== ${JSON.stringify(n)}`, 8000); }
  check(new Set(rows).size === 4, `Loop off: all four chords again (${rows})`);
  // an edit while it plays doesn't begin the chords again
  await until("studio.st.chordNow.name === 'C'", 12000); await page.mouse.click(kb.x + 9.5 / 128 * kb.width, kb.y + 8); await sleep(700); await until("studio.st.chordNow.name !== 'C'", 12000); check(await js("studio.st.chordNow.name") === "G", `an edit as C sounds: then G, not the first again (${await js("studio.st.chordNow.name")})`);
  await page.click("#play"); await is("!studio.st.playing", "stopped");
});
