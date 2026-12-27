// SPDX-License-Identifier: GPL-3.0-only
// On a Mac, after `npm run dist:mac`: an older app put in Applications finds the build in release/, takes it, and restarts
// as it. The releases are served from here. Replaces /Applications/BLN Studio.app: for CI.
import { build } from "electron-builder";
import { _electron } from "playwright";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { check, sleep } from "./app.js";
import { ROOT } from "./bln1.js";

if (!process.env.CI) throw new Error("This replaces the BLN Studio in Applications: set CI=1 if that's fine.");
const APP = "/Applications/BLN Studio.app", EXE = `${APP}/Contents/MacOS/BLN Studio`, RELEASE = path.join(ROOT, "release"), SHOTS = process.env.SHOTS || "";
const want = JSON.parse(fs.readFileSync(path.join(RELEASE, "latest.json"), "utf8"));
const out = (cmd, ...a) => { try { return execFileSync(cmd, a, { encoding: "utf8" }).trim(); } catch { return ""; } };
const installed = () => out("plutil", "-extract", "CFBundleShortVersionString", "raw", `${APP}/Contents/Info.plist`);

const server = http.createServer((q, r) => {
  // as GitHub does for a private repository: the token, or 404; an asset is a redirect to another host, which refuses the token
  const at = `http://127.0.0.1:${server.address().port}`, file = path.join(RELEASE, path.basename(q.url)), auth = q.headers.authorization; console.log("  asked", q.url);
  if (q.url.startsWith("/store/")) return auth ? r.writeHead(400).end() : fs.createReadStream(file).pipe(r.writeHead(200));
  if (auth !== "Bearer good") return r.writeHead(auth ? 401 : 404).end();
  if (q.url.startsWith("/asset/")) return r.writeHead(302, { location: `${at.replace("127.0.0.1", "localhost")}/store/${path.basename(file)}` }).end();
  if (q.url === "/") return r.end("[]");
  if (q.url !== "/tags/main-build") return r.writeHead(404).end();
  r.end(JSON.stringify({ assets: fs.readdirSync(RELEASE).map((name) => ({ name, url: `${at}/asset/${name}` })) }));
}).listen(0);
await new Promise((r) => server.once("listening", r));

await build({ mac: ["dir"], [process.arch]: true, publish: "never", config: { directories: { output: "release/old" },
  extraMetadata: { version: "0.0.0-old", buildNumber: 1, updates: `http://127.0.0.1:${server.address().port}/` } } });
fs.rmSync(APP, { recursive: true, force: true });
execFileSync("ditto", [path.join(RELEASE, "old", process.arch === "arm64" ? "mac-arm64" : "mac", "BLN Studio.app"), APP]);
check(installed() === "0.0.0-old", "the older app is in Applications");

let app = await _electron.launch({ executablePath: EXE }), page = await app.firstWindow();
await page.click("#update-token", { timeout: 30000 }); await page.fill("#ask input", "good");
await app.evaluate(({ dialog }) => { dialog.showMessageBox = async () => ({ response: 1 }); });   // (its answer: "Later")
await page.keyboard.press("Enter");
await page.waitForSelector("#update", { timeout: 120000 }).catch(async (e) => { console.log(await page.evaluate("studio.st.update")); throw e; });
check(/ready/.test(await page.getAttribute("#update", "title")), "it found the newer one, and offers to restart");
if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: `${SHOTS}/update.png` }); }
const gone = new Promise((r) => app.process().once("exit", r)), pid = app.process().pid;
await page.click("#update").catch(() => {});
await Promise.race([gone, sleep(30000)]);
check(installed() === want.version, `replaced: ${installed()}`);
check(out("codesign", "--verify", "--deep", "--strict", "--verbose", APP) === "" && !/quarantine/.test(out("xattr", APP)), "its signature whole, no quarantine");
let now = ""; for (let i = 0; i < 60 && !now; i++) { await sleep(500); now = out("pgrep", "-f", `^${EXE}`).split("\n").filter((p) => p && +p !== pid).join(" "); }
check(now, "and running again by itself");
await sleep(3000); out("pkill", "-f", `^${EXE}`); await sleep(3000);

app = await _electron.launch({ executablePath: EXE }); page = await app.firstWindow();
await page.waitForSelector("[data-drop^='row:']", { timeout: 30000 });       // (its library. The open set's songs are folded away on a low screen)
if (SHOTS) await page.screenshot({ path: `${SHOTS}/updated.png` });
const lib = path.join(os.homedir(), "Music", "BLN Studio"), sets = fs.readdirSync(lib).filter((x) => x.endsWith(".bln1"));
check(sets.length === 4 && fs.existsSync(path.join(lib, "library.json")), `the library is in the Music folder: ${sets.join(", ")}`);
check(await app.evaluate(({ app }) => app.getVersion()) === want.version, "opened: the new version, with its sets");
await app.close(); server.close();
process.exit();
