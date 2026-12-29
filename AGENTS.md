# BLN Studio agents

This is BLN Studio: the desktop app (Electron, React, Tailwind) that designs sets for BLN-1, the firmware in
`ugobriasco/bln-1`. New Studio features go here (Ugo, 2026-12-27).

It started as a port of that repo's BLN Web Studio (`web/bln_studio.html`). That page is now Learn, at `/learn` on the
BLN-1 site: a free demo of the Studio, meant to guide people through the FM-1.

- People: `README.md`. Agents: `docs/agents/studio.md`, `docs/agents/releases.md` (CI, versions, updates). Keep them separate: technical detail goes in `docs/agents/`.
- What the Studio does and why (the layout, the lanes, dongle mode, seed vs evolution): bln-1's `docs/agents/studio.md`.

## Rules that bite

- `src/bln1/` and `public/{emu,sets}/` are copies from bln-1. Never edit them here: change bln-1, then `npm run sync`.
- After a knob, page, CC or set-protocol change in bln-1: sync, then update `src/studio/panel.js` (`test/panel.test.js` fails until then).
- The app and the Learn page don't have to match. A feature goes over to Learn only when Ugo asks, by hand.
- Run `npm test` before a commit. Do not tag unless asked: a tag `vX.Y.Z` is a release. A merge to main reaches every installed app.
- Keep text in the app short: a `title` on the control, not a sentence on the page.
- GPL-3.0-only. Keep licence headers. A package whose code ends up in the page goes in `public/licences/` and `LICENSING.md`.
- This repository is public: no private details in code, commits or pull requests.
