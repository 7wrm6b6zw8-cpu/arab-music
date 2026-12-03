// BODO data layer. Metadata (songs, albums, artists, charts) comes from Deezer, audio comes from YouTube (or other sources when YouTube is down). Both go through the Worker.
export const WORKER = 'https://lingering-butterfly-5d60.7wrm6b6zw8.workers.dev';
export const BUILD = 12; // app.js checks this to be sure it is paired with the right version of this file
const DAY = 864e5, MIN = 6e4;

/* ---------- cache (memory + localStorage, stale copy used when offline) ---------- */
const mem = new Map(), fly = new Map();
const lsGet = k => { try { return JSON.parse(localStorage.getItem('am_' + k)); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem('am_' + k, JSON.stringify(v)); } catch {} };
function cached(key, ttl, fn) {
  const m = mem.get(key); if (m && Date.now() - m.t < ttl) return Promise.resolve(m.v);
  const s = lsGet('c_' + key); if (s && s.v != null && Date.now() - s.t < ttl) { mem.set(key, s); return Promise.resolve(s.v); }
  if (fly.has(key)) return fly.get(key);
  const stale = s || m;
  const p = (async () => {
    try { const v = await fn(); const e = { t: Date.now(), v }; mem.set(key, e); if (v && (!Array.isArray(v) || v.length)) lsSet('c_' + key, e); return v; }
    catch (err) { if (stale && stale.v != null) return stale.v; throw err; }
    finally { fly.delete(key); }
  })();
  fly.set(key, p); return p;
}
try { // keep localStorage small, and drop the old Albumaty caches once
  if (!lsGet('v8')) { for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (/^am_c_/.test(k)) localStorage.removeItem(k); } lsSet('v8', 1); }
  const ks = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^am_c_/.test(k)) ks.push(k); }
  if (ks.length > 300) ks.map(k => [k, (JSON.parse(localStorage.getItem(k)) || {}).t || 0]).sort((a, b) => a[1] - b[1]).slice(0, ks.length - 200).forEach(([k]) => localStorage.removeItem(k));
} catch {}

/* ---------- helpers ---------- */
export const norm = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f\u064B-\u065F\u0670\u0640]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export function shuffle(a, r = Math.random) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
export function rng(seed) { let h = 0; for (const c of String(seed)) h = (Math.imul(31, h) + c.charCodeAt(0)) | 0; let a = h >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const dedupe = l => { const s = new Set(); return l.filter(t => { const k = norm(t.title) + '|' + (t.artistId || t.artist); return s.has(k) ? false : (s.add(k), true); }); };
const today = () => new Date().toISOString().slice(0, 10);
const big = u => String(u || '').replace('/250x250-', '/500x500-');

async function dz(p, params = {}) {
  const q = new URLSearchParams({ p, ...params });
  const r = await fetch(`${WORKER}/dz?${q}`);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}

/* ---------- track / album / artist shapes ---------- */
const track = x => ({ id: 'd' + x.id, title: x.title, artist: x.artist, artistId: x.artistId || null, album: x.album || '', albumId: x.albumId || null, cover: x.cover || '', duration: x.duration || 0, plays: x.rank || 0, ac: x.artistCover || '', mp3: null, src: 'dz', v: 2 });
const okTrack = x => x && x.title && x.duration >= 45 && x.duration <= 900; // skips intros, skits and hour-long loops
const tracks = d => dedupe(((d && d.data) || d || []).filter(okTrack).map(track));
const albumOf = x => ({ id: x.id, title: x.title, cover: x.cover || '', big: x.big || x.cover || '', year: x.year || '', artist: x.artist || '', artistId: x.artistId || null, type: x.type || '' });
const artistOf = x => ({ id: x.id, name: x.name, cover: x.cover || '', big: x.big || x.cover || '', fans: x.fans || 0 });

/* ---------- Arab artists (Arabic + English names): home shelf, Arabic search, mixes ---------- */
export const ARTISTS = [
  ['Amr Diab', 'عمرو دياب'], ['Tamer Hosny', 'تامر حسني'], ['Sherine', 'شيرين'], ['Mohamed Hamaki', 'محمد حماقي'], ['Ahmed Saad', 'احمد سعد'],
  ['Wegz', 'ويجز'], ['Marwan Pablo', 'مروان بابلو'], ['Marwan Moussa', 'مروان موسى'], ['Hassan Shakosh', 'حسن شاكوش'], ['Oka Ortega', 'اوكا واورتيجا'],
  ['Ruby', 'روبي'], ['Nancy Ajram', 'نانسي عجرم'], ['Elissa', 'اليسا'], ['Haifa Wehbe', 'هيفاء وهبي'], ['Najwa Karam', 'نجوى كرم'],
  ['Wael Kfoury', 'وائل كفوري'], ['Ragheb Alama', 'راغب علامة'], ['Fadl Shaker', 'فضل شاكر'], ['Fairuz', 'فيروز'], ['Umm Kulthum', 'ام كلثوم'],
  ['Abdel Halim Hafez', 'عبد الحليم حافظ'], ['Warda', 'وردة'], ['Mohamed Abdel Wahab', 'محمد عبد الوهاب'], ['Farid Al Atrash', 'فريد الاطرش'], ['Asmahan', 'اسمهان'],
  ['Kadim Al Sahir', 'كاظم الساهر'], ['Majid Al Mohandis', 'ماجد المهندس'], ['Rashed Al Majed', 'راشد الماجد'], ['Abdul Majeed Abdullah', 'عبد المجيد عبد الله'], ['Mohammed Abdu', 'محمد عبده'],
  ['Hussain Al Jassmi', 'حسين الجسمي'], ['Balqees', 'بلقيس'], ['Assala', 'اصالة'], ['Latifa', 'لطيفة'], ['Sherine Abdel Wahab', 'شيرين عبد الوهاب'],
  ['Saad Lamjarred', 'سعد لمجرد'], ['Cheb Khaled', 'خالد'], ['Cheb Mami', 'الشاب مامي'], ['Soolking', 'سولكينج'], ['Mohamed Mounir', 'محمد منير'],
  ['Angham', 'انغام'], ['Samira Said', 'سميرة سعيد'], ['Hakim', 'حكيم'], ['Ehab Tawfik', 'ايهاب توفيق'], ['Mostafa Kamel', 'مصطفى كامل'],
  ['Ramy Sabry', 'رامي صبري'], ['Ramy Gamal', 'رامي جمال'], ['Mohamed Ramadan', 'محمد رمضان'], ['Hamza Namira', 'حمزة نمرة'], ['Cairokee', 'كايروكي'],
  ['Shamekh', 'شامخ'], ['Abyusif', 'ابيوسف'], ['Afroto', 'افروتو'], ['Mohamed Fouad', 'محمد فؤاد'], ['Diab', 'دياب'],
  ['Yara', 'يارا'], ['Dina El Wedidi', 'دينا الوديدي'], ['Carmen Soliman', 'كارمن سليمان'], ['Nawal El Zoghbi', 'نوال الزغبي'], ['Diana Haddad', 'ديانا حداد'],
  ['Abdelhalim', 'حليم'], ['Ahmed Mekky', 'احمد مكي'], ['Mohammed Assaf', 'محمد عساف'], ['Humood Alkhudher', 'حمود الخضر'],
  // international (Arabic spellings, so searching "تايلور سويفت" works)
  ['Taylor Swift', 'تايلور سويفت'], ['Ed Sheeran', 'ايد شيران'], ['The Weeknd', 'ذا ويكند'], ['Drake', 'دريك'], ['Billie Eilish', 'بيلي ايليش'],
  ['Dua Lipa', 'دوا ليبا'], ['Ariana Grande', 'اريانا غراندي'], ['Bruno Mars', 'برونو مارس'], ['Eminem', 'اينيم'], ['Adele', 'ادل'],
  ['Justin Bieber', 'جاستن بيبر'], ['Rihanna', 'ريهانا'], ['Shakira', 'شاكيرا'], ['Coldplay', 'كولدبلاي'], ['Imagine Dragons', 'ايماجين دراجونز'],
  ['Michael Jackson', 'مايكل جاكسون'], ['Maroon 5', 'مارون 5'], ['Selena Gomez', 'سيلينا غوميز'], ['Lady Gaga', 'ليدي غاغا'], ['Beyonce', 'بيونسيه'],
  ['Post Malone', 'بوست مالون'], ['Sia', 'سيا'], ['Queen', 'كوين'], ['Linkin Park', 'لينكن بارك'], ['Katy Perry', 'كاتي بيري'],
  ['Harry Styles', 'هاري ستايلز'], ['Travis Scott', 'ترافيس سكوت'], ['Kendrick Lamar', 'كندريك لامار'], ['Sabrina Carpenter', 'سابرينا كاربنتر'], ['Olivia Rodrigo', 'اوليفيا رودريغو'],
  ['Bad Bunny', 'باد باني'], ['Alan Walker', 'الان ووكر'], ['David Guetta', 'ديفيد غيتا'], ['Avicii', 'افيشي'], ['Charlie Puth', 'تشارلي بوث'],
  ['Shawn Mendes', 'شون مينديز'], ['Camila Cabello', 'كاميلا كابيلو'], ['Lana Del Rey', 'لانا ديل راي'], ['Metallica', 'ميتاليكا'], ['Eagles', 'ايجلز'],
].map(([name, ar]) => ({ name, ar, k: norm(ar) }));

export const FEATURED_INTL = ['Taylor Swift', 'Ed Sheeran', 'The Weeknd', 'Drake', 'Billie Eilish', 'Dua Lipa', 'Ariana Grande', 'Bruno Mars', 'Eminem', 'Adele', 'Justin Bieber', 'Rihanna', 'Coldplay', 'Imagine Dragons', 'Harry Styles', 'Sabrina Carpenter', 'Olivia Rodrigo', 'Travis Scott', 'Kendrick Lamar', 'Post Malone', 'Shakira', 'Bad Bunny', 'Michael Jackson', 'Queen'];
export const FEATURED = ['Amr Diab', 'Tamer Hosny', 'Wegz', 'Marwan Pablo', 'Nancy Ajram', 'Elissa', 'Fairuz', 'Umm Kulthum', 'Abdel Halim Hafez', 'Mohamed Hamaki', 'Ahmed Saad', 'Kadim Al Sahir', 'Majid Al Mohandis', 'Rashed Al Majed', 'Hussain Al Jassmi', 'Saad Lamjarred', 'Hassan Shakosh', 'Mohamed Mounir', 'Angham', 'Sherine', 'Cairokee', 'Haifa Wehbe'];

const aliases = raw => { // "عمرو دياب" -> "Amr Diab" (Deezer spells most Arab artists in English)
  const n = norm(raw); if (n.length < 3 || !/[\u0600-\u06FF]/.test(n)) return [];
  const exact = ARTISTS.filter(a => a.k === n), part = ARTISTS.filter(a => a.k !== n && (a.k.includes(n) || (a.k.length >= 4 && n.includes(a.k))));
  return [...exact, ...part].slice(0, 3);
};

/* ---------- artists ---------- */
export const findArtist = name => cached('fa8' + norm(name).slice(0, 50), 7 * DAY, async () => {
  const d = await dz('search/artist', { q: name, limit: 5 });
  const n = norm(name), list = d.data || [];
  const a = list.find(x => norm(x.name) === n) || list[0];
  if (!a) throw new Error('not found');
  return artistOf(a);
});

const topOf = (id, limit = 50) => cached('at8' + id + '_' + limit, DAY, async () => tracks(await dz(`artist/${id}/top`, { limit })));
export const artistSongs = id => topOf(id, 50);
export const artist = id => cached('ar8' + id, 6 * 60 * MIN, async () => {
  const [info, top, albums, related] = await Promise.all([
    dz(`artist/${id}`), topOf(id, 50),
    dz(`artist/${id}/albums`, { limit: 60 }).catch(() => ({ data: [] })),
    dz(`artist/${id}/related`, { limit: 12 }).catch(() => ({ data: [] })),
  ]);
  const seen = new Set(), al = (albums.data || []).filter(x => { const k = norm(x.title); if (seen.has(k)) return false; seen.add(k); return true; })
    .sort((a, b) => String(b.year).localeCompare(String(a.year))).map(albumOf);
  return { ...artistOf(info), songs: top, albums: al.filter(x => x.type !== 'single'), singles: al.filter(x => x.type === 'single'), related: (related.data || []).map(artistOf) };
});

export const album = id => cached('al8' + id, 7 * DAY, async () => {
  const d = await dz(`album/${id}`);
  return { ...albumOf(d), cover: d.big || d.cover, songs: ((d.songs || []).filter(x => x.title && x.duration > 0).map(track)) };
});

/* ---------- charts and home ---------- */
const CHARTS = { // the official "Top <country>" playlists on Deezer (more than one spelling, in case Deezer names it differently)
  egypt: ['Top Egypt'], ksa: ['Top Saudi Arabia'], uae: ['Top United Arab Emirates', 'Top UAE'], lebanon: ['Top Lebanon'],
  usa: ['Top USA', 'Top United States'], uk: ['Top UK', 'Top United Kingdom'], world: ['Top Worldwide'],
};
const NEED = { ar: ['egypt', 'ksa', 'uae', 'lebanon'], en: ['usa', 'uk', 'world'], all: ['egypt', 'ksa', 'uae', 'usa', 'uk', 'world'] };
const chartTracks = names => cached('ch8' + norm(names[0]), 3 * 60 * MIN, async () => {
  for (const name of names) {
    const d = await dz('search/playlist', { q: name, limit: 10 }), n = norm(name);
    const hit = (d.data || []).find(p => norm(p.title) === n && /deezer/i.test(p.user)) || (d.data || []).find(p => norm(p.title) === n);
    if (hit) { const l = tracks(await dz(`playlist/${hit.id}/tracks`, { limit: 50 })); if (l.length) return l; }
  }
  return [];
});
const interleave = lists => { const out = [], n = Math.max(0, ...lists.map(l => l.length)); for (let i = 0; i < n; i++) for (const l of lists) if (l[i]) out.push(l[i]); return dedupe(out); };
const uniq = (arr, key) => { const s = new Set(); return arr.filter(x => { const k = key(x); if (!k || s.has(k)) return false; s.add(k); return true; }); };

export const home = (lang = 'all') => cached('home8' + lang, 30 * MIN, async () => {
  const keys = NEED[lang] || NEED.all, got = {};
  await Promise.all(keys.map(async k => { got[k] = await chartTracks(CHARTS[k]).catch(() => []); }));
  if (keys.includes('world') && !got.world.length) got.world = await dz('chart').then(d => tracks(d.tracks)).catch(() => []); // global chart as a backup
  const g = k => got[k] || [];
  const egypt = g('egypt').slice(0, 20), arab = interleave([g('ksa'), g('uae'), g('lebanon')]).slice(0, 30), usa = g('usa').slice(0, 20), uk = g('uk').slice(0, 20), world = g('world').slice(0, 20);
  const pool = [...egypt, ...arab, ...usa, ...uk, ...world];
  return {
    egypt, arab, usa, uk, world,
    songs: interleave([egypt, arab, usa, uk, world]), // used by the endless-play queue
    artists: uniq(pool.map(t => ({ id: t.artistId, name: t.artist, cover: t.ac })), a => a.id).slice(0, 14),
    albums: uniq(pool.map(t => ({ id: t.albumId, title: t.album, cover: t.cover, artist: t.artist, artistId: t.artistId })), a => a.id).slice(0, 12),
  };
});

/* ---------- search ---------- */
const sm = new Map();
export async function search(q) {
  const raw = q.trim(), key = norm(raw);
  const empty = { topArtist: null, popular: [], songs: [], albums: [], artists: [], yt: [] };
  if (raw.length < 2) return empty;
  const hit = sm.get(key); if (hit && Date.now() - hit.t < 10 * MIN) return hit.v;
  const al = aliases(raw), qs = [raw, ...al.slice(0, 1).map(a => a.name)];
  const many = f => Promise.all(qs.map(x => f(x).catch(() => ({ data: [] })))).then(r => r.flatMap(x => x.data || []));
  const ytP = ytSearch(raw).catch(() => []); // starts now, only awaited if Deezer finds little
  const [artists, albums, songs] = await Promise.all([
    many(x => dz('search/artist', { q: x, limit: 6 })), many(x => dz('search/album', { q: x, limit: 10 })), many(x => dz('search', { q: x, limit: 30 })),
  ]);
  const toks = key.split(' ').filter(Boolean), names = [key, ...al.map(a => norm(a.name))];
  const score = a => { const n = norm(a.name); return names.includes(n) ? 100 : n.startsWith(names[names.length - 1]) || toks.every(t => n.includes(t)) ? 60 : 0; };
  const arts = uniq(artists, a => a.id).map(a => ({ a, s: score(a) })).sort((x, y) => y.s - x.s || y.a.fans - x.a.fans);
  const top = arts[0] && arts[0].s >= 60 ? artistOf(arts[0].a) : null;
  const popular = top ? await topOf(top.id, 10).catch(() => []) : [];
  const have = new Set(popular.map(t => t.id));
  const list = tracks(songs).filter(t => !have.has(t.id));
  const yt = list.length + popular.length < 5 ? await ytP : [];
  const v = {
    topArtist: top, popular: popular.slice(0, 10), songs: list.slice(0, 40),
    albums: uniq(albums, a => a.id).map(albumOf).slice(0, 12),
    artists: arts.filter(x => !top || x.a.id !== top.id).map(x => artistOf(x.a)).slice(0, 10), yt,
  };
  sm.set(key, { t: Date.now(), v });
  return v;
}

/* ---------- YouTube search (fallback, mostly for Arabic titles Deezer does not have) ---------- */
const ytSearch = q => cached('yt8' + norm(q).slice(0, 60), 60 * MIN, async () => {
  const r = await fetch(`${WORKER}/yt/search?q=${encodeURIComponent(q)}`);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return ((await r.json()).items || []).filter(x => x.id && x.title).map(x => ({ id: x.id, title: x.title, artist: x.artist || '', artistId: null, album: '', cover: x.cover || '', duration: x.duration || 0, plays: 0, mp3: null, src: 'yt', v: 2 }));
});

/* ---------- playback ---------- */
// Playing: the phone runs YouTube's own player, so all it needs from us is the VIDEO ID of the song (found by the Worker, remembered 30 days on the phone).
// Downloading: the Worker still fetches the audio file (/yt/stream), see resolve() below.
const vidKey = t => 'yr9' + t.id;
export async function videoId(t) {
  if (t.src === 'yt' || String(t.id).startsWith('yt_')) return String(t.id).slice(3);
  const r = await cached(vidKey(t), 30 * DAY, async () => {
    const p = new URLSearchParams({ a: t.artist || '', t: t.title || '', d: String(t.duration || 0) });
    const res = await fetch(`${WORKER}/yt/resolve?${p}`);
    if (!res.ok) throw new Error('no video found');
    const j = await res.json(); if (!j.id) throw new Error('no video found');
    return { y: j.id };
  });
  return r.y;
}
// Some videos (many label uploads) forbid playing inside other apps. Remember the copy that worked, so next time it starts at once.
export function rememberVideo(t, id) { if (String(t.id).startsWith('yt_')) return; const e = { t: Date.now(), v: { y: id } }; mem.set(vidKey(t), e); lsSet('c_' + vidKey(t), e); }
const BADWORDS = /\b(cover|remix|karaoke|instrumental|live|acoustic|slowed|reverb|sped|nightcore|8d|mashup|reaction|parody|loop|1 hour)\b/;
// Another YouTube copy of the same song: close in length, same words in the title, not a remix, and not one we already tried.
export async function altVideo(t, tried = new Set()) {
  const items = await ytSearch(((t.artist || '') + ' ' + (t.title || '')).trim());
  const want = norm(t.title).split(' ').filter(w => w.length > 1), askedBad = BADWORDS.test(norm(t.title));
  let best = null;
  for (const x of items) {
    const id = String(x.id).slice(3); if (tried.has(id)) continue;
    const xt = norm(x.title), diff = t.duration ? Math.abs((x.duration || 0) - t.duration) : 0;
    if (t.duration && diff > 20) continue;
    let sc = (want.length ? 3 * want.filter(w => xt.includes(w)).length / want.length : 0) - diff / 10;
    if (!askedBad && BADWORDS.test(xt)) sc -= 6;
    if (!best || sc > best.sc) best = { sc, id };
  }
  return best && best.sc > 0 ? best.id : '';
}

export const ready = t => !!(t.mp3 && t._r && (!t.exp || Date.now() < t.exp));
const streamUrl = (id, t = {}) => `${WORKER}/yt/stream?` + new URLSearchParams({
  id: id || '', a: t.artist || '', t: t.title || '', d: String(t.duration || 0), i: /^d\d+$/.test(String(t.id)) ? String(t.id).slice(1) : '',
});
// Only used for downloads: the address the Worker serves the audio file from. The Worker gets the song's details with it, so it can try other sources by itself.
export async function resolve(t) {
  if (ready(t)) return t;
  let y = ''; try { y = await videoId(t); } catch {}
  t.mp3 = t.play = streamUrl(y, t); t._r = 1;
  return t;
}

/* ---------- moods, genres and mixes ---------- */
// both: has Arabic and English search words, so the language switch decides what goes in.  only: shown for one language (and for "All").
const DEFS = [
  { key: 'romantic', title: 'Romantic', sub: 'Love songs', icon: 'heart', both: 1, ar: ['arabic love songs', 'اغاني رومانسية', 'arabic romantic'], en: ['love songs', 'romantic hits', 'love ballads'] },
  { key: 'sad', title: 'Sad', sub: 'For the quiet nights', icon: 'rain', both: 1, ar: ['arabic sad songs', 'اغاني حزينة', 'arabic sad'], en: ['sad songs', 'sad hits', 'heartbreak songs'] },
  { key: 'party', title: 'Party', sub: 'Turn it up', icon: 'flame', both: 1, ar: ['arabic party', 'arabic dance hits', 'اغاني افراح'], en: ['party hits', 'dance party', 'club hits'] },
  { key: 'chill', title: 'Chill', sub: 'Easy and relaxed', icon: 'moon', both: 1, ar: ['arabic chill', 'arabic acoustic', 'arabic lofi'], en: ['chill vibes', 'acoustic chill', 'lofi chill'] },
  { key: 'workout', title: 'Workout', sub: 'Keep moving', both: 1, ar: ['arabic workout', 'arabic rap workout'], en: ['workout hits', 'gym motivation', 'workout music'] },
  { key: 'golden', title: 'Classics', sub: 'The golden era', icon: 'disc', only: 'ar', names: ['Umm Kulthum', 'Abdel Halim Hafez', 'Fairuz', 'Warda', 'Mohamed Abdel Wahab', 'Farid Al Atrash', 'Asmahan'] },
  { key: 'egypt', title: 'Egyptian Pop', sub: 'Cairo sound', only: 'ar', names: ['Amr Diab', 'Tamer Hosny', 'Mohamed Hamaki', 'Sherine', 'Angham', 'Mostafa Kamel', 'Ramy Sabry', 'Mohamed Mounir'] },
  { key: 'khaleeji', title: 'Khaleeji', sub: 'Gulf favorites', only: 'ar', names: ['Rashed Al Majed', 'Abdul Majeed Abdullah', 'Mohammed Abdu', 'Hussain Al Jassmi', 'Balqees', 'Assala', 'Majid Al Mohandis'] },
  { key: 'levant', title: 'Levant', sub: 'Lebanon, Syria, Jordan', only: 'ar', names: ['Nancy Ajram', 'Elissa', 'Haifa Wehbe', 'Najwa Karam', 'Wael Kfoury', 'Ragheb Alama', 'Fadl Shaker'] },
  { key: 'mahraganat', title: 'Mahraganat & Rap', sub: 'Street sound', only: 'ar', names: ['Wegz', 'Marwan Pablo', 'Marwan Moussa', 'Hassan Shakosh', 'Oka Ortega', 'Abyusif', 'Afroto', 'Ahmed Saad'] },
  { key: 'maghreb', title: 'Maghreb', sub: 'Morocco, Algeria, Tunisia', only: 'ar', names: ['Saad Lamjarred', 'Cheb Khaled', 'Cheb Mami', 'Soolking'] },
  { key: 'iraq', title: 'Iraqi', sub: 'Baghdad nights', only: 'ar', names: ['Kadim Al Sahir', 'Majid Al Mohandis', 'Hussam Al Rassam', 'Humood Alkhudher'] },
  { key: 'pop', title: 'Pop Hits', sub: 'Today’s biggest pop', only: 'en', names: ['Taylor Swift', 'Dua Lipa', 'Ariana Grande', 'Ed Sheeran', 'Harry Styles', 'Sabrina Carpenter', 'Olivia Rodrigo', 'Bruno Mars'] },
  { key: 'hiphop', title: 'Hip-Hop', sub: 'Rap and trap', only: 'en', names: ['Drake', 'Kendrick Lamar', 'Eminem', 'Travis Scott', 'Post Malone', 'Kanye West', 'J. Cole', 'Cardi B'] },
  { key: 'rnb', title: 'R&B', sub: 'Smooth and soulful', only: 'en', names: ['The Weeknd', 'SZA', 'Rihanna', 'Beyonce', 'Usher', 'Chris Brown', 'Alicia Keys', 'Bruno Mars'] },
  { key: 'rock', title: 'Rock', sub: 'Guitars up', only: 'en', names: ['Coldplay', 'Imagine Dragons', 'Linkin Park', 'Queen', 'Nirvana', 'Foo Fighters', 'Green Day', 'Maroon 5'] },
  { key: 'edm', title: 'Dance & Electronic', sub: 'Festival energy', only: 'en', names: ['David Guetta', 'Calvin Harris', 'Avicii', 'Martin Garrix', 'The Chainsmokers', 'Marshmello', 'Alan Walker', 'Kygo'] },
  { key: 'latin', title: 'Latin', sub: 'Reggaeton and more', only: 'en', names: ['Bad Bunny', 'Shakira', 'J Balvin', 'Daddy Yankee', 'Luis Fonsi', 'Karol G', 'Maluma', 'Ozuna'] },
  { key: 'throwback', title: 'Throwbacks', sub: '2000s favorites', only: 'en', names: ['Eminem', 'Britney Spears', 'Backstreet Boys', 'Linkin Park', 'Usher', 'Beyonce', '50 Cent', 'Black Eyed Peas', 'Rihanna', 'Nelly'] },
];
const toSpec = (d, lang) => d.both
  ? { key: d.key, title: d.title, sub: d.sub, icon: d.icon, kind: 'mood', queries: [...(lang !== 'en' ? d.ar : []), ...(lang !== 'ar' ? d.en : [])] }
  : { key: d.key, title: d.title, sub: d.sub, icon: d.icon, kind: 'names', names: d.names };
export const moods = (lang = 'all') => DEFS.filter(d => !d.only || lang === 'all' || lang === d.only).map(d => toSpec(d, lang));

const playlistTracks = (query, k = 2) => cached('pq8' + norm(query), DAY, async () => {
  const d = await dz('search/playlist', { q: query, limit: 8 });
  const picks = (d.data || []).filter(p => p.n >= 15 && p.n <= 400).slice(0, k);
  const lists = await Promise.all(picks.map(p => dz(`playlist/${p.id}/tracks`, { limit: 60 }).then(tracks).catch(() => [])));
  return lists.flat();
});
const namedTracks = async (names, per, seed) => {
  const arts = await Promise.all(names.map(n => findArtist(n).catch(() => null)));
  const lists = await Promise.all(arts.filter(Boolean).map(a => topOf(a.id, 30).catch(() => [])));
  const r = rng(seed); return lists.flatMap(l => shuffle(l.slice(0, 20), r).slice(0, per));
};

export async function mixSpecs(topIds, lang = 'all') { // "Daily Mix" cards: built from the artists you play most, or from favorites of the chosen language when there is no history yet
  const specs = [];
  const infos = (await Promise.all(topIds.slice(0, 3).map(id => artist(id).catch(() => null)))).filter(Boolean);
  infos.forEach((a, i) => specs.push({ key: 'dm' + a.id, title: 'Daily Mix ' + (i + 1), sub: [a.name, ...a.related.slice(0, 2).map(x => x.name)].join(', ') + ' and more', kind: 'artist', id: a.id }));
  const all = moods('all'), d = today();
  const pick = { ar: ['egypt', 'khaleeji', 'levant', 'mahraganat'], en: ['pop', 'hiphop', 'rnb', 'rock'], all: ['egypt', 'pop', 'khaleeji', 'hiphop'] }[lang] || ['egypt', 'pop', 'khaleeji', 'hiphop'];
  pick.map(k => all.find(m => m.key === k)).filter(Boolean).forEach(m => specs.push({ ...m, key: 'dd' + m.key, title: 'Daily Mix ' + (specs.length + 1), sub: m.sub + ' · ' + m.names.slice(0, 3).join(', '), seed: d }));
  specs.push({ key: 'trend' + lang, title: 'Trending now', sub: 'What everyone is playing', kind: 'trend', lang });
  return specs;
}

export async function buildMix(spec) {
  const seed = spec.key + (spec.seed || today()), r = rng(seed);
  let out = [];
  if (spec.kind === 'artist') {
    const a = await artist(spec.id);
    const rel = await Promise.all(a.related.slice(0, 4).map(x => topOf(x.id, 20).catch(() => [])));
    out = [...shuffle(a.songs.slice(0, 25), r).slice(0, 18), ...rel.flatMap(l => shuffle(l, r).slice(0, 6))];
  } else if (spec.kind === 'names') {
    out = await namedTracks(spec.names, 6, seed);
  } else if (spec.kind === 'trend') {
    const h = await home(spec.lang || 'all'); out = interleave([h.egypt, h.usa, h.arab, h.world, h.uk]).slice(0, 45);
  } else {
    const lists = await Promise.all(spec.queries.map(q => playlistTracks(q).catch(() => [])));
    out = lists.flat();
  }
  return shuffle(dedupe(out), r).slice(0, 40);
}
