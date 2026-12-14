// BODO data layer: talks to the Cloudflare Worker (/page proxy), parses Albumaty pages in the browser.
export const WORKER = 'https://lingering-butterfly-5d60.7wrm6b6zw8.workers.dev';
export const BUILD = 10; // app.js checks this to be sure it is paired with the right version of this file
const BASE = 'https://www.albumaty.com', DAY = 864e5, MIN = 6e4;

/* ---------- cache ---------- */
const mem = new Map(), fly = new Map();
const CK = 'am_c_';
const lsPending = new Map(); let lsTimer = 0;
const lsGet = k => { if (lsPending.has('am_' + k)) return lsPending.get('am_' + k); try { return JSON.parse(localStorage.getItem('am_' + k)); } catch { return null; } };
const tsOf = raw => { const m = /^\{"t":(\d+)/.exec(raw || ''); return m ? +m[1] : 0; }; // saved time, read without parsing the whole entry
// Delete the oldest saved copies until about `chars` characters are free. Used when the phone storage is full,
// so a full cache can never stop favorites and playlists from being saved.
export function makeRoom(chars = 400000) {
  try {
    const rows = [];
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(CK)) { const raw = localStorage.getItem(k) || ''; rows.push([k, tsOf(raw), raw.length]); } }
    rows.sort((a, b) => a[1] - b[1]);
    let freed = 0;
    for (const [k, , n] of rows) { if (freed >= chars) break; localStorage.removeItem(k); mem.delete(k.slice(CK.length)); freed += n; }
    return freed;
  } catch { return 0; }
}
const flushLs = () => {
  lsTimer = 0;
  for (const [fullKey, val] of lsPending) {
    lsPending.delete(fullKey);
    let s; try { s = JSON.stringify(val); } catch { continue; }
    try { localStorage.setItem(fullKey, s); }
    catch { if (makeRoom(s.length * 2 + 200000)) try { localStorage.setItem(fullKey, s); } catch {} }
  }
};
const lsSet = (k, v) => {
  lsPending.set('am_' + k, v);
  if (!lsTimer) lsTimer = setTimeout(flushLs, 40);
};
if (typeof addEventListener === 'function') addEventListener('pagehide', flushLs);
// songs, artists and pages that are fine to show slightly old while a fresh copy loads in the background
const swrFor = k => /^(home|new|albums|ar\d|al\d|pg|taste|specs)/.test(k) ? 7 * DAY : k === 'dir' ? 30 * DAY : 0;
function cached(key, ttl, fn) {
  const wantArr = /^(dir|taste2|new|albums|specs_)/.test(key);
  const okVal = v => v != null && (!wantArr || Array.isArray(v));
  const m = mem.get(key); if (m && okVal(m.v) && Date.now() - m.t < ttl) return Promise.resolve(m.v);
  const s = lsGet('c_' + key); if (s && okVal(s.v) && Date.now() - s.t < ttl) { mem.set(key, s); return Promise.resolve(s.v); }
  const stale = m && okVal(m.v) && (!s || !okVal(s.v) || m.t > s.t) ? m : (s && okVal(s.v) ? s : null); // an old copy is still better than nothing when there is no internet
  const swr = swrFor(key), showStale = swr && stale && okVal(stale.v) && Date.now() - stale.t < swr;
  if (fly.has(key)) return showStale ? Promise.resolve(stale.v) : fly.get(key);
  const p = (async () => {
    try { const v = await fn(); const e = { t: Date.now(), v }; mem.set(key, e); if (v && (!Array.isArray(v) || v.length)) lsSet('c_' + key, e); return v; }
    catch (err) { if (stale && stale.v != null) return stale.v; throw err; }
    finally { fly.delete(key); }
  })();
  fly.set(key, p);
  if (showStale) { p.catch(() => {}); return Promise.resolve(stale.v); } // instant answer now, refresh for next time
  return p;
}
// keep localStorage small: drop stale dz2 artwork cache once and cap total cache size (runs when the phone is idle)
(window.requestIdleCallback || (f => setTimeout(f, 3000)))(() => {
  try {
    let tot = 0; const rm = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      if (/^am_c_dz[234]/.test(k)) rm.push(k);
      else if (k.startsWith(CK)) tot += (localStorage.getItem(k) || '').length;
    }
    for (const k of rm) localStorage.removeItem(k);
    if (tot > 1.8e6) makeRoom(tot - 1.3e6);
  } catch {}
});

/* ---------- fetch + parse helpers ---------- */
let noJson = false;
async function edgeJson(path, signal) {
  if (noJson) return null;
  try {
    const r = await fetch(`${WORKER}/${path}`, signal ? { signal } : undefined);
    if (r.status === 404) { noJson = true; return null; }
    return r.ok ? await r.json() : null;
  } catch (e) {
    if (e?.name === 'AbortError') throw e;
    return null;
  }
}
async function doc(path, signal) {
  const r = await fetch(`${WORKER}/page?p=${encodeURIComponent(path)}`, signal ? { signal } : undefined);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return new DOMParser().parseFromString(await r.text(), 'text/html');
}
const abs = u => !u ? '' : /^https?:/.test(u) ? u : u.startsWith('//') ? 'https:' + u : u.startsWith('/') ? BASE + u : BASE + '/' + u;
const goodCover = u => { u = abs(u); return u && !/empty\.png|twitter\.png|logo|default|avatar|placeholder|no[-_]?(image|photo|pic)|blank\.|\/icons?[-_./]/i.test(u.replace(/^https?:\/\/[^/]+/, '')) ? u : ''; }; // the site's logo / default pictures are not covers
const txt = e => (e?.textContent || '').replace(/\s+/g, ' ').trim();
const idRe = {}; // one compiled pattern per kind (a page has thousands of links)
const idOf = (h, k) => { const re = idRe[k] || (idRe[k] = new RegExp('/' + k + '/(\\d+)\\.html')); const m = (h || '').match(re); return m ? +m[1] : null; };
const meta = (d, p) => d.querySelector(`meta[property="${p}"],meta[name="${p}"]`)?.getAttribute('content')?.trim() || '';
const after = (h, a) => !h || (h.compareDocumentPosition(a) & 4);

function parseSongs(d, ctx = {}) {
  const out = [], seen = new Set(); let cur = null, box = null;
  for (const a of d.querySelectorAll('a[href]')) {
    const h = a.getAttribute('href'), sid = idOf(h, 'song');
    if (sid) {
      if (seen.has(sid)) { cur = null; continue; }
      seen.add(sid);
      const b = a.closest('li,tr'), bt = txt(b);
      const dm = bt.match(/(\d{1,2}):(\d{2})\s*$/);
      cur = { id: sid, title: txt(a).replace(/^جديد\s+/, ''), artist: ctx.artist || '', artistId: ctx.artistId || null, album: ctx.album || '', cover: ctx.cover || '', duration: dm ? +dm[1] * 60 + +dm[2] : 0, plays: +(bt.match(/إستماع:?\s*(\d+)/)?.[1] || 0), mp3: null };
      box = b; out.push(cur); continue;
    }
    const gid = idOf(h, 'singer');
    if (gid && cur && !cur.artist && (!box || a.closest('li,tr') === box)) { cur.artist = txt(a).replace(/^اغاني\s+/, ''); cur.artistId = gid; }
  }
  return out.filter(s => s.title);
}
function parseAlbums(d, ctx = {}) {
  const out = [], seen = new Set();
  for (const a of d.querySelectorAll('a[href]')) {
    const id = idOf(a.getAttribute('href'), 'album'); if (!id || seen.has(id)) continue;
    const img = a.querySelector('img'), t = txt(a);
    if (!img && !/[أا]لبوم/.test(t)) continue;
    seen.add(id);
    const m = t.match(/^(?:[أا]لبوم\s+)?(.+?)\s+((?:19|20)\d\d)\s*(.*)$/);
    out.push({ id, title: (m ? m[1] : t).split(/\s+[أا]لبوم\s+/)[0].trim(), year: m ? m[2] : '', artist: (m && m[3]) || ctx.artist || '', cover: goodCover(img?.getAttribute('data-src') || img?.getAttribute('src') || '') });
  }
  return out;
}


/* ---------- international songs (MP3.pm), reached through the Worker's /ext ---------- */
const extDoc = async u => {
  const r = await fetch(`${WORKER}/ext?u=${encodeURIComponent(u)}`);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return new DOMParser().parseFromString(await r.text(), 'text/html');
};
const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
function parseExt(d) {
  const out = [], seen = new Set();
  for (const li of d.querySelectorAll('li')) {
    let song = null, any = null, who = null, whoHost = '';
    for (const a of li.querySelectorAll('a[href]')) {
      let u; try { u = new URL(a.getAttribute('href'), 'https://mp3.pm/'); } catch { continue; }
      if (!/(^|\.)mp3\.pm$/.test(u.hostname)) continue;
      if (/^\/song\/\d+-/.test(u.pathname)) {
        const t = txt(a);
        any = any || [a, u];
        if (t && !/^\(?download\)?$/i.test(t) && !song) song = [a, u]; // skip the "(download)" button, keep the real title link
      } else if (u.pathname === '/' && /^\d+-/.test(u.hostname) && !who) { who = a; whoHost = u.hostname; }
    }
    if (!song && any) { // no title link found: build a title from the address
      const w = any[1].pathname.replace(/^\/song\/\d+-/, '').replace(/\/$/, '').replace(/-/g, ' ');
      song = [{ textContent: w.replace(/\b\w/g, c => c.toUpperCase()) }, any[1]];
    }
    if (!song) continue;
    const id = 'm' + song[1].pathname.match(/^\/song\/(\d+)-/)[1];
    if (seen.has(id)) continue; seen.add(id);
    const dm = txt(li).match(/(\d{1,2}):(\d{2})(?::(\d{2}))?\s*$/);
    out.push({ id, title: txt(song[0]), artist: who ? txt(who) : '', artistId: null, album: '', cover: '', duration: dm && !dm[3] ? +dm[1] * 60 + +dm[2] : 0, plays: 0, mp3: null, artistHost: whoHost, src: 'mp3pm', page: `https://${song[1].hostname}${song[1].pathname}` });
  }
  return out.filter(t => t.title);
}
/* ---------- smart matching for MP3.pm songs ----------
   MP3.pm spells artists its own way ("Edd Sheraan" instead of "Ed Sheeran") and a search for "Perfect" returns
   every song with that word. So we first ask Deezer which songs are really popular under that name (real title,
   artist, length), then pick the MP3.pm entries that match them by SOUND of the artist + song length, not spelling. */
const dzRefs = q => cached('dz2' + slug(q).slice(0, 80), 6 * 60 * MIN, async () => {
  const r = await fetch(`${WORKER}/dz?q=${encodeURIComponent(q)}`);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const j = await r.json();
  return (j.data || []).map(x => ({ title: x.title_short || x.title || '', artist: (x.artist && x.artist.name) || '', duration: x.duration || 0, rank: x.rank || 0, cover: x.cover || '' })).filter(x => x.title && x.artist);
});
const words = s => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
// title without "(Official Video)", "[Remastered]", "feat. ..."
const core = s => words(String(s || '').replace(/[\(\[][^\)\]]*[\)\]]/g, ' ').replace(/\b(feat|ft|featuring)\b.*$/i, ' '));
// words that usually mean "not the original" (the person did not ask for them, so they lose points)
const BAD_RE = /\b(cover|covers|remix|karaoke|instrumental|live|acoustic|slowed|reverb|sped|speed|nightcore|8d|mashup|tribute|bootleg|rework|piano|lofi|ringtone|reaction|quarantine|parody|demo|vip)\b/;
function artistSim(a, b) { // "edd sheraan" and "ed sheeran" both sound like "dxrn", so they match
  const x = skel(a), y = skel(b); if (!x || !y) return 0;
  if (x === y) return 1;
  if (Math.min(x.length, y.length) >= 3 && (x.includes(y) || y.includes(x))) return .85;
  return Math.min(x.length, y.length) >= 3 && lev(x, y) <= 1 ? .8 : 0;
}
const VID_RE = /\b(official|music video|video|lyrics?|visuali[sz]er|hd|hq)\b/; // probably a video rip: allowed, but a clean copy is preferred
const durScore = (a, b) => !a || !b ? 0 : Math.abs(a - b) <= 2 ? 1 : Math.abs(a - b) <= 6 ? .5 : Math.abs(a - b) > 20 ? -1 : 0;
function pickRefs(res, q) { // the real songs this search most likely means, most popular first
  const qc = core(q), qt = qc.split(' ').filter(Boolean), seen = new Set(), out = [];
  const byRank = (a, b) => b.rank - a.rank;
  const exact = res.filter(x => core(x.title) === qc).sort(byRank).map(x => ({ ...x, exact: 1 }));
  const part = res.filter(x => core(x.title) !== qc && qt.every(w => (core(x.title) + ' ' + core(x.artist)).includes(w))).sort(byRank).map(x => ({ ...x, exact: 0 }));
  for (const x of [...exact, ...part]) { const k = core(x.title) + '|' + skel(x.artist); if (seen.has(k)) continue; seen.add(k); out.push(x); }
  return out.slice(0, 6);
}
export function rankForeign(list, q, refs = []) {
  const qc = core(q), qt = qc.split(' ').filter(Boolean), qBad = BAD_RE.test(words(q));
  const refTitles = new Set(refs.map(r => core(r.title)));
  const scored = list.map((t, i) => {
    const tc = core(t.title), tt = tc.split(' ').filter(Boolean);
    let s = 0;
    if (tc === qc || refTitles.has(tc)) s += 30;
    else if (qt.length && qt.every(w => tt.includes(w))) s += 12 - Math.min(12, 2 * (tt.length - qt.length));
    if (!qBad && BAD_RE.test(words(t.title))) s -= 40;
    else if (VID_RE.test(words(t.title))) s -= 12;
    if (words(t.title) === qc) s += 6;
    let ref = 0, cov = '';
    refs.forEach((r, j) => {
      const rt = core(r.title), ok = tc === rt ? 1 : tc.startsWith(rt + ' ') ? .5 : 0; if (!ok) return;
      const d = durScore(t.duration, r.duration), sim = t.artist ? artistSim(t.artist, r.artist) : (d === 1 ? .6 : 0);
      if (!sim) return;
      const v = ((ok === 1 ? 30 : 10) + sim * 40 + (d > 0 ? 10 * d : 15 * d)) * (r.exact ? 1 : .6) * (1 - .1 * j);
      if (v > ref) { ref = v; cov = r.cover || ''; }
    });
    if (ref > 0 && cov && !t.cover) t.cover = cov; // real album art from Deezer
    return { t, s: s + ref - i * .01, ref };
  }).sort((a, b) => b.s - a.s);
  const top = scored[0];
  const best = top && top.ref > 0 && top.s >= 80 ? top.t : null;
  const alts = best ? scored.filter(x => x.t !== best && x.ref > 0 && x.s >= 60 && artistSim(x.t.artist, best.artist) >= .8).slice(0, 4).map(x => x.t) : [];
  return { list: scored.map(x => x.t), best, alts };
}
export async function foreignSearch(q) {
  const raw = q.trim(), none = { list: [], best: null, alts: [] };
  if (!/[a-z]/i.test(raw) || /[\u0600-\u06FF]/.test(raw)) return none; // MP3.pm is for English-spelled searches
  const k = slug(raw); if (k.length < 2) return none;
  const refs = pickRefs(await dzRefs(raw).catch(() => []), raw); // if Deezer is unreachable we still rank by title
  const keys = [k]; // MP3.pm may not know the artist's spelling, so also search with the real title (and real artist + title)
  if (refs[0]) [slug(refs[0].title), slug(refs[0].artist + ' ' + refs[0].title)].forEach(x => { if (x.length >= 2 && !keys.includes(x)) keys.push(x); });
  const lists = await Promise.all(keys.map(x => mp3Search(x).catch(() => [])));
  const seen = new Set(), all = [];
  lists.flat().forEach(t => { if (!seen.has(t.id)) { seen.add(t.id); all.push(t); } });
  const r = rankForeign(all, raw, refs);
  return { list: r.list.slice(0, 30), best: r.best, alts: r.alts };
}


/* ---------- international artists (songs come from MP3.pm, photos and popularity from Deezer) ---------- */
export const FOREIGN_ARTISTS = ["Ed Sheeran", "Adele", "Shawn Mendes", "Sia", "Dream Chaos", "Eminem", "Taylor Swift", "The Weeknd", "Drake", "Coldplay", "Imagine Dragons", "Linkin Park", "Rihanna", "Justin Bieber", "Ariana Grande", "Billie Eilish", "Dua Lipa", "Bruno Mars", "Maroon 5", "Post Malone", "Michael Jackson", "Queen", "The Beatles", "Metallica", "Shakira", "Selena Gomez", "Katy Perry", "Lady Gaga", "Beyonce", "Sam Smith", "Charlie Puth", "Harry Styles", "One Direction", "Avicii", "David Guetta", "Calvin Harris", "Marshmello", "Martin Garrix", "Alan Walker", "The Chainsmokers", "Kendrick Lamar", "50 Cent", "Travis Scott", "Nirvana", "Guns N' Roses", "AC/DC", "Pink Floyd", "Bon Jovi", "Whitney Houston", "Celine Dion", "Mariah Carey", "Elton John", "Frank Sinatra", "Elvis Presley", "Bob Marley", "Akon", "Pitbull", "Enrique Iglesias", "Britney Spears", "Lana Del Rey", "Olivia Rodrigo", "Doja Cat", "Snoop Dogg", "Dr. Dre", "2Pac", "Jay-Z", "Kanye West", "Michael Buble", "Westlife", "Backstreet Boys"];
const dzGet = (path, q) => fetch(`${WORKER}/${path}?${q}`).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
export const foreignInfo = name => cached('fi2' + slug(name), 7 * DAY, async () => { // artist photo (high quality) + Deezer id
  const list = (await dzGet('dza', 'q=' + encodeURIComponent(name))).data || [], nc = core(name);
  const hit = list.find(x => core(x.name) === nc) || list.find(x => artistSim(x.name, name) >= .85);
  if (!hit) throw new Error('not found');
  return { id: hit.id, name: hit.name, picture: hit.picture || '' };
});
const dzTop = id => cached('ft3' + id, DAY, async () => (((await dzGet('dztop', 'id=' + id)).data) || []).map(x => ({ title: x.title_short || x.title || '', duration: x.duration || 0, rank: x.rank || 0, cover: x.cover || '' })).filter(x => x.title));
const mp3Search = k => cached('fs4' + k.slice(0, 60), 30 * MIN, async () => parseExt(await extDoc(`https://s-${k.slice(0, 60).replace(/-+$/, '')}.mp3.pm/`)).slice(0, 40));
export const foreignArtist = name => cached('fa4' + slug(name), 3 * 60 * MIN, async () => {
  const info = await foreignInfo(name).catch(() => null);
  const top = info ? await dzTop(info.id).catch(() => []) : [];
  // search MP3.pm by the artist name AND by their most popular song titles (MP3.pm spells artists its own way)
  const qs = [...new Set([slug(name), ...top.slice(0, 6).map(x => slug(x.title))])].filter(x => x.length >= 2);
  const found = (await Promise.all(qs.map(q => mp3Search(q).catch(() => [])))).flat();
  const mine = found.filter(t => artistSim(t.artist, name) >= .8);
  const host = (mine.find(t => t.artistHost) || {}).artistHost; // the artist's own MP3.pm page has more songs
  const pages = host ? (await Promise.all([1, 2, 3].map(p => cached('fp' + host + p, 3 * 60 * MIN, async () => parseExt(await extDoc(`https://${host}/${p > 1 ? 'page/' + p + '/' : ''}`))).catch(() => [])))).flat()
    .filter(t => !t.artist || artistSim(t.artist, name) >= .8) : [];
  const topBy = new Map(); top.forEach(d => { const k = core(d.title); if (!topBy.has(k)) topBy.set(k, d); });
  const groups = new Map(); let i = 0;
  for (const t of [...mine, ...pages]) { // one entry per song title: keep the best copy (not a cover/remix/video, right length)
    const k = core(t.title); if (!k) continue; i++;
    const d = topBy.get(k), w = words(t.title);
    const v = (BAD_RE.test(w) ? -40 : VID_RE.test(w) ? -12 : 0) + (d ? 20 * durScore(t.duration, d.duration) : 0) + (w === k ? 6 : 0) - i * .01;
    const g = groups.get(k);
    if (!g || v > g.v) groups.set(k, { t, d, v, bad: BAD_RE.test(w), n: g ? g.n : i });
  }
  const songs = [...groups.values()].sort((a, b) => (a.bad - b.bad) || ((b.d ? b.d.rank + 1e6 : 0) - (a.d ? a.d.rank + 1e6 : 0)) || a.n - b.n).slice(0, 60)
    .map(({ t, d }) => ({ ...t, id: t.id, artist: name, fa: name, artistId: null, cover: (d && d.cover) || t.cover || '' }));
  return { name, cover: info ? info.picture : '', songs, count: songs.length };
});
export function matchForeignArtists(q) { // typing "ed sheeran" or "sheeran" shows the artist in search
  const qc = core(q); if (qc.length < 4 || /[\u0600-\u06FF]/.test(q)) return [];
  const qt = qc.split(' ').filter(Boolean);
  return FOREIGN_ARTISTS.filter(n => { const nc = core(n), nt = nc.split(' '); return nc.includes(qc) || qt.every(w => nt.some(x => x.startsWith(w))) || (skel(q).length >= 4 && artistSim(n, q) >= .8); }).slice(0, 4);
}

/* ---------- text matching (Arabic spelling + English/Franco) ---------- */
const letterNorm = s => s.replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[\u064B-\u065F\u0640\u0670]/g, '');
export const norm = s => letterNorm(String(s || '').toLowerCase()).replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').map(w => w.length > 3 && w.startsWith('ال') ? w.slice(2) : w).join(' ');
const AR = { ب: 'b', ت: 't', ث: 's', ج: 'g', ح: 'h', خ: 'k', د: 'd', ذ: 'z', ر: 'r', ز: 'z', س: 's', ش: 'x', ص: 's', ض: 'd', ط: 't', ظ: 'z', غ: 'g', ف: 'f', ق: 'k', ك: 'k', ل: 'l', م: 'm', ن: 'n', ه: 'h', ة: '' };
function skel(s) { // consonant skeleton: "sherine" and "شيرين" both become "xrn"
  s = String(s || '').toLowerCase().replace(/sh|ch/g, 'x').replace(/kh/g, 'k').replace(/gh/g, 'g').replace(/th/g, 's').replace(/dh/g, 'z').replace(/ph/g, 'f');
  let o = '';
  for (const c of s) {
    if (c in AR) o += AR[c];
    else if (/[a-z]/.test(c)) { if ('aeiouyw'.includes(c)) continue; o += ({ j: 'g', q: 'k', c: 'k', v: 'f', p: 'b' })[c] || c; }
    else if (c === '7') o += 'h'; else if (c === '5') o += 'k';
  }
  return o.replace(/(.)\1+/g, '$1');
}
function lev(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  const d = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t; } }
  return d[b.length];
}
const TW = { ya: 'يا', el: 'ال', al: 'ال', ana: 'انا', enta: 'انت', inta: 'انت', habibi: 'حبيبي', habibti: 'حبيبتي', hob: 'حب', hobb: 'حب', albi: 'قلبي', alby: 'قلبي', qalbi: 'قلبي', mesh: 'مش', msh: 'مش', leh: 'ليه', ahla: 'احلى', nour: 'نور', noor: 'نور', kol: 'كل', kolo: 'كله', eh: 'ايه', men: 'من', min: 'من', fi: 'في', fe: 'في', ala: 'على', ayza: 'عايزة', bahebak: 'بحبك', bahbak: 'بحبك', tamally: 'تملي', tamaly: 'تملي', maak: 'معاك', maa: 'مع', layaly: 'ليالي', leyaly: 'ليالي', eyoun: 'عيون', oyoun: 'عيون', omry: 'عمري', nasini: 'نسيني', wahashtini: 'وحشتني' };
const TL = { sh: 'ش', kh: 'خ', gh: 'غ', th: 'ث', dh: 'ذ', ch: 'تش', a: 'ا', b: 'ب', t: 'ت', g: 'ج', j: 'ج', h: 'ه', d: 'د', r: 'ر', z: 'ز', s: 'س', f: 'ف', q: 'ق', k: 'ك', l: 'ل', m: 'م', n: 'ن', w: 'و', y: 'ي', e: 'ي', i: 'ي', o: 'و', u: 'و', 3: 'ع', 7: 'ح', 5: 'خ', 2: 'ء', p: 'ب', v: 'ف', c: 'ك', x: 'كس' };
function trWord(w) {
  if (TW[w]) return TW[w];
  let o = ''; const n = w.length;
  for (let i = 0; i < n;) {
    const d = w.substr(i, 2);
    if (/^(sh|kh|gh|th|dh|ch)$/.test(d)) { o += TL[d]; i += 2; continue; }
    const c = w[i];
    if ('aeiouy'.includes(c)) { if (i === 0 || i === n - 1) o += c === 'a' ? 'ا' : 'aeiy'.includes(c) ? 'ي' : 'و'; } else o += TL[c] ?? '';
    i++;
  }
  return o;
}
const translit = s => { const w = s.toLowerCase().split(/\s+/).filter(Boolean); return w.length && w.every(x => /^[a-z0-9']+$/.test(x)) ? [w.map(trWord).join(' ')] : []; };
function variants(raw) {
  const v = new Set([raw.trim()]), ln = letterNorm(raw).trim();
  v.add(ln); v.add(ln.replace(/ه(?=\s|$)/g, 'ة'));
  translit(raw).forEach(x => v.add(x));
  return [...v].filter(x => x && x.length >= 2).slice(0, 4);
}
function scoreArtist(a, n, toks, qs) {
  const w = a.w || (a.w = norm(a.name).split(' ')), an = w.join(' ');
  if (an === n) return 100;
  if (an.startsWith(n)) return 85;
  if (toks.length && toks.every(t => w.some(x => x.startsWith(t)))) return 70;
  if (an.includes(n)) return 60;
  if (toks.length && toks.every(t => w.some(x => lev(x, t) <= (t.length >= 5 ? 2 : t.length >= 4 ? 1 : 0)))) return 45;
  if (qs.length >= 3) { const sk = a.sk ?? (a.sk = skel(a.name)); if (sk === qs) return 80; if (sk.startsWith(qs)) return 65; if (sk.includes(qs)) return 48; if (qs.length >= 4 && lev(sk, qs) <= 1) return 55; }
  return 0;
}
export function shuffle(a, r = Math.random) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
export function rng(seed) { let h = 0; for (const c of seed) h = (Math.imul(31, h) + c.charCodeAt(0)) | 0; let a = h >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const dayKey = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
const weekKey = () => { const d = new Date(); return d.getFullYear() + 'w' + Math.floor((d - new Date(d.getFullYear(), 0, 1)) / (7 * DAY)); };
export const dedupe = l => { const s = new Set(); return l.filter(t => { const k = norm(t.title) + '|' + (t.artistId || t.artist); return s.has(k) ? false : (s.add(k), true); }); };

/* ---------- iTunes pictures (songs, albums, artists) ----------
   The Worker's /art looks the picture up on iTunes (and falls back to Deezer). A found picture is saved for 30 days on the phone. */
const hsh = s => { let x = 0; for (const c of String(s)) x = (Math.imul(31, x) + c.charCodeAt(0)) | 0; return (x >>> 0).toString(36); };
const artKey = (type, title, artist, hint = '') => 'dz5' + type + hsh(norm(title) + '|' + norm(artist) + (hint ? '|h' : '')); // dz5 = fast verified HD pictures
let noArt = false; // an old Worker without /art: stop asking
const noPeek = new Set();
export const peekArt = (type, title, artist = '') => { // instant answer from memory / saved copy, no network
  if (type === 'artist' && PHOTO_FIX[artist]) return PHOTO_FIX[artist];
  const k = artKey(type, title, artist), m = mem.get(k); if (m && m.v) return m.v;
  if (noPeek.has(k)) return '';
  const s = lsGet('c_' + k); if (s && s.v) { mem.set(k, s); return s.v; }
  if (noPeek.size > 3000) noPeek.clear(); noPeek.add(k); return '';
};
export const peekArtistHint = id => {
  const s = id ? lsGet('c_ar' + id) : null;
  const songs = Array.isArray(s?.v?.songs) ? s.v.songs : [];
  return songs.slice(0, 4).map(x => Array.isArray(x) ? x[1] : x?.title).filter(Boolean).join('|') || '';
};
// Put a picture by hand for any artist: PHOTO_FIX['اسم الفنان'] = 'https://.../photo.jpg'  (the name must be written as it shows in the app)
export const PHOTO_FIX = {};
export const WORKER_NEEDS = '20';
export const workerVersion = () => fetch(`${WORKER}/art?ping=1`, { cache: 'no-store' }).then(r => r.json()).then(j => j.v || '').catch(() => null); // '' = an old Worker, null = no answer
export const itArt = (type, title, artist = '', hint = '') => {
  if (type === 'artist' && PHOTO_FIX[artist]) return Promise.resolve(PHOTO_FIX[artist]);
  if (noArt || !(title || artist)) return Promise.resolve('');
  const k = artKey(type, title, artist, hint), m = mem.get(k);
  if (m && !m.v && Date.now() - m.t > 2 * MIN) mem.delete(k); // never hold an empty miss longer than 2 minutes
  return cached(k, 30 * DAY, async () => {
    const opt = AbortSignal?.timeout ? { signal: AbortSignal.timeout(7000) } : {};
    const r = await fetch(`${WORKER}/art?${new URLSearchParams({ type, title: title || '', artist: artist || '', v: '20', ...(hint ? { song: hint } : {}) })}`, opt);
    if (r.status === 404) { noArt = true; return ''; }
    if (!r.ok) throw new Error('HTTP ' + r.status); // temporary problem (Deezer busy): do not remember it as "no picture"
    const u = (await r.json()).url || '';
    if (hint && u) { const k0 = artKey(type, title, artist), v = { t: Date.now(), v: u }; mem.set(k0, v); lsSet('c_' + k0, v); } // the checked photo is also the one shown everywhere else
    return u;
  }).catch(() => '');
};
// iTunes pictures can be asked at any size: small ones for lists (fast), big ones for the player
export const sz = (u, n) => { // right size for the place: 250 lists and circles, 500 album cards, 1000 (full HD) for headers, the player and the lock screen
  if (!u) return u; const s = n <= 250 ? 250 : n <= 300 ? 500 : 1000;
  if (/dzcdn\.net/.test(u)) return u.replace(/\/\d+x\d+-/, `/${s}x${s}-`);
  if (/mzstatic\.com/.test(u)) return u.replace(/\/\d+x\d+bb\./, `/${s}x${s}bb.`);
  return u;
};
export const isIt = u => /dzcdn\.net|mzstatic\.com/.test(u || ''); // a verified picture from the Worker (Deezer, or iTunes when the song AND the artist matched)

/* ---------- pages ---------- */
export const directory = () => cached('dir', 7 * DAY, async () => {
  const ej = await edgeJson('dirjson');
  if (ej && Array.isArray(ej.data) && ej.data.length) return ej.data.filter(Array.isArray).map(([id, name]) => ({ id, name }));
  const res = await Promise.all([1, 2, 3, 11, 12, 13].map(n => doc(`cat/${n}.html`).then(d => {
    const o = [];
    for (const a of d.querySelectorAll('a[href*="/singer/"]')) { const t = txt(a); if (!/^اغاني\s/.test(t)) continue; const id = idOf(a.getAttribute('href'), 'singer'); if (id) o.push([id, t.replace(/^اغاني\s+/, '')]); }
    return o;
  }).catch(() => [])));
  const seen = new Set(), out = [];
  for (const o of res) for (const [id, name] of o) if (!seen.has(id)) { seen.add(id); out.push({ id, name }); }
  return out;
}).then(d => Array.isArray(d) ? d : []);
// The site gives the same default picture (its logo or a grey person) to artists without a photo.
// If one picture shows up for two or more different artists, it is that default: we never show it as an artist photo.
const picOwners = (() => { try { return new Map(Object.entries(JSON.parse(localStorage.getItem('am_picown') || '{}'))); } catch { return new Map(); } })();
let picSaveT = 0;
const noteOwner = (u, id) => {
  if (!u) return; const k = u.replace(/^https?:\/\/[^/]+/, '').slice(-90), s = picOwners.get(k) || [];
  if (s.includes(id)) return; s.push(id); picOwners.set(k, s.slice(0, 3));
  if (!picSaveT) picSaveT = setTimeout(() => { picSaveT = 0; try { localStorage.setItem('am_picown', JSON.stringify(Object.fromEntries([...picOwners].slice(-80)))); } catch {} }, 120);
};
export const sharedPic = u => !!u && (picOwners.get(u.replace(/^https?:\/\/[^/]+/, '').slice(-90)) || []).length >= 2;
const loadArtist = id => cached('ar' + id, DAY, async () => {
  const ej = await edgeJson('artistjson?id=' + id);
  if (ej && ej.id) { noteOwner(ej.cover, id); return ej; }
  const d = await doc(`singer/${id}.html`);
  const name = (d.title.match(/تحميل اغاني\s*-\s*(.+?)\s*-\s*mp3/i) || [])[1] || txt(d.querySelector('h1'));
  const cover = goodCover(meta(d, 'og:image')); noteOwner(cover, id);
  const songs = parseSongs(d, { artist: name, artistId: id });
  return { id, name, cover, count: +(txt(d.body).match(/عدد الأغاني:?\s*(\d+)/)?.[1] || songs.length), albums: parseAlbums(d, { artist: name }), songs: songs.map(s => [s.id, s.title, s.plays, s.duration]) };
});
const expand = a => (Array.isArray(a?.songs) ? a.songs : []).map(x => Array.isArray(x)
  ? ({ id: x[0], title: x[1], plays: x[2], duration: x[3], artist: a.name, artistId: a.id, album: '', cover: '', mp3: null })
  : ({ ...x, artist: x?.artist || a.name, artistId: x?.artistId || a.id, album: x?.album || '', cover: x?.cover || '', mp3: null }));
export const artist = async id => { const a = await loadArtist(id); return { ...a, albums: Array.isArray(a?.albums) ? a.albums : [], songs: expand(a) }; };
export const artistSongs = async id => expand(await loadArtist(id));
export const album = id => cached('al' + id, DAY, async () => {
  const ej = await edgeJson('albumjson?id=' + id);
  if (ej && ej.id) return ej;
  const d = await doc(`album/${id}.html`), h1 = d.querySelector('h1');
  const m = txt(h1).replace(/^[أا]لبوم\s+/, '').match(/^(.*?)\s*((?:19|20)\d\d)?$/);
  let artist = '', artistId = null;
  for (const a of d.querySelectorAll('a[href*="/singer/"]')) if (after(h1, a)) { artist = txt(a); artistId = idOf(a.getAttribute('href'), 'singer'); break; }
  const cover = goodCover(meta(d, 'og:image')), title = m ? m[1] : txt(h1);
  return { id, title, year: m?.[2] || '', artist, artistId, cover, songs: parseSongs(d, { artist, artistId, album: title }) };
});
const pageSongsFast = async (path, signal) => {
  const ej = await edgeJson('pagejson?p=' + encodeURIComponent(path), signal);
  if (ej && Array.isArray(ej.songs)) return { songs: ej.songs, albums: Array.isArray(ej.albums) ? ej.albums : [] };
  const d = await doc(path, signal);
  return { songs: parseSongs(d), albums: parseAlbums(d) };
};
export const home = () => cached('home', 30 * MIN, async () => {
  const ej = await edgeJson('homejson');
  if (ej && Array.isArray(ej.songs)) return { songs: ej.songs, albums: Array.isArray(ej.albums) ? ej.albums : [] };
  const d = await doc(''); return { songs: parseSongs(d), albums: parseAlbums(d) };
});
export const newSongs = () => cached('new', 30 * MIN, async () => (await pageSongsFast('nowlastsongsnow.html')).songs);
export const newAlbums = () => cached('albums', 60 * MIN, async () => (await pageSongsFast('lastalbums.html')).albums);

let noSong = false; // set when the Worker has no /song yet, so we stop asking
async function songJson(id) {
  if (noSong) return null;
  try {
    const r = await fetch(`${WORKER}/song?id=${id}`);
    if (r.status === 404) { noSong = true; return null; }
    return r.ok ? await r.json() : null;
  } catch { return null; }
}
export const ready = t => !!(t.mp3 && t._r && (!t.exp || Date.now() < t.exp)); // MP3.pm links expire, so they get a timer
export async function resolve(t) { // fetch the real mp3 + cover when a song is about to be played
  if (ready(t)) return t;
  if (t.src === 'mp3pm') {
    const r = await cached('s' + t.id, 20 * MIN, async () => {
      const mp3 = meta(await extDoc(t.page), 'og:audio');
      if (!mp3) throw new Error('no audio');
      return { mp3 };
    });
    t.mp3 = r.mp3; t.play = `${WORKER}/file?u=${encodeURIComponent(r.mp3)}`; t._r = 1; t.exp = Date.now() + 20 * MIN;
    return t;
  }
  const r = await cached('s' + t.id, 7 * DAY, async () => {
    const j = await songJson(t.id); // small JSON from the Worker (needs the updated Worker); falls back to reading the page
    if (j && j.mp3) return { mp3: abs(j.mp3), cover: goodCover(j.cover), album: j.album || '', artist: j.artist || '', duration: +j.duration || 0, artistId: j.artistId || null };
    const d = await doc(`song/${t.id}.html`), h1 = d.querySelector('h1');
    const mp3 = meta(d, 'og:audio') || d.querySelector('audio[src]')?.getAttribute('src') || d.querySelector('source[src]')?.getAttribute('src') || '';
    let artistId = null;
    for (const a of d.querySelectorAll('a[href*="/singer/"]')) if (h1 && after(h1, a)) { artistId = idOf(a.getAttribute('href'), 'singer'); break; }
    return { mp3: abs(mp3), cover: goodCover(meta(d, 'og:image')), album: meta(d, 'og:audio:album'), artist: meta(d, 'og:audio:artist') || meta(d, 'music:musician'), duration: parseInt(meta(d, 'music:duration') || '0') || 0, artistId };
  });
  if (!r.mp3) throw new Error('no audio');
  t.mp3 = r.mp3; t._r = 1;
  t.album = t.album || r.album; t.artist = t.artist || r.artist; t.artistId = t.artistId || r.artistId; t.duration = t.duration || r.duration;
  return t;
}

/* ---------- smart search ---------- */
const sm = new Map();
export function localSearch(q) {
  const raw = q.trim(), n = norm(raw);
  if (raw.length < 2) return null;
  const hit = sm.get(n); if (hit && Date.now() - hit.t < 10 * MIN) return hit.v;
  const dir = mem.get('dir')?.v || lsGet('c_dir')?.v;
  if (!Array.isArray(dir) || !dir.length) {
    const fa = matchForeignArtists(raw);
    return fa.length ? { artists: [], songs: [], albums: [], topArtist: null, popular: [], latest: [], foreign: [], best: null, alts: [], fa } : null;
  }
  const toks = n.split(' ').filter(Boolean), qs = skel(raw);
  const artists = dir.map(a => ({ ...a, s: scoreArtist(a, n, toks, qs) })).filter(a => a.s > 0).sort((a, b) => b.s - a.s).slice(0, 10);
  const fa = matchForeignArtists(raw);
  return artists.length || fa.length ? { artists, songs: [], albums: [], topArtist: null, popular: [], latest: [], foreign: [], best: null, alts: [], fa } : null;
}
export async function search(q, onPartial, signal) {
  const raw = q.trim(), key = norm(raw);
  if (raw.length < 2) return { artists: [], songs: [], albums: [], topArtist: null, popular: [], latest: [], foreign: [], best: null, alts: [], fa: [] };
  const hit = sm.get(key); if (hit && Date.now() - hit.t < 10 * MIN) return hit.v;
  const n = key, toks = n.split(' ').filter(Boolean), qs = skel(raw);
  const foreignP = foreignSearch(raw).catch(() => ({ list: [], best: null, alts: [] }));
  const [dirRaw, ...lists] = await Promise.all([
    directory().catch(() => []),
    ...variants(raw).map(v => pageSongsFast('search.php?q=' + encodeURIComponent(v), signal).then(x => Array.isArray(x?.songs) ? x.songs : []).catch(() => [])),
  ]);
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  const dir = Array.isArray(dirRaw) ? dirRaw : [];
  const artists = dir.filter(a => a && a.name).map(a => ({ ...a, s: scoreArtist(a, n, toks, qs) })).filter(a => a.s > 0).sort((a, b) => b.s - a.s).slice(0, 10);
  let found = lists.flat().filter(Boolean);
  if (!found.length && toks.length > 1) { // fall back to single words
    const words = [...new Set(toks)].filter(w => w.length >= 3).sort((a, b) => b.length - a.length).slice(0, 2);
    found = (await Promise.all(words.map(w => pageSongsFast('search.php?q=' + encodeURIComponent(w), signal).then(x => Array.isArray(x?.songs) ? x.songs : []).catch(() => [])))).flat().filter(Boolean);
  }
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  const sc = s => { const t = norm((s.title || '') + ' ' + (s.artist || '')); return toks.filter(k => t.includes(k)).length / (toks.length || 1); };
  found.sort((a, b) => sc(b) - sc(a));
  let top = artists[0] && artists[0].s >= 55 ? artists[0] : null, albums = [], popular = [], latest = [];
  if (top) {
    try {
      const a = await loadArtist(top.id), all = expand(a);
      top = { ...top, cover: a.cover || '', count: a.count || all.length }; albums = Array.isArray(a.albums) ? a.albums : [];
      popular = rankPool(dedupe(all.slice().sort((x, y) => y.plays - x.plays)), 'pop', 10);
      latest = dedupe(all.slice().sort((x, y) => y.id - x.id)).filter(t => !popular.some(p => p.id === t.id)).slice(0, 5);
    } catch { top = null; albums = []; popular = []; latest = []; }
  }
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  const seen = new Set([...popular, ...latest].map(t => t.id)), songs = [];
  found.forEach(t => { if (t && !seen.has(t.id)) { seen.add(t.id); songs.push(t); } });
  const base = { artists, songs: songs.slice(0, 40), albums, topArtist: top, popular, latest, fa: matchForeignArtists(raw) };
  if (onPartial && /[a-z]/i.test(raw) && !/[\u0600-\u06FF]/.test(raw)) { try { onPartial({ ...base, foreign: [], best: null, alts: [] }); } catch {} } // show the main-site results while the international search is still running
  const fr = await foreignP;
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  const frList = Array.isArray(fr?.list) ? fr.list : [];
  const v = { ...base, foreign: frList.filter(t => t !== fr?.best), best: fr?.best || null, alts: Array.isArray(fr?.alts) ? fr.alts : [] };
  sm.set(key, { t: Date.now(), v });
  return v;
}

/* ---------- curated hits ----------
   An editor's list, like Spotify's: [song title, artist] pairs that people really know.
   Each pair is looked up on Albumaty and used ONLY if the artist matches, so a song the site does not have is skipped.
   To add a song, add one line: ['title', 'artist'] (write them the way Albumaty spells Arabic names). */
const ROMANTIC = [['كلي ملكك', 'شيرين'], ['رابع مرة', 'ناصيف زيتون'], ['يتعلموا', 'عمرو دياب'], ['يا روحي', 'أحمد بتشان'], ['إنت اختيار', 'تامر حسني'], ['لحظة بعادك', 'رامي جمال'], ['ملكة جمال الكون', 'تامر حسني'], ['هرمون السعادة', 'تامر حسني'], ['عايشالك', 'إليسا'], ['بشرة خير', 'حسين الجسمي']];
const TAMER_A = [['حبك رزق', 'تامر عاشور'], ['انا مكرهتوش', 'تامر عاشور'], ['انت اخترت', 'تامر عاشور'], ['جدع', 'تامر عاشور']];
// older hits (kept ONLY for Throwback and Golden Age, so the other mixes stay current)
const OLD_HITS = [['تملي معاك', 'عمرو دياب'], ['نور العين', 'عمرو دياب'], ['قمرين', 'عمرو دياب'], ['كل حياتي', 'عمرو دياب'], ['ليلي نهاري', 'عمرو دياب'], ['ولا على باله', 'عمرو دياب'], ['حب كل حياتي', 'إليسا'], ['زيديني عشقا', 'كاظم الساهر'], ['انا مطمن', 'مصطفى قمر'], ['بتوحشني', 'فضل شاكر'], ['نارى نارى', 'هشام عباس'], ['جوة فى قلبى', 'هشام عباس'], ['أنا هيفا', 'هيفاء وهبي'], ['بوس الواوا', 'هيفاء وهبي']];
export const CURATED = {
  romantic: ROMANTIC,
  sad: [...TAMER_A, ['بتوحشني', 'فضل شاكر'], ['كلي ملكك', 'شيرين']],
  heartbreak: [...TAMER_A, ['بتوحشني', 'فضل شاكر']],
  chill: [['يتعلموا', 'عمرو دياب'], ['كيفك إنت', 'فيروز'], ['سألوني الناس', 'فيروز'], ['نسم علينا الهوا', 'فيروز'], ['لحظة بعادك', 'رامي جمال'], ['بشرة خير', 'حسين الجسمي']],
  egy: [...ROMANTIC.slice(0, 8), ...TAMER_A.slice(0, 3), ['فيرس', 'محمد رمضان'], ['نمبر وان', 'محمد رمضان']],
  fresh: [['يتعلموا', 'عمرو دياب'], ['يا روحي', 'أحمد بتشان'], ['رابع مرة', 'ناصيف زيتون'], ['لحظة بعادك', 'رامي جمال'], ['ملكة جمال الكون', 'تامر حسني'], ['هرمون السعادة', 'تامر حسني'], ['إنت اختيار', 'تامر حسني'], ['حبك رزق', 'تامر عاشور'], ['فيرس', 'محمد رمضان']],
  queens: [['يا طبطب ودلع', 'نانسي عجرم'], ['عايشالك', 'إليسا'], ['كلي ملكك', 'شيرين']],
  lebanese: [['عايشالك', 'إليسا'], ['رابع مرة', 'ناصيف زيتون'], ['يا طبطب ودلع', 'نانسي عجرم'], ['بتوحشني', 'فضل شاكر']],
  khaleeji: [['بشرة خير', 'حسين الجسمي'], ['الأماكن', 'محمد عبده'], ['زيديني عشقا', 'كاظم الساهر']],
  golden: [['أنت عمري', 'أم كلثوم'], ['الأطلال', 'أم كلثوم'], ['ألف ليلة وليلة', 'أم كلثوم'], ['إنت الحب', 'أم كلثوم'], ['قارئة الفنجان', 'عبد الحليم حافظ'], ['جانا الهوى', 'عبد الحليم حافظ'], ['أهواك', 'عبد الحليم حافظ'], ['نبتدي منين الحكاية', 'عبد الحليم حافظ'], ['زي الهوا', 'عبد الحليم حافظ'], ['كيفك إنت', 'فيروز'], ['سألوني الناس', 'فيروز'], ['نسم علينا الهوا', 'فيروز'], ['ليلة حب', 'فريد الأطرش']],
  throwback: OLD_HITS,
  party: [['نمبر وان', 'محمد رمضان'], ['فيرس', 'محمد رمضان']]
};
// International hits, searched on MP3.pm through Deezer's real titles (14 random ones per mix)
export const INTL_MINE = ['Ed Sheeran', 'Adele', 'Shawn Mendes', 'Sia'];
export const INTL = [['Bad Habits', 'Ed Sheeran'], ['Shivers', 'Ed Sheeran'], ['Photograph', 'Ed Sheeran'], ['Castle on the Hill', 'Ed Sheeran'], ['Easy On Me', 'Adele'], ['Set Fire to the Rain', 'Adele'], ['When We Were Young', 'Adele'], ['Stitches', 'Shawn Mendes'], ['Treat You Better', 'Shawn Mendes'], ['In My Blood', 'Shawn Mendes'], ['Senorita', 'Shawn Mendes'], ['Chandelier', 'Sia'], ['Cheap Thrills', 'Sia'], ['Unstoppable', 'Sia'], ['Elastic Heart', 'Sia'], ['Shape of You', 'Ed Sheeran'], ['Perfect', 'Ed Sheeran'], ['Thinking Out Loud', 'Ed Sheeran'], ['Blinding Lights', 'The Weeknd'], ['Starboy', 'The Weeknd'], ['Save Your Tears', 'The Weeknd'], ['Someone Like You', 'Adele'], ['Rolling in the Deep', 'Adele'], ['Hello', 'Adele'], ['Believer', 'Imagine Dragons'], ['Thunder', 'Imagine Dragons'], ['Counting Stars', 'OneRepublic'], ['Just the Way You Are', 'Bruno Mars'], ['Shallow', 'Lady Gaga'], ['bad guy', 'Billie Eilish'], ['Levitating', 'Dua Lipa'], ["Don't Start Now", 'Dua Lipa'], ['Love Yourself', 'Justin Bieber'], ['Peaches', 'Justin Bieber'], ['Diamonds', 'Rihanna'], ['We Found Love', 'Rihanna'], ['Yellow', 'Coldplay'], ['Viva La Vida', 'Coldplay'], ['Lose Yourself', 'Eminem'], ['Without Me', 'Eminem'], ['Numb', 'Linkin Park'], ['In the End', 'Linkin Park'], ['Sugar', 'Maroon 5'], ['Memories', 'Maroon 5'], ['Circles', 'Post Malone'], ['Sunflower', 'Post Malone'], ['Shake It Off', 'Taylor Swift'], ['Attention', 'Charlie Puth'], ['Faded', 'Alan Walker'], ['Closer', 'The Chainsmokers'], ["Hips Don't Lie", 'Shakira'], ['Billie Jean', 'Michael Jackson']];

// does this song's artist match the artist we want? (Arabic spelling differences are ignored)
const sameArtist = (a, b) => { const x = norm(a), y = norm(b); if (!x || !y) return false; return x === y || x.includes(y) || y.includes(x) || artistSim(a, b) >= .8; };
const AR_BAD = /(ريمكس|كاريوكي|بدون موسيقى|\binstrumental\b|\bremix\b|\bkaraoke\b|\blive\b|لايف|حفلة)/i; // another version of the song, not the original
// the best copy of one song inside a list of songs by the right artist (the most played one, never a remix or karaoke)
function pickTitle(songs, title) {
  const sn = norm(title); if (!sn) return null;
  const wantBad = AR_BAD.test(title);
  const ok = songs.filter(t => { const tn = norm(t.title); return tn === sn || tn.startsWith(sn + ' ') || (sn.startsWith(tn + ' ') && tn.split(' ').length >= 2); });
  const good = ok.filter(t => wantBad || !AR_BAD.test(t.title));
  good.sort((a, b) => ((norm(b.title) === sn) - (norm(a.title) === sn)) || (b.plays - a.plays));
  return good[0] || null;
}
async function runPool(items, n, fn) { // run fn on every item, at most n at a time
  const out = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]); } }));
  return out;
}
// find one curated song on Albumaty: first on the artist's own page, then through the site search
const seedKey = (t, a) => 'cu' + norm(t).replace(/ /g, '_').slice(0, 40) + '~' + norm(a).replace(/ /g, '_').slice(0, 30);
export const findSeed = ([title, artistName]) => cached(seedKey(title, artistName), 14 * DAY, async () => {
  const dir = await directory().catch(() => []);
  const same = dir.filter(a => sameArtist(a.name, artistName)).sort((a, b) => (norm(b.name) === norm(artistName)) - (norm(a.name) === norm(artistName)));
  for (const a of same.slice(0, 2)) {
    const hit = pickTitle(await artistSongs(a.id).catch(() => []), title);
    if (hit) return { s: hit };
  }
  const found = ((await pageSongsFast('search.php?q=' + encodeURIComponent(title)).catch(() => ({}))).songs || []).filter(t => sameArtist(t.artist, artistName));
  const hit = pickTitle(found, title);
  return { s: hit || null };
}).then(r => r && r.s ? { ...r.s, mp3: null } : null);
export async function curatedSongs(key, r = Math.random) {
  const seeds = CURATED[key]; if (!seeds || !seeds.length) return [];
  const uniq = []; const seen = new Set();
  for (const sd of seeds) { const k = sd.join('|'); if (!seen.has(k)) { seen.add(k); uniq.push(sd); } }
  const found = (await runPool(uniq, 4, sd => findSeed(sd).catch(() => null))).filter(Boolean);
  return dedupe(found);
}

/* ---------- quality: "popular AND recent", not just "played a lot years ago" ----------
   plays alone favors songs that had years to collect plays; a song's id is higher the newer it is on the site.
   mode: hit = popular + recent, new = newest popular, old = popular but older, plays = pure popularity */
const MODE_W = { hit: [.6, .4], new: [.4, .6], old: [.7, .3], plays: [1, 0] };
export function bestOf(l, mode = 'hit', k = 12) {
  const n = l.length; if (n < 2) return l.slice();
  const P = new Map(l.slice().sort((a, b) => b.plays - a.plays).map((t, i) => [t.id, 1 - i / (n - 1)]));
  const R = new Map(l.slice().sort((a, b) => a.id - b.id).map((t, i) => [t.id, i / (n - 1)]));
  const [wp, wr] = MODE_W[mode] || MODE_W.hit;
  const sc = t => wp * P.get(t.id) + wr * (mode === 'old' ? 1 - R.get(t.id) : R.get(t.id));
  return l.slice().sort((a, b) => sc(b) - sc(a)).slice(0, k);
}

// Same idea as bestOf, but ONE ranking for a whole pool of songs (many artists), with a limit per artist.
// A song's id grows with time on the site, so id / (newest id in the pool) is a fair "how recent" measure ACROSS artists:
//   new = only the newest quarter, hit = popular + not older than about the last 55%, old = older hits, pop = popular first, plays = pure popularity.
// Songs flagged keepOld (classic artists you listen to, like Fairuz) skip the "too old" filter. If a filter leaves too little, it is relaxed.
const POOL = { pop: { w: [.7, .3] }, hit: { w: [.6, .4], min: .45 }, new: { w: [.4, .6], min: .75 }, old: { w: [.7, .3], max: .7 }, plays: { w: [1, 0] } };
export function rankPool(l, mode = 'hit', k = 12, cap = 99, r = null) {
  const n = l.length; if (n < 2) return l.slice(0, k);
  const m = POOL[mode] || POOL.hit, ids = l.map(t => +t.id).filter(Number.isFinite).sort((a, b) => a - b);
  const top = ids.length ? ids[Math.min(ids.length - 1, Math.floor(ids.length * .97))] || 1 : 1; // newest id of the pool (a freak huge id is ignored)
  const ratio = t => (+t.id || 0) / top, rel = t => Math.max(0, Math.min(1, (ratio(t) - .3) / .7));
  const P = new Map(); l.slice().sort((a, b) => (a.plays || 0) - (b.plays || 0)).forEach((t, i) => P.set(t, i / (n - 1)));
  const all = l.map(t => { const q = t.keepOld ? Math.max(rel(t), .6) : rel(t); return { t, s: m.w[0] * P.get(t) + m.w[1] * (mode === 'old' ? 1 - rel(t) : q) + (r ? (r() - .5) * .16 : 0) }; }).sort((a, b) => b.s - a.s);
  const key = t => t.artistId || t.artist || '?';
  const take = (arr, out = []) => {
    const cnt = new Map(); out.forEach(t => cnt.set(key(t), (cnt.get(key(t)) || 0) + 1));
    for (const x of arr) {
      if (out.length >= k) break; if (out.includes(x.t)) continue;
      const c = cnt.get(key(x.t)) || 0; if (c >= (typeof cap === 'function' ? cap(x.t) : cap)) continue;
      cnt.set(key(x.t), c + 1); out.push(x.t);
    }
    return out;
  };
  const out = take(all.filter(x => (m.min == null || x.t.keepOld || ratio(x.t) >= m.min) && (m.max == null || ratio(x.t) <= m.max)));
  return out.length >= Math.min(k, 12) ? out : take(all, out);
}

/* ---------- YOUR TASTE ----------
   Your most played artists of the year (from Trackify), in your listening order.
   [name the way Albumaty spells it, group, era]
   group: pop | hiphop | alt | shaabi | classic      era: now = still releasing music, legend = mostly an older catalog
   Each name is found on Albumaty by itself (no ids to maintain). A name the site does not have is simply skipped.
   To add an artist, add one line. The order matters: the first ones are played the most. */
export const TASTE = [
  ['عمرو دياب', 'pop', 'now'], ['رامي صبري', 'pop', 'now'], ['تووليت', 'hiphop', 'now'], ['جورج وسوف', 'classic', 'legend'], ['محمد منير', 'classic', 'now'],
  ['تامر حسني', 'pop', 'now'], ['تومي', 'hiphop', 'now'], ['كايروكي', 'alt', 'now'], ['ناصر', 'hiphop', 'now'], ['فيروز', 'classic', 'legend'],
  ['تامر عاشور', 'pop', 'now'], ['شيرين', 'pop', 'now'], ['ليجي سي', 'hiphop', 'now'], ['وائل جسار', 'pop', 'now'], ['ويجز', 'hiphop', 'now'],
  ['حمو المرشدي', 'shaabi', 'now'], ['زياد ظاظا', 'hiphop', 'now'], ['محمود العسيلي', 'pop', 'now'], ['محمد حماقي', 'pop', 'now'], ['اوتوستراد', 'alt', 'now'],
  ['مسار اجباري', 'alt', 'now'], ['عفروتو', 'hiphop', 'now'], ['احمد سعد', 'pop', 'now'], ['امير عيد', 'pop', 'now'], ['مروان بابلو', 'hiphop', 'now'],
  ['انغام', 'pop', 'now'], ['اليسا', 'pop', 'now'], ['مشروع ليلى', 'alt', 'now'], ['موند', 'hiphop', 'now'], ['رامي جمال', 'pop', 'now'],
  ['جدل', 'alt', 'now'], ['حمو بيكا', 'shaabi', 'now'], ['abulhawa', 'hiphop', 'now'], ['شهاب', 'hiphop', 'now'], ['بهاء سلطان', 'pop', 'now'],
  ['اسلام كابونجا', 'shaabi', 'now'], ['شارموفرز', 'alt', 'now'], ['مسلم', 'shaabi', 'now'], ['عامر منيب', 'pop', 'now'], ['مدحت صالح', 'classic', 'legend'],
  ['فضل شاكر', 'pop', 'now'], ['احمد عامر', 'shaabi', 'now'], ['الشامي', 'pop', 'now'], ['عزيز مرقة', 'pop', 'now']
];
// artists close to your taste that are NOT in your list: used by Discover Weekly
const ADJACENT = ['ابيوسف', 'مروان موسى', 'مولوتوف', 'حودة بندق', 'حمو الجلاد', 'عصام صاصا', 'محمد رمضان', 'ناصيف زيتون', 'حسين الجسمي', 'احمد بتشان', 'مصطفى حجاج', 'احمد مكي', 'نانسي عجرم', 'كاظم الساهر'];

const withTimeout = (p, ms, d) => Promise.race([p, new Promise(res => setTimeout(() => res(d), ms))]);
// find an artist on Albumaty by name: first in the artist directory, then through the site search
export const resolveArtist = name => cached('ra2' + norm(name).replace(/ /g, '_').slice(0, 40), 14 * DAY, async () => {
  const n = norm(name), toks = n.split(' ').filter(Boolean), qs = skel(name);
  const dir = await directory().catch(() => []);
  const hit = dir.map(a => ({ a, s: scoreArtist(a, n, toks, qs) })).filter(x => x.s >= 80 && (toks.length > 1 || x.s !== 85)).sort((x, y) => y.s - x.s)[0];
  if (hit) return { id: hit.a.id, name: hit.a.name };
  let ok = 0;
  const songs = await pageSongsFast('search.php?q=' + encodeURIComponent(name)).then(x => { ok++; return x.songs || []; }).catch(() => []);
  const s = songs.find(t => t.artistId && sameArtist(t.artist, name));
  if (s) return { id: s.artistId, name: s.artist };
  if (!ok) throw new Error('offline'); // don't remember a failure that was only a bad connection
  return { id: 0, name };
});
export const tasteIds = () => cached('taste2', 14 * DAY, async () => {
  await directory().catch(() => []); // load full directory once first so matching runs in memory
  const res = await runPool(TASTE.map((t, i) => [t, i]), 8, async ([[name, group, era], i]) => {
    const a = await resolveArtist(name).catch(() => null);
    return a && a.id ? { id: a.id, name: a.name, group, era, rank: i } : null;
  });
  const seen = new Set();
  const list = res.filter(x => x && !seen.has(x.id) && seen.add(x.id));
  if (!list.length) throw new Error('empty');
  return list;
});

/* ---------- mixes: daily mixes, moods and genres (they refresh every day, or on demand) ----------
   groups/names = which of YOUR artists feed the mix; keep = also use the older built-in artist list; legend = include older-catalog artists;
   era: new = only the newest songs, old = older hits; mode: plays = pure popularity (classics, weddings...) */
const pack = l => l.map(t => [t.id, t.title, t.plays || 0, t.duration || 0, t.artist || '', t.artistId || null]);
const unpack = l => l.map(([id, title, plays, duration, artist, artistId]) => ({ id, title, plays, duration, artist, artistId, album: '', cover: '', mp3: null }));
const pageSongs = async path => unpack(await cached('pg' + path, DAY, async () => pack((await pageSongsFast(path)).songs || [])));
const wordSongs = async w => unpack(await cached('kw' + w, DAY, async () => pack((await pageSongsFast('search.php?q=' + encodeURIComponent(w))).songs || [])));

export const MOODS = [
  { key: 'yours', title: 'Your Sound', sub: 'Built from the artists you play the most', hue: 330, groups: ['pop', 'hiphop', 'alt', 'shaabi', 'classic'], legend: true },
  { key: 'romantic', title: 'Romantic Hits', sub: 'Love songs you know by heart', hue: 340, groups: ['pop'], artists: [71, 123, 155, 158, 284, 307, 150, 91, 213, 82, 11, 72], words: ['حبيبي', 'بحبك', 'عشق', 'قلبي', 'غرام', 'حب'] },
  { key: 'sad', title: 'Sad Songs', sub: 'For the heavy nights', hue: 222, groups: ['pop', 'classic'], legend: true, pages: ['singer/1190.html'], artists: [121, 6, 13, 8, 138, 196, 307], words: ['حزين', 'وجع', 'دموع', 'وحشتني', 'ابكي', 'غدار'] },
  { key: 'heartbreak', title: 'Heartbreak', sub: 'Betrayal, goodbyes and tears', hue: 0, groups: ['pop'], artists: [121, 8, 13, 6, 284, 138, 307], words: ['خيانة', 'هجر', 'غدر', 'نسيتني', 'ظلمتني', 'فراق', 'خسارة'] },
  { key: 'chill', title: 'Late Night Chill', sub: 'Slow and smooth', hue: 262, groups: ['alt', 'classic', 'pop'], legend: true, artists: [307, 82, 212, 196, 197, 213, 891, 13, 284] },
  { key: 'party', title: 'Party Mode', sub: 'Turn it up', hue: 28, groups: ['shaabi', 'hiphop'], keep: 1, pages: ['singer/639.html'], artists: [1136, 1052, 247, 969, 1262, 1917, 27, 181, 186, 22, 113] },
  { key: 'mahraganat', title: 'Mahraganat', sub: 'Street sound of Cairo', hue: 12, groups: ['shaabi'], keep: 1, pages: ['singer/639.html'], artists: [1136, 1052, 247, 969, 1262, 1917, 1179, 1668, 1278, 1363] },
  { key: 'rap', title: 'Rap and Hip Hop', sub: 'Arabic rap essentials', hue: 275, groups: ['hiphop'], names: ['ابيوسف', 'مروان موسى', 'مولوتوف'], keep: 1, artists: [1068, 1132, 1123, 1306, 1310, 452, 27, 1179, 236] },
  { key: 'alt', title: 'Alternative', sub: 'Cairokee, Autostrad, Massar Egbari and more', hue: 195, groups: ['alt'], names: ['مولوتوف'], artists: [1068] },
  { key: 'queens', title: 'Arab Pop Queens', sub: 'Elissa, Sherine, Angham and more', hue: 312, names: ['اليسا', 'شيرين', 'انغام', 'نانسي عجرم', 'هيفاء وهبي', 'اصالة'], keep: 1, artists: [6, 121, 13, 152, 8, 146, 118, 282, 140, 341] },
  { key: 'lebanese', title: 'Lebanese Love', sub: 'Songs from Beirut', hue: 355, names: ['اليسا', 'نانسي عجرم', 'فضل شاكر', 'ناصيف زيتون', 'مشروع ليلى', 'هيفاء وهبي', 'وائل كفوري'], keep: 1, artists: [284, 152, 6, 101, 146, 282, 140, 228, 341, 306, 64, 486, 132] },
  { key: 'khaleeji', title: 'Khaleeji Vibes', sub: 'Voices of the Gulf', hue: 188, names: ['حسين الجسمي', 'الشامي', 'محمد عبده', 'كاظم الساهر', 'فضل شاكر', 'وائل جسار'], keep: 1, artists: [196, 197, 213, 82, 212, 333, 44] },
  { key: 'egy', title: 'Egyptian Hits', sub: 'The biggest names in Egypt', hue: 18, groups: ['pop'], artists: [71, 72, 123, 155, 11, 22, 186, 181, 150, 158] },
  { key: 'golden', title: 'Golden Age', sub: 'Timeless classics', hue: 42, mode: 'plays', groups: ['classic'], legend: true, keep: 1, artists: [26, 124, 132, 34, 770, 56, 154, 144, 1801, 96, 891] },
  { key: 'throwback', title: 'Throwback', sub: 'Songs from back then', hue: 24, era: 'old', groups: ['pop', 'classic'], legend: true, keep: 1, artists: [123, 154, 158, 150, 90, 68, 106, 146, 71, 127, 12, 13, 155] },
  { key: 'fresh', title: 'Fresh Hits', sub: 'The newest songs from big artists', hue: 165, era: 'new', groups: ['pop', 'hiphop', 'alt', 'shaabi'], artists: [123, 71, 72, 155, 11, 22, 1136, 1052, 247, 969, 121, 6, 13] },
  { key: 'top', title: 'Most Played Ever', sub: 'The biggest songs on BODO', hue: 140, kind: 'top' },
  { key: 'intl', title: 'International Hits', sub: 'Pop, rap and dance from around the world', hue: 200, kind: 'intl' },
  { key: 'rai', title: 'Raï and Algerian', sub: 'Sounds of Algeria', hue: 100, mode: 'plays', artists: [38, 702, 1657, 1767, 1719] },
  { key: 'wedding', title: 'Wedding Party', sub: 'Songs for the dance floor', hue: 48, mode: 'plays', pages: ['album/1023.html'], artists: [181, 186, 22, 113] },
  { key: 'sebou', title: 'Sebou Songs', sub: 'For newborn celebrations', hue: 172, mode: 'plays', pages: ['album/1024.html'] },
  { key: 'bday', title: 'Birthday Songs', sub: 'Happy birthday!', hue: 58, mode: 'plays', pages: ['album/1051.html'] },
  { key: 'ramadan', title: 'Ramadan Nights', sub: 'Songs of the holy month', hue: 205, mode: 'plays', pages: ['album/444.html'] }
];

export const mixSpecs = topIds => cached('specs_2_' + dayKey() + '_' + hsh(topIds.slice(0, 6).join(',')), 12 * 60 * MIN, async () => { // personal mixes, built from what you listen to + your Trackify artists
  const [dir, T] = await Promise.all([directory().catch(() => []), withTimeout(tasteIds().catch(() => []), 7000, [])]);
  if (!dir.length && !T.length) return [];
  const by = new Map(dir.map(a => [a.id, a])), r = rng('dm' + dayKey());
  const nameOf = id => (T.find(x => x.id === id) || by.get(id) || {}).name;
  const sub = ids => ids.map(nameOf).filter(Boolean).slice(0, 3).join(', ') + ' and more';
  const specs = [], who = ids => ids.map(nameOf).filter(Boolean).slice(0, 4);
  if (T.length >= 5) specs.push({ ...MOODS[0], sub: sub(T.slice(0, 3).map(x => x.id)), who: who(T.slice(0, 4).map(x => x.id)) });
  // Daily Mix 1/2/3 = pop, hip hop, alternative + street. The lead artist is the one you play most, otherwise one of your top 5.
  [['pop'], ['hiphop'], ['alt', 'shaabi']].forEach(gs => {
    const G = T.filter(x => gs.includes(x.group) && x.era === 'now'); if (G.length < 3) return;
    const heard = topIds.find(id => G.some(x => x.id === id));
    const lead = heard != null ? heard : G[Math.floor(r() * Math.min(5, G.length))].id;
    const ids = [lead, ...shuffle(G.filter(x => x.id !== lead), r).slice(0, 3).map(x => x.id)];
    specs.push({ key: 'dm' + specs.length + dayKey(), title: 'Daily Mix ' + (specs.filter(s => s.lead).length + 1), ids, lead: true, sub: sub(ids), who: who(ids), hue: Math.floor(r() * 360) });
  });
  if (specs.filter(s => s.lead).length < 3) { // your artists could not be found right now: old behavior, random big artists
    const pop = dir.slice(0, 100), seeds = topIds.filter(id => by.has(id)).slice(0, 6);
    while (seeds.length < Math.min(3, pop.length)) { const c = pop[Math.floor(r() * pop.length)]; if (!seeds.includes(c.id)) seeds.push(c.id); }
    shuffle(seeds, r).slice(0, 3 - specs.filter(s => s.lead).length).forEach(sid => {
      const ids = [sid, ...shuffle(pop.filter(a => a.id !== sid), r).slice(0, 3).map(a => a.id)];
      specs.push({ key: 'dm' + specs.length + dayKey(), title: 'Daily Mix ' + (specs.filter(s => s.lead).length + 1), ids, lead: true, sub: sub(ids), who: who(ids), hue: Math.floor(r() * 360) });
    });
  }
  // Discover Weekly: artists close to your taste that you do not play yet
  const mine = new Set([...T.map(x => x.id), ...topIds]);
  const adj = (await withTimeout(Promise.all(ADJACENT.map(n => resolveArtist(n).catch(() => null))), 7000, [])).filter(x => x && x.id && !mine.has(x.id));
  const dids = shuffle(adj.map(x => x.id), rng('dw' + weekKey())).slice(0, 6);
  const dnames = ids => ids.map(id => (adj.find(x => x.id === id) || {}).name).filter(Boolean).slice(0, 3).join(', ') + ' and more';
  if (dids.length >= 3) specs.push({ key: 'dw' + weekKey(), title: 'Discover Weekly', ids: dids, sub: dnames(dids), who: dids.map(id => adj.find(x => x.id === id)?.name).filter(Boolean).slice(0, 4), hue: 280 });
  else { const w = shuffle(dir.slice(0, 100).filter(a => !topIds.includes(a.id)), rng('dw' + weekKey())).slice(0, 6).map(a => a.id); specs.push({ key: 'dw' + weekKey(), title: 'Discover Weekly', ids: w, sub: sub(w), who: who(w), hue: 280 }); }
  specs.push({ key: 'new', title: 'New Releases', kind: 'new', sub: 'Fresh songs this week', hue: 150 });
  return specs;
});
const KNOWN = 200; // the directory lists the big artists first: songs by artists beyond this are rarely songs people know
const mixMode = spec => spec.mode || (spec.era === 'old' ? 'old' : spec.era === 'new' ? 'new' : 'hit');
async function intlMix(spec, r) {
  const mine = shuffle(INTL.filter(x => INTL_MINE.includes(x[1])), r).slice(0, 8); // half of the mix is the international artists you play
  const picks = [...mine, ...shuffle(INTL.filter(x => !INTL_MINE.includes(x[1])), r).slice(0, 8)];
  const got = (await runPool(picks, 4, ([title, who]) => foreignSearch(title + ' ' + who).then(x => x.best ? { ...x.best, title, artist: who, fa: who } : null).catch(() => null))).filter(Boolean);
  if (got.length >= 8) return shuffle(dedupe(got), r);
  const lists = await Promise.all(['https://mp3.pm/', 'https://mp3.pm/top/rap/', 'https://mp3.pm/top/dance_house/'].map(p => cached('ft2' + p, 6 * 60 * MIN, async () => parseExt(await extDoc(p))).catch(() => [])));
  return shuffle(dedupe([...got, ...lists.flat()]), r).slice(0, 40);
}
// which artists feed a mix: your artists first (the more you play them the more often they appear), then the extra names, then the old built-in list
async function moodIds(spec, r) {
  if (spec.kind === 'top') return shuffle((await directory().catch(() => [])).slice(0, 24).map(a => a.id), r).slice(0, 12);
  if (spec.lead) return spec.ids;
  if (!spec.groups && !spec.names) return shuffle(spec.ids || spec.artists || [], r).slice(0, 6);
  const [all, extra] = await Promise.all([
    spec.groups ? withTimeout(tasteIds().catch(() => []), 7000, []) : [],
    spec.names ? Promise.all(spec.names.map(n => resolveArtist(n).catch(() => null))) : []
  ]);
  const mine = all.filter(x => spec.groups.includes(x.group) && (x.era === 'now' || spec.legend)).map(x => ({ id: x.id, k: x.rank + r() * 14 })).sort((a, b) => a.k - b.k).map(x => x.id);
  let ids = [...new Set([...mine.slice(0, 8), ...shuffle(extra.filter(x => x && x.id).map(x => x.id), r).slice(0, 4)])];
  if (spec.artists && (spec.keep || ids.length < 4)) ids = [...new Set([...ids, ...shuffle(spec.artists, r).slice(0, spec.keep ? 4 : 6)])];
  return ids.slice(0, 12);
}
export async function buildMix(spec) {
  const r = rng(spec.key + (spec.seed || dayKey()));
  if (spec.kind === 'intl') return intlMix(spec, r);
  if (spec.kind === 'new') { // fresh uploads, but only by artists people actually know (the big ones + yours)
    const [all, dir, T] = await Promise.all([newSongs(), directory().catch(() => []), withTimeout(tasteIds().catch(() => []), 4000, [])]);
    const known = new Set([...dir.slice(0, KNOWN).map(a => a.id), ...T.map(x => x.id)]), l = dedupe(all);
    const good = l.filter(t => t.artist && (!known.size || known.has(t.artistId)));
    return (good.length >= 8 ? good : l.filter(t => t.artist)).slice(0, 40);
  }
  const byPlays = l => dedupe(l).sort((a, b) => b.plays - a.plays);
  const ids = await moodIds(spec, r);
  const [lists, pages, picked, T] = await Promise.all([
    Promise.all(ids.map(id => artistSongs(id).catch(() => []))),
    Promise.all((spec.pages || []).map(p => pageSongs(p).catch(() => []))),
    curatedSongs(spec.key, r).catch(() => []),
    spec.legend ? withTimeout(tasteIds().catch(() => []), 4000, []) : []
  ]);
  if (spec.kind === 'top') return byPlays(lists.flat()).slice(0, 40);
  // classic artists you play (Fairuz, Wassouf...) may bring their older songs into mixes that allow them
  const oldOk = new Set(T.filter(x => x.era === 'legend' || x.group === 'classic').map(x => x.id));
  lists.forEach((l, i) => { if (oldOk.has(ids[i])) l.forEach(t => { t.keepOld = true; }); });
  // ONE pool for the whole mix: a song counts as "recent" compared with everything in the pool, not just inside its own artist.
  // So an artist with no new songs adds nothing to a fresh mix, and an old song only gets in when it is a real hit.
  const lead = spec.lead ? spec.ids[0] : null;
  const pool = byPlays([...lists.flat(), ...pages.flat()].filter(t => !AR_BAD.test(t.title)));
  const withWho = pool.filter(t => t.artist), usable = withWho.length >= 15 ? withWho : pool;
  const out = rankPool(usable, mixMode(spec), 40, t => lead != null && t.artistId === lead ? 12 : 4, r);
  if (out.length + picked.length < 20 && spec.words) { // last resort only: a word search returns random songs, so keep just the most played ones that have an artist
    const w = await Promise.all(shuffle(spec.words, r).slice(0, 2).map(x => wordSongs(x).catch(() => [])));
    w.forEach(l => out.push(...byPlays(l.filter(t => t.artist)).slice(0, 8)));
  }
  return dedupe([...shuffle(picked, r).slice(0, 12), ...shuffle(out, r)]).slice(0, 40);
}
