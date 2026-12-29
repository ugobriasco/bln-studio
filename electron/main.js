// SPDX-License-Identifier: GPL-3.0-only
// BLN Studio's window. The page (dist/, built by Vite) is served from app://studio, so the emulator's worklet
// and wasm load as on a site. The page talks to nothing but the FM-1: Web MIDI is the only thing allowed. Its library is a
// folder on the disk (library.js). The app itself asks GitHub for a newer build (update.js).
import { app, BrowserWindow, dialog, ipcMain, Menu, protocol, session, shell } from "electron";
import { readFileSync, rmSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { library } from "./library.js";
import { updater } from "./update.js";

const DIST = path.join(import.meta.dirname, "..", "dist"), DEV = !app.isPackaged && process.env.BLN_DEV_URL, HOME = DEV || "app://studio/";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm", ".woff2": "font/woff2" };
const CSP = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'none'";
const OUT = ["https://ugobriasco.github.io/", "https://github.com/ugobriasco/"];   // (what may open in the browser)

protocol.registerSchemesAsPrivileged([{ scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
async function serve(request) {
  const { hostname, pathname } = new URL(request.url), file = path.join(DIST, pathname === "/" ? "index.html" : decodeURIComponent(pathname));
  if (hostname !== "studio" || !file.startsWith(DIST + path.sep)) return new Response("", { status: 404 });
  try { return new Response(await readFile(file), { headers: { "content-type": TYPES[path.extname(file)] || "application/octet-stream", "content-security-policy": CSP } }); }
  catch { return new Response("", { status: 404 }); }
}

// Updates: only what CI built for macOS knows its place among the builds (scripts/mac.js)
const { buildNumber: build, updates } = JSON.parse(readFileSync(path.join(import.meta.dirname, "..", "package.json"), "utf8"));
const page = () => BrowserWindow.getAllWindows()[0];
let up = null, restarting = false;
function startUpdates() {
  if (!app.isPackaged || process.platform !== "darwin" || !Number.isInteger(build)) return;
  rmSync(path.join(app.getPath("userData"), "github-token"), { force: true });   // (kept while the repository was private, until 2026-12-29)
  up = updater({ fetch, updates, build, id: "com.ugobriasco.bln-studio", bundle: path.resolve(app.getPath("exe"), "../../.."),
    dir: path.join(app.getPath("userData"), "updates"), channelFile: path.join(app.getPath("userData"), "update-channel"), dev: app.getVersion().includes("-"),
    tell: (s) => page()?.webContents.send("update", s) });
  setTimeout(up.check, 5000); setInterval(up.check, 60 * 60e3);
  app.on("will-quit", () => { up.install(); if (restarting) app.relaunch({ args: [] }); });
}
const about = (check) => page()?.webContents.send("about", check);   // (its window is the page's: src/ui/About.jsx)
function restart() { if (up?.state().step === "ready") { restarting = true; app.quit(); } }
// The library's folder: Music/BLN Studio. (Not Documents: macOS would ask for leave, again after each update, as the app
// isn't signed by a developer it knows.) BLN_LIBRARY: another, for the tests. Its errors go back as { error }
function libraryDir() {
  if (process.env.BLN_LIBRARY) return process.env.BLN_LIBRARY;
  let music;
  try { music = app.getPath("music"); } catch { music = app.getPath("home"); }
  return path.join(music, DEV ? "BLN Studio dev" : "BLN Studio");
}
function openLibrary() {
  const lib = library(libraryDir()), songs = library(path.join(lib.dir, "Songs")), answer = (what, f) => ipcMain.handle(what, (_, x) => { try { return { ok: f(x) }; } catch (e) { return { error: e.message }; } });
  answer("library-load", () => ({ ...lib.load(), dir: lib.dir, songs: songs.load() }));
  answer("library-write", (change) => lib.write(change));
  answer("library-songs", (change) => songs.write(change));
  answer("library-clips", (list) => lib.clips(list));
  ipcMain.on("library-show", () => shell.openPath(lib.dir));
}

const openOut = (url) => { if (OUT.some((x) => url.startsWith(x))) shell.openExternal(url); };
function open() {
  const win = new BrowserWindow({ width: 1400, height: 950, minWidth: 1080, minHeight: 680, title: "BLN Studio", backgroundColor: "#111111", show: false,
    webPreferences: { preload: path.join(import.meta.dirname, "preload.cjs"), sandbox: true, spellcheck: false, contextIsolation: true, autoplayPolicy: "no-user-gesture-required",
      backgroundThrottling: false } });              // (the FM-1 is asked 25 times a second, also from behind another app)
  win.once("ready-to-show", () => win.show());
  win.webContents.setWindowOpenHandler(({ url }) => { openOut(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", (e) => { if (!e.url.startsWith(HOME)) e.preventDefault(); });
  win.webContents.on("will-prevent-unload", (e) => {   // (src/main.jsx: the open set isn't saved)
    const leave = dialog.showMessageBoxSync(win, { type: "question", message: "The open set isn't saved.", detail: "Close BLN Studio and lose the changes since the last save?", buttons: ["Keep it open", "Close without saving"], defaultId: 0, cancelId: 0 });
    if (leave === 1) e.preventDefault(); else restarting = false;
  });
  win.loadURL(HOME);
}

const menu = () => Menu.buildFromTemplate([
  ...(process.platform === "darwin" ? [{ role: "appMenu", submenu: [{ label: "About BLN Studio", click: () => about(false) }, { label: "Check for Updates…", click: () => about(true) }, { type: "separator" }, { role: "services" }, { type: "separator" },
    { role: "hide" }, { role: "hideOthers" }, { role: "unhide" }, { type: "separator" }, { role: "quit" }] }] : [{ label: "File", submenu: [{ role: "quit" }] }]),
  { role: "editMenu" },
  { label: "View", submenu: [{ role: "resetZoom" }, { role: "zoomIn" }, { role: "zoomOut" }, { type: "separator" }, { role: "togglefullscreen" }, { role: "toggleDevTools" }] },
  { role: "windowMenu" },
  { role: "help", submenu: [{ label: "BLN-1's manual", click: () => openOut(OUT[0] + "bln-1/manual/") }, { label: "BLN Studio on GitHub", click: () => openOut(OUT[1] + "bln-studio") }] },
]);

if (!app.requestSingleInstanceLock()) app.quit();    // (one library, one FM-1: one window)
else {
  app.on("second-instance", () => { const [w] = BrowserWindow.getAllWindows(); if (w) { if (w.isMinimized()) w.restore(); w.focus(); } });
  app.on("window-all-closed", () => app.quit());
  app.whenReady().then(() => {                     // (not awaited: Electron is ready only once this module has run)
    protocol.handle("app", serve);
    session.defaultSession.setSpellCheckerEnabled(false);   // (else it asks Google for a dictionary)
    const midi = (permission) => permission === "midi" || permission === "midiSysex";
    session.defaultSession.setPermissionRequestHandler((_, permission, done) => done(midi(permission)));
    session.defaultSession.setPermissionCheckHandler((_, permission) => midi(permission));
    Menu.setApplicationMenu(menu());
    ipcMain.on("update-ask", (e) => { if (up) e.sender.send("update", up.state()); });
    ipcMain.on("update-restart", restart);
    ipcMain.handle("about", () => ({ version: app.getVersion(), updates: !!up }));
    ipcMain.handle("update-check", () => up?.check(true));
    ipcMain.handle("update-channel", (_, channel) => up?.setChannel(channel));
    openLibrary();
    open();
    startUpdates();
  });
}
