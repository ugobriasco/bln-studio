// SPDX-License-Identifier: GPL-3.0-only
// The library's songs in the sidebar, and the songs of the open set (studio/songs.js says what one is): put into a set, taken
// out, moved. All of it goes through act(), so Undo takes it back. The open set's changes wait for Save, as any edit does;
// another set's are saved at once, its version before kept.
import * as M from "../studio/model.js";
import * as S from "../studio/songs.js";
import { act, exportSet, tried } from "./library.js";
import { edited, onOpen, st } from "./state.js";

export const songById = (id) => st.songs.find((s) => s.id === id);
const sel = (id) => ({ at: "song", id });
const free = (name, but = null) => M.freeName(name, st.songs.filter((s) => s !== but).map((s) => s.name));
export const pieceName = (k) => st.set.pieces[k].name || `song ${k + 1}`;

export const newSong = () => tried(() => {
  const like = st.ready[0] || st.lib[0] || st.songs[0], name = free("New song"), x = S.renamedSong({ ...S.songItem(M.freshSet(like.bytes, name), name, "new", []), name }, name);
  act((d) => { d.songs.unshift({ ...x, versions: [] }); d.sel = sel(x.id); }, `“${name}” is in your songs.`);
});
export const copySong = (s) => tried(() => {
  const name = free(s.name), x = { ...S.songItem(S.renamedSong(s, name).bytes, name, `copied from ${s.name}`, []), name };
  act((d) => { d.songs.splice(d.songs.indexOf(s) + 1, 0, x); d.sel = sel(x.id); }, `Copied “${s.name}” as “${name}”.`);
});
export const renameSong = (s, text) => tried(() => {
  if (!text.trim() || M.fitName(text) === s.name) return;
  const x = S.renamedSong(s, free(text, s));
  act((d) => { d.songs[d.songs.indexOf(s)] = x; }, `Renamed “${s.name}” to “${x.name}”. Sets that have it stay as they are.`);
});
export const removeSong = (s) => act((d) => { d.songs = d.songs.filter((x) => x !== s); d.sel = null; }, `Deleted “${s.name}”. Sets that have it keep it.`);
export function moveSong(s, before) {
  const rest = st.songs.filter((x) => x !== s), at = before ? rest.findIndex((x) => x.id === before) : rest.length;
  if (before === s.id || st.songs[st.songs.indexOf(s) + 1]?.id === (before ?? undefined)) return;
  act((d) => { rest.splice(at, 0, s); d.songs = rest; }, `Moved “${s.name}”.`);
}
export const exportSong = exportSet;

// ---------------------------------------------------------------- the open set's
function pieces(next, open, msg) {
  const { set, piece } = st, was = { pieces: set.pieces, piece }, now = set.pieces[piece];
  act(() => {}, msg, was);
  set.pieces = next; st.piece = next.indexOf(open);
  if (open !== now) onOpen();
  edited();
}
// at: before which of its songs (none: at the end)
export const intoOpen = (p, name, at = st.set.pieces.length) => tried(() => {
  S.room(st.set, st.set.name || st.item.name);
  const next = [...st.set.pieces];
  next.splice(at, 0, p);
  pieces(next, p, `“${name}” is song ${at + 1} of the open set. Not saved yet.`);
});
export const songIntoOpen = (s, at) => tried(() => { if (st.set) intoOpen(S.copyOf(s), s.name, at); });
export function movePiece(k, at) {                 // at: before which one, as they are now
  if (at === k || at === k + 1) return;
  const next = st.set.pieces.filter((_, i) => i !== k), p = st.set.pieces[k];
  next.splice(at > k ? at - 1 : at, 0, p);
  pieces(next, st.set.pieces[st.piece], `Moved “${pieceName(k)}”. Not saved yet.`);
}
export function removePiece(k) {
  const all = st.set.pieces, next = all.filter((_, i) => i !== k);
  if (!next.length) return;
  pieces(next, k === st.piece ? next[Math.min(k, next.length - 1)] : all[st.piece], `“${pieceName(k)}” is out of the open set. Not saved yet.`);
}
// a song onto a set of the list: o as drag.js has it
export const intoSet = (o, it) => tried(() => {
  const s = o.at === "song" && songById(o.id), name = s ? s.name : pieceName(o.id);
  const p = () => (s ? S.copyOf(s) : M.openSet(S.songBytes(st.set, o.id)).pieces[0]);
  if (st.item && it.id === st.item.id) { intoOpen(p(), name); return; }
  const x = M.commit(it, S.withSong(it.bytes, p(), it.name));
  act((d) => { d.lib[d.lib.indexOf(it)] = x; }, `“${name}” is in “${it.name}” now, its last song.`);
});
