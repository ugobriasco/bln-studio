// SPDX-License-Identifier: GPL-3.0-only
// All that the page may ask of the app: how the update stands, to restart into it, and to keep the token it needs.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("updates", {
  on: (f) => { ipcRenderer.on("update", (_, state) => f(state)); ipcRenderer.send("update-ask"); },
  onAskToken: (f) => { ipcRenderer.on("update-token", f); },
  token: (text) => ipcRenderer.send("update-token", text),
  restart: () => ipcRenderer.send("update-restart"),
});
