// SPDX-License-Identifier: GPL-3.0-only
// The FM-1's storage, as it is or would be with the open set sent: 17 frames of 16 KB.
import { useMemo } from "react";
import { st } from "../engine/state.js";
import * as M from "../studio/model.js";
import { cn } from "./bits.jsx";

export const TONE = { work: "bg-ink", set: "bg-home", new: "bg-accent", prep: "bg-[repeating-linear-gradient(-45deg,#5a5a57_0_3px,#262625_3px_6px)]", free: "bg-[#262625]" };
export function useStorage() {
  const { set, rev, list, sendSlot } = st;
  return useMemo(() => {
    let plan = {};
    try { if (set) plan = { [sendSlot]: M.saveSet(set).length }; } catch { /* a set that can't be written has no size */ }
    return M.storage(list, plan);
  }, [set, rev, list, sendSlot]);                  // eslint-disable-line react-hooks/exhaustive-deps -- (rev: the set is changed in place)
}
export const Frames = ({ frames, className }) => (
  <div className={cn("grid grid-cols-17 gap-0.5", className)}>{frames.map((f, i) => <div key={i} title={f} className={cn("h-3", TONE[f])} />)}</div>
);
