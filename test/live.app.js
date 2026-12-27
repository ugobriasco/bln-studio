// SPDX-License-Identifier: GPL-3.0-only
// Live and the set protocol on a simulated FM-1: the song playing there follows the one open here; a set is sent, read back.
import { check, run, sleep } from "./app.js";
import { HOST, need } from "./bln1.js";

if (!need(HOST, "host/build_host.sh in bln-1")) process.exit(0);
await run("live", { fm1: "wait 600\ntap PLAY\nwait 300\n" }, async ({ page, js, is, link, shot }) => {
  check(await js(`document.getElementById("live").disabled`), "Live: off until an FM-1 that takes it is connected");
  const expectOk = async (line) => { const n = link.log.length; await link.cmd(line); await link.cmd("wait 1"); return !link.log.slice(n).some((l) => /FAIL/.test(l)); };
  const parOf = (i) => js(`studio.st.set.pieces[studio.st.piece].par[${i}]`);
  await page.click("#dev-connect");
  await is(`!document.getElementById("live").disabled`, "Connect: Live offered (HELLO says PARAM)", 15000);
  await sleep(1500);
  check(await expectOk("expect studio 1"), "the heartbeat: BLN-1 STUDIO on the FM-1's screen");
  const LV = 32, v0 = await parOf(LV), v1 = v0 > 50 ? v0 - 13 : v0 + 13;   // (a level: changed here before Live)
  await js(`studio.M.setPar(studio.st.set.pieces[studio.st.piece], ${LV}, ${v1})`);
  await page.click("#live");
  check(await js(`document.getElementById("live").getAttribute("aria-pressed") === "true"`), "Live: on");
  await sleep(1500);
  const all = await js(`Array.from(studio.st.set.pieces[studio.st.piece].par.slice(0, 40))`);
  let same = 0;
  for (let i = 0; i < all.length; i++) if (await expectOk(`expect par${i} ${all[i]}`)) same++;
  check(same === all.length, `the song playing takes the open one (${same}/${all.length} of the first values)`);
  await js(`studio.M.setPar(studio.st.set.pieces[studio.st.piece], ${LV}, ${v0})`);
  await sleep(600);
  check(await expectOk(`expect par${LV} ${v0}`), "an edit while Live is on reaches the FM-1");
  const sk = await js(`(() => { const s = studio.st.set, v = studio.M.sirenKnob(s, 1, 3); studio.M.setSirenKnob(s, 1, 3, v > 10 ? v - 7 : v + 7); return studio.M.sirenKnob(s, 1, 3); })()`);
  await sleep(600); check(await expectOk(`expect sirk${4 + 3} ${sk}`), `a sound key's knob (U1 Echo ${sk}) reaches the FM-1`);
  await page.click("#live");
  await js(`studio.M.setPar(studio.st.set.pieces[studio.st.piece], ${LV}, ${v1})`);
  await sleep(600);
  check(await expectOk(`expect par${LV} ${v0}`), "Live off: the FM-1 keeps what it has");

  // a set sent to slot 3, answered GLO on the FM-1, read back into the library
  await page.click("text=Send, load, read");
  await page.selectOption("#send-slot", "2");
  await page.click("#send");
  await is(`/GLO yes/.test(studio.st.msg.text)`, "Send: the FM-1 asks", 8000);
  await link.cmd("tap GLO");
  await is(`studio.st.list.some((e) => e.kind === 2 && e.index === 2 && e.name === studio.st.set.name)`, "GLO: set 3 is the open one", 15000);
  await shot("fm1-window");
  await page.click("#slots > div:nth-child(3) >> text=Read");
  await is(`studio.st.item.origin === "read from the FM-1's set 3" && studio.st.lib.length === 1`, "Read: it's in the library, opened", 15000);
});
