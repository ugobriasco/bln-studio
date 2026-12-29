# BLN Studio (agent notes)

Plain JavaScript (ES modules, JSX), no TypeScript. Every npm package is a devDependency: Vite bundles the page, and the
packaged app holds only `dist/`, `electron/` and `LICENSE`.

## Files

- `electron/main.js`: the window. Serves `dist/` from `app://studio/` (so the worklet and wasm load as on a site), with a CSP. No Node in the page; `preload.cjs` gives it the
  library's folder and the update's state and restart, nothing else. Only the `midi` and `midiSysex` permissions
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
- A button steps through every tab the panel shows, whatever Setup's Pages says (Ugo, 2026-12-28: HOME didn't come to Drop).
  The firmware hides nine of them on Basic, where the emulator starts, and takes no Pages from a set: so `pagesAll` in
  `src/engine/panel.js` turns it to All as the emulator comes on. The set's own Pages is only written by its knob.
- `st.masked`: values that the app's M and S changed in the copy the emulator plays. Never taken back into the set.
- The FM-1's screen (Ugo, 2026-12-28: "the wave graph and the bars timeline of the SEL screen"): with "follow" each frame
  brings `show`, 61 bytes the emulator's firmware packs (`sxw_show` in bln-1's ui.c), sent on as they are with DONGLE. The
  FM-1 draws them while the emulator plays; stopped, or with an older emulator or FM-1, the splash.
- An instrument's or the sound-keys window open takes KNOB 1-4, and an instrument's the keys.
- Live and this exclude each other. An older BLN-1: KNOB 1-4 only (REMOTE 0x40).
- What's pressed or turned is lit green (`pressed`, `flash`, `inUse` in `panel.js`), from the FM-1 or the mouse.

## Library

Ugo, 2026-12-27: "studio should save sets, songs etc.. in disk memory of the computer". A folder of `.bln1` files,
`Music/BLN Studio` (`BLN Studio dev` for `npm run dev`; `BLN_LIBRARY` for another, as the tests do). Not `Documents`: macOS guards
it, and would ask again after each update of an app without a developer certificate.

- `electron/library.js` (Node only) reads and writes it, `preload.cjs`'s `window.disk` passes it on. Writes are synchronous on purpose:
  quitting can't cut one short. `library.json` holds the order, ids, origins, versions and which ready-made sets were put in (`had`).
- What's done in the folder by hand counts at the next start, not while the app runs.
- Before, the library was in the page's IndexedDB. `before()` in `src/engine/library.js` brings it over once (`localStorage`
  `bln-library-moved`) and leaves the old one as it was.
- Each ready-made set goes in once, as a set like any other (Ugo, 2026-12-27: "ready made sets can also be crud"); one deleted stays
  away until "Restore ready-made sets".
- Items are never changed in place: `keep()` writes those that are new objects. `act()` is the way to change the library or the
  slots, so Undo works; saving the open set isn't undone (`save` puts it in every step of `st.past`).

### Songs

Ugo, 2026-12-28: "we need a section SETS with all the sets, while in the library we need SONGS (all songs which then can be used in
sets) and CLIPS". Claude's reading, not confirmed: sets hold copies, as with clips; the FM-1 under Sets, not under a long Library.

- A library song is an item as a set is, its bytes a set with that one song. On disk `Songs/` is a second `library()` with its own
  `library.json`, `Earlier versions` and `Deleted`; `had: ["all"]` there says it was filled from the sets once.
- `src/studio/songs.js` (no DOM): which library song a set's song is, is found by content (`print`), also among its earlier
  `versions`. No id is written in a set. In memory a song of the open set has `was`, its print when opened or last saved.
- "All songs": `act()` brings in those of any set new in the library (not of an untouched "New set"), `save()` those changed
  (`savedSongs`: a new version of the one it came from, else a new song). One deleted comes back only if changed in a set and saved.
- `src/engine/songs.js`: into, out of and about the open set; Undo keeps the array of its songs (`song: { pieces, piece }`).

## The sidebar and the FM-1's slots

Ugo, 2026-12-27, from a mock he approved: all of it in the sidebar; one stack hanging from the top; the FM-1's part has only Sync
and Clear, or Connect. Loading a set is left to the FM-1's Set page. Later that day: "The sections in the side menu should be
together as a block, no hidden scroll". So every section is as tall as what's in it, only folding is kept, and the `aside` alone scrolls
(`data-scroll`: a drag held at its edge scrolls it).

- `src/engine/slots.js`: `st.slots` is what the FM-1 holds, `st.want` what it will hold. Sync goes one way, to the FM-1.
  Two sets are the same by `M.fingerprint` (names and values, in the format the FM-1 reads), not by their bytes.
- Which library set a slot belongs to isn't stored on the FM-1: `homeOf` finds it by content, also among a set's earlier
  `versions`. That is how a slot is known to be older than the library, and why a rename makes a version.
- `sync()` in `device.js`: one set goes by COMMIT, several by RESTORE (one GLO; the FM-1's screen says "RESTORE BACKUP?"), an
  emptied slot by DELETE (a GLO each). It reads the slots it is about to change first, and stops if they changed meanwhile.
- `src/engine/drag.js` is pointer events, not HTML5 drag and drop: `data-drop` says what a place takes. `side.js` is what's folded.

- Before anything is written, `check.js` checks every set to be sent (Ugo, 2026-12-27: "Important is that we do a consistency
  check of a given session before syncing to fm1"): `M.checkSet` (it opens, fits, reads back the same, values in range, what is
  lost), then a second, silent `amb.wasm` loads it, so the firmware itself answers. One wrong set stops the whole Sync; what
  the FM-1 won't have is listed and asked. A new key in the Studio's own part (below) needs its line in `checkSet`.

## The right sidebar

Ugo, 2026-12-28: "The right sidebar should have also sections. One of them is evolution, another is the frequency graph, so that I can
visualize effects like envelope, low pass filter on chord and synth." Sections as on the left (`Section.jsx`, `side.js`: `right`,
`freq`, `evo`). Frequency is first because it is short; Claude's choice.

- `src/studio/shape.js`: the filter and envelope from the knobs, amb.c's own sums (compared once with amb.c compiled: cutoffs and damping
  the same, levels within 0.011). After a change to bln-1's `gl_apply`, `syn_apply`, `syn_adsr` or `render_stabs`, update it.
- It leaves out what moves by itself (LFO, glide, Motion's sweep, the intro), Energy, the DJ filter and the EQ: the white "Now" line is
  the knobs' filter with the note's envelope, not one read from the emulator. An exact one needs a new export in bln-1's `amb_web.c`.
- `src/engine/shape.js`: which part is shown, and the note playing (`played`; stopped, the synth's keys, as the emulator tells no notes then).
- The grey sound is all of the app's output (an `AnalyserNode`): the emulator has one mix. S on a lane leaves that part alone.

## Clips

Ugo, 2026-12-27: "manage patterns (drums section of a song or chord, synth recording) ... CRUD able in the side menu and potentially
ported in a song", and "the user, by playing around is always able to save a clip of a specific channel". From a mock he approved.

- `src/studio/clips.js`: what a clip is (drums, chords, notes), taken from a song (`clipOfSong`), put into one (`putClip`), or made
  from what was heard (`clipHeard`). The pattern only, never the sound. A song gets a copy. Chords move to the song's key;
  notes are semitones from the root (the chord's for pings and bass, the key's for the synth).
- `src/engine/clips.js`: the actions, all through `act()`. Putting one into a song passes `act` what that part was, so Undo puts it
  back (`whenPut`). Those steps are dropped from `st.past` when another set is opened. `from` remembers the part a notes clip came from.
- `src/engine/heard.js`: the worklet's `played` (bln-1's `web_ev`), the last bars of it. "+ Clip" takes what is written; for a part
  BLN-1 plays by itself, its last 4 whole bars (chords: the last 4 it went to); for the synth without REC, the bars up to the last note.
- Play in a clip's window: `st.trying` makes `hearBytes` send a copy of the song with the clip in and every other part silent
  (Endless and unvaried). On the synth `tryRecording` puts it in without it becoming the song's recording.
- Files: `Clips/<name>.json` in the library's folder, their order in `library.json`. Changed by hand, they count at the next start.
- Not on Noise: a song can't take a written noise.

## The grid

Ugo, 2026-12-28: "I still dont like the grid. I would like to have it much more ableton with a much more intuitive bar range
selection and better visualization of accords used in bass, chord and synth". Of three mocks, 2026-12-29: "l like the
Alternative A - ideally the swimmlines are collapsable".

- `src/studio/timeline.js`: the sums, no state. A song has no timeline of its own: parts of 1, 2 or 4 bars go round under its
  chords. `lay` makes one: the Loop's chords for as long as Change says, till all of it comes round (8 bars at least).
  `items`/`putItems` give every part one shape, for `duplicate`, `clear`, `looped`.
- `src/engine/timeline.js`: the view (`st.view`), the bars selected (`st.range`), Loop, the chords' names, where BLN-1 is.
  `src/engine/songact.js`: `changeSong`, a change that Undo takes back.
- `src/ui/Timeline.jsx`: what is over the lanes. `src/ui/Lanes.jsx`: the lanes. Which are open: `side.js` (`laneBass` ..), kept.
- Pings and bass are drawn on the chord they sound over, as they are stored from its root; the synth's stay. A drag
  finds its note from the pointer's place, not from an element; a repeat changes the note it repeats.
- Where BLN-1 picks the chords (Walk, a walk slot) the rows show the key's chord till one sounds, and notes are named by degree.

Where it is, and which chord sounds:

- The emulator tells sixteenths since PLAY and each chord as it goes to it (`played`, 0xb0). Every set sent begins the chords
  again (amb.c's `en_regrow`), so neither can be had from the count alone: `went` matches the chord told to its block.
- It tells a written chord's root and 7th chord, whatever its type (amb.c's `voice_chord`), so blocks match by root and kind.
- `shape.song` turns the Loop's slots in the copy sent so that an edit goes on from the chord sounding, not from the first.
  Not in dongle mode: what the FM-1 changes there is taken back into the song.

Loop, the bars selected played round and round:

- BLN-1 has no such thing. `shape.song` changes the copy sent (`loopSong`): parts cut to those bars, chords in the slots, Endless.
  `shape.synth` does it for the recording. The song isn't touched, nothing of it is saved or goes to the FM-1.
- The bar count runs on in BLN-1, so the parts are turned by it (`base`). Over a chord change a new set begins on an even bar of
  the range, else the 2 bars of a change wouldn't fit. `shape.wait` holds a set back at the end of a bar.
- `whyNot` says what can't go round: 3 bars against parts of 2 or 4, a change an odd number of bars in, more than 16 bars.
- REC ends it: a recording is fitted to the song's bars.

## What only the Studio keeps

Ugo, 2026-12-27: "Studio should save songs only in the local machine. Porting sets into fm-1 will be handled afterwards".

- A `.bln1` has one more chunk, `STUD`, JSON: `{ v: 1, songs: [{ .. }] }`, a song's as `piece.studio` (`model.js`). BLN-1 and older
  Studios skip or keep a chunk they don't know, so the files stay `.bln1`. Unknown keys are kept.
- `M.saveSet` writes it (the disk, no size limit), `M.forFm1` doesn't (the FM-1, the emulator, at most a frame). `fingerprint` ignores it.
- `synth`: the Play synth's recording and its sound, made by REC (below). `synth.js` puts a song's own in (`synput`) as the emulator
  goes to that song, and takes the sound back from the worklet's `syn`. bln-1's `docs/agents/play-synth.md` has the other side. At most 48 notes play.
- `pings`, `bass`: `{ bars: 2 | 4, more: [step bytes] }`, the bars after the first. The first stays in the set's own values, all an FM-1
  plays. `noteStep`/`setNoteStep` take steps past 15, so the windows edit them bar by bar. The emulator is given them
  beside the set (`notes`; bln-1's `docs/agents/written-notes.md`). Still one note at a time.

## REC on the Play pages

Ugo, 2026-12-28: "when I press the REC the device listens to the synth piece until the user presses REC again. Then it fits the
loop in the timeline". The Studio's own: the emulator never sees this REC (`recHere` masks it, the FM-1's too), so its armed /
one pass / overdub states aren't used, and an FM-1 by itself still records its own way.

- `src/engine/loop.js`: tap, listen (`st.listening`; BLN-1 switched on and played if it wasn't), tap, `fitLoop`. PLAY's stop, another
  song or set end it as REC does. Held 1 s: the loop deleted. Notes come from the worklet's `played`, with their time.
- `src/studio/loop.js`, `fitLoop`: to the nearest sixteenth; from the bar of the first note (one in the beat before a bar leads
  into it: it sits at the loop's end) to REC's bar line, REC half a bar late or more counting that bar; 1, 2 or 4 bars (3: 4 with a
  rest), longer: the last 4, as many as the engine's loop holds. A step is the sixteenth since PLAY modulo the length, as
  `en_syn_loop_put` has it, so the loop goes on in time.
- Over a loop: the notes are added, and the old loop repeated if the new one is longer. Each is one Undo (`synth.js`'s `change`).

## Sync

    npm run sync -- ../bln-1

copies the container, the values' table, the set protocol, the ready-made sets, the worklet and `build/emu/amb.wasm`, and
writes the commit they came from to `src/bln1/SOURCE.json` (also the GPL source of the wasm). It refuses a checkout with
uncommitted changes, or a wasm older than the firmware. Build the wasm first with bln-1's `web/emu/build.sh`
(Emscripten). Ubuntu's Emscripten 3.1.6 doesn't know `STACK_SIZE`: use `TOTAL_STACK` in a copy of the script.

## Tests

`npm test` = lint, build, Electron itself (its first use downloads it; two tests at once would trip over each other), then `test/`:

- `model.test.js`, `panel.test.js`, `library.test.js`: Node only. `panel.test.js` compares the panel with bln-1's `ui.c`.
- `shape.test.js`: Node only; the filter's curve against amb.c's filter run on sines, the voices against amb.c.
- `clips.test.js`, `songs.test.js`, `timeline.test.js`: Node only, clips and their files, the library's songs, the grid's sums. `*.app.js`: the real app driven by Playwright. `ui`, `clips`, `songs`, `grid` and `gridloop` (it listens to what plays) alone; `dongle`, `live`, `instrument`, `sets` against bln-1's host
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
