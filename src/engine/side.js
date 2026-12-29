// SPDX-License-Identifier: GPL-3.0-only
// How the sidebars are laid out: folded whole or section by section, kept for the next time. Its sections hang one under the
// other, each as tall as what's in it, and all of it scrolls as one (Ugo, 2026-12-27: "together as a block, no hidden scroll").
import { bump } from "./state.js";

const KEY = "bln-sidebar";
export const side = { slim: false, set: true, sets: true, lib: true, songs: true, clips: true, fm: true, settings: false, site: false,
  right: true, freq: true, evo: true,              // (the right one: whole, its sections)
  laneChord: true, laneSynth: true, lanePings: false, laneBass: true, laneDrums: true, laneNoise: false, degrees: false };   // (the grid's lanes; its notes named by their place in the chord)   // open, or not
try { const was = JSON.parse(localStorage.getItem(KEY)) || {}; for (const k of Object.keys(side)) if (typeof was[k] === "boolean") side[k] = was[k]; } catch { /* as it starts */ }
export function lay(change) { Object.assign(side, change); localStorage.setItem(KEY, JSON.stringify(side)); bump(); }
export const showEvolution = () => lay({ right: true, evo: true });
export const showFm1 = () => lay({ slim: false, fm: true });
