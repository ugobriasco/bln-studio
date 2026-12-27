# BLN Studio agents

The desktop app (Electron, React, Tailwind) that designs sets for BLN-1, the firmware in `ugobriasco/bln-1`. This is the
Studio (Ugo, 2026-12-27: "Studio from now on is the Electron application"): new Studio features go here. The web page it was
ported from (bln-1's `web/bln_studio.html`) is a free demo that gets a feature now and then.

- People: `README.md`. Agents: `docs/agents/studio.md`. Keep them separate: technical detail goes in `docs/agents/`.
- What the Studio does and why (the layout, the lanes, dongle mode, seed vs evolution): bln-1's `docs/agents/studio.md`.

## Rules that bite

- `src/bln1/` and `public/{emu,sets}/` are copies from bln-1. Never edit them here: change bln-1, then `npm run sync`.
- After a knob, page, CC or set-protocol change in bln-1: sync, then update `src/studio/panel.js` (`test/panel.test.js` fails until then).
- The web demo and the app share no Studio code. Port a change to the demo only when Ugo asks.
- Run `npm test` before a commit. Do not tag, release or publish unless asked.
- Keep text in the app short: a `title` on the control, not a sentence on the page.
- GPL-3.0-only. Keep licence headers.
