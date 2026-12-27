// SPDX-License-Identifier: GPL-3.0-only
// A question over the page (engine/state.js's ask): yes or no, or a text to type.
import { useEffect, useRef, useState } from "react";
import { st, useStudio } from "../engine/state.js";
import { Btn } from "./bits.jsx";

function Question({ q }) {
  const ref = useRef(null), [text, setText] = useState(q.input ?? ""), typed = q.input !== undefined;
  useEffect(() => { ref.current.showModal(); }, []);
  const send = (e) => { e.preventDefault(); q.done(typed ? text : true); };
  return (
    <dialog ref={ref} id="ask" onCancel={(e) => { e.preventDefault(); q.done(null); }} className="m-auto w-[min(420px,90vw)] border border-accent bg-bar p-4 text-ink backdrop:bg-black/50">
      <form onSubmit={send} className="flex flex-col gap-3.5">
        <p className="max-h-[50vh] overflow-y-auto whitespace-pre-line">{q.text}</p>
        {typed && <input autoFocus onFocus={(e) => e.target.select()} value={text} maxLength={q.max} aria-label={q.text} onChange={(e) => setText(e.target.value)} className="h-[34px] border border-rule bg-ground px-2 text-[14px] outline-none focus:border-accent" />}
        <div className="flex justify-end gap-1.5"><Btn onClick={() => q.done(null)}>{q.ok ? "Cancel" : "Close"}</Btn>{q.ok && <Btn type="submit" className="border-accent bg-accent text-[#111]">{q.ok}</Btn>}</div>
      </form>
    </dialog>
  );
}
export function Ask() { useStudio(); return st.ask && <Question key={st.ask.text} q={st.ask} />; }
