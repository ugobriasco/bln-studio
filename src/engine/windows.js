// SPDX-License-Identifier: GPL-3.0-only
// The windows (an instrument's, the FM-1's, the sound keys'): not modal, so the lanes stay in sight and in use (Ugo,
// 2026-12-15). ui/Win.jsx draws them, moves them and keeps where they were (st.pos).
import { bump, st } from "./state.js";

const closing = {};
export const whenClosed = (id, f) => { closing[id] = f; };
export function raise(id) { if (st.order[st.order.length - 1] !== id) { st.order = [...st.order.filter((x) => x !== id), id]; bump(); } }
export function openWindow(id) { st.open[id] = true; raise(id); bump(); }
export function closeWindow(id) { if (!st.open[id]) return; st.open[id] = false; if (closing[id]) closing[id](); bump(); }
export function closeFront() { const id = st.order.findLast((x) => st.open[x]); if (id) closeWindow(id); }
