// SPDX-License-Identifier: GPL-3.0-only
import { createRoot } from "react-dom/client";
import { typeDown, typeUp } from "./engine/instrument.js";
import { libLoad, openItem, readyLoad, save } from "./engine/library.js";
import { fm } from "./engine/emulator.js";
import { letGoKey, synth } from "./engine/panel.js";
import { mir } from "./engine/remote.js";
import { bump, say, st } from "./engine/state.js";
import { closeFront } from "./engine/windows.js";
import * as M from "./studio/model.js";
import "./styles.css";
import { App } from "./ui/App.jsx";

document.addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "s") { e.preventDefault(); if (!e.repeat) save(); }
  else if (e.key === "Escape") { if (!st.ask && !e.target.closest("input:not([type=range])")) closeFront(); }
  else typeDown(e);
});
document.addEventListener("keyup", typeUp);
window.addEventListener("blur", letGoKey);
window.addEventListener("beforeunload", (e) => { if (st.dirty) e.preventDefault(); });   // (electron/main.js asks)
window.updates.on((s) => { st.update = s; bump(); });

createRoot(document.getElementById("root")).render(<App />);
await Promise.all([libLoad().catch((e) => say("Your library could not be opened: " + e.message, true)), readyLoad()]);
if (!st.set && (st.lib[0] || st.ready[0])) openItem(st.lib[0] || st.ready[0]);
window.studio = { st, M, synth, mir, fm };             // (for the tests, and for looking at it in the console)
