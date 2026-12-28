// SPDX-License-Identifier: GPL-3.0-only
// The app's version and its own update, as electron/update.js tells of it, and the token it asks for. The About window
// (ui/About.jsx) shows them.
import { ask, bump, st } from "./state.js";
import { openWindow } from "./windows.js";

async function looked(looking) { st.looked = false; await looking; st.looked = true; bump(); }
export const check = () => looked(window.updates.check());
export async function askToken() {
  const text = await ask({ text: "A GitHub token that can read bln-studio (fine-grained, Contents: read-only). It stays on this Mac.", ok: "Save", input: "", max: 300 });
  if (text) { openWindow("about"); looked(window.updates.token(text)); }
}
window.updates.on((s) => { st.update = s; bump(); });
window.updates.onAbout((look) => { openWindow("about"); if (look && st.about.updates) check(); });
window.updates.about().then((a) => { st.about = a; bump(); });
