// SPDX-License-Identifier: GPL-3.0-only
// npm run dev [-- electron's own options]: the page from Vite (changes show at once), in the app's window.
// Its library is not the built app's.
import electron from "electron";
import { spawn } from "node:child_process";
import { createServer } from "vite";

const server = await createServer();
await server.listen();
const [url] = server.resolvedUrls.local;
spawn(electron, [".", ...process.argv.slice(2)], { stdio: "inherit", env: { ...process.env, BLN_DEV_URL: url } }).on("exit", async (code) => { await server.close(); process.exit(code ?? 0); });
