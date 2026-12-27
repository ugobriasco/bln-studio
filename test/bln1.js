// SPDX-License-Identifier: GPL-3.0-only
// The bln-1 checkout beside this one (or BLN1=its path): its ui.c, and its host simulator, the firmware on this machine
// (host/build_host.sh there), which stands in for an FM-1. Tests that need them say so and are skipped without.
import fs from "node:fs";
import path from "node:path";

export const ROOT = path.resolve(import.meta.dirname, "..");
export const BLN1 = path.resolve(process.env.BLN1 || path.join(ROOT, "../bln-1"));
export const UI = path.join(BLN1, "firmware/src/app/ui.c"), HOST = path.join(BLN1, "build/host/amb_host_bln");   // (amb_host has DUB-1's eight sounds, and refuses BLN-1's sets)
export function need(file, how) { if (fs.existsSync(file)) return true; console.log(`SKIPPED: no ${file} (${how})`); return false; }
