// SPDX-License-Identifier: GPL-3.0-only
// The chord's and the Play synth's filter and envelope as BLN-1 makes them from their knobs, for the picture in the right
// sidebar (Ugo, 2026-12-28). No DOM, no sound. It follows bln-1's amb.c: gl_apply (the chord's cutoff and decays), syn_apply and
// syn_adsr (the synth's), svf_coefs and render_stabs (the filter, the envelope), lcut_step (the strip's Filter). test/shape.test.js
// compares CV with amb.c's. Left out: what moves by itself (the LFO, a glide, Motion's sweep, each stab's own small offset,
// the song's intro), Energy, the DJ filter, the EQ.
import * as M from "./model.js";

export const SR = 44100;
const P = (name) => { const i = M.T.params.findIndex((q) => q.name === name); if (i < 0) throw new Error(`no value "${name}"`); return i; };
const CUT = P("Cutoff"), CUT_OFS = P("Cutoff ofs"), DECAY = P("Decay"), RESO = P("Resonance"), ENV = P("Env amount"), ENV_DECAY = P("Env decay"), ATTACK = P("Attack"), STRIP = P("Chord filter");
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), hzOf = (knob) => 110 * 2 ** (knob * .055), fall = (t60) => Math.exp(-6.9 / (t60 * SR));
// the voices: [the strike's smoothing a sample, its decay times Decay's, how far a stab opens the filter (octaves), how far Attack slows it]
export const CV = [[.035, 1, 2.5, 9], [.035, 1.3, 1.4, 9], [.02, 2.5, .7, 8.966], [.00012, 4, .6, 1.585], [.05, 1.8, 1.1, 9], [.03, 3, .4, 9], [.05, .6, 2.6, 9]];
const KINDS = ["Low-pass", "Band-pass", "High-pass", "Notch"], VEL = .9;
const damping = (reso) => clamp(.8 - .55 * reso, .12, 2);   // (reso -1..1; Motion's sweep in the middle)
// a strip's Filter (filter_hzf): { hz, low }, or null: off. The synth goes through the chord's too
function stripOf(p) { const v = p.par[STRIP]; return v ? { low: v < 0, hz: v > 0 ? 20 * 2 ** ((v - 1) * 6.966 / 49) : 18000 * 2 ** ((v + 1) * 6.492 / 49) } : null; }

// { kind, hz: the filter at rest, open: octaves a note opens it, k: its damping, rise and drop: the level's smoothing a sample,
// decay, release: what's left a sample (chord: one decay, no sustain), sus: the level held (chord: null), close: the filter
// envelope's, strip, long: seconds till it's all but gone }
export function chordShape(p) {
  const [att, dec, open, span] = CV[p.par[M.PAR.CHORD_VOICE]] || CV[0], xa = p.par[ATTACK] * .01, t60 = .06 * 2 ** (p.par[DECAY] * .0464) * dec;
  const ft = (.25 * t60 + .02) * 2 ** (p.par[ENV_DECAY] * .08), rise = clamp(att * 2 ** (-(xa > 0 ? span : 3) * xa), .00004, .3);
  return { kind: KINDS[0], hz: hzOf(p.par[CUT] + p.par[CUT_OFS]), open: open * Math.max(1 + p.par[ENV] * .02, 0), k: damping(p.par[RESO] * .02),
    rise, drop: rise, decay: fall(t60), release: fall(t60), sus: null, close: fall(ft), strip: stripOf(p), long: t60 + 2 / (rise * SR) };
}
export function synthShape(p, v) {                 // v: the synth's knobs (panel.js's LIVE)
  const secs = (x) => .01 * 2 ** (8.644 * x * .01), dec = secs(v.dec), rel = secs(v.rel), att = .001 * 2 ** (10.966 * v.att * .01);
  return { kind: KINDS[v.filt] || KINDS[0], hz: hzOf(v.cut), open: .05 * v.env, k: damping(v.res * .02 - 1),
    rise: clamp(2 / (att * SR), .00002, .3), drop: .3, decay: fall(dec), release: fall(rel), sus: VEL * v.sus * .01, close: fall(.5 * dec + .02), strip: stripOf(p), long: att + dec };
}

// the filter's cutoff with its envelope at e (1: a note struck, 0: at rest)
export const cutoff = (s, e = 0) => clamp(s.hz * 2 ** (s.open * e), 90, 12000);
// how loud f comes through, in dB, the filter at hz
export function gainAt(s, f, hz) {
  const w = Math.tan(Math.PI * Math.min(f, SR * .499) / SR) / Math.tan(Math.PI * hz / SR), a = 1 - w * w, b = s.k * w, d = a * a + b * b;
  const top = { "Low-pass": 1, "Band-pass": b * b, "High-pass": w ** 4, Notch: a * a }[s.kind];
  let g = 10 * Math.log10(Math.max(top / Math.max(d, 1e-12), 1e-12));
  if (s.strip) {                                   // (one-pole high-pass; two of them as a low-pass)
    const c = 1 - Math.exp(-2 * Math.PI * s.strip.hz / SR), th = 2 * Math.PI * Math.min(f, SR / 2) / SR, z = 1 - c, den = 1 - 2 * z * Math.cos(th) + z * z;
    g += s.strip.low ? 20 * Math.log10(c * c / den) : 10 * Math.log10(Math.max(z * z * (2 - 2 * Math.cos(th)) / den, 1e-12));
  }
  return g;
}

// a note's envelope, run on a stretch at a time: { env, amp: the level, f: the filter's, stage: 0 attack, 1 decay, 2 held, 3 let go }
export const silent = () => ({ env: 0, amp: 0, f: 0, stage: 3 });
export function strike(s, x) { x.env = VEL; x.f = 1; x.stage = s.sus === null ? 1 : 0; }
export function letGo(s, x) { if (s.sus !== null) x.stage = 3; }
const BLOCK = 64;
export function run(s, x, secs) {
  const up = 1 - (1 - s.rise) ** BLOCK, down = 1 - (1 - s.drop) ** BLOCK, dec = s.decay ** BLOCK, rel = s.release ** BLOCK, close = s.close ** BLOCK;
  for (let n = Math.round(secs * SR / BLOCK); n > 0; n--) {
    if (x.stage === 0 && x.amp >= .85 * x.env) x.stage = 1;
    if (x.stage === 1 && s.sus !== null && x.env <= s.sus) { x.stage = 2; x.env = s.sus; }
    if (x.stage === 1) x.env *= dec; else if (x.stage === 3) x.env *= rel;
    x.amp += (x.env - x.amp) * (x.env > x.amp ? up : down); x.f *= close;
  }
  return x;
}
// the whole of one note, for the picture: { secs, held: when it's let go (null: a stab), points: [{ level, open }] }, both 0..1
export function envelope(s, n = 120) {
  const held = s.sus === null ? null : clamp(s.long * 1.15, .15, 6), out = Math.log(1e-3) / Math.log(s.release) / SR;
  const secs = clamp(held === null ? s.long * 1.1 : held + out * .8, .2, 10), x = silent(), points = [];
  strike(s, x);
  for (let i = 0; i < n; i++) {
    points.push({ level: x.amp / VEL, open: s.open ? x.f : 0 });
    if (held !== null && x.stage !== 3 && (i + 1) / (n - 1) * secs >= held) letGo(s, x);
    run(s, x, secs / (n - 1));
  }
  return { secs, held, points };
}
