// SPDX-License-Identifier: GPL-3.0-only
// Take what BLN Studio shares with the firmware from a bln-1 checkout: the .bln1 container, the values' table, the set
// protocol, the ready-made sets and the emulator (the firmware itself, as WebAssembly).
//   npm run sync -- [../bln-1]
// The emulator is build/emu/amb.wasm there: run its web/emu/build.sh first (needs Emscripten). Where it's missing or
// older than the checkout's last firmware change, this stops, so the table and the emulator can't drift apart.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const from = path.resolve(process.argv[2] || "../bln-1"), here = path.resolve(import.meta.dirname, "..");
const git = (...a) => execFileSync("git", ["-C", from, ...a], { encoding: "utf8" }).trim();
const wasm = path.join(from, "build/emu/amb.wasm");
const stop = (why) => { console.error(why); process.exit(1); };

if (!fs.existsSync(path.join(from, "web/bln1cuetables.js"))) stop(`${from} is not a bln-1 checkout`);
if (git("status", "--porcelain", "--", "web", "sets", "firmware")) stop(`${from} has changes not committed in web/, sets/ or firmware/: commit them first, so the commit noted here is what was taken`);
if (!fs.existsSync(wasm)) stop(`no ${wasm}: run web/emu/build.sh in bln-1`);
if (fs.statSync(wasm).mtimeMs / 1000 < +git("log", "-1", "--format=%ct", "--", "firmware/src", "web/emu/amb_web.c")) stop(`${wasm} is older than the firmware: run web/emu/build.sh in bln-1`);

const copy = (a, b) => { fs.mkdirSync(path.dirname(path.join(here, b)), { recursive: true }); fs.copyFileSync(path.join(from, a), path.join(here, b)); };
for (const f of ["bln1container.js", "bln1cuetables.js", "bln1makeset.js", "bln1sets.js"]) copy(`web/${f}`, `src/bln1/${f}`);
copy("web/emu/worklet.js", "public/emu/worklet.js");
copy("build/emu/amb.wasm", "public/emu/amb.wasm");
fs.chmodSync(path.join(here, "public/emu/amb.wasm"), 0o644);
fs.rmSync(path.join(here, "public/sets"), { recursive: true, force: true });
copy("sets/sets.json", "public/sets/sets.json");
for (const o of JSON.parse(fs.readFileSync(path.join(from, "sets/sets.json"), "utf8"))) copy(`sets/${o.file}`, `public/sets/${o.file}`);
const source = { repository: "https://github.com/ugobriasco/bln-1", commit: git("rev-parse", "HEAD"), date: git("log", "-1", "--format=%cs") };
fs.writeFileSync(path.join(here, "src/bln1/SOURCE.json"), JSON.stringify(source, null, 2) + "\n");
console.log(`from bln-1 ${source.commit.slice(0, 7)} (${source.date}): the table, the protocol, the sets, the emulator`);
