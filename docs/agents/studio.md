# BLN Studio (agent notes)

Plain JavaScript (ES modules, JSX), no TypeScript. Every npm package is a devDependency: Vite bundles the page, and the
packaged app holds only `dist/`, `electron/` and `LICENSE`.

## Files

- `electron/main.js`: the window. Serves `dist/` from `app://studio/` (so IndexedDB has one origin, and the worklet and
  wasm load as on a site), with a CSP. No Node in the page; `preload.cjs` gives it the
  update's state and the restart, nothing else. Only the `midi` and `midiSysex` permissions
  are granted; links open in the browser only for the hosts in `OUT`. Single instance (one library, one FM-1).
  - Don't `await app.whenReady()` at the top level: in an ES module main it deadlocks.
  - `backgroundThrottling: false`: the FM-1 is polled every 40 ms, also from behind another app.
  - `setSpellCheckerEnabled(false)`: otherwise Chromium tries to download a dictionary (`spellcheck: false` alone doesn't stop it).
- `src/bln1/`, `public/emu/`, `public/sets/`: from bln-1, see "Sync".
- `src/studio/model.js`, `panel.js`: a set's model, and what the FM-1's panel does on each page. No DOM. They started as
  bln-1's `web/studio_model.js` and `web/studio_panel.js`; here they are this repo's own.
- `src/engine/`: the app's logic, no React and no drawing. Each file's header says what it does.
- `src/ui/`: React components. `src/styles.css`: Tailwind and the theme's tokens (colours, fonts).
- `build/icon.png`: drawn by `scripts/icon.js`.

## State

`st` (`src/engine/state.js`) is one object, changed in place by the engine. Whatever changes it calls `bump()`, and
components read it through `useStudio()`. The step playing is a store of its own (`useStep`), as it moves eight times a
second: only the playheads follow it. `window.studio` is there for the tests and the console.

## The FM-1 as the controls ("dongle mode")

Ugo, 2026-12-27: "in dongle mode the device shall not play its own music or change its state at all ... it needs to control
studio only". On by default once connected ("FM-1 controls Studio"); needs HELLO byte 15 bit 4. How the firmware does it:
bln-1's `docs/agents/studio.md`. Here:

- `src/engine/remote.js` asks DONGLE (0x42) every 40 ms. `dongleDo` gives the presses, held keys and encoder clicks to the
  emulator, beside those made with the mouse (`fm` in `emulator.js`). The emulator is switched on for it and waits for PLAY.
- What the emulator did comes back with each frame (`whenEmu("did")`), and `mirrorApply` puts it in the set and on the panel.
  Such an edit is `edited(true)` / `openPiece(k, true)`: the emulator has it already, so the set isn't sent back.
- `emuFollow` keeps the emulator on the panel's page meanwhile, and `dongleDo` on the slot and lane chosen with the mouse.
- `st.masked`: values that the app's M and S changed in the copy the emulator plays. Never taken back into the set.
- An instrument's or the sound-keys window open takes KNOB 1-4, and an instrument's the keys.
- Live and this exclude each other. An older BLN-1: KNOB 1-4 only (REMOTE 0x40).
- What's pressed or turned is lit green (`pressed`, `flash`, `inUse` in `panel.js`), from the FM-1 or the mouse.

## Library

IndexedDB `bln-studio` in the app's user data folder. `npm run dev` runs on another origin, so its library is separate.

## Sync

    npm run sync -- ../bln-1

copies the container, the values' table, the set protocol, the ready-made sets, the worklet and `build/emu/amb.wasm`, and
writes the commit they came from to `src/bln1/SOURCE.json` (also the GPL source of the wasm). It refuses a checkout with
uncommitted changes, or a wasm older than the firmware. Build the wasm first with bln-1's `web/emu/build.sh`
(Emscripten). Ubuntu's Emscripten 3.1.6 doesn't know `STACK_SIZE`: use `TOTAL_STACK` in a copy of the script.

## Tests

`npm test` = lint, build, then `test/`:

- `model.test.js`, `panel.test.js`: Node only. `panel.test.js` compares the panel with bln-1's `ui.c`.
- `*.app.js`: the real app driven by Playwright. `ui` alone; `dongle`, `live`, `instrument` against bln-1's host
  simulator standing in for an FM-1 (`hostlink.js`). One alone: `node test/live.app.js`. `SHOTS=folder` keeps screenshots.

The FM-1 parts need a bln-1 checkout at `../bln-1` (or `BLN1=path`) with `build/host/amb_host_bln` (`host/build_host.sh`
there). Without it they print `SKIPPED` and pass, so read the output. Use `amb_host_bln`, not `amb_host`, which refuses
BLN-1's sets. On a server run them under `xvfb-run`; as root the harness adds `--no-sandbox`, and so must you:
`npm run dev -- --no-sandbox`.

## Different from the Learn page (bln-1's, the Web Studio before), on purpose

- The app's own dialogs in place of `prompt` and `confirm`. Import takes many files. Ctrl/Cmd+S saves. Esc closes the
  front window wherever the focus is. Closing with unsaved changes asks.
- No phone layout: the window is at least 1080 x 680.
- Fonts are bundled; the page fetches nothing from the network. Only the updater does (`releases.md`).

## Open

- Tried on Linux, and on macOS only as far as `test/update.mac.js` goes. Not tried: Windows, a real FM-1.
- No signed or notarised builds.
