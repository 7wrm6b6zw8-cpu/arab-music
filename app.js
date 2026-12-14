import * as api from './bodoApi.js?v=24';
import * as off from './offline.js?v=12';
const $ = s => document.querySelector(s), el = $('#view');
if (api.BUILD !== 10 || typeof api.resolve !== 'function') { el.innerHTML = '<p class="er">The file bodoApi.js on the site is an old version. Upload the newest bodoApi.js to GitHub, wait a minute, then open the site again.</p>'; throw new Error('old bodoApi.js'); }
off.config({ WORKER: api.WORKER, resolve: api.resolve });
const sPending = new Map(); let sTimer = 0;
const L = (k, d) => { if (sPending.has(k)) return sPending.get(k); try { return JSON.parse(localStorage.getItem('am_' + k)) ?? d; } catch { return d; } };
const LA = k => { const v = L(k, []); return Array.isArray(v) ? v : []; };
const LO = k => { const v = L(k, {}); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; };
const SKIP = ['mp3', '_r', 'play', '_lc', 'exp', '_auto']; // temporary links are never saved
const flushS = () => {
  sTimer = 0;
  for (const [k, v] of sPending) {
    sPending.delete(k);
    let j; try { j = JSON.stringify(v, (key, val) => SKIP.includes(key) ? undefined : val); } catch { continue; }
    try { localStorage.setItem('am_' + k, j); }
    catch { if (api.makeRoom(j.length * 2 + 200000)) try { localStorage.setItem('am_' + k, j); } catch {} }
  }
};
const S = (k, v) => { sPending.set(k, v); if (!sTimer) sTimer = setTimeout(flushS, 0); };
addEventListener('pagehide', flushS);
const st = { fav: LA('fav'), recent: LA('recent'), pl: LO('pl'), hist: LA('hist'), ap: LO('ap'), queue: [], idx: -1, shuf: false, rep: 0, view: 'home', arg: null, tab: 'home', stack: [], open: null, q: '', err: '', ext: false, fails: 0, mood: 'all', src: '', sleep: 0, sleepMin: 0 };
const au = new Audio(); au.preload = 'none';
const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
const auNext = isIOS ? null : (() => { const a = new Audio(); a.preload = 'metadata'; return a; })();
const lists = {}, labels = {}, byId = new Map(), mixReg = new Map();
const dl = { q: [], busy: false, cur: null, done: 0, total: 0, fail: 0, pct: 0, stop: false };
let rtok = 0;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = s => isFinite(s) && s > 0 ? Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0') : '0:00';
const mb = n => n >= 1e9 ? (n / 1e9).toFixed(1) + ' GB' : Math.max(1, Math.round(n / 1e6)) + ' MB';
const isFav = t => st.fav.some(x => x.id === t.id);
const isCur = t => st.queue[st.idx]?.id === t.id;
let tt; const toast = m => { let e = $('#toast'); if (!e) { e = document.createElement('div'); e.id = 'toast'; document.body.append(e); } e.textContent = m; e.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('show'), 2600); };

/* ---------- colors: burgundy, black and wine tones only ---------- */
const PAL = [['#6B1A33', '#2B0A15'], ['#45121F', '#190509'], ['#8E1B3D', '#3A0A18'], ['#2E2E33', '#0F0F11'], ['#5A1530', '#220810'], ['#7A2A45', '#2A0E18'], ['#4A1426', '#1A0610']];
const hue = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 997; return h; };
const grad = s => PAL[hue(s) % PAL.length], pcol = s => grad(s)[0];
const initial = s => (String(s || '').trim().match(/[\p{L}\p{N}]/u) || ['♪'])[0].toUpperCase();

/* ---------- icons ---------- */
const P = {
  home: '<path d="M3.5 10.5 12 3.5l8.5 7V20a1 1 0 0 1-1 1H15v-6H9v6H4.5a1 1 0 0 1-1-1z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  library: '<path d="M4.5 4v16M9.5 4v16M14.5 5.5l4.5 14"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  list: '<path d="M4 7h11M4 12h11M4 17h6"/><circle cx="18" cy="16" r="2.5"/><path d="M20.5 16V8"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
  back: '<path d="m15 5-7 7 7 7"/>', fwd: '<path d="m9 5 7 7-7 7"/>', down: '<path d="m6 9 6 6 6-6"/>',
  shuf: '<path d="M16 4h4v4M4 20 20 4M20 16v4h-4M15 15l5 5M4 4l5 5"/>',
  rep: '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>',
  vol: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/>', mute: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="m17 9 4 6M21 9l-4 6"/>',
  play: '<path d="M7 4.5v15l13-7.5z"/>', pause: '<rect x="6" y="4.5" width="4" height="15" rx="1"/><rect x="14" y="4.5" width="4" height="15" rx="1"/>',
  next: '<path d="M5 5v14l11-7z"/><rect x="17" y="5" width="2.5" height="14" rx="1"/>', prev: '<path d="M19 5v14L8 12z"/><rect x="4.5" y="5" width="2.5" height="14" rx="1"/>',
  dots: '<circle cx="5.5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="18.5" cy="12" r="1.4"/>',
  download: '<path d="M12 4v11m0 0 4-4m-4 4-4-4M5 20h14"/>', dlok: '<circle cx="12" cy="12" r="9"/><path d="m8 12.5 3 3 5-6"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  share: '<path d="M12 15V4M8 8l4-4 4 4M5 13v6a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-6"/>',
  infinity: '<path d="M7.5 8a4 4 0 1 0 0 8c3 0 6-8 9-8a4 4 0 1 1 0 8c-3 0-6-8-9-8z"/>',
  trash: '<path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13"/>',
  sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
  queueadd: '<path d="M4 7h11M4 12h7M4 17h7M17 14v6M14 17h6"/>',
  rain: '<path d="M7 15a4.5 4.5 0 1 1 .9-8.9 5.5 5.5 0 0 1 10.6 2A3.5 3.5 0 0 1 18 15zM9 18l-1 2M13 18l-1 2M17 18l-1 2"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>',
  flame: '<path d="M12 3s5 4 5 9a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-8z"/>',
  disc: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/>',
  wifioff: '<path d="M3 3l18 18M8.5 16.5a5 5 0 0 1 7 0M5 12.5a10 10 0 0 1 3-2M12 20h.01M19 12.5a10 10 0 0 0-8-3"/>'
};
P.heartF = P.heart; P.rep1 = P.rep + '<path d="M11 10.5l1.2-1v6" stroke-width="1.6"/>';
const FILLED = new Set(['play', 'pause', 'next', 'prev', 'heartF', 'dots']);
const ic = n => `<svg viewBox="0 0 24 24" class="ic${FILLED.has(n) ? ' f' : ''}" aria-hidden="true">${P[n]}</svg>`;
$('#hs').innerHTML = ic('search');

/* ---------- building blocks ---------- */
const itAttr = (type, title, artist) => `data-ut="${type}" data-ui="${esc(title)}" data-ua="${esc(artist || '')}"`;
// one picture: the iTunes one if we already know it, else the site's own (it is swapped for the iTunes one when it scrolls into view)
const pic = (type, title, artist, cover, n, cls = '', hint = '') => {
  const c = api.peekArt(type, title, artist) || (api.isIt(cover) ? cover : ''); if (!c) return ''; // ONE picture source: Deezer. No picture yet = colored tile that is filled when seen
  return `<img class="fi${cls ? ' ' + cls : ''}" src="${esc(api.sz(c, n))}" alt="" decoding="async" loading="lazy" referrerpolicy="no-referrer">`;
};
const phU = (type, title, artist, n, cls, seed, txt, hint = '') => `<div class="ph${cls ? ' ' + cls : ''}" style="--p:${pcol(seed)}" ${itAttr(type, title, artist)}${hint ? ` data-uh="${esc(hint)}"` : ''} data-us="${n}" data-cls="${cls}">${initial(txt)}</div>`;
const art = t => {
  const c = api.peekArt('song', t.title, t.artist) || (api.isIt(t.cover) ? t.cover : ''); t.cover = c;
  const af = !c && t.artist ? api.peekArt('artist', '', t.artist) : ''; // no song cover: the artist's photo, and the real cover is still looked for
  if (af) return `<img class="fi" src="${esc(api.sz(af, 250))}" alt="" decoding="async" loading="lazy" referrerpolicy="no-referrer" ${itAttr('song', t.title, t.artist)} data-uid="${t.id}" data-us="250">`;
  return c ? `<img class="fi" src="${esc(api.sz(c, 250))}" alt="" decoding="async" loading="lazy" referrerpolicy="no-referrer">`
    : `<div class="ph" style="--p:${pcol(t.title)}" data-lz="${t.id}">${initial(t.title)}</div>`;
};
const av = (a, ring) => { const h = api.peekArtistHint(a.id); return `<div class="av${ring ? ' loved' : ''}" data-act="artist" data-id="${a.id}">${pic('artist', '', a.name, a.cover, 200, 'c') || `<div class="ph c" style="--p:${pcol(a.name)}" data-az="${a.id}" data-nm="${esc(a.name)}"${h ? ` data-uh="${esc(h)}"` : ''} data-cls="c">${initial(a.name)}</div>`}<span>${esc(a.name)}</span></div>`; };
const avf = n => `<div class="av" data-act="fartist" data-n="${esc(n)}">${pic('artist', '', n, '', 200, 'c') || `<div class="ph c" style="--p:${pcol(n)}" data-fz="${esc(n)}" data-cls="c">${initial(n)}</div>`}<span>${esc(n)}</span></div>`;
const ac = a => `<div class="ac" data-act="album" data-id="${a.id}">${pic('album', a.title, a.artist, a.cover, 300) || phU('album', a.title, a.artist, 300, '', a.title, a.title)}<b>${esc(a.title)}</b><small>${esc([a.year, a.artist].filter(Boolean).join(' · '))}</small></div>`;
const mixCard = s => { // Made for you mixes: photos of the singers inside; moods: their own fixed artwork (mood-<key>.webp)
  mixReg.set(s.key, s); const g = grad(s.key), w = s.who || [], who = w.length >= 4 ? w.slice(0, 4) : w.length >= 2 ? w.slice(0, 2) : w;
  const pics = who.length ? who.map(n => pic('artist', '', n, '', 250) || phU('artist', '', n, 250, '', n, '')).join('') : `<img class="fi" src="mood-${esc(s.key)}.webp" alt="" loading="lazy" decoding="async">`;
  return `<div class="mc" data-act="mixopen" data-k="${esc(s.key)}" style="--c1:${g[0]};--c2:${g[1]}"><div class="mcp n${who.length || 1}">${pics}</div><b>${esc(s.title)}</b></div>`;
};
const heroCard = (s, badge) => { mixReg.set(s.key, s); const g = grad(s.key); return `<div class="hero2" data-act="mixopen" data-k="${esc(s.key)}" style="--c1:${g[0]};--c2:${g[1]}"><span class="badge">${ic('sparkle')}${esc(badge)}</span><h2>${esc(s.title)}</h2><p>${esc(s.sub || '')}</p><div class="hact"><button class="pbtn" data-act="mixplay" data-k="${esc(s.key)}" aria-label="Play">${ic('play')}</button><button class="sbtn" data-act="mixshuf" data-k="${esc(s.key)}" aria-label="Shuffle">${ic('shuf')}</button><span class="cnt">About 40 songs</span></div></div>`; };
const whoOf = t => t.artistId ? `<span class="lnk" data-act="artist" data-id="${t.artistId}">${esc(t.artist)}</span>` : t.fa ? `<span class="lnk" data-act="fartist" data-n="${esc(t.fa)}">${esc(t.artist)}</span>` : esc(t.artist);
const smallOf = t => (off.has(t.id) ? `<i class="dlm">${ic('dlok')}</i>` : '') + [t.artist ? whoOf(t) : '', t.album ? esc(t.album) : ''].filter(Boolean).join(' · ');
const row = (t, c, i, o) => {
  const a = `data-c="${esc(c)}" data-i="${i}"`, f = isFav(t);
  return `<div class="row${isCur(t) ? ' cur' : ''}" data-id="${t.id}">${o.num ? `<span class="n">${i + 1}</span>` : ''}${art(t)}<div class="m" data-act="play" ${a}><b>${esc(t.title)}</b><small${t.artist ? '' : ' class="noa"'}>${smallOf(t)}</small></div><span class="eq" aria-hidden="true"><i></i><i></i><i></i></span><button data-act="fav" ${a} class="${f ? 'on' : ''}" aria-label="Favorite">${ic(f ? 'heartF' : 'heart')}</button><button data-act="more" ${a} aria-label="More">${ic('dots')}</button></div>`;
};
const PAGE = 120, moreO = {}; // long lists (hundreds of songs) draw 120 rows first, the rest as you scroll
const list = (a, c, o = {}) => {
  lists[c] = a; labels[c] = o.label || ''; moreO[c] = o; a.forEach(t => byId.set(String(t.id), t));
  if (!a.length) return `<p class="e">${o.empty || 'Nothing here yet. Tap the heart next to any song to save it.'}</p>`;
  return a.slice(0, PAGE).map((t, i) => row(t, c, i, o)).join('') + (a.length > PAGE ? `<div class="more" data-more="${esc(c)}" data-n="${PAGE}"></div>` : '');
};
const chip = n => `<button class="chip" data-act="q" data-q="${esc(n)}">${esc(n)}</button>`;
const backBar = () => `<button class="chip" data-act="goback">${ic('back')}Back</button>`;
const acts = (c, extra = '') => `<div class="acts"><button class="big" data-act="playall" data-c="${esc(c)}" aria-label="Play all">${ic('play')}</button><button class="chip" data-act="shufall" data-c="${esc(c)}">${ic('shuf')}Shuffle</button><button class="chip" data-act="dlall" data-c="${esc(c)}">${ic('download')}Download</button>${extra}</div>`;
const tracksOf = metas => metas.map(m => ({ id: m.id, title: m.title, artist: m.artist, artistId: m.artistId, album: m.album, duration: m.duration, plays: 0, cover: '', mp3: null }));

// covers and artist photos load only when they scroll into view (LIFO queue, zero layout reflow)
let lzBusy = 0; const lzQ = [];
const lzPump = () => {
  while (lzBusy < 5 && lzQ.length) {
    const [f, n] = lzQ.pop();
    if (!n.isConnected) continue;
    lzBusy++; Promise.resolve().then(f).catch(() => {}).finally(() => { lzBusy--; lzPump(); });
  }
};
const lzRun = (f, n) => {
  if (lzQ.length > 24) {
    const dropped = lzQ.splice(0, lzQ.length - 24);
    for (const [, old] of dropped) if (old.isConnected) io.observe(old);
  }
  lzQ.push([f, n]); lzPump();
};
// a song's picture: iTunes first, then the site's own (its page also tells who sings it when the list did not)
async function coverFor(t) {
  if (!t.artist && t.src !== 'mp3pm') await api.resolve(t).catch(() => {});
  const u = await api.itArt('song', t.title, t.artist);
  if (u) { t.cover = u; return u; }
  return t.artist ? await api.itArt('artist', '', t.artist, t.title) : ''; // no cover for this song: the artist's own photo
}
const io = new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting) return; const n = e.target; io.unobserve(n);
  const D = n.dataset, online = navigator.onLine;
  const swap = u => { if (!u || !n.isConnected) return; const im = new Image(); im.referrerPolicy = 'no-referrer'; im.alt = ''; im.decoding = 'async'; im.className = 'fi' + (D.cls ? ' ' + D.cls : ''); im.onload = () => im.classList.add('rdy'); im.src = u; n.replaceWith(im); };
  if (D.ut) { // has a picture (or a colored tile) that iTunes can improve
    if (!online || (D.uid && off.hasCover(D.uid))) return;
    lzRun(() => api.itArt(D.ut, D.ui, D.ua, D.uh || '').then(u => {
      if (!u || !n.isConnected) return;
      if (D.uid) { const t = byId.get(D.uid); if (t) t.cover = u; }
      const want = api.sz(u, +D.us || 250);
      if (n.tagName === 'IMG') { const im = new Image(); im.referrerPolicy = 'no-referrer'; im.onload = () => { if (n.isConnected) { n.src = want; delete n.dataset.ut; } }; im.src = want; } else swap(want);
    }).catch(() => {}), n);
  } else if (D.lz) {
    const t = byId.get(D.lz);
    if (t && off.hasCover(t.id)) off.coverURL(t.id).then(swap).catch(() => {}); // downloaded: cover comes from the phone, no internet
    else if (t && online) lzRun(() => coverFor(t).then(u => { swap(api.sz(u, 200)); fillWho(t); }).catch(() => {}), n);
  } else if (D.az && online) lzRun(() => (async () => {
    let u = await api.itArt('artist', '', D.nm || '', D.uh || '');
    if (!u && +D.az) {
      const songs = await api.artistSongs(+D.az).catch(() => []);
      const hint = songs.slice(0, 4).map(s => s.title).filter(Boolean).join('|');
      if (hint) u = await api.itArt('artist', '', D.nm || '', hint);
    }
    if (u) swap(api.sz(u, 250));
  })().catch(() => {}), n);
  else if (D.fz && online) lzRun(() => (async () => { const u = await api.itArt('artist', '', D.fz); if (u) return swap(api.sz(u, 250)); const p = (await api.foreignInfo(D.fz)).picture; if (api.isIt(p)) swap(api.sz(p, 250)); })().catch(() => {}), n);
}), { rootMargin: '250px' });
// the rest of a long list is added when you get near the end
const mo = new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting) return; const n = e.target; mo.unobserve(n); if (!n.isConnected) return;
  const c = n.dataset.more, a = lists[c] || [], i0 = +n.dataset.n, end = Math.min(a.length, i0 + PAGE);
  n.insertAdjacentHTML('beforebegin', a.slice(i0, end).map((t, k) => row(t, c, i0 + k, moreO[c] || {})).join(''));
  if (end >= a.length) n.remove(); else { n.dataset.n = end; mo.observe(n); }
}), { rootMargin: '900px' });
const fillWho = t => { // a song row that had no artist gets it as soon as the song page has been read
  if (!t.artist) return;
  document.querySelectorAll(`.row[data-id="${t.id}"] .m small.noa`).forEach(n => { n.classList.remove('noa'); n.innerHTML = smallOf(t); });
  document.querySelectorAll(`.q[data-id="${t.id}"] .qm small`).forEach(n => { n.textContent = t.artist; });
};
const PH = '.ph[data-lz],.ph[data-az],.ph[data-fz],.ph[data-ut],img[data-ut]';
const watch = n => { if (n.matches(PH)) { if (!n.__o) { n.__o = 1; io.observe(n); } } else if (n.matches('.more')) { if (!n.__m) { n.__m = 1; mo.observe(n); } } };
const lazy = ms => ms.forEach(m => m.addedNodes.forEach(n => { // only look at what was just added, not the whole page
  if (n.nodeType !== 1) return; watch(n); n.querySelectorAll(PH + ',.more').forEach(watch);
}));
new MutationObserver(lazy).observe(el, { childList: true, subtree: true });
new MutationObserver(lazy).observe($('#full'), { childList: true, subtree: true }); // queue thumbnails in the full player
document.addEventListener('load', e => { const n = e.target; if (n && n.tagName === 'IMG' && n.classList.contains('fi')) n.classList.add('rdy'); }, true); // pictures fade in when they arrive
document.addEventListener('error', e => { // a picture that can't load (offline) becomes a colored tile
  const n = e.target; if (!n || n.tagName !== 'IMG' || n.dataset.bad) return; n.dataset.bad = 1;
  const d = document.createElement('div'); d.className = 'ph' + (n.className ? ' ' + n.className : ''); d.style.setProperty('--p', pcol(n.src)); d.textContent = '♪'; n.replaceWith(d);
}, true);

/* ---------- downloads (offline) ---------- */
function drawDl() {
  const b = $('#dlbar'); b.hidden = !dl.busy; if (!dl.busy) return;
  b.innerHTML = `<i style="width:${Math.round(((dl.done + dl.pct) / Math.max(1, dl.total)) * 100)}%"></i><span>${ic('download')}Downloading ${Math.min(dl.done + 1, dl.total)} of ${dl.total}</span><button data-act="dlstop" aria-label="Stop downloads">${ic('x')}</button>`;
}
function markDl(id) { document.querySelectorAll(`.row[data-id="${id}"] .m small`).forEach(s => { if (!s.querySelector('.dlm')) s.insertAdjacentHTML('afterbegin', `<i class="dlm">${ic('dlok')}</i>`); }); }
function unmarkDl(id) { document.querySelectorAll(`.row[data-id="${id}"] .dlm`).forEach(n => n.remove()); }
function enqueue(tracks) {
  if (!navigator.onLine) return toast('You’re offline. Connect to the internet to download songs.');
  const add = tracks.filter(t => !off.has(t.id) && dl.cur?.id !== t.id && !dl.q.some(x => x.id === t.id));
  if (!add.length) return toast(tracks.length ? 'Already downloaded' : 'Nothing to download');
  dl.q.push(...add); dl.total += add.length; off.persist(); drawDl(); toast(`Downloading ${add.length} song${add.length > 1 ? 's' : ''}…`);
  if (!dl.busy) runDl();
}
async function runDl() {
  dl.busy = true; dl.stop = false;
  while (dl.q.length && !dl.stop) {
    const t = dl.cur = dl.q.shift(); dl.pct = 0; drawDl();
    try { if (!api.isIt(t.cover)) t.cover = await api.itArt('song', t.title, t.artist).catch(() => '') || (t.artist ? await api.itArt('artist', '', t.artist, t.title).catch(() => '') : '') || ''; await off.save(t, p => { dl.pct = p; drawDl(); }); dl.done++; markDl(t.id); }
    catch (e) { dl.fail++; if (/quota|storage/i.test(e.name + e.message)) { toast('Your phone storage is full'); dl.q.length = 0; } }
  }
  const msg = dl.stop ? 'Downloads stopped' : dl.done ? `Downloaded ${dl.done} song${dl.done > 1 ? 's' : ''}${dl.fail ? ' (' + dl.fail + ' failed)' : ''}. Ready offline.` : 'Download failed. Check your connection and try again.';
  Object.assign(dl, { q: [], cur: null, busy: false, done: 0, total: 0, fail: 0, pct: 0, stop: false }); drawDl(); toast(msg);
  if (st.view === 'downloads') go('downloads', null, { back: 1, y: scrollY });
}

/* ---------- bottom sheet (song menu) ---------- */
let sheetT = null, sheetC = '', sheetI = 0;
function openSheet(t, c, i) {
  sheetT = t; sheetC = c; sheetI = +i;
  const has = off.has(t.id), busy = dl.cur?.id === t.id || dl.q.some(x => x.id === t.id);
  const item = (a, icn, label, sub) => `<button class="si" data-act="sheetact" data-a="${a}">${ic(icn)}<span>${label}${sub ? `<small>${sub}</small>` : ''}</span></button>`;
  $('#sheet').innerHTML = `<div class="scrim" data-act="sclose"></div><div class="panel"><div class="shead">${art(t)}<div><b>${esc(t.title)}</b><small>${esc(t.artist)}</small></div></div>`
    + item('dl', has ? 'dlok' : 'download', has ? 'Downloaded · tap to remove' : busy ? 'Downloading…' : 'Download for offline', has ? 'Plays without internet' : 'Listen without internet')
    + item('pl', 'plus', 'Add to playlist') + item('next', 'queueadd', 'Play next') + item('queue', 'list', 'Add to queue')
    + (t.artistId ? item('artist', 'user', 'Go to artist', esc(t.artist)) : t.fa ? item('fartist', 'user', 'Go to artist', esc(t.artist)) : '') + item('share', 'share', 'Share')
    + (sheetC.startsWith('pl:') ? item('rm', 'x', 'Remove from this playlist') : '') + '</div>';
  const s = $('#sheet'); s.hidden = false; requestAnimationFrame(() => s.classList.add('open'));
}
const closeSheet = () => { const s = $('#sheet'); s.classList.remove('open'); setTimeout(() => { if (!s.classList.contains('open')) s.hidden = true; }, 230); };
const plCover = n => { // playlist cover: 2x2 mosaic of its songs' covers, one cover, or a colored tile
  const cs = (st.pl[n] || []).map(x => api.peekArt('song', x.title, x.artist) || (api.isIt(x.cover) ? x.cover : '')).filter(Boolean);
  if (cs.length >= 4) return `<div class="mos">${cs.slice(0, 4).map(c => `<img src="${esc(api.sz(c, 200))}" alt="" referrerpolicy="no-referrer">`).join('')}</div>`;
  if (cs.length) return `<img src="${esc(api.sz(cs[0], 200))}" alt="" referrerpolicy="no-referrer">`;
  return `<div class="ph" style="--p:${pcol(n)}">${ic('list')}</div>`;
};
function plAdd(k, t) {
  st.pl[k] = st.pl[k] || [];
  if (st.pl[k].some(x => x.id === t.id)) return toast('Already in ' + k);
  st.pl[k].push(t); S('pl', st.pl); toast('Added to ' + k);
}
function openPicker(t) { // pick a playlist, or type a name to make a new one (t = null: just make a new one)
  sheetT = t;
  const names = Object.keys(st.pl), cnt = n => st.pl[n].length + ' song' + (st.pl[n].length === 1 ? '' : 's');
  $('#sheet').innerHTML = `<div class="scrim" data-act="sclose"></div><div class="panel">`
    + (t ? `<div class="shead">${art(t)}<div><b>Add to playlist</b><small>${esc(t.title)}</small></div></div>` : '<div class="shead"><div><b>New playlist</b></div></div>')
    + `<div class="pnew"><input id="pln" type="text" dir="auto" maxlength="40" placeholder="Playlist name" autocomplete="off" enterkeyhint="done"><button class="chip" data-act="plcreate">${ic('plus')}${t ? 'Create and add' : 'Create'}</button></div>`
    + names.map(n => { const has = t && st.pl[n].some(x => x.id === t.id); return `<button class="si" data-act="pladd" data-n="${esc(n)}"><span class="plt">${plCover(n)}</span><span>${esc(n)}<small>${cnt(n)}${has ? ' · already added' : ''}</small></span>${has ? ic('check') : ''}</button>`; }).join('') + '</div>';
  const sh = $('#sheet'); sh.hidden = false; requestAnimationFrame(() => sh.classList.add('open'));
}
function queueAdd(t, next) {
  if (!st.queue.length) { play([t], 0, 'Your queue'); return; }
  if (next) st.queue.splice(st.idx + 1, 0, t); else st.queue.push(t);
  toast(next ? 'Playing next' : 'Added to queue'); if (!$('#full').hidden) drawP();
}
async function share(t) {
  const d = { title: t.title, text: `${t.title} — ${t.artist} on BODO`, url: location.origin };
  try { if (navigator.share) await navigator.share(d); else { await navigator.clipboard.writeText(`${d.text} ${d.url}`); toast('Link copied'); } } catch {}
}
function toggleFav(t) { st.fav = isFav(t) ? st.fav.filter(x => x.id !== t.id) : [t, ...st.fav]; S('fav', st.fav); }

/* ---------- sleep timer ---------- */
let sleepT = 0;
const sleepLeft = () => st.sleep ? Math.max(1, Math.ceil((st.sleep - Date.now()) / 6e4)) : 0;
function cycleSleep() {
  const o = [0, 15, 30, 60]; st.sleepMin = o[(o.indexOf(st.sleepMin) + 1) % o.length]; clearTimeout(sleepT);
  st.sleep = st.sleepMin ? Date.now() + st.sleepMin * 6e4 : 0;
  if (st.sleepMin) sleepT = setTimeout(sleepEnd, st.sleepMin * 6e4);
  toast(st.sleepMin ? `Music will stop in ${st.sleepMin} minutes` : 'Sleep timer off'); drawP();
}
function sleepEnd() { if (!st.sleep) return; st.sleep = 0; st.sleepMin = 0; au.pause(); toast('Sleep timer ended. Good night'); drawP(); }
setInterval(() => { if (st.sleep && Date.now() >= st.sleep) sleepEnd(); else if (st.sleep && !$('#full').hidden) drawP(); }, 30000);

/* ---------- search ---------- */
let tok = 0, searchCtl = null;
async function run(q) {
  const r = $('#res'), n = ++tok; if (!r) return;
  if (searchCtl) { searchCtl.abort(); searchCtl = null; }
  if (q.length < 2) { r.innerHTML = '<h2>Browse all</h2><div class="bgrid">' + api.MOODS.map(mixCard).join('') + '</div>'; return; }
  if (!navigator.onLine) { r.innerHTML = `<div class="offb">${ic('wifioff')}<span>Search needs internet. Your downloads still play offline.</span></div>`; return; }
  const ctl = searchCtl = new AbortController();
  const paint = (x, final) => {
    if (n !== tok || !$('#res') || !x) return;
    const top = x.topArtist || null;
    const artists = Array.isArray(x.artists) ? x.artists : [];
    const songs = Array.isArray(x.songs) ? x.songs : [];
    const albums = Array.isArray(x.albums) ? x.albums : [];
    const popular = Array.isArray(x.popular) ? x.popular : [];
    const latest = Array.isArray(x.latest) ? x.latest : [];
    const foreign = Array.isArray(x.foreign) ? x.foreign : [];
    const fa = Array.isArray(x.fa) ? x.fa : [];
    const any = top || x.best || fa.length || artists.length || songs.length || foreign.length;
    const topHint = [...popular, ...latest].slice(0, 4).map(s => s?.title).filter(Boolean).join('|');
    const topName = top?.name || '', topId = top?.id || 0, topCount = top?.count || popular.length;
    $('#res').innerHTML = (top ? `<div class="trc" data-act="artist" data-id="${topId}">${pic('artist', '', topName, top.cover, 200, 'c') || phU('artist', '', topName, 200, 'c', topName, topName, topHint)}<div><b>${esc(topName)}</b><small>Artist · ${topCount} songs · all songs and albums</small></div>${ic('fwd')}</div>` : '')
      + (fa.length ? '<h2>International artists</h2><div class="hs">' + fa.map(avf).join('') + '</div>' : '')
      + (x.best ? '<h2>Best match</h2>' + list([x.best], 'sb', { label: 'Best match' }) + (lists.sb = [x.best, ...(Array.isArray(x.alts) ? x.alts : [])], '') : '')
      + (popular.length ? '<h2>Popular songs</h2>' + list(popular, 'sp', { label: topName }) + (topId ? `<button class="chip" data-act="artist" data-id="${topId}">See all ${topCount} songs</button>` : '') : '')
      + (latest.length ? '<h2>Latest releases</h2>' + list(latest, 'sl', { label: topName }) : '')
      + (artists.length > 1 || (artists.length && !top) ? '<h2>Artists</h2><div class="hs">' + artists.map(a => av(a)).join('') + '</div>' : '')
      + (songs.length ? '<h2>' + (top ? 'More songs' : 'Songs') + '</h2>' + list(songs, 's', { label: 'Search results' }) : '')
      + (foreign.length ? '<h2>International</h2>' + list(foreign, 'sf', { label: 'International' }) : '')
      + (albums.length ? '<h2>Albums</h2><div class="hs">' + albums.map(ac).join('') + '</div>' : '')
      + (final ? (any ? '' : `<p class="e">No results for “${esc(q)}”. Try different words.</p>`) : '<p class="ld">Searching…</p>');
  };
  try {
    const instant = api.localSearch(q);
    if (instant) paint(instant, false); else r.innerHTML = '<p class="ld">Searching…</p>';
  } catch { r.innerHTML = '<p class="ld">Searching…</p>'; }
  let x;
  try {
    x = await api.search(q, p => { try { paint(p, false); } catch {} }, ctl.signal);
  } catch (e) {
    if (e?.name === 'AbortError') return;
    if (n === tok && $('#res')) $('#res').innerHTML = '<p class="er">Couldn’t reach the music source. Check your connection and try again.</p>';
    return;
  }
  if (n === tok) {
    try { paint(x, true); }
    catch { if ($('#res')) $('#res').innerHTML = '<p class="er">Couldn’t display results. Try searching again.</p>'; }
  }
}
const ch = () => { const c = $('#ch'); if (c) c.innerHTML = st.hist.filter(h => String(h).includes($('#q')?.value || '')).slice(0, 8).map(chip).join(''); };
const topIds = () => [...new Set([...Object.entries(st.ap || {}).sort((a, b) => b[1] - a[1]).map(([k]) => +k), ...st.fav.map(f => f?.artistId).filter(Boolean)])];

const warmTop = l => {
  if (!navigator.onLine || !l || !l.length) return;
  setTimeout(() => {
    const first = l[0];
    if (first && !off.has(first.id) && !api.ready(first)) api.resolve(first).catch(() => {});
  }, 220);
};
/* ---------- views ---------- */
const MOOD_CHIPS = [['all', 'All', ''], ['yours', 'Your Sound', 'sparkle'], ['romantic', 'Romantic', 'heart'], ['sad', 'Sad', 'rain'], ['rap', 'Rap', 'mic'], ['chill', 'Chill', 'moon'], ['party', 'Party', 'flame'], ['golden', 'Classics', 'disc']];
const V = {
  home() {
    const offline = !navigator.onLine, rc = st.recent.slice(0, 6); lists.rc = rc; labels.rc = 'Recently played'; rc.forEach(t => byId.set(String(t.id), t));
    const inst = window.__bip && !matchMedia('(display-mode: standalone)').matches ? `<button class="chip gold" data-act="install">${ic('download')}Install BODO on your phone</button>` : '';
    const head = `<div class="hello"><h2>What are we playing?</h2>${inst ? '<div class="inst">' + inst + '</div>' : ''}</div><div class="moods">${MOOD_CHIPS.map(([k, l, i]) => `<button class="mchip${st.mood === k ? ' on' : ''}" data-act="mood" data-k="${k}">${i ? ic(i) : ''}${l}</button>`).join('')}</div>`;
        const grid = rc.length ? '<div class="grid">' + rc.map((t, i) => `<div class="gc" data-act="play" data-c="rc" data-i="${i}">${art(t)}<b>${esc(t.title)}</b></div>`).join('') + '</div>' : '';
    if (offline) {
      const d = tracksOf(off.all());
      el.innerHTML = head + `<div class="offb">${ic('wifioff')}<span>You’re offline. Your downloaded songs are ready below.</span></div>` + (d.length ? '<h2>Downloaded</h2>' + list(d, 'dv', { label: 'Downloads' }) : '<p class="e">No downloads yet. Download songs while you have internet and they’ll play here without it.</p>') + (grid ? '<h2>Recently played</h2>' + grid : '');
      return;
    }
    const k = rtok, ok = () => k === rtok && st.view === 'home';
    if (st.mood !== 'all') {
      const m = api.MOODS.find(x => x.key === st.mood) || api.MOODS[0];
      el.innerHTML = head + heroCard(m, 'Mood mix') + '<div id="ml"><p class="ld">Building your mix…</p></div>';
      api.buildMix(m).then(l => { if (ok() && $('#ml')) { $('#ml').innerHTML = list(l, 'mx', { label: m.title }); warmTop(l); } }).catch(() => { if (ok() && $('#ml')) $('#ml').innerHTML = '<p class="er">Couldn’t build this mix. Check your connection.</p>'; });
      return;
    }
    el.innerHTML = head + '<div id="hr"><div class="hero2 sk"></div></div>' + grid + '<div id="t10"></div><div id="pa"></div><div id="fa"></div><div id="mx"></div><h2>Moods and genres</h2><div class="hs">' + api.MOODS.map(mixCard).join('') + '</div><div id="na"></div>' + (st.fav.length ? '<h2>Your favorites</h2>' + list(st.fav.slice(0, 3), 'hf', { label: 'Favorites' }) : '');
    $('#fa').innerHTML = '<h2>International artists</h2><div class="hs">' + api.FOREIGN_ARTISTS.map(avf).join('') + '</div>';
    api.mixSpecs(topIds()).then(sp => { if (!ok()) return; const arr = Array.isArray(sp) ? sp : []; const first = arr[0] || api.MOODS[0]; $('#hr').innerHTML = heroCard(first, 'Made for you · refreshed today'); if (arr.length > 1) $('#mx').innerHTML = '<h2>Made for you</h2><div class="hs">' + arr.slice(1).map(mixCard).join('') + '</div>'; })
      .catch(() => { if (ok()) $('#hr').innerHTML = heroCard(api.MOODS[0], 'Mood mix'); });
    api.home().then(h => { if (!ok()) return; const hs = Array.isArray(h?.songs) ? h.songs : [], ha = Array.isArray(h?.albums) ? h.albums : []; const top = api.dedupe(hs).slice(0, 10); if (top.length) { $('#t10').innerHTML = '<h2>Top 10 today</h2>' + list(top, 't10', { num: true, label: 'Top 10 today' }); warmTop(top); } if (ha.length) $('#na').innerHTML = '<h2>New albums</h2><div class="hs">' + ha.slice(0, 10).map(ac).join('') + '</div>'; })
      .catch(() => { if (ok()) $('#t10').innerHTML = '<p class="er">Couldn’t load songs. Check your connection.</p>'; });
    Promise.all([api.directory().catch(() => []), api.tasteIds().catch(() => [])]).then(([dRaw, tRaw]) => {
      const d = Array.isArray(dRaw) ? dRaw : [], T = Array.isArray(tRaw) ? tRaw : [];
      if (!ok() || (!d.length && !T.length)) return; const by = new Map([...d, ...T].map(a => [a.id, a]));
      let arts = topIds().map(id => by.get(id)).filter(Boolean).slice(0, 10); const loved = arts.length;
      if (arts.length < 12) arts = arts.concat(T.filter(a => !arts.some(x => x.id === a.id)).slice(0, 14)).slice(0, 14); // your own top artists first
      if (arts.length < 8) arts = arts.concat(d.slice(0, 14).filter(a => !arts.some(x => x.id === a.id))).slice(0, 12);
      $('#pa').innerHTML = `<h2>${loved || T.length ? 'Artists you love' : 'Popular artists'}</h2><div class="hs">` + arts.map((a, i) => av(a, i < loved)).join('') + '</div>';
    }).catch(() => {});
  },
  search() { el.innerHTML = `<h2 class="g">Search</h2><input id="q" type="search" dir="auto" placeholder="Artists, songs or albums" value="${esc(st.q)}" enterkeyhint="search" autocomplete="off"><div class="chips" id="ch"></div><div id="res"></div>`; ch(); run(st.q).catch(() => {}); },
  async artist(id) {
    el.innerHTML = backBar() + '<p class="ld">Loading…</p>'; const k = rtok;
    try {
      const a = await api.artist(id); if (k !== rtok) return;
      const songs = Array.isArray(a?.songs) ? a.songs : [], albums = Array.isArray(a?.albums) ? a.albums : [];
      const pop = api.rankPool(songs.slice().sort((x, y) => y.plays - x.plays), 'pop', 10), late = songs.slice().sort((x, y) => y.id - x.id).filter(s => !pop.some(p => p.id === s.id)).slice(0, 5);
      el.innerHTML = backBar() + `<div class="hero">${pic('artist', '', a.name, '', 500, 'c') || phU('artist', '', a.name, 500, 'c', a.name, a.name, songs.slice(0, 4).map(s => s.title).join('|'))}<div><small>ARTIST</small><h2>${esc(a.name)}</h2><small>${songs.length} songs${albums.length ? ' · ' + albums.length + ' albums' : ''}</small></div></div>`
        + acts('ar') + '<h2>Popular</h2>' + list(pop, 'ap', { label: a.name }) + (late.length ? '<h2>Latest releases</h2>' + list(late, 'al2', { label: a.name }) : '') + (albums.length ? '<h2>Albums</h2><div class="hs">' + albums.map(ac).join('') + '</div>' : '') + '<h2>All songs</h2>' + list(songs, 'ar', { label: a.name });
      warmTop(pop.length ? pop : songs);
    } catch { if (k === rtok) el.innerHTML = backBar() + '<p class="er">Couldn’t load this artist. Check your connection.</p>'; }
  },
  async fartist(name) {
    el.innerHTML = backBar() + '<p class="ld">Loading…</p>'; const k = rtok;
    try {
      const a = await api.foreignArtist(name); if (k !== rtok) return;
      el.innerHTML = backBar() + `<div class="hero">${pic('artist', '', a.name, '', 500, 'c') || phU('artist', '', a.name, 500, 'c', a.name, a.name)}<div><small>ARTIST</small><h2>${esc(a.name)}</h2><small>${a.songs.length} songs</small></div></div>`
        + (a.songs.length ? acts('fa') + '<h2>Popular</h2>' + list(a.songs.slice(0, 10), 'fp', { label: a.name }) + (a.songs.length > 10 ? '<h2>All songs</h2>' + list(a.songs, 'fa', { label: a.name }) : (lists.fa = a.songs, '')) : '<p class="e">Couldn’t find songs for this artist on the source right now.</p>');
      warmTop(a.songs);
    } catch { if (k === rtok) el.innerHTML = backBar() + '<p class="er">Couldn’t load this artist. Check your connection.</p>'; }
  },
  async album(id) {
    el.innerHTML = backBar() + '<p class="ld">Loading…</p>'; const k = rtok;
    try {
      const a = await api.album(id); if (k !== rtok) return;
      el.innerHTML = backBar() + `<div class="hero">${pic('album', a.title, a.artist, '', 500) || phU('album', a.title, a.artist, 500, '', a.title, a.title)}<div><small>ALBUM${a.year ? ' · ' + a.year : ''}</small><h2>${esc(a.title)}</h2>${a.artistId ? `<small class="lnk" data-act="artist" data-id="${a.artistId}">${esc(a.artist)}</small>` : `<small>${esc(a.artist)}</small>`}</div></div>` + acts('al') + list(a.songs, 'al', { label: a.title });
      warmTop(a.songs);
    } catch { if (k === rtok) el.innerHTML = backBar() + '<p class="er">Couldn’t load this album. Check your connection.</p>'; }
  },
  async mix(s) {
    const k = rtok, g = grad(s.key), hero = `<div class="mhero" style="--c1:${g[0]};--c2:${g[1]}"><small>MIX</small><h2>${esc(s.title)}</h2><small>${esc(s.sub || '')}</small></div>`;
    el.innerHTML = backBar() + hero + '<p class="ld">Building your mix…</p>';
    try {
      const l = await api.buildMix(s); if (k !== rtok) return;
      el.innerHTML = backBar() + hero + acts('mx', s.kind === 'new' ? '' : `<button class="chip" data-act="remix" data-k="${esc(s.key)}">${ic('sparkle')}Refresh</button>`) + (l.length ? list(l, 'mx', { label: s.title }) : '<p class="e">Couldn’t find songs for this mix right now.</p>');
      warmTop(l);
    } catch { if (k === rtok) el.innerHTML = backBar() + hero + '<p class="er">Couldn’t build this mix. Check your connection.</p>'; }
  },
  library() {
    el.innerHTML = `<h2 class="g">Your library</h2><div class="chips"><button class="chip" data-go="downloads">${ic('download')}Downloads (${off.all().length})</button><button class="chip" data-go="favorites">${ic('heart')}Favorites (${st.fav.length})</button><button class="chip" data-go="playlists">${ic('list')}Playlists (${Object.keys(st.pl).length})</button></div><h2>Recently played</h2>` + list(st.recent, 'rc', { label: 'Recently played' });
  },
  favorites() { el.innerHTML = '<h2 class="g">Favorites</h2>' + (st.fav.length ? acts('fv') : '') + list(st.fav, 'fv', { label: 'Favorites' }); },
  downloads() {
    const tr = tracksOf(off.all()), used = off.bytes(); // covers are filled in as rows scroll into view
    el.innerHTML = backBar() + `<h2 class="g">Downloads</h2><p class="sub">${tr.length} song${tr.length === 1 ? '' : 's'} · ${mb(used)} on this phone</p>`
      + (tr.length ? `<div class="acts"><button class="big" data-act="playall" data-c="dv" aria-label="Play all">${ic('play')}</button><button class="chip" data-act="shufall" data-c="dv">${ic('shuf')}Shuffle</button><button class="chip" data-act="rmalldl">${ic('trash')}Remove all</button></div>` : '')
      + list(tr, 'dv', { label: 'Downloads', empty: 'No downloads yet. Tap ⋯ on any song, then “Download for offline”.' });
  },
  playlists() {
    const n = st.open, secs = l => l.reduce((a, x) => a + (x.duration || 0), 0), dur = sec => !sec ? '' : ' · ' + (sec >= 3600 ? Math.floor(sec / 3600) + ' hr ' : '') + Math.round(sec % 3600 / 60) + ' min';
    if (n && st.pl[n]) el.innerHTML = `<div class="chips"><button class="chip" data-act="back">${ic('back')}Back</button><button class="chip" data-act="pldel" data-n="${esc(n)}">${ic('trash')}Delete playlist</button></div>`
      + `<div class="hero"><div class="plc">${plCover(n)}</div><div><small>Playlist</small><h2>${esc(n)}</h2><small>${st.pl[n].length} song${st.pl[n].length === 1 ? '' : 's'}${dur(secs(st.pl[n]))}</small></div></div>`
      + (st.pl[n].length ? acts('pl:' + n) : '') + list(st.pl[n], 'pl:' + n, { label: n, empty: 'This playlist is empty. Tap ⋯ on any song, then “Add to playlist”.' });
    else el.innerHTML = '<h2 class="g">Playlists</h2><button class="chip" data-act="plnew">' + ic('plus') + 'New playlist</button>' + (Object.keys(st.pl).map(k => `<div class="row" data-act="plopen" data-n="${esc(k)}">${plCover(k)}<div class="m"><b>${esc(k)}</b><small>${st.pl[k].length} song${st.pl[k].length === 1 ? '' : 's'}${dur(secs(st.pl[k]))}</small></div></div>`).join('') || '<p class="e">Create your first playlist, or tap ⋯ on any song and choose “Add to playlist”.</p>');
  }
};
const NAV = [['home', 'home', 'Home'], ['search', 'search', 'Search'], ['library', 'library', 'Library'], ['favorites', 'heart', 'Favorites'], ['playlists', 'list', 'Playlists']];
const NAVV = NAV.map(n => n[0]), SUBV = ['artist', 'fartist', 'album', 'mix', 'downloads'];
const renderNav = () => { $('#nav').innerHTML = NAV.map(([k, i, n]) => `<button data-go="${k}" class="${k === st.tab ? 'on' : ''}" aria-label="${n}">${ic(i)}</button>`).join(''); };
function go(v, arg, o = {}) {
  if (!o.back) { if (SUBV.includes(v)) st.stack.push({ v: st.view, a: st.arg, y: scrollY }); else st.stack = []; }
  st.view = v; st.arg = arg; st.open = null; rtok++;
  if (NAVV.includes(v)) st.tab = v; else if (v === 'downloads') st.tab = 'library';
  renderNav(); V[v](arg); el.classList.remove('enter'); void el.offsetWidth; el.classList.add('enter');
  if (o.y != null) requestAnimationFrame(() => scrollTo(0, o.y)); else scrollTo(0, 0);
}
const back = () => { const p = st.stack.pop(); if (p) go(p.v, p.a, { back: 1, y: p.y }); else go(st.tab || 'home'); };

/* ---------- lock screen / media session ---------- */
const ms = navigator.mediaSession;
let loading = false; // the next song is being fetched: the audio element still holds the OLD one
function setPos(duration, position) { // no known length: clear it, never keep the old song's time
  try { ms?.setPositionState?.(duration > 0 && isFinite(duration) ? { duration, playbackRate: au.playbackRate || 1, position: Math.max(0, Math.min(position, duration)) } : undefined); } catch {}
}
const syncPos = () => { if (!loading && !au.src.startsWith('data:') && au.duration > 0 && isFinite(au.duration)) setPos(au.duration, au.currentTime); };
['loadedmetadata', 'durationchange', 'playing', 'pause', 'seeked'].forEach(e => au.addEventListener(e, syncPos));
function msMeta(t, cov) {
  if (!ms) return;
  const c = cov || (api.isIt(t.cover) ? t.cover : '') || api.peekArt('artist', '', t.artist); let src = ''; try { src = c ? new URL(c, location.href).href : ''; } catch {}
  try { ms.metadata = new MediaMetadata({ title: t.title, artist: t.artist, album: t.album || 'BODO', artwork: src ? [{ src, sizes: '512x512' }] : [] }); } catch {}
}
function bindMS() {
  if (!ms) return;
  const h = (a, f) => { try { ms.setActionHandler(a, f); } catch {} };
  h('seekbackward', null); h('seekforward', null);
  h('play', () => au.play().catch(() => {})); h('pause', () => au.pause());
  h('nexttrack', () => next(false)); h('previoustrack', () => prev());
  h('seekto', d => { if (d.seekTime != null && !loading) au.currentTime = d.seekTime; });
}
bindMS();
au.addEventListener('playing', () => { const t = st.queue[st.idx]; if (t) msMeta(t, t._lc); bindMS(); });

/* ---------- player ---------- */
const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAESsAACJWAAACABAAZGF0YQAAAAA=';
const isReal = () => !au.src.startsWith('data:');
let unlocked = false; // lets iOS play audio after a short wait
document.addEventListener('click', () => { if (unlocked) return; unlocked = true; if (!au.src) { au.src = SILENT; au.play().then(() => { if (!isReal()) au.pause(); }).catch(() => {}); } }, { capture: true });

function play(l, i, label) { st.queue = l.slice(); st.idx = i; st.fails = 0; st.src = label || 'Your queue'; load(); }
let lt = 0;
function upgradeCover(t) { // the playing song gets its iTunes cover (lock screen, mini player and full player follow)
  if (api.isIt(t.cover) || !navigator.onLine || off.hasCover(t.id)) return;
  api.itArt('song', t.title, t.artist).then(u => {
    if (u && u !== t.cover) { t.cover = u; if (isCur(t)) { msMeta(t, t._lc); drawP(); } }
    else if (!u && t.artist) api.itArt('artist', '', t.artist, t.title).then(p => { if (p && isCur(t)) { msMeta(t, t._lc); drawP(); } }).catch(() => {}); // no song cover: the artist's photo
  }).catch(() => {});
}
async function load() {
  const t = st.queue[st.idx]; if (!t) return; const my = ++lt; st.err = ''; const pk = api.peekArt('song', t.title, t.artist); if (pk) t.cover = pk; msMeta(t, t._lc); loading = true; setPos(t.duration || au.duration, 0); drawP();
  try {
    let src = '';
    if (off.has(t.id)) { const u = off.peekURL(t.id) || await off.url(t.id); if (u) { src = u.audio; t._lc = u.cover; } }
    if (!src) {
      if (!api.ready(t)) { if (!navigator.onLine) throw new Error('offline'); await api.resolve(t); }
      src = t.play || t.mp3;
    }
    if (my !== lt) return;
    upgradeCover(t); msMeta(t, t._lc); loading = false; au.src = src; drawP(); await au.play(); st.fails = 0;
  } catch (e) {
    if (my === lt) loading = false;
    if (my !== lt || e.name === 'AbortError') return;
    if (e.name === 'NotAllowedError') { drawP(); return; } // the phone blocked auto-start: wait for Play, don't skip songs
    st.err = e.message === 'offline' ? 'You’re offline. Play a downloaded song instead.' : 'Couldn’t play this song. Skipping…'; drawP();
    if (e.message !== 'offline' && ++st.fails <= 3) setTimeout(() => { if (my === lt) next(true); }, 1200);
    return;
  }
  if (my !== lt) return;
  st.recent = [t, ...st.recent.filter(x => x.id !== t.id)].slice(0, 30); S('recent', st.recent);
  if (t.artistId) { st.ap[t.artistId] = (st.ap[t.artistId] || 0) + 1; S('ap', st.ap); }
  drawP();
  if (!st.rep && !st.shuf && st.idx > 100) { const cut = st.idx - 50; st.queue.splice(0, cut); st.idx -= cut; drawP(); } // a very long session must not keep growing
  if (st.queue.length - st.idx <= 3) extend();
  prepare();
}

// the next song is chosen and fetched while this one plays, so it can start instantly with the screen locked
let plan = null, lastPrep = 0; const preparing = new Set();
function upNext() {
  const n = st.queue.length; if (!n) return -1;
  if (st.shuf) {
    const cur = st.queue[st.idx];
    if (!plan || plan.from !== cur || !st.queue.includes(plan.t)) { let i = st.idx; while (n > 1 && i === st.idx) i = Math.floor(Math.random() * n); plan = { from: cur, t: st.queue[i] }; }
    return st.queue.indexOf(plan.t);
  }
  return st.idx + 1 < n ? st.idx + 1 : st.rep ? 0 : -1;
}
const warmed = new WeakSet(); let warmImgs = [];
async function warmArt(t) {
  if (warmed.has(t) || !navigator.onLine || document.hidden) return; warmed.add(t);
  if (!api.isIt(t.cover)) { const u = api.peekArt('song', t.title, t.artist) || await api.itArt('song', t.title, t.artist).catch(() => ''); if (u) t.cover = u; }
  const c = api.isIt(t.cover) ? t.cover : t.artist ? api.peekArt('artist', '', t.artist) || await api.itArt('artist', '', t.artist, t.title).catch(() => '') : '';
  if (!c) return;
  warmImgs = [250, 600].map(n => { const im = new Image(); im.referrerPolicy = 'no-referrer'; im.src = api.sz(c, n); return im; });
  palette(c, t.title).catch(() => {});
}
function prepare() {
  lastPrep = Date.now();
  const t = st.queue[upNext()]; if (!t) return; warmArt(t).catch(() => {});
  if (preparing.has(t)) return;
  const warm = () => { const u = t.play || t.mp3; if (auNext && u && auNext.src !== u) auNext.src = u; };
  let job;
  if (off.has(t.id)) job = off.url(t.id);
  else if (!navigator.onLine) return;
  else if (api.ready(t)) return warm();
  else job = api.resolve(t).then(warm);
  preparing.add(t); job.catch(() => {}).finally(() => preparing.delete(t));
}

// endless play: when the queue runs low, add songs by the same artist, your favorites and trending (or your downloads when offline)
async function radioTracks() {
  const key = t => api.norm(t.title) + '|' + (t.artistId || t.artist), have = new Set(st.queue.map(key)), out = [];
  if (!navigator.onLine) return api.shuffle(tracksOf(off.all()).filter(t => !have.has(key(t)))).slice(0, 15);
  const cur = st.queue[st.idx];
  const add = (arr, k) => { let n = 0; for (const x of api.shuffle(arr)) { if (n >= k) break; if (have.has(key(x))) continue; have.add(key(x)); out.push(x); n++; } };
  const pop = arr => api.rankPool(arr.slice().sort((a, b) => b.plays - a.plays), 'hit', Math.max(15, arr.length / 3 | 0)); // popular AND recent, not only old hits
  if (cur?.artistId) add(pop(await api.artistSongs(cur.artistId).catch(() => [])), 7);
  let pool = topIds().filter(id => id !== cur?.artistId);
  if (pool.length < 4) pool = pool.concat((await api.tasteIds().catch(() => [])).map(x => x.id).filter(id => id !== cur?.artistId && !pool.includes(id)).slice(0, 16));
  for (const id of api.shuffle(pool).slice(0, 2)) add(pop(await api.artistSongs(id).catch(() => [])), 4);
  const h = await api.home().catch(() => null); if (h) add(h.songs, 4);
  return api.shuffle(out);
}
let extJob = null;
function extend() {
  return extJob || (extJob = (async () => {
    try { const m = (await radioTracks()).map(x => ({ ...x, _auto: 1 })); if (m.length) { st.queue.push(...m); if (!$('#full').hidden) drawP(); } } catch {}
  })().finally(() => { extJob = null; }));
}
async function next(auto) {
  if (!st.queue.length) return;
  if (auto && st.rep === 2) { au.currentTime = 0; au.play().catch(() => {}); return; }
  let i = upNext();
  if (i < 0) {
    await extend(); i = upNext();
    if (i < 0) { if (auto) { au.pause(); return; } i = 0; }
  }
  st.idx = i; load();
}
function prev() { if (!st.queue.length) return; if (!loading && au.currentTime > 3) { au.currentTime = 0; return; } st.idx = (st.idx - 1 + st.queue.length) % st.queue.length; load(); }
let endedSrc = '', retried = '';
function songEnd() { if (loading || !isReal() || seeking || endedSrc === au.src) return; endedSrc = au.src; next(true); }
const nearEnd = s => isFinite(au.duration) && au.duration > 0 && au.duration - au.currentTime < s;
au.onended = songEnd;
au.onwaiting = au.onstalled = () => { if (!au.paused && nearEnd(.7)) songEnd(); };
au.onerror = () => {
  if (loading || !isReal()) return;
  if (au.currentTime >= 1 && retried !== au.src) { // the connection dropped mid-song: continue from the same second, once
    retried = au.src; const at = au.currentTime; au.load(); au.currentTime = at; au.play().catch(() => {}); return;
  }
  st.err = 'This song isn’t available right now.'; drawP();
  if (au.currentTime < 1 && ++st.fails <= 3) { const my = lt; setTimeout(() => { if (my === lt) next(true); }, 1200); } // never started: try the next copy of the song
};
au.onplay = au.onpause = au.onloadedmetadata = () => drawP();
let mprEl = null, seekEl = null, ctEl = null, dtEl = null, seeking = false;
au.ontimeupdate = () => {
  if (loading) { if (st.sleep && Date.now() >= st.sleep) sleepEnd(); return; }
  syncPos(); // also with the screen locked
  if (isReal()) {
    if (!au.paused && nearEnd(.3)) return songEnd();
    if (!nearEnd(2)) endedSrc = '';
    if (Date.now() - lastPrep > 10000) prepare(); // links expire and the queue can change
  }
  if (document.hidden) { if (st.sleep && Date.now() >= st.sleep) sleepEnd(); return; } // screen off: nothing to draw
  if (mprEl) mprEl.style.strokeDashoffset = 119.38 * (1 - (au.duration ? au.currentTime / au.duration : 0));
  if (seekEl && !$('#full').hidden) { if (!seeking) { seekEl.max = au.duration || 0; seekEl.value = au.currentTime; seekEl.style.setProperty('--p', (au.duration ? au.currentTime / au.duration * 100 : 0) + '%'); } setTx(ctEl, fmt(au.currentTime)); setTx(dtEl, fmt(au.duration)); }
  if (st.sleep && Date.now() >= st.sleep) sleepEnd();
};
const qRow = (x, i) => `<div class="q${i === st.idx ? ' cur' : i < st.idx ? ' done' : ''}" data-act="qplay" data-i="${i}" data-id="${x.id}" role="button">${`<div class="qa">${art(x)}</div>`}<div class="qm"><b>${esc(x.title)}</b><small>${esc(x.artist || '')}</small></div>${i === st.idx ? '<span class="eq" aria-hidden="true"><i></i><i></i><i></i></span>' : `<button class="qx" data-act="qrm" data-i="${i}" aria-label="Remove from queue">${ic('x')}</button>`}</div>`;
function queueHtml() {
  const after = st.queue.slice(st.idx + 1), before = st.queue.slice(0, st.idx), hand = after.filter(x => !x._auto).length;
  let nx = '', auto = false;
  after.slice(0, 80).forEach((x, k) => { if (x._auto && !auto) { auto = true; nx += `<div class="qlab">${ic('infinity')}Autoplay · more like this</div>`; } nx += qRow(x, st.idx + 1 + k); });
  if (after.length > 80) nx += `<div class="qlab">+${after.length - 80} more</div>`;
  const b0 = Math.max(0, before.length - 20); // only the last 20 played songs are drawn
  return `<div class="qhead"><h2 id="qh">Queue</h2>${after.length ? '<button class="chip sm" data-act="qclear">Clear up next</button>' : ''}</div>`
    + '<div class="qlab">Now playing</div>' + qRow(st.queue[st.idx], st.idx)
    + (hand ? '<div class="qlab">Next up</div>' : '') + nx
    + (before.length ? '<div class="qlab">Played earlier</div>' + before.slice(b0).map((x, i) => qRow(x, b0 + i)).join('') : '');
}
document.addEventListener('pointerdown', e => {
  if (e.target.id === 'seek') { seeking = true; return; }
  const b = e.target.closest('[data-act="play"],[data-act="qplay"],[data-act="playall"]');
  if (!b || !navigator.onLine) return;
  const d = b.dataset;
  const t = d.act === 'qplay' ? st.queue[+d.i] : d.act === 'playall' ? lists[d.c]?.[0] : lists[d.c]?.[d.i];
  if (t && !off.has(t.id) && !api.ready(t)) api.resolve(t).catch(() => {});
}, { passive: true });
addEventListener('pointerup', () => { seeking = false; });
addEventListener('pointercancel', () => { seeking = false; });
let dpr = 0;
function drawP() { // many events ask for a redraw at once (play, metadata, loaded...): draw once per frame
  if (ms && st.queue[st.idx]) ms.playbackState = au.paused ? 'paused' : 'playing'; // lock screen state must not wait for a frame
  if (!dpr) dpr = requestAnimationFrame(() => { dpr = 0; drawNow(); });
}
/* ---------- colors that follow the cover ---------- */
const rootEl = document.documentElement, themeMeta = document.querySelector('meta[name="theme-color"]');
const hsl = (h, s, l) => { s /= 100; l /= 100; const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))); return '#' + [f(0), f(8), f(4)].map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join(''); };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
async function pixels(url) { // 24x24 pixels of the cover; through the Worker first (it adds CORS, so the canvas may read it)
  const small = api.sz(url, 100), tries = /^(blob:|data:)/.test(url) ? [url] : [`${api.WORKER}/file?u=${encodeURIComponent(small)}`, small];
  for (const src of tries) {
    try {
      const im = new Image(); im.crossOrigin = 'anonymous';
      await new Promise((ok, no) => { im.onload = ok; im.onerror = no; im.src = src; });
      const c = document.createElement('canvas'); c.width = c.height = 24; const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(im, 0, 0, 24, 24); return x.getImageData(0, 0, 24, 24).data;
    } catch {}
  }
  return null;
}
function dominant(d) { // vivid colors count most; grey, black and white pixels are ignored
  const B = Array.from({ length: 12 }, () => ({ w: 0, h: 0, s: 0 }));
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 200) continue;
    const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, dl = mx - mn;
    if (dl < .08 || l < .1 || l > .93) continue;
    const s = dl / (1 - Math.abs(2 * l - 1)); let h = mx === r ? ((g - b) / dl) % 6 : mx === g ? (b - r) / dl + 2 : (r - g) / dl + 4; h = (h * 60 + 360) % 360;
    const w = s * (1 - Math.abs(2 * l - 1) * .6) + .05, k = B[Math.floor(h / 30) % 12]; k.w += w; k.h += h * w; k.s += s * w;
  }
  const top = B.reduce((a, k) => k.w > a.w ? k : a, B[0]);
  if (top.w < 1.2) return ['#5b5b68', '#1b1b24', '#8a8a9c', '#dcdce8']; // a grey / black-and-white cover: calm neutral colors
  const h1 = top.h / top.w, s1 = clamp(top.s / top.w * 100, 48, 90);
  const far = B.filter(k => k.w > top.w * .25 && Math.abs(((k.h / k.w - h1 + 540) % 360) - 180) > 40 && k !== top).sort((x, y) => y.w - x.w)[0];
  const h2 = far ? far.h / far.w : (h1 + 38) % 360, s2 = far ? clamp(far.s / far.w * 100, 50, 85) : s1;
  return [hsl(h1, s1, 46), hsl(h1, Math.min(72, s1), 17), hsl(h2, s2, 52), hsl(h1, clamp(s1, 55, 95), 72)];
}
const palMem = new Map(L('pal', [])); let palFor = '', queueT = 0;
async function palette(url, seed) {
  const key = url || 't:' + seed; let p = palMem.get(key); if (p) return p;
  const px = url ? await pixels(url) : null, g = grad(seed), found = px && dominant(px);
  p = found || [g[0], g[1], '#B8863F', '#E5607F'];
  if (found || !url) { palMem.set(key, p); if (palMem.size > 60) palMem.delete(palMem.keys().next().value); if (found) S('pal', [...palMem]); }
  return p;
}
let curTint = ['#8E1B3D', '#3A0A18', '#B8863F', '#E5607F'];
const setTint = (n, p) => ['--dc1', '--dc2', '--dc3', '--dac'].forEach((k, i) => n.style.setProperty(k, p[i]));
function fadeTint(p) {
  document.querySelectorAll('.fx').forEach(h => {
    const [a, b] = h.children, from = h.__b2 ? b : a, to = h.__b2 ? a : b;
    setTint(from, curTint); setTint(to, p); from.style.opacity = 0; to.style.opacity = 1; h.__b2 = !h.__b2;
  });
  setTint(rootEl, p); curTint = p;
}
async function tintFor(url, seed) {
  const key = url || 't:' + seed; if (key === palFor) return; palFor = key;
  const p = await palette(url, seed);
  if (key !== palFor) return;
  fadeTint(p);
  themeMeta?.setAttribute('content', p[1]);
}

/* ---------- players: built once, then only what changed is touched, so the motion never restarts ---------- */
const sh = (n, h) => { if (n && n.__h !== h) { n.__h = h; n.innerHTML = h; } };
const setTx = (n, t) => { if (n && n.textContent !== t) n.textContent = t; };
const MINI_HTML = `<div class="vinyl"><div class="vc"></div><i class="hole"></i></div><div class="mt" data-act="expand"><b></b><small></small></div><div class="ring"><svg viewBox="0 0 44 44" aria-hidden="true"><circle class="trk" cx="22" cy="22" r="19"/><circle id="mpr" class="prg" cx="22" cy="22" r="19"/></svg><button data-act="pp" aria-label="Play or pause"></button></div><button class="nx" data-act="next" aria-label="Next">${ic('next')}</button>`;
const FULL_HTML = `<div class="fbg"><div class="fimg"></div><i class="bl fx b1"><b></b><b></b></i><i class="bl fx b2"><b></b><b></b></i><i class="bl fx b3"><b></b><b></b></i><div class="fsh"></div></div><div class="fc"><div class="ftop" id="f-top"></div>`
  + `<div class="stage"><div class="halo fx"><b></b><b></b></div><div class="halo fx h2"><b></b><b></b></div><div class="rings"><i></i><i></i><i></i></div><div class="artw"><div class="float"><div class="ph" id="f-ph"></div><div id="f-imgs"></div></div></div></div>`
  + `<div class="ftitle" id="f-title"></div><div id="f-err"></div><input id="seek" type="range" min="0" max="0" step="1" value="0" dir="ltr"><div class="tm" dir="ltr"><span id="ct">0:00</span><span id="dt">0:00</span></div>`
  + `<div class="ctl" dir="ltr" id="f-ctl"></div><div class="fchips" id="f-chips"></div><div id="f-up"></div><div id="fq"></div></div>`;
function crossfade(host, u, low) { // the new picture fades in over the old one
  if (host.__u === u) return; host.__u = u;
  const hideOld = () => host.querySelectorAll('img').forEach(i => i.classList.remove('in'));
  if (!u) return hideOld();
  let shown = false, sharp = false;
  const show = src => {
    const im = new Image(); im.referrerPolicy = 'no-referrer'; im.alt = ''; im.decoding = 'async';
    const put = () => {
      if (host.__u !== u || sharp) return; if (src === u) sharp = true; shown = true; host.appendChild(im);
      requestAnimationFrame(() => requestAnimationFrame(() => { im.classList.add('in'); let o = im.previousElementSibling; while (o) { const x = o; o = o.previousElementSibling; x.classList.remove('in'); setTimeout(() => x.remove(), 1400); } }));
    };
    im.onload = () => (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(put);
    im.src = src;
  };
  if (low && low !== u) show(low);
  show(u);
  setTimeout(() => { if (host.__u === u && !shown) hideOld(); }, 350);
}
function drawQueue() { // new list, but thumbnails already on screen are reused (no reload, no flash)
  const box = $('#fq'), h = queueHtml(); if (box.__h === h) return; box.__h = h;
  const old = new Map(); box.querySelectorAll('.q').forEach(r => old.set(r.dataset.id, r.firstElementChild));
  const tp = document.createElement('template'), keep = []; tp.innerHTML = h;
  tp.content.querySelectorAll('.q').forEach(r => {
    const o = old.get(r.dataset.id); if (!o) return;
    const a = o.querySelector('img'), b = r.firstElementChild.querySelector('img');
    if (a ? !b || a.getAttribute('src') === b.getAttribute('src') : !b) { old.delete(r.dataset.id); keep.push([r.firstElementChild, o]); }
  });
  box.replaceChildren(tp.content); keep.forEach(([n, o]) => n.replaceWith(o));
}
let closeT = 0, fullOpenT = 0;
function openFull() {
  const f = $('#full'); clearTimeout(closeT); clearTimeout(fullOpenT); f.hidden = false; drawNow();
  requestAnimationFrame(() => requestAnimationFrame(() => f.classList.add('open')));
  fullOpenT = setTimeout(() => { if (f.classList.contains('open')) document.body.classList.add('fullopen'); }, 620);
}
function closeFull() {
  const f = $('#full'); if (f.hidden) return; clearTimeout(fullOpenT); document.body.classList.remove('fullopen'); f.classList.remove('open'); clearTimeout(closeT);
  closeT = setTimeout(() => { if (!f.classList.contains('open')) f.hidden = true; }, 650);
}
function drawNow() {
  const t = st.queue[st.idx], m = $('#mini'); m.hidden = !t; if (!t) return;
  if (ms) ms.playbackState = au.paused ? 'paused' : 'playing';
  document.body.classList.toggle('playing', !au.paused);
  document.querySelectorAll('.row.cur').forEach(n => n.classList.remove('cur'));
  document.querySelectorAll(`.row[data-id="${t.id}"]`).forEach(n => n.classList.add('cur'));
  const cover = (!navigator.onLine && t._lc) || (api.isIt(t.cover) ? t.cover : '') || api.peekArt('artist', '', t.artist) || t._lc || '';
  const pl = ic(au.paused ? 'play' : 'pause'), at = loading ? 0 : au.currentTime, len = loading ? t.duration || 0 : au.duration || 0, w = len ? at / len : 0;
  tintFor(cover, t.title);
  if (!m.__b) { m.__b = 1; m.innerHTML = MINI_HTML; mprEl = $('#mpr'); }
  m.querySelector('.vinyl').classList.toggle('spin', !au.paused);
  sh(m.querySelector('.vc'), cover ? `<img src="${esc(api.sz(cover, 140))}" alt="" referrerpolicy="no-referrer">` : `<div class="ph" style="--p:${pcol(t.title)}">${initial(t.title)}</div>`);
  setTx(m.querySelector('.mt b'), t.title); setTx(m.querySelector('.mt small'), st.err || t.artist || '');
  sh(m.querySelector('.ring button'), pl);
  if (mprEl) mprEl.style.strokeDashoffset = 119.38 * (1 - w);
  const F = $('#full'); if (F.hidden) return;
  if (!F.__b) { F.__b = 1; F.innerHTML = FULL_HTML; seekEl = $('#seek'); ctEl = $('#ct'); dtEl = $('#dt'); }
  const f = isFav(t), nx = st.queue[st.idx + 1], left = sleepLeft(), has = off.has(t.id);
  sh($('#f-top'), `<button data-act="close" class="cl" aria-label="Close">${ic('down')}</button><div><small>PLAYING FROM</small><b>${esc(st.src || 'Your queue')}</b></div><button class="cl" data-act="share" aria-label="Share">${ic('share')}</button>`);
  const ph = $('#f-ph'); ph.style.setProperty('--p', pcol(t.title)); setTx(ph, initial(t.title));
  crossfade($('#f-imgs'), cover ? api.sz(cover, 600) : '', cover ? api.sz(cover, 250) : ''); crossfade($('.fimg'), cover ? api.sz(cover, 200) : '');
  sh($('#f-title'), `<div><h2>${esc(t.title)}</h2><small>${t.artistId ? `<span class="lnk" data-act="artist" data-id="${t.artistId}">${esc(t.artist)}</span>` : t.fa ? `<span class="lnk" data-act="fartist" data-n="${esc(t.fa)}">${esc(t.artist)}</span>` : esc(t.artist)}</small></div><button data-act="favnow" class="${f ? 'on' : ''}" aria-label="Favorite">${ic(f ? 'heartF' : 'heart')}</button>`);
  sh($('#f-err'), st.err ? `<p class="er">${esc(st.err)}</p>` : '');
  if (seekEl && !seeking) { seekEl.max = len; seekEl.value = at; seekEl.style.setProperty('--p', w * 100 + '%'); }
  setTx(ctEl, fmt(at)); setTx(dtEl, fmt(len));
  sh($('#f-ctl'), `<button data-act="shuf" class="${st.shuf ? 'on' : ''}" aria-label="Shuffle">${ic('shuf')}</button><button data-act="prev" aria-label="Previous">${ic('prev')}</button><button class="pp" data-act="pp" aria-label="Play or pause">${pl}</button><button data-act="next" aria-label="Next">${ic('next')}</button><button data-act="rep" class="${st.rep ? 'on' : ''}" aria-label="Repeat">${ic(st.rep === 2 ? 'rep1' : 'rep')}</button>`);
  sh($('#f-chips'), `<button class="fchip${left ? ' gold' : ''}" data-act="sleep">${ic('moon')}${left ? left + ' min left' : 'Sleep timer'}</button><button class="fchip${has ? ' on' : ''}" data-act="dlnow">${ic(has ? 'dlok' : 'download')}${has ? 'Downloaded' : 'Download'}</button><button class="fchip" data-act="toqueue">${ic('list')}Queue</button>`);
  sh($('#f-up'), nx ? `<div class="upn" data-act="toqueue"><div class="th">${art(nx)}</div><div><small>Up next${nx._auto ? ' · Autoplay' : ''}</small><b>${esc(nx.title)}${nx.artist ? ' · ' + esc(nx.artist) : ''}</b></div>${nx._auto ? ic('infinity') : ''}</div>` : '');
  clearTimeout(queueT); queueT = setTimeout(() => { if (!F.hidden && st.queue[st.idx]) drawQueue(); }, 250); // the long list is drawn after the song has changed on screen
}

/* ---------- events ---------- */
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act],[data-go]'); if (!b) return;
  const d = b.dataset, a = d.act; if (d.go && !a) return go(d.go);
  const t = lists[d.c]?.[d.i], cur = st.queue[st.idx];
  const mixOf = () => mixReg.get(d.k);
  const buildPlay = shuffle => { const s = mixOf(); if (!s) return; toast('Building ' + s.title + '…'); api.buildMix(s).then(l => l.length ? play(shuffle ? api.shuffle(l) : l, 0, s.title) : toast('Couldn’t build this mix')).catch(() => toast('Couldn’t build this mix')); };
  const A = {
    play: () => play(lists[d.c], +d.i, labels[d.c]),
    fav: () => { toggleFav(t); b.innerHTML = ic(isFav(t) ? 'heartF' : 'heart'); b.classList.toggle('on', isFav(t)); },
    more: () => openSheet(t, d.c, d.i),
    sclose: () => closeSheet(),
    sheetact: () => {
      const x = sheetT; closeSheet(); if (!x) return;
      ({
        dl: () => { if (off.has(x.id)) { if (confirm('Remove this download?')) off.remove(x.id).then(() => { unmarkDl(x.id); toast('Download removed'); if (st.view === 'downloads') go('downloads', null, { back: 1, y: scrollY }); }); } else enqueue([x]); },
        pl: () => openPicker(x), next: () => queueAdd(x, true), queue: () => queueAdd(x, false),
        artist: () => { closeFull(); go('artist', x.artistId); }, fartist: () => { closeFull(); go('fartist', x.fa); }, share: () => share(x),
        rm: () => { st.pl[sheetC.slice(3)].splice(sheetI, 1); S('pl', st.pl); V.playlists(); }
      }[d.a] || (() => {}))();
    },
    q: () => { st.q = d.q; go('search'); },
    mood: () => { st.mood = d.k; go('home'); },
    plnew: () => openPicker(null),
    plcreate: () => {
      const inp = $('#pln'), k = (inp?.value || '').trim().slice(0, 40); if (!k) { inp?.focus(); return; }
      if (sheetT) plAdd(k, sheetT); else { st.pl[k] = st.pl[k] || []; S('pl', st.pl); toast('Playlist created'); }
      closeSheet(); if (st.view === 'playlists') V.playlists();
    },
    pladd: () => { if (sheetT) plAdd(d.n, sheetT); closeSheet(); if (st.view === 'playlists') V.playlists(); },
    plopen: () => { st.open = d.n; V.playlists(); },
    pldel: () => { if (confirm('Delete this playlist?')) { delete st.pl[d.n]; S('pl', st.pl); st.open = null; V.playlists(); } },
    back: () => { st.open = null; V.playlists(); },
    goback: () => back(),
    artist: () => { closeFull(); go('artist', +d.id); },
    fartist: () => { closeFull(); go('fartist', d.n); },
    album: () => go('album', +d.id),
    mixopen: () => { const s = mixOf(); if (s) go('mix', s); },
    mixplay: () => buildPlay(false), mixshuf: () => buildPlay(true),
    remix: () => { const s = mixOf(); if (s) { s.seed = Date.now(); go('mix', s, { back: 1 }); } },
    playall: () => { const l = lists[d.c]; if (l?.length) play(l, 0, labels[d.c]); },
    shufall: () => { const l = lists[d.c]; if (l?.length) play(api.shuffle(l), 0, labels[d.c]); },
    dlall: () => { const l = lists[d.c] || []; if (!l.length) return; if (l.length > 30 && !confirm(`Download ${l.length} songs? This may use about ${Math.round(l.length * 4.5)} MB of storage.`)) return; enqueue(l); },
    install: async () => { const e = window.__bip; if (!e) return; e.prompt(); try { await e.userChoice; } catch {} window.__bip = null; go('home'); },
    dlstop: () => { dl.stop = true; dl.q.length = 0; },
    rmalldl: () => { if (confirm('Remove all downloaded songs from this phone?')) off.clear().then(() => { toast('All downloads removed'); go('downloads', null, { back: 1 }); }); },
    expand: () => openFull(),
    close: () => closeFull(),
    pp: () => { if (au.src && isReal()) au.paused ? au.play().catch(() => {}) : au.pause(); },
    next: () => next(false), prev,
    shuf: () => { st.shuf = !st.shuf; drawP(); },
    rep: () => { st.rep = (st.rep + 1) % 3; drawP(); },
    sleep: () => cycleSleep(),
    share: () => cur && share(cur),
    favnow: () => { if (cur) { toggleFav(cur); drawP(); } },
    dlnow: () => { if (!cur) return; if (off.has(cur.id)) { if (confirm('Remove this download?')) off.remove(cur.id).then(() => { unmarkDl(cur.id); drawP(); }); } else enqueue([cur]); },
    toqueue: () => $('#qh')?.scrollIntoView({ behavior: 'smooth' }),
    qplay: () => { st.idx = +d.i; load(); },
    qrm: () => { const i = +d.i; if (i === st.idx || !st.queue[i]) return; st.queue.splice(i, 1); if (i < st.idx) st.idx--; drawP(); },
    qclear: () => { st.queue.splice(st.idx + 1); toast('Up next cleared'); drawP(); }
  };
  (A[a] || (() => {}))();
});
let dt;
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'q') { st.q = t.value.trim(); ch(); clearTimeout(dt); dt = setTimeout(() => run(st.q).catch(() => {}), 160); }
  else if (t.id === 'seek' && !loading) { au.currentTime = t.value; t.style.setProperty('--p', (au.duration ? t.value / au.duration * 100 : 0) + '%'); }
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'pln') { e.preventDefault(); $('#sheet [data-act="plcreate"]')?.click(); } });
// keep the bottom sheet above the iPhone keyboard
if (window.visualViewport) { const vv = visualViewport, kb = () => document.documentElement.style.setProperty('--kb', Math.max(0, innerHeight - vv.height - vv.offsetTop) + 'px'); vv.addEventListener('resize', kb); vv.addEventListener('scroll', kb); }
document.addEventListener('change', e => { if (e.target.id === 'q' && st.q.length > 1) { st.hist = [st.q, ...st.hist.filter(h => h !== st.q)].slice(0, 15); S('hist', st.hist); } });
addEventListener('offline', () => { toast('You’re offline. Downloaded songs still play.'); if (st.view === 'home') go('home'); });
addEventListener('online', () => { toast('Back online'); if (st.view === 'home') go('home'); });
addEventListener('bip', () => { if (st.view === 'home' && st.mood === 'all') go('home'); });
const offReady = off.init().catch(() => {}); // the phone's saved songs load in parallel, the screen doesn't wait for them
if (navigator.onLine) { go('home'); offReady.then(() => off.all().forEach(m => markDl(m.id))).catch(() => {}); } else offReady.finally(() => go('home'));
// the Worker is a separate upload: tell once a day if the one on Cloudflare is older than this app needs
if (navigator.onLine && localStorage.getItem('am_wv') !== new Date().toDateString()) setTimeout(() => api.workerVersion().then(v => { if (v !== null && v !== api.WORKER_NEEDS) { localStorage.setItem('am_wv', new Date().toDateString()); toast('Cloudflare Worker is old: upload worker-V19.js'); } }).catch(() => {}), 4000);
