# Releases and updates (agent notes)

Ugo, 2026-12-27: a tag makes the `.dmg`; every push to main makes a version `v0.0.1-<hash>`; the installed app updates
itself, with no reinstalling. No Apple developer account. The repo stays private, so builds are published to the public
`ugobriasco/bln-studio-releases` (an app can't download from a private one without a secret in it).

## What CI does

| | Version | Made | Release in bln-studio-releases |
|---|---|---|---|
| Tag `v1.2.3` on main | `1.2.3` | `.dmg` + `.zip`, arm64 and x64 | `v1.2.3` |
| Push to main | `1.2.3-<hash>`, after the last tag | `.zip` | `main-build`, replaced each time |
| Pull request touching the packaging | as main | both, not published | none |

- `.github/workflows/mac.yml`, `scripts/mac.js`, `scripts/version.js`. `package.json`'s version stays `0.0.0`: git gives it.
- A hash doesn't sort, so `build` (2 x the commits up to it, + 1 for a tag) orders the builds. It is in the app's own
  `package.json` (as `buildNumber`: electron-builder keeps `build` for itself) and in `latest.json`. So never rewrite main's history, and tag only commits on main.
- Secret `RELEASES_TOKEN`: a fine-grained token, Contents read and write on `bln-studio-releases` only. It expires: when
  Publish answers 401, make a new one. That repo needs at least one commit (a README), or no release can be made.
- Mac minutes come out of Ugo's private allowance at 10x Linux. Don't add Mac jobs lightly. No artifacts are uploaded:
  their storage quota has been hit before.

## How the app updates (`electron/update.js`)

- 5 s after the start and every hour it reads `latest.json` of the last release and of `main-build`, and takes the higher
  `build`. So everyone who installed the app gets main's builds.
- It checks the size and SHA-256, unpacks with `ditto`, checks bundle id, version and `codesign --verify`, then shows
  **Restart to update** in the bar. Never a dialog by itself: someone may be playing.
- The swap is two renames in `will-quit`. If it fails, the old app stays, and `failed.json` keeps that build from being
  fetched again until "Check for Updates…" is chosen.
- Not Electron's `autoUpdater`: Squirrel.Mac takes an update only if its signature meets the running app's requirement,
  and each ad-hoc signature is its own. With a Developer ID, sign, notarise and switch to `electron-updater`.
- What the app downloads itself gets no quarantine flag, so Gatekeeper asks only for the first install.
- `test/update.test.js`: the logic, anywhere. `test/update.mac.js`: the real thing, on a Mac in CI, an older app in
  Applications updating to the build just made. Not covered: an app first approved with "Open Anyway".
- Windows and Linux: no builds in CI, no updates.
