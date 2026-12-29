// SPDX-License-Identifier: GPL-3.0-only
// The app's version and its own update, as electron/update.js tells of it. The About window (ui/About.jsx) shows them.
import { bump, st } from "./state.js";
import { openWindow } from "./windows.js";

async function looked(looking) { st.looked = false; await looking; st.looked = true; bump(); }
export const check = () => looked(window.updates.check());
export const setChannel = (channel) => looked(window.updates.channel(channel));
window.updates.on((s) => { st.update = s; bump(); });
window.updates.onAbout((look) => { openWindow("about"); if (look && st.about.updates) check(); });
window.updates.about().then((a) => { st.about = a; bump(); });
