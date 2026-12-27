// SPDX-License-Identifier: GPL-3.0-only
// A commit's version, and its place among the builds: `build` grows along main, and a release is above main's build of the
// same commit. git(...args) answers as git does.
export function versionOf(ref, git) {
  const commit = git("rev-parse", "HEAD"), n = 2 * +git("rev-list", "--count", "HEAD"), tag = /^refs\/tags\/(v(\d+\.\d+\.\d+))$/.exec(ref);
  if (tag) return { version: tag[2], tag: tag[1], build: n + 1, commit };
  let last = "v0.0.0";
  try { last = git("describe", "--tags", "--abbrev=0", "--match", "v[0-9]*.[0-9]*.[0-9]*", "--exclude", "*-*"); } catch { /* no release yet */ }
  let len = 7; while (/^\d+$/.test(commit.slice(0, len)) && len < 40) len++;   // (digits alone may start with 0: not a valid version)
  return { version: `${last.slice(1)}-${commit.slice(0, len)}`, tag: "main-build", build: n, commit };
}
