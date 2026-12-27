// SPDX-License-Identifier: GPL-3.0-only
// The step playing, as a light column over a grid of 16: columns, the grid's own template (the first column its names).
import { useStep } from "../engine/state.js";
import { cn } from "./bits.jsx";

export function Playhead({ columns, line, className }) {
  const s = useStep();
  if (s < 0) return null;
  return (
    <div className={cn("pointer-events-none absolute inset-0 z-[2] grid", columns, className)}>
      <div className={cn("bg-[rgba(232,230,225,.06)]", line && "border-l border-[#8a867f]")} style={{ gridColumn: s + 2 }} />
    </div>
  );
}
