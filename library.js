// BODO library helpers (no screen code in here, so each part can be tested on its own):
// smart playlists, backup / restore of the library, and searching what is already on the phone.

const KEEP = ['id', 'title', 'artist', 'artistId', 'cover', 'album', 'duration', 'plays', 'src', 'page', 'fa', 'fb']; // what a saved song keeps
export const cleanTrack = t => {
  if (!t || t.id == null || typeof t.title !== 'string' || !t.title) return null;
  const o = {}; for (const k of KEEP) if (t[k] != null && typeof t[k] !== 'object') o[k] = t[k];
  return o;
};
const uniq = arr => { const seen = new Set(), out = []; for (const t of arr) { const c = cleanTrack(t); if (c && !seen.has(c.id)) { seen.add(c.id); out.push(c); } } return out; };
export const uniqueTracks = uniq;

/* ---------- smart playlists ---------- */
// favs / recent / downloads are arrays of songs, ap = { artistId: times played }
export function smartLists({ fav = [], recent = [], downloads = [], ap = {} }) {
  const all = uniq([...fav, ...recent, ...downloads]);
  const w = t => (t.artistId ? ap[t.artistId] || 0 : 0) * 100 + (t.plays || 0);
  const heavy = all.slice().sort((a, b) => w(b) - w(a)).slice(0, 30);
  const night = all.filter(t => (t.duration || 0) >= 180).slice(0, 25);
  return [
    { id: 'heavy', title: 'Heavy Rotation', sub: 'Most played and your favorite artists', icon: 'flame', tracks: heavy },
    { id: 'loved', title: 'Loved Mix', sub: 'Your favorites, ready to play', icon: 'heart', tracks: fav.slice(0, 40) },
    { id: 'night', title: 'Late Night Sessions', sub: 'Longer songs from your library', icon: 'moon', tracks: night.length ? night : recent.slice(0, 20) },
    { id: 'offline', title: 'Offline Ready', sub: 'Plays without internet', icon: 'download', tracks: downloads }
  ].filter(s => s.tracks.length);
}

/* ---------- backup ---------- */
const BAD_NAMES = new Set(['__proto__', 'constructor', 'prototype']);
export function buildBackup({ fav, pl, recent, ap, hist }, audio) {
  const playlists = {}; for (const [k, v] of Object.entries(pl || {})) if (Array.isArray(v)) playlists[k] = uniq(v);
  return { app: 'BODO', version: 1, exportedAt: Date.now(), favorites: uniq(fav || []), playlists, recent: uniq(recent || []), artistPlays: { ...(ap || {}) }, searchHistory: (hist || []).filter(x => typeof x === 'string').slice(0, 15), audioPrefs: audio || null };
}
// Adds what is in the backup to the library without removing anything that is already there.
export function mergeBackup(text, st) {
  if (typeof text !== 'string' || text.length > 8e6) return { ok: false, summary: 'This file is too big to be a BODO backup.' };
  let j; try { j = JSON.parse(text); } catch { return { ok: false, summary: 'This file is not a valid backup.' }; }
  if (!j || typeof j !== 'object' || j.version !== 1) return { ok: false, summary: 'This is not a BODO backup file.' };
  let favs = 0, pls = 0, songs = 0;
  if (Array.isArray(j.favorites)) { const have = new Set(st.fav.map(x => x.id)); for (const t of uniq(j.favorites).slice(0, 5000)) if (!have.has(t.id)) { st.fav.push(t); have.add(t.id); favs++; } }
  if (j.playlists && typeof j.playlists === 'object') {
    for (const [name0, list] of Object.entries(j.playlists)) {
      const name = String(name0).trim().slice(0, 40); if (!name || BAD_NAMES.has(name) || !Array.isArray(list)) continue;
      const add = uniq(list).slice(0, 2000);
      if (!Object.prototype.hasOwnProperty.call(st.pl, name)) { st.pl[name] = add; pls++; songs += add.length; }
      else { const have = new Set(st.pl[name].map(x => x.id)); for (const t of add) if (!have.has(t.id)) { st.pl[name].push(t); have.add(t.id); songs++; } }
    }
  }
  if (Array.isArray(j.recent)) { const have = new Set(st.recent.map(x => x.id)); st.recent = [...st.recent, ...uniq(j.recent).filter(t => !have.has(t.id))].slice(0, 30); }
  if (j.artistPlays && typeof j.artistPlays === 'object') for (const [k, v] of Object.entries(j.artistPlays)) { const id = +k; if (Number.isFinite(id) && Number.isFinite(v)) st.ap[id] = Math.max(st.ap[id] || 0, v); }
  if (Array.isArray(j.searchHistory)) st.hist = [...new Set([...st.hist, ...j.searchHistory.filter(x => typeof x === 'string' && x.length < 80)])].slice(0, 15);
  return { ok: true, favs, pls, songs, audio: j.audioPrefs && typeof j.audioPrefs === 'object' ? j.audioPrefs : null, summary: `Added ${favs} favorite${favs === 1 ? '' : 's'}, ${pls} playlist${pls === 1 ? '' : 's'}` + (songs ? ` and ${songs} playlist song${songs === 1 ? '' : 's'}` : '') };
}

/* ---------- search inside the library (works without internet) ---------- */
export const fold = s => String(s || '').toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
export function localSearch(q, pools, max = 40) {
  const words = fold(q).split(' ').filter(Boolean); if (!words.length) return [];
  const out = [], seen = new Set();
  for (const t of pools.flat()) {
    if (!t || seen.has(t.id)) continue;
    const hay = fold(t.title + ' ' + (t.artist || ''));
    if (words.every(w => hay.includes(w))) { seen.add(t.id); out.push(t); if (out.length >= max) break; }
  }
  return out;
}
