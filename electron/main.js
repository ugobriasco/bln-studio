// SPDX-License-Identifier: GPL-3.0-only
// BLN Studio's window. The page (dist/, built by Vite) is served from app://studio, so its library (IndexedDB) has one home
// and the emulator's worklet and wasm load as on a site. It talks to nothing but the FM-1: Web MIDI is the only thing allowed.
import { app, BrowserWindow, dialog, Menu, protocol, session, shell } from "electron";
import { readFile } from "node:fs/promises";
import path from "node:path";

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

const openOut = (url) => { if (OUT.some((x) => url.startsWith(x))) shell.openExternal(url); };
function open() {
  const win = new BrowserWindow({ width: 1400, height: 950, minWidth: 1080, minHeight: 680, title: "BLN Studio", backgroundColor: "#111111", show: false,
    webPreferences: { sandbox: true, spellcheck: false, contextIsolation: true, autoplayPolicy: "no-user-gesture-required",
      backgroundThrottling: false } });              // (the FM-1 is asked 25 times a second, also from behind another app)
  win.once("ready-to-show", () => win.show());
  win.webContents.setWindowOpenHandler(({ url }) => { openOut(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", (e) => { if (!e.url.startsWith(HOME)) e.preventDefault(); });
  win.webContents.on("will-prevent-unload", (e) => {   // (src/main.jsx: the open set isn't saved)
    const leave = dialog.showMessageBoxSync(win, { type: "question", message: "The open set isn't saved.", detail: "Close BLN Studio and lose the changes since the last save?", buttons: ["Keep it open", "Close without saving"], defaultId: 0, cancelId: 0 });
    if (leave === 1) e.preventDefault();
  });
  win.loadURL(HOME);
}

const menu = () => Menu.buildFromTemplate([
  ...(process.platform === "darwin" ? [{ role: "appMenu" }] : [{ label: "File", submenu: [{ role: "quit" }] }]),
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
    open();
  });
}
