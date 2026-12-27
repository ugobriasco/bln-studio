// SPDX-License-Identifier: GPL-3.0-only
// build/icon.png, the app's icon: BLN over eight steps. Drawn by Electron itself: npx electron scripts/icon.js
import { app, BrowserWindow } from "electron";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.join(import.meta.dirname, ".."), font = fs.readFileSync(path.join(ROOT, "node_modules/@fontsource/space-grotesk/files/space-grotesk-latin-700-normal.woff2")).toString("base64");
const steps = [1, 0, 0, 1, 0, 1, 0, 0].map((on, i) => `<rect x="${212 + i * 77}" y="664" width="61" height="96" rx="8" fill="${on ? "#ff5a1f" : "#3a3a38"}"/>`).join("");
const page = `<style>@font-face{font-family:G;src:url(data:font/woff2;base64,${font})}body{margin:0;background:transparent;overflow:hidden}</style>
<svg width="1024" height="1024"><rect x="100" y="100" width="824" height="824" rx="184" fill="#161616"/><text x="512" y="560" text-anchor="middle" font-family="G" font-size="300" fill="#e8e6e1" letter-spacing="-6">BLN</text>${steps}</svg>`;
app.disableHardwareAcceleration();
app.whenReady().then(async () => {
  const w = new BrowserWindow({ width: 1024, height: 1024, useContentSize: true, show: false, frame: false, transparent: true, webPreferences: { offscreen: true } });
  await w.loadURL("data:text/html;base64," + Buffer.from(page).toString("base64"));
  await w.webContents.executeJavaScript("document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 300)))");
  const img = (await w.webContents.capturePage()).resize({ width: 1024, height: 1024 });
  fs.mkdirSync(path.join(ROOT, "build"), { recursive: true });
  fs.writeFileSync(path.join(ROOT, "build/icon.png"), img.toPNG());
  app.quit();
});
