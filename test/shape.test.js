// SPDX-License-Identifier: GPL-3.0-only
// The picture of the chord's and the synth's filter and envelope (src/studio/shape.js): the filter's curve is what the firmware's
// filter (amb.c's svf_coefs, render_stabs, lcut_step, run here on sines) does; an envelope's stages; the voices are amb.c's CV.
import fs from "fs";
import path from "path";
import { BLN1, need } from "./bln1.js";
import * as M from "../src/studio/model.js";
import { liveDefaults } from "../src/studio/panel.js";
import * as S from "../src/studio/shape.js";

let failed = 0;
const ok = (c, what) => { console.log(`${what.padEnd(76)} ${c ? "ok" : "FAIL"}`); if (!c) failed++; };
const P = (name) => M.T.params.findIndex((q) => q.name === name), song = (o = {}) => { const par = M.T.params.map((q) => q.def); for (const [k, v] of Object.entries(o)) par[P(k)] = v; return { par }; };
const synth = (o = {}, p = song()) => S.synthShape(p, { ...liveDefaults(), ...o });

function measured(s, f, hz) {                      // a sine through amb.c's filter, in dB
  const g = Math.tan(Math.PI * hz / S.SR), c0 = 1 / (1 + g * (g + s.k)), c1 = g * c0, c2 = g * c1, N = 44100;
  let s0 = 0, s1 = 0, l1 = 0, l2 = 0, sum = 0;
  for (let i = 0; i < N; i++) {
    const l = Math.sin(2 * Math.PI * f * i / S.SR), v3 = l - s1, v1 = c0 * s0 + c1 * v3, v2 = s1 + c1 * s0 + c2 * v3;
    s0 = 2 * v1 - s0; s1 = 2 * v2 - s1;
    let y = { "Low-pass": v2, "Band-pass": s.k * v1, "High-pass": l - s.k * v1 - v2, Notch: l - s.k * v1 }[s.kind];
    if (s.strip) { const a = 1 - Math.exp(-2 * Math.PI * s.strip.hz / S.SR); l1 += a * (y - l1); l2 += a * (l1 - l2); y = s.strip.low ? l2 : y - l1; }
    if (i >= N / 2) sum += y * y;
  }
  return 10 * Math.log10(2 * sum / (N / 2));
}
const shapes = [S.chordShape(song()), S.chordShape(song({ Resonance: 50, "Chord filter": -20 })), S.chordShape(song({ "Cutoff ofs": 30, "Chord filter": 25 })),
  ...[0, 1, 2, 3].map((filt) => synth({ filt, res: 25 * filt }))];
let far = 0;
for (const s of shapes) for (const f of [60, 200, 700, 2500, 9000]) for (const e of [0, 1]) far = Math.max(far, Math.abs(S.gainAt(s, f, S.cutoff(s, e)) - measured(s, f, S.cutoff(s, e))));
ok(far < .1, `the curve is what the filter does, every kind, with the strip's (${far.toFixed(3)} dB off at most)`);

const lp = synth({ cut: 40, env: 0 });
ok(S.cutoff(lp) === S.cutoff(lp, 1) && S.gainAt(lp, 100, lp.hz) > -1 && S.gainAt(lp, 8 * lp.hz, lp.hz) < -30, "a low-pass: the lows through, the highs not; Env 0 opens nothing");
ok(Math.abs(Math.log2(S.cutoff(synth({ cut: 20, env: 40 }), 1) / S.cutoff(synth({ cut: 20, env: 40 }))) - 2) < 1e-9, "Env 40: a note opens it two octaves");
ok(S.cutoff(S.chordShape(song({ "Env amount": -50 })), 1) === S.cutoff(S.chordShape(song())), "the chord's Env all the way left: not at all");
{
  const e = S.envelope(synth({ att: 50, sus: 50, rel: 50 })), at = (t) => e.points[Math.round(t / e.secs * (e.points.length - 1))].level, top = Math.max(...e.points.map((p) => p.level));
  ok(e.points[0].level === 0 && top > .8 && Math.abs(at(e.held * .97) - .5) < .03 && e.points.at(-1).level < .02, "the synth's: up, down to Sustain, held, gone once let go");
  const full = S.envelope(synth({ sus: 100 })); ok(full.points.every((p) => p.level <= 1) && full.points.some((p) => p.level > .95), "Sustain 100: it stays up");
  const c = S.envelope(S.chordShape(song())), long = S.envelope(S.chordShape(song({ Decay: 90 })));
  ok(c.held === null && c.points.at(-1).level < .02 && long.secs > 2 * c.secs, "the chord's: a stab, longer with Decay");
}
ok(M.T.params[M.PAR.CHORD_VOICE].text.every((_, v) => Object.values(S.chordShape(song({ "Chord voice": v }))).every((x) => x === null || typeof x === "string" || Number.isFinite(x))), "every voice has its shape");

const AMB = path.join(BLN1, "firmware/src/dsp/amb.c");
if (need(AMB, "a bln-1 checkout")) {
  const c = fs.readFileSync(AMB, "utf8").replace(/\/\*[\s\S]*?\*\//g, ""), nums = (t) => t.match(/[\d.]+(?=f)/g).map(Number);
  const rows = [...c.match(/\} CV\[EN_NCV\] = \{([\s\S]*?)\n\};/)[1].matchAll(/\{([^{}]*)\}/g)].map((m) => nums(m[1]).slice(0, 3)), span = nums(c.match(/CV_ATT_SPAN\[EN_NCV\] = \{([^}]*)\}/)[1]);
  ok(JSON.stringify(rows.map((r, i) => [...r, span[i]])) === JSON.stringify(S.CV), "the chord's voices are the firmware's");
}
if (failed) { console.log(`${failed} failed`); process.exit(1); }
console.log("shape: all ok");
