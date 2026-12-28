// SPDX-License-Identifier: GPL-3.0-only
// The one screen (Ugo, 2026-12-23): the bar; everything to choose from on the left; the song's lanes over the BLN-1's panel;
// Frequency and Evolution on the right; the windows over it.
import { About } from "./About.jsx";
import { Ask } from "./Ask.jsx";
import { ClipWindow } from "./ClipWindow.jsx";
import { Instrument } from "./Instrument.jsx";
import { Lanes } from "./Lanes.jsx";
import { Panel } from "./Panel.jsx";
import { RightSidebar } from "./RightSidebar.jsx";
import { Sidebar } from "./Sidebar.jsx";
import { SoundKeys } from "./SoundKeys.jsx";
import { TopBar } from "./TopBar.jsx";

export const App = () => (
  <div className="flex h-full flex-col overflow-hidden">
    <TopBar />
    <div className="flex min-h-0 flex-1 items-stretch">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col"><Lanes /><Panel /></div>
      <RightSidebar />
    </div>
    <Instrument /><SoundKeys /><ClipWindow /><About /><Ask />
  </div>
);
