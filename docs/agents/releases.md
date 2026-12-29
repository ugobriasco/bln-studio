# Releases and updates (agent notes)

Ugo, 2026-12-27: a tag makes the `.dmg`; every push to main makes a version `v0.0.1-<hash>`; the installed app updates
itself, with no reinstalling. No Apple developer account. One
repo only: the builds are its own releases. The repo was private at first, so the app can also fetch them with a read-only
token. On 2026-12-29 Ugo decided to make it public, which needs none.

## What CI does

| | Version | Made | Release |
|---|---|---|---|
| Tag `v1.2.3` on main | `1.2.3` | `.dmg` + `.zip`, arm64 and x64 | `v1.2.3` |
| Push to main | `1.2.3-<hash>`, after the last tag | `.zip` | `main-build`, replaced each time |
| Pull request touching the packaging | as main | both, not published | none |

- `.github/workflows/mac.yml`, `scripts/mac.js`, `scripts/version.js`. `package.json`'s version stays `0.0.0`: git gives it.
- Ugo makes the release himself, tag and all (GitHub's page or `gh`). CI adds the files to that release, keeps its title and notes, and
  takes away "pre-release": the apps and the README's link only see GitHub's latest release.
- A hash doesn't sort, so `build` (2 x the commits up to it, + 1 for a tag) orders the builds. It is in the app's own
  `package.json` (as `buildNumber`: electron-builder keeps `build` for itself) and in `latest.json`. So never rewrite main's history, and tag only commits on main.
- `CSC_FOR_PULL_REQUEST`: else electron-builder doesn't sign on a pull request, not even ad hoc, and the updater refuses the build.
- Actions minutes are free while the repo is public. Private, a Mac one costs 10x Linux, out of Ugo's allowance, and he won't pay for more. No Actions artifacts are
  uploaded: their storage quota has been hit before. The builds are release files instead: `main-build` keeps only the
  newest, and a tag removes the older releases' `.zip`s (their `.dmg`s stay).

## How the app updates (`electron/update.js`)

- 5 s after the start and every hour it reads `latest.json` of the last release and of `main-build` through GitHub's API, and takes the higher
  `build`. So everyone who installed the app gets main's builds.
- It checks the size and SHA-256, unpacks with `ditto`, checks bundle id, version and `codesign --verify`, then shows
  **Restart to update** in the bar. Never a dialog by itself: someone may be playing.
- The token: only for a private repo. **Set up updates** in the bar (state `locked`) asks for a fine-grained one, Contents
  read-only on bln-studio. It is a file, `github-token`, in the app's user data folder, mode 600. Not in the Keychain: that
  asks again after each update, as each build's ad-hoc signature is another app to it.
- Public, it works without a token. But one saved earlier is still sent, and once it expires GitHub answers 401 and the app
  is `locked` again: delete `github-token`, or paste a new one.
- An asset redirects to a storage host that must not get the token. Node's `fetch` drops it on the way, Electron's
  `net.fetch` doesn't (`update.mac.js` checks).
- The swap is two renames in `will-quit`. If it fails, the old app stays, and `failed.json` keeps that build from being
  fetched again until "Check for updates" is pressed (Settings > About BLN Studio, `ui/About.jsx`; the app menu opens the same).
- Not Electron's `autoUpdater`: Squirrel.Mac takes an update only if its signature meets the running app's requirement,
  and each ad-hoc signature is its own. With a Developer ID, sign, notarise and switch to `electron-updater`.
- What the app downloads itself gets no quarantine flag, so Gatekeeper asks only for the first install.
- `test/update.test.js`: the logic, anywhere. `test/update.mac.js`: the real thing, on a Mac in CI, an older app in
  Applications updating to the build just made. Not covered: an app first approved with "Open Anyway".
- Windows and Linux: no builds in CI, no updates.
