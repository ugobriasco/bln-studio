// SPDX-License-Identifier: GPL-3.0-only
// The grid's tests: a song of Am7 Fmaj7 C G, 2 bars each; bass and the synth's of 2 bars, pings and drums of 1. What BLN-1 plays
// is kept in window.ev: [sixteenths, status, note, x].
export const P = "studio.st.set.pieces[studio.st.piece]";
export async function gridSong({ page, js }) {
  page.setDefaultTimeout(5000);
  await js(`(() => {
    const p = ${P}, M = studio.M, at = (n) => M.T.params.findIndex((q) => q.name === n), one = (t) => t === undefined ? 0 : t;
    [[9, 2, 2], [5, 1, 3], [0, 1, 0], [7, 1, 0]].concat(Array(4).fill([0, 0, 0])).forEach((c, k) => ["Root", "Kind", "Type"].forEach((n, j) => { p.par[at(n + " " + (k + 1))] = one(c[j]); }));
    M.setPar(p, M.PAR.CHANGE, 0); M.setChordPlay(p, "Loop"); p.par[at("Tempo")] = 180; p.par[at("Bass vary")] = 0; p.par[at("Pings")] = 60;
    M.setNoteList(p, "Bass", [[0, 2, 64], [6, 1, 71], [12, 3, 67], [16, 2, 64], [20, 1, 65]].map(([s, len, b]) => ({ s, len, b })), 2);
    M.setNoteList(p, "Pings", [[2, 4, 71], [9, 1, 76]].map(([s, len, b]) => ({ s, len, b })), 1);
    M.setDrumBars(p, 1); M.setRecording(p, { bars: 2, notes: [[0, 4, 60], [8, 4, 64], [18, 6, 67]], sound: {} });
    window.ev = []; studio.whenEmu("played", (w) => { for (let i = 0; i < w.length; i += 2) window.ev.push([w[i] / 16, w[i + 1] & 255, w[i + 1] >> 8 & 255, w[i + 1] >>> 16]); });
    studio.st.dirty = true; studio.bump();
  })()`);
  const box = (sel) => page.locator(sel).boundingBox();
  // over a lane or the ruler showing n bars, from bar a to bar b
  const drag = async (sel, a, b, n) => { await page.locator(sel).scrollIntoViewIfNeeded(); const r = await box(sel), x = (bar) => r.x + (bar + .5) / n * r.width, y = r.y + r.height / 2; await page.mouse.move(x(a), y); await page.mouse.down(); await page.mouse.move(x((a + b) / 2), y, { steps: 4 }); await page.mouse.move(x(b), y, { steps: 4 }); await page.mouse.up(); };
  return { box, drag, names: () => js(`[...document.querySelectorAll("[data-block]")].map((e) => e.firstChild.textContent).join()`) };
}
