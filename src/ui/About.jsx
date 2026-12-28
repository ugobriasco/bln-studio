// SPDX-License-Identifier: GPL-3.0-only
// About BLN Studio (Ugo, 2026-12-28): the app's version, and one button for its update: look for it, or restart into it.
import { st, useStudio } from "../engine/state.js";
import { askToken, check } from "../engine/updates.js";
import { Btn } from "./bits.jsx";
import { Title, Win } from "./Win.jsx";

function Body() {
  const { step, version, error } = st.update, busy = step === "checking" || step === "downloading";
  const said = !st.about.updates ? "This copy doesn't update itself: only the Mac app from GitHub does."
    : step === "ready" ? `Version ${version} is ready. It also installs when you quit.`
      : step === "downloading" ? `Downloading version ${version}…`
        : step === "checking" ? "Looking for a newer version…"
          : error || (st.looked ? "This is the newest version." : "It looks for a newer version every hour.");
  return (
    <div className="flex flex-col items-start gap-3 px-4 pb-[18px] pt-3.5">
      <div>Version <b id="about-version" className="font-semibold select-text">{st.about.version}</b></div>
      <p id="about-update" role="status" className="text-muted">{said}</p>
      {step === "ready" ? <Btn id="about-do" className="border-accent bg-accent text-[#111]" onClick={() => window.updates.restart()}>Restart to update</Btn>
        : step === "locked" ? <Btn id="about-do" onClick={askToken}>Add a token</Btn>
          : <Btn id="about-do" disabled={!st.about.updates || busy} onClick={check}>Check for updates</Btn>}
    </div>
  );
}
export function About() {
  useStudio();
  return <Win id="about" label="About BLN Studio" className="w-[min(420px,96vw)]" head={<Title className="flex-1">BLN Studio</Title>}><Body /></Win>;
}
