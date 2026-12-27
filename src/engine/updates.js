// SPDX-License-Identifier: GPL-3.0-only
// The app's own update, as electron/update.js tells of it, and the token it asks for.
import { ask, bump, st } from "./state.js";

export async function askToken() {
  const text = await ask({ text: "A GitHub token that can read bln-studio (fine-grained, Contents: read-only). It stays on this Mac.", ok: "Save", input: "", max: 300 });
  if (text) window.updates.token(text);
}
window.updates.on((s) => { st.update = s; bump(); });
window.updates.onAskToken(askToken);
