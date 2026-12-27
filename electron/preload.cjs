// SPDX-License-Identifier: GPL-3.0-only
// All that the page may ask of the app: how the update stands, and to restart into it.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("updates", {
  on: (f) => { ipcRenderer.on("update", (_, state) => f(state)); ipcRenderer.send("update-ask"); },
  restart: () => ipcRenderer.send("update-restart"),
});
