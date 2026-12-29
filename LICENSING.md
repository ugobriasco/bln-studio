# BLN Studio licensing

Copyright (C) 2026 Ugo Briasco, and the authors of the projects named below.

BLN Studio is free software under the GNU General Public License, version 3 only (`GPL-3.0-only`, full text in
[LICENSE](LICENSE)). It comes with no warranty. You may use, study, change and share it. If you distribute it, or
something made from it, you must give your recipients its complete source under the same licence.

It has to be this licence: BLN-1's firmware, which is GPL-3.0-only itself, runs inside it.

## Where the code comes from

| What | Origin | Licence |
| --- | --- | --- |
| `public/emu/` (the emulator, `amb.wasm`), `public/sets/`, `src/bln1/` | copied from [BLN-1](https://github.com/ugobriasco/bln-1). [`src/bln1/SOURCE.json`](src/bln1/SOURCE.json) names the commit: `amb.wasm`'s source is there, and `web/emu/build.sh` builds it | GPL-3.0-only |
| `src/studio/`, `src/engine/`, `src/ui/` | began as a port of the web Studio in BLN-1's repository, developed here since | GPL-3.0-only |
| Everything else | written for BLN Studio | GPL-3.0-only |

BLN-1 is a fork of [DUB-1](https://github.com/sbegueria/fm1-dub) by sbegueria, itself a fork of
[AMB-1](https://github.com/charlesvestal/fm1-amb) by Charles Vestal, on the platform of
[Felucca](https://github.com/hugelton/Felucca) by Leo Kuroshita (Hügelton Instruments).
[BLN-1's LICENSING.md](https://github.com/ugobriasco/bln-1/blob/main/LICENSING.md) lists each part. None of these authors
makes or supports BLN Studio: please report its problems here.

## Third-party material in the app

| What | Licence | Text |
| --- | --- | --- |
| Space Grotesk, IBM Plex Mono, Barlow Semi Condensed | SIL OFL 1.1 | [`public/licences/fonts.txt`](public/licences/fonts.txt) |
| React, React DOM, Scheduler, tailwind-merge, Tailwind CSS | MIT | [`public/licences/libraries.txt`](public/licences/libraries.txt) |
| [Electron](https://github.com/electron/electron), with Chromium and Node.js | MIT, and those of Chromium's parts | `LICENSE.electron.txt` and `LICENSES.chromium.html`, inside the installed app |

The other npm packages in `package.json` only build and test the app. They aren't part of it.

## Trademarks

"M-VAVE" and "FM-1" are trademarks of their respective owners. BLN Studio is independent: it is not
affiliated with, endorsed by or supported by M-VAVE.
