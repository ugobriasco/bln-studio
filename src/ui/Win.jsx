// SPDX-License-Identifier: GPL-3.0-only
// A window over the page: moved by its head, brought to the front by a press, the front one closed by Esc (main.jsx). Where it was is kept.
import { useLayoutEffect, useRef } from "react";
import { st, useStudio } from "../engine/state.js";
import { closeWindow, raise } from "../engine/windows.js";
import { Btn, cn } from "./bits.jsx";

export const Close = ({ id }) => <Btn data-close="" aria-label="Close" className="h-[28px] w-[34px] px-0" onClick={() => closeWindow(id)}>✕</Btn>;
// first(width, height): where it opens the first time; head: its title bar's content
export function Win({ id, label, head, first, className, children }) {
  useStudio();
  const ref = useRef(null), open = st.open[id];
  const place = (x, y) => {
    const d = ref.current, w = d.offsetWidth;
    x = Math.min(Math.max(x, 40 - w), innerWidth - 40); y = Math.min(Math.max(y, 0), innerHeight - 40);
    d.style.left = x + "px"; d.style.top = y + "px"; st.pos[id] = { x, y };
  };
  useLayoutEffect(() => {
    const d = ref.current;
    if (open && !d.open) {
      d.show();
      const n = Object.values(st.open).filter(Boolean).length - 1;
      const at = st.pos[id] || (first ? first(d.offsetWidth, d.offsetHeight) : { x: Math.max(8, (innerWidth - d.offsetWidth) / 2 + n * 28), y: 110 + n * 28 });
      place(at.x, at.y);
    } else if (!open && d.open) d.close();
  });
  const grab = (e) => {
    if (e.button || e.target.closest("button, select, input, label")) return;
    e.preventDefault();
    const bar = e.currentTarget, r = ref.current.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
    const move = (ev) => place(ev.clientX - dx, ev.clientY - dy), end = () => { bar.removeEventListener("pointermove", move); bar.removeEventListener("pointerup", end); bar.removeEventListener("pointercancel", end); };
    bar.setPointerCapture(e.pointerId);
    bar.addEventListener("pointermove", move); bar.addEventListener("pointerup", end); bar.addEventListener("pointercancel", end);
  };
  return (
    <dialog ref={ref} id={`rack-${id}`} aria-label={label} style={{ zIndex: 20 + st.order.indexOf(id) }} onPointerDown={() => raise(id)}
      className={cn("fixed inset-auto m-0 max-h-[86vh] w-[min(820px,96vw)] overflow-auto border border-accent bg-bar p-0 text-ink shadow-[0_12px_40px_rgba(0,0,0,.6)]", className)}>
      {open && <>
        <div onPointerDown={grab} className="sticky top-0 z-10 flex cursor-move items-center gap-3 border-b-2 border-accent bg-bar px-4 py-2.5">{head}<Close id={id} /></div>
        {children}
      </>}
    </dialog>
  );
}
export const Title = ({ className, ...p }) => <h2 className={cn("font-display text-[22px] font-bold uppercase leading-none tracking-[.04em] text-accent", className)} {...p} />;
