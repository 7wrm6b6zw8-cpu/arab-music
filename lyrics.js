// BODO lyrics: timed lines (LRC) from the Worker, shown on their own screen and highlighted while the song plays.
let WORKER = '', makeRoom = () => 0;
export const config = o => { WORKER = o.WORKER || WORKER; makeRoom = o.makeRoom || makeRoom; };

const CREDIT = /^(\[(ti|ar|al|au|by|re|ve|length|offset):|made by|synced by|lyricist:|composer:|arranger:|作词|作曲|编曲)/i;

// "[01:23.45] text" -> [{ t: 83.45, x: 'text' }] sorted by time
export function parseLrc(raw) {
  if (!raw) return null;
  const tag = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
  const off = /\[offset:\s*([+-]?\d+)\s*\]/i.exec(raw), shift = off ? parseInt(off[1], 10) / 1000 : 0;
  const lines = [];
  for (const row of String(raw).split('\n')) {
    const r = row.trim(); if (!r) continue;
    const hits = [...r.matchAll(tag)]; if (!hits.length) continue;
    const x = r.replace(tag, '').replace(/<\d{1,3}:\d{2}(?:[.:]\d{1,3})?>/g, '').trim();
    if (!x || x === '♪' || x === '...' || CREDIT.test(x)) continue;
    for (const m of hits) lines.push({ t: Math.max(0, +m[1] * 60 + +m[2] + parseInt((m[3] || '0').padEnd(3, '0').slice(0, 3), 10) / 1000 - shift), x });
  }
  lines.sort((a, b) => a.t - b.t);
  const out = [];
  for (const l of lines) { const p = out[out.length - 1]; if (p && Math.abs(p.t - l.t) < 0.05 && p.x === l.x) continue; out.push(l); }
  return out.length ? out : null;
}

// index of the line being sung now (a quarter second early feels right), -1 before the first line
export function activeIndex(lines, time) {
  if (!lines || !lines.length) return -1;
  const t = time + 0.25; let lo = 0, hi = lines.length - 1, ans = -1;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (lines[mid].t <= t) { ans = mid; lo = mid + 1; } else hi = mid - 1; }
  return ans;
}

const DAY = 864e5, mem = new Map();
const keyOf = (t, dur) => `${t.id}:${dur > 0 ? Math.round(dur / 5) * 5 : 0}`;
export async function fetchLyrics(t, duration = 0) {
  const dur = Math.round(duration || t.duration || 0), key = keyOf(t, dur);
  if (mem.has(key)) return mem.get(key);
  try { const s = JSON.parse(localStorage.getItem('am_c_lyr' + key)); if (s && Date.now() - s.t < 30 * DAY) { mem.set(key, s.v); return s.v; } } catch {}
  const p = new URLSearchParams({ title: t.title || '', artist: t.artist || '', duration: String(dur) });
  const r = await fetch(`${WORKER}/lyrics?${p}`); if (!r.ok) throw new Error('lyrics ' + r.status);
  const j = await r.json();
  const v = { lines: parseLrc(j.syncedLyrics), plain: j.plainLyrics || null, instrumental: !!j.instrumental };
  mem.set(key, v);
  if (j.source && j.source !== 'none') { // misses are not kept, so they are tried again later
    const raw = JSON.stringify({ t: Date.now(), v });
    try { localStorage.setItem('am_c_lyr' + key, raw); } catch { if (makeRoom(raw.length * 2 + 100000)) try { localStorage.setItem('am_c_lyr' + key, raw); } catch {} }
  }
  return v;
}

// The lyrics box inside the player: one element that lives on, filled once per song; only two classes change while it plays.
// The player redraws itself often, so the box is lifted out and put back (keeping its scroll place) instead of being rebuilt.
export function createPanel(root, { esc, onSeek, icons, time }) {
  let lines = null, els = [], cur = -1, token = 0, pausedUntil = 0, track = null, loadedFor = null, visible = false;
  root.className = 'lyr'; root.innerHTML = '<div class="lbody"></div>'; const box = root.firstChild;
  const skeleton = '<div class="lsk"><i></i><i></i><i></i><i></i></div>';
  function setActive(i, instant) {
    if (i === cur) return;
    if (els[cur]) els[cur].classList.remove('on');
    cur = i; const e = els[i]; if (!e) return;
    e.classList.add('on');
    if (Date.now() < pausedUntil) return;
    const top = e.offsetTop - box.clientHeight / 2 + e.offsetHeight / 2;
    if (instant) { box.scrollTop = Math.max(0, top); return; }
    try { box.scrollTo({ top: Math.max(0, top), behavior: 'smooth' }); } catch { box.scrollTop = Math.max(0, top); }
  }
  function render(v) {
    lines = v.lines; els = []; cur = -1;
    if (lines) { box.innerHTML = '<div class="ll-wrap">' + lines.map((l, i) => `<button class="ll" data-ll="${i}" dir="auto">${esc(l.x)}</button>`).join('') + '</div>'; els = [...box.querySelectorAll('.ll')]; setActive(activeIndex(lines, time()), true); }
    else if (v.plain) box.innerHTML = `<div class="lplain" dir="auto">${esc(v.plain)}</div>`;
    else box.innerHTML = `<div class="lnone">${icons.empty}</div>`;
  }
  async function load() {
    const t = track; if (!t) return; const my = ++token; loadedFor = t; lines = null; els = []; cur = -1; box.innerHTML = skeleton;
    try { const v = await fetchLyrics(t); if (my === token) render(v); }
    catch { if (my === token) { box.innerHTML = `<div class="lnone">${icons.empty}</div>`; loadedFor = null; } } // try again next time it is shown
  }
  root.addEventListener('click', e => { const b = e.target.closest('.ll'); if (!b || !lines) return; pausedUntil = 0; onSeek(lines[+b.dataset.ll].t); });
  const hold = () => { pausedUntil = Date.now() + 3500; }; // reading by hand: don't pull the text away
  root.addEventListener('touchstart', hold, { passive: true }); root.addEventListener('wheel', hold, { passive: true });
  return {
    el: root,
    scroll: () => box.scrollTop,
    restore(y) { box.scrollTop = y; },
    setTrack(t) { track = t; if (visible && loadedFor !== t) load(); },        // the song changed
    setVisible(v) { visible = v; if (v && track && loadedFor !== track) load(); }, // lyrics are only fetched while they can be seen
    tick(t) { if (visible && lines) setActive(activeIndex(lines, t)); }
  };
}
