// SPDX-License-Identifier: GPL-3.0-only
// The Mac app as CI builds it, for both kinds of Mac, and latest.json: what the app reads to find a newer one (electron/update.js).
//   a tag v1.2.3  -> 1.2.3, a .dmg to install and a .zip for the updates, in the release v1.2.3
//   main          -> 1.2.3-<hash> after the last release, a .zip, in the release main-build
//   anything else -> as main, with the .dmg, published nowhere
import { build } from "electron-builder";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import { versionOf } from "./version.js";

const git = (...a) => execFileSync("git", a, { encoding: "utf8" }).trim();
const ref = process.env.GITHUB_REF || "", v = versionOf(ref, git), onMain = ref === "refs/heads/main";
console.log(v);
fs.rmSync("release", { recursive: true, force: true });
const made = await build({ mac: onMain ? ["zip"] : ["dmg", "zip"], arm64: true, x64: true, publish: "never",
  config: { extraMetadata: { version: v.version, buildNumber: v.build, commit: v.commit } } });

const files = {};
for (const arch of ["arm64", "x64"]) {
  const file = made.find((f) => f.endsWith(`-${arch}.zip`)), bytes = fs.readFileSync(file);
  files[arch] = { name: file.split("/").pop(), size: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") };
}
fs.writeFileSync("release/latest.json", JSON.stringify({ ...v, files }, null, 2) + "\n");
if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `version=${v.version}\ntag=${v.tag}\n`);
