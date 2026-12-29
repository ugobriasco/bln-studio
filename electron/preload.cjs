// SPDX-License-Identifier: GPL-3.0-only
// All that the page may ask of the app: its library read and written (library.js), its folder shown; its version, how the
// update stands, to look for one, which ones it gets, and to restart into it.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("updates", {
  on: (f) => { ipcRenderer.on("update", (_, state) => f(state)); ipcRenderer.send("update-ask"); },
  onAbout: (f) => { ipcRenderer.on("about", (_, check) => f(check)); },
  about: () => ipcRenderer.invoke("about"),
  check: () => ipcRenderer.invoke("update-check"),
  channel: (which) => ipcRenderer.invoke("update-channel", which),
  restart: () => ipcRenderer.send("update-restart"),
});
const answered = async (what, x) => { const { ok, error } = await ipcRenderer.invoke(what, x); if (error) throw new Error(error); return ok; };
contextBridge.exposeInMainWorld("disk", {
  load: () => answered("library-load"),
  write: (change) => answered("library-write", change),
  songs: (change) => answered("library-songs", change),
  clips: (list) => answered("library-clips", list),
  show: () => ipcRenderer.send("library-show"),
});
