// SPDX-License-Identifier: GPL-3.0-only
// The lanes: a track chosen (the panel shows its page), its instrument's window opened.
import * as N from "../studio/panel.js";
import { clockLoop } from "./clock.js";
import { letGo } from "./instrument.js";
import { showPage } from "./panel.js";
import { remoteLoop } from "./remote.js";
import { bump, piece, st, whenOpened } from "./state.js";
import { NOTES_OF, TRACK_PAGE, TRACKS } from "./tracks.js";
import { closeWindow, openWindow, whenClosed } from "./windows.js";

export function pickTrack(k) {
  const t = TRACKS[k], page = TRACK_PAGE[t.name], at = st.pn.page;
  if (st.open.inst) { if (!t.synth) { openInst(k); return; } closeWindow("inst"); }
  st.track = k; st.sound = t.sound ?? 0; st.rackPage = 0;
  if (t.lane !== undefined) st.pn.lane = t.lane;
  if (at === "Pattern" && t.lane !== undefined) { bump(); return; }   // (the steps' page: the lane chosen on its keys)
  if (t.lane !== undefined || at === "Arrangement" || N.buttonOf(at) !== N.buttonOf(page)) showPage(page); else bump();
}
export function openInst(k) {
  if (!piece() || k < 0) return;
  if (TRACKS[k].synth) { pickTrack(k); return; }     // (no window: its page is its instrument)
  if (st.track !== k) { st.rackPage = 0; st.recHeld = {}; st.lit.clear(); }
  st.track = k; st.sound = TRACKS[k].sound; st.notes = NOTES_OF[st.sound] || "";
  if (TRACKS[k].lane !== undefined) st.pn.lane = TRACKS[k].lane;
  showPage(TRACK_PAGE[TRACKS[k].name] || "Drums");
  openWindow("inst"); remoteLoop(); clockLoop();
}
export function openKeys() { if (st.set) { openWindow("keys"); remoteLoop(); } }
whenClosed("inst", letGo);
whenOpened(() => { if (!piece()) closeWindow("inst"); });
