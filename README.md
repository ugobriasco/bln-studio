# BLN Studio

Design techno sets for [BLN-1](https://github.com/ugobriasco/bln-1), hear them, and play them on the M-VAVE FM-1. A free,
open-source desktop app.

![BLN Studio: a set's songs and the library on the left, the lanes of the open song in the middle with the FM-1's panel below, the filter and envelope on the right](docs/img/app.png)

BLN-1 is a Berlin techno firmware for the FM-1, a small desktop synth. It runs inside the app too, so you can make and hear
sets without an FM-1, and offline. To try the idea in a browser first, there is a demo:
[Learn](https://ugobriasco.github.io/bln-1/learn/).

**Work in progress.** The Mac app is the one with downloads. On Windows and Linux you
[run it from the source](#run-it-from-the-source); Windows hasn't been tried yet.

## Install it on a Mac

1. Download the `.dmg` from the [latest release](https://github.com/ugobriasco/bln-studio/releases/latest):
   `arm64` for a Mac with an Apple chip, `x64` for one with an Intel chip.
2. Open it, drag BLN Studio into **Applications**, and open it from there.
3. macOS blocks it the first time, as it isn't signed with an Apple developer account. Go to System Settings > Privacy &
   Security, scroll down, and press **Open Anyway**.

From then on it updates itself. When a new version is ready, **Restart to update** shows in the bar; it also installs
when you quit.

Settings > **About BLN Studio** shows the version you have, looks for a newer one, and sets which ones you get: **Releases
only**, or **Dev**, every change as soon as it's built.

## Run it from the source

You need [Node.js](https://nodejs.org) 22 or newer.

```sh
git clone https://github.com/ugobriasco/bln-studio.git
cd bln-studio
npm install
npm start
```

## Make an installer

```sh
npm run dist
```

It lands in `release/`, for the system you run it on: a `.dmg` on a Mac, an installer on Windows, an AppImage on Linux.
The app isn't signed with a developer certificate, so macOS and Windows may warn the first time you open it on another
computer.

## The grid

The open song, bar by bar: its chords on top, and under them a lane for each part.

- **Select bars**: drag over the numbers or over any lane, or click a chord. Drag an end to change it, Esc for none.
- **Loop** plays only those bars, round and round. It changes nothing in the song.
- Click a lane's name to choose the part, then **Duplicate**, **Clear** or **+ Clip** for the bars selected. On Chord you can pick
  another chord for them.
- Every note shows its name. The rows of the chord sounding are tinted, and a note outside that chord is dashed. **R 3 5**
  shows its place in the chord instead.
- Double-click a lane to add or remove a note. Drag a note to move it, drag its right end to hold it longer. On the drums and
  the chord's strikes, one click does: on, accent, off.
- The small triangle closes a lane to a thin strip. **Close all** and **Open all** do it for every lane.
- **−** and **+** zoom, as does Ctrl and the wheel. **Fit** shows the bars selected.

Bright notes are written, dim ones are repeats, grey ones are what BLN-1 plays by itself.

## Frequency

On the right, over Evolution: the filter and envelope of the chord or the synth, whichever lane you choose.

- The orange line is the filter at rest, the dashed one as far as a note opens it. While a note sounds, the white line is the filter now.
- Below it is one note: how its level rises and falls, and dashed, how the filter closes.
- The grey is the sound of all that plays. Press **S** on a lane to see that part alone.

## Sets and songs

In the sidebar, **Sets** lists every set. **Library** has what sets are made of: **Songs**, every song you have, and
**Clips**.

- Drag a song into the open set, up or down in it, or onto any other set. A set has 8 songs at most. Songs can be in any
  number of sets, or in none. With **New** you start an empty one.
- Click a song of the open set for its ✕, which takes it out of the set. It stays in the library.
- Each set has its own copy. When you change a song in a set and press **Save**, the one in the library follows; other sets
  keep theirs. Deleting a song from the library leaves the sets as they are.
- A song you put in the open set, or take out, waits for **Save**, and **Undo** takes it back. Dropped on another set, it is
  saved at once.

## Clips

A clip is a drum pattern, a run of chords or a line of notes to use again in any song. They are in the sidebar, in your
library.

- **+ Clip**, over the lanes, keeps what the chosen part plays, also while the music goes on. For a part BLN-1 plays by itself you get the last
  4 bars. You can also drag the lane's name into Clips, or press **New** for an empty one.
- Drag a clip onto a lane, or onto a song of the set. The song gets a copy, in its own key and with its own sounds, so
  changing the clip later leaves the song as it is. **Undo** takes it back.
- Click a clip for its icons: put it in the open song, edit, rename, duplicate, delete. In its window, **Play** lets you hear it
  alone.
- Pings and bass can be 2 or 4 bars long here. An FM-1 plays their first bar only; Sync tells you before.

## A synth loop

Click the Synth lane, press **REC** on the panel and play the keys, for as long as you like. Press REC again: what you played
is the song's loop, fitted to 1, 2 or 4 bars and in time. If you play longer, it takes the last 4 bars.

- REC once more adds notes to the loop. **Undo** takes the last recording back.
- To delete the loop, press ✕ on its lane or hold REC for a second.

## With an FM-1

Connect it by USB, then press **Connect** in the sidebar. Its 8 sets show under your own.

- Drag a set onto a slot, from slot to slot, or from a slot into your sets. Double-click one to rename it.
- What you change is orange and waits. **Sync** puts it on the FM-1, which asks first: press GLO there for yes. A set you
  have changed and saved in the library since is brought up to date too.
- Every set is checked first. If one is damaged or doesn't fit, nothing is written. What the FM-1 can't hold is listed
  before you go on.
- **Clear** empties the slot you clicked, or all 8, at the next Sync. **Undo** is in the bar.
- To load one of its sets, use the FM-1's own Set page.

Two more ways to use them together:

- **FM-1 controls Studio** (over the panel, on by default): the FM-1 goes silent, and its buttons, knobs and keys control
  the app. Its own songs stay as they are. It needs firmware newer than BLN-1 0.1.1.
- **Live** (in the sidebar's Settings): the other way round. The FM-1 plays, and what you change in the app changes on it.

One of the two is on at a time. With both off, the FM-1 is itself again.

## Your sets from the browser

The app has its own library, and can't see the one in your browser. To bring your sets over:

1. On the [Learn](https://ugobriasco.github.io/bln-1/learn/) page (the Web Studio before), open each set and press Download.
2. In the app, press **Import** and pick all the files at once, or drop them on your sets.

## Where your sets are

In the folder `BLN Studio` inside your computer's Music folder: one `.bln1` file for each set, with its songs in it. In the
app: Settings > **Library folder**. Copy the folder to back everything up. A `.bln1` file you put in it is in the library the
next time you open the app. The last 20 versions of each set are in `Earlier versions`, and the sets you deleted in `Deleted`
(the last 50).

Your songs are in the folder `Songs` there, and your clips in `Clips`, a file each.

A synth loop is kept with its song here. The FM-1 can't store one yet.

Changes are kept when you press **Save** (Ctrl+S, or Cmd+S on a Mac). The app asks before it closes with unsaved ones.

## Problems and ideas

[Open an issue](https://github.com/ugobriasco/bln-studio/issues). Say which version you have (Settings > **About BLN
Studio**) and which system. What the FM-1 itself does wrong belongs in
[BLN-1's issues](https://github.com/ugobriasco/bln-1/issues).

To change the code, start with [docs/agents/studio.md](docs/agents/studio.md), which says how it's built, and run `npm test`
before a pull request.

## Licence

Copyright (C) 2026 Ugo Briasco. Free software under the GNU General Public License, version 3 only: see [LICENSE](LICENSE).
It comes with no warranty.

The BLN-1 inside it is a fork of [DUB-1](https://github.com/sbegueria/fm1-dub) by sbegueria, itself a fork of
[AMB-1](https://github.com/charlesvestal/fm1-amb) by Charles Vestal. [LICENSING.md](LICENSING.md) says where each part
comes from, with the fonts and libraries used.

M-VAVE and FM-1 are trademarks of their respective owners. BLN Studio is not affiliated with M-VAVE.
