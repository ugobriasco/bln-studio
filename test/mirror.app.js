// SPDX-License-Identifier: GPL-3.0-only
// The FM-1 mirrored (Ugo, 2026-12-27), end to end: what's pressed and turned on the simulated FM-1 shows and acts in the app:
// its pages, knobs, song, strips, steps, saving; PLAY, the mutes, dub hold, the Play pages' keys in the emulator.
import { check, run, sleep } from "./app.js";
import { HOST, need } from "./bln1.js";

if (!need(HOST, "host/build_host.sh in bln-1")) process.exit(0);
await run("mirror", { fm1: "wait 900\n" }, async ({ js, is, link, shot }) => {
  await js(`document.getElementById("dev-connect").click()`);
  await is(`!document.getElementById("live").disabled`, "Connect: the FM-1 answers", 15000);
  const fm = async (...l) => { for (const x of l) await link.cmd(x); await sleep(250); };
  const P = (name) => js(`studio.M.T.params.findIndex((q) => q.name === ${JSON.stringify(name)})`);
  await is("studio.mir.last", "it is mirrored as soon as it's connected");
  await is("studio.st.pn.page === 'Form'", "its page shown");
  for (const [b, want] of [["ENV", "Chord"], ["ARP", "Pings"], ["ARP", "Pings voice"], ["SAVE", "Noise"], ["FX", "Dub"], ["LFO", "Bass"], ["SEQ", "Drums"], ["EDIT", "Chords"], ["GLO", "Set"], ["SEL", "Arrangement"], ["HOME", "Form"]]) {
    await fm(`tap ${b}`);
    await is(`studio.st.pn.page === ${JSON.stringify(want)}`, `${b}: ${want}`);
  }
  const vary = await P("Vary"), motion = await P("Motion"), par = (i) => js(`studio.st.set.pieces[studio.st.piece].par[${i}]`), other = await par(motion);
  await fm("turn K2 6 60");
  const v = await par(vary);
  check(await link.cmd(`expect par${vary} ${v}`) && !link.log.some((l) => /FAIL/.test(l)), `KNOB 2 on Form: Vary ${v}, as on the FM-1`);
  check(await par(motion) === other, "what wasn't touched stays the set's own");
  await fm("tap SEQ", "tap SEQ", "tap SEQ");
  if (await js("studio.st.pn.page") !== "Pattern") await fm("tap SEQ");
  await fm("key w4 down", "wait 500"); await is("studio.st.pn.page === 'Pattern' && studio.st.pn.step === 4", "a step's key held: its own knobs");
  await fm("key w4 up"); await is("studio.st.pn.step === -1", "and let go");
  await fm("tap SEL", "key w0 down", "wait 500"); await is("studio.st.pn.strip === 'Chord strip'", "SEL, the chord's key held: its strip");
  check(await js(`document.querySelectorAll("[data-k][data-fm]").length`) === 1, "the key shows as down");
  await shot("mirror-strip");
  await fm("key w0 up"); await is("studio.st.pn.strip === ''", "and let go");
  if (await js("studio.mir.last.playing")) await fm("tap PLAY");   // (it plays as it boots; playing, PRESETS blends)
  await sleep(1000);
  const song = await js("studio.st.piece");
  await fm("turn PRESET 1"); await is(`studio.st.piece !== ${song} && studio.st.piece === studio.mir.last.piece`, "PRESETS: the song");
  await fm("press GLO", "wait 700", "release GLO"); await is(`!studio.st.dirty && studio.st.lib.length > 0`, "GLO held: the set saved in the library");

  await fm("tap HOME", "tap SEL", "wait 100");
  await fm("tap PLAY"); await is("studio.mir.last.playing", "PLAY on the FM-1");
  await is(`document.getElementById("play").getAttribute("aria-label") === "Stop"`, "the app plays too", 20000);
  check(await js("studio.st.emuMirror"), "its emulator takes the mirror");
  await is("studio.st.emuKeys >>> 9 & 1", "the desk: the kick's key lit");
  const parts = "((studio.st.emuKeys ^ studio.mir.last.litKeys) & 0xAD1) === 0";
  await fm("tapkey w5"); await is("studio.mir.last.mutes", "white 6: a part muted on the FM-1");
  await is(parts, "the emulator's parts lit as the FM-1's");
  await fm("tapkey w5"); await is(`${parts} && !studio.mir.last.mutes`, "and back");
  await fm("tap REC"); await is("studio.st.emuRec === 1", "REC: dub hold there too"); await fm("tap REC"); await is("studio.st.emuRec === 0", "and off");
  await fm("tap SEL"); await is("studio.st.pn.page === 'Play' && studio.st.emuView === 'Play'", "SEL again: the Play page, the emulator's too");
  await fm("key 12 down"); check(await js("studio.mir.held.has(12)"), "a key played on the FM-1 goes down in the emulator");
  await fm("key 12 up"); check(await js("!studio.mir.held.has(12)"), "and up");
  await fm("turn K2 5 60"); await is("studio.st.pn.v.cut !== 60 && studio.synth.known.cut === studio.st.pn.v.cut", "KNOB 2: the synth's Cutoff, the emulator's as the FM-1's");
  await fm("tap PLAY"); await is(`document.getElementById("play").getAttribute("aria-label") === "Play"`, "PLAY: both stop");
  await js(`document.getElementById("pn-remote").click()`); await sleep(300);
  await fm("tap ENV"); check(await js("studio.st.pn.page") !== "Chord", "Mirror off: the FM-1's buttons are its own");
});
