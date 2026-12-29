// SPDX-License-Identifier: GPL-3.0-only
// About BLN Studio (Ugo, 2026-12-28): the app's version, and one button for its update: look for it, or restart
// into it. Which updates (Ugo, 2026-12-29): the releases only, or whatever is on main.
import { st, useStudio } from "../engine/state.js";
import { check, setChannel } from "../engine/updates.js";
import { Btn, Seg } from "./bits.jsx";
import { Title, Win } from "./Win.jsx";

function Body() {
  const { step, version, error, channel } = st.update, ahead = channel === "releases" && st.about.version.includes("-"), busy = step === "checking" || step === "downloading";
  const said = !st.about.updates ? "This copy doesn't update itself: only the Mac app from GitHub does."
    : step === "ready" ? `Version ${version} is ready. It also installs when you quit.`
      : step === "downloading" ? `Downloading version ${version}…`
        : step === "checking" ? "Looking for a newer version…"
          : error || (ahead ? "This is a dev build. The next release replaces it." : st.looked ? "This is the newest version." : "It looks for a newer version every hour.");
  return (
    <div className="flex flex-col items-start gap-3 px-4 pb-[18px] pt-3.5">
      <div>Version <b id="about-version" className="font-semibold select-text">{st.about.version}</b></div>
      {st.about.updates && <div id="about-channel"><Seg value={channel} onPick={setChannel} options={[
        { value: "releases", label: "Releases only", title: "Only the versions made with a tag, like 0.1.0" },
        { value: "dev", label: "Dev", title: "Every change on main as soon as it's built, and the releases" }]} /></div>}
      <p id="about-update" role="status" className="text-muted">{said}</p>
      {step === "ready" ? <Btn id="about-do" className="border-accent bg-accent text-[#111]" onClick={() => window.updates.restart()}>Restart to update</Btn>
        : <Btn id="about-do" disabled={!st.about.updates || busy} onClick={check}>Check for updates</Btn>}
    </div>
  );
}
export function About() {
  useStudio();
  return <Win id="about" label="About BLN Studio" className="w-[min(420px,96vw)]" head={<Title className="flex-1">BLN Studio</Title>}><Body /></Win>;
}
