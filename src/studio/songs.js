// SPDX-License-Identifier: GPL-3.0-only
// The library's songs (Ugo, 2026-12-28: "in the library we need SONGS (all songs which then can be used in sets)"). No DOM
// here (test/songs.test.js). A song there is an item as a set is (model.js's newItem), its bytes a set with that one song.
// A set holds copies: which library song one of them is, is found by content, among a song's earlier versions too. So a set's
// file says nothing of it, and a set with an older version of a song still knows it.
import * as M from "./model.js";

// what makes two songs the same: all of it, the Studio's own too (a recording)
export const print = (p) => JSON.stringify([p.name, p.par, p.chunk.pool, p.cues && { ...p.cues, index: 0 }, p.studio || {}]);
const read = new WeakMap();                        // (bytes -> its songs, opened once: never changed)
export function songsIn(bytes) {
  if (!read.has(bytes)) { let ps = []; try { ps = M.openSet(bytes).pieces; } catch { /* one this app can't open has none to give */ } read.set(bytes, ps.map((p) => ({ p, print: print(p) }))); }
  return read.get(bytes);
}
const is = (x, bytes) => songsIn(bytes).some((s) => s.print === x);
export const known = (songs, x) => songs.find((s) => is(x, s.bytes)) || songs.find((s) => s.versions.some((v) => is(x, v.bytes))) || null;
export const setsWith = (song, sets) => { const all = new Set([song, ...song.versions].flatMap((v) => songsIn(v.bytes).map((s) => s.print))); return sets.filter((it) => songsIn(it.bytes).some((s) => all.has(s.print))); };

const named = (p, k) => p.name || `Song ${k + 1}`;
// one song of an open set, as bytes of its own
export const songBytes = (set, k) => M.saveSet({ ...set, name: M.fitName(named(set.pieces[k], k)), pieces: [set.pieces[k]], other: [], studio: {} });
export const songItem = (bytes, name, origin, songs) => ({ ...M.newItem(bytes, origin, M.freeName(name, songs.map((s) => s.name))), kind: "song" });
// the songs of sets that the library hasn't got: new items
export function missing(songs, sets) {
  const out = [];
  for (const it of sets) songsIn(it.bytes).forEach(({ p, print: x }, k) => {
    const all = [...songs, ...out];
    if (!known(all, x)) out.push(songItem(songBytes(M.openSet(it.bytes), k), named(p, k), `from ${it.name}`, all));
  });
  return out;
}

// an open set's songs remember what they were as it was opened or last saved
export function mark(set) { for (const p of set.pieces) p.was = print(p); }
// the set is saved: what its songs change in the library -> the items new or changed. A song changed here is a new version of
// the library's (its own name kept, unless it was renamed here); the second of two in this set that were the same is a new one
export function savedSongs(songs, set) {
  const out = [], taken = new Set();
  set.pieces.forEach((p, k) => {
    const x = print(p), all = [...out, ...songs.filter((s) => !out.some((o) => o.id === s.id))];
    const own = p.was && known(all, p.was);
    if (x === p.was) { if (own) taken.add(own.id); return; }
    if (all.some((s) => is(x, s.bytes))) return;
    const bytes = songBytes(set, k);
    if (!own || taken.has(own.id)) { out.push(songItem(bytes, named(p, k), `from ${set.name || "a set"}`, all)); return; }
    taken.add(own.id);
    const before = JSON.parse(p.was)[0], rest = all.filter((s) => s !== own).map((s) => s.name);
    out.push({ ...M.commit(own, bytes), name: p.name && p.name !== before ? M.freeName(p.name, rest) : own.name });
  });
  return out;
}
export const withThese = (songs, items) => [...items.filter((x) => !songs.some((s) => s.id === x.id)), ...songs.map((s) => items.find((x) => x.id === s.id) || s)];

// a library song for a set: a copy, under the name it has in the library
export function copyOf(song) { const [p] = M.openSet(song.bytes).pieces; p.was = print(p); if (M.fitName(song.name) !== named(p, 0)) p.name = M.fitName(song.name); return p; }
export function room(set, name) { if (set.pieces.length >= M.NPIECES) throw new M.StudioError("count", `“${name}” is full: a set has 8 songs at most.`); }
export function withSong(bytes, p, name) { const set = M.openSet(bytes); room(set, name); set.pieces.push(p); return M.saveSet(set); }
export function renamedSong(song, name) { const set = M.openSet(song.bytes); set.name = set.pieces[0].name = name; return { ...M.commit(song, M.saveSet(set)), name }; }
