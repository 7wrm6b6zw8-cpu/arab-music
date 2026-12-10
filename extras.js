import { norm, resolveArtist } from './bodoApi.js?v=19';
// Settings, Taste DNA and backup. Reads the same local data as app.js (am_*).
const KEYS = { fav: [], recent: [], pl: {}, hist: [], ap: {}, stats: {}, hide: {}, skip: {}, albums: [] };
const get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const set = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ACCENTS = { Burgundy: ['#8E1B3D', '#EC7A96'], Gold: ['#6E5120', '#E0B96A'], Plum: ['#5B2166', '#C98BD6'] };
const prefs = get('bodo_prefs', {});
function apply() {
  const [b, bl] = ACCENTS[prefs.accent] || ACCENTS.Burgundy, r = document.documentElement;
  r.style.setProperty('--b', b); r.style.setProperty('--bl', bl); r.classList.toggle('calm', !!prefs.calm);
}
function taste() {
  const n = new Map();
  for (const t of [...get('am_recent', []), ...get('am_fav', [])]) if (t.artist) n.set(t.artist, (n.get(t.artist) || 0) + 1);
  const top = [...n].sort((a, b) => b[1] - a[1]).slice(0, 5);
  if (!top.length) return '<p>Play or favorite a few songs and your taste will show here.</p>';
  return top.map(([a, c]) => `<div class="dna"><span dir="auto">${esc(a)}</span><i style="width:${Math.round(c / top[0][1] * 100)}%"></i></div>`).join('') + '<small>Based on your recently played and favorite songs on this device.</small>';
}
function wrapped(label, prefix) {
  const songs = new Map(), artists = new Map(); let total = 0;
  for (const [month, rows] of Object.entries(get('am_stats', {}))) {
    if (!month.startsWith(prefix)) continue;
    for (const [id, [title, artist, sec]] of Object.entries(rows)) {
      total += sec; songs.set(id, [title, (songs.get(id)?.[1] || 0) + sec]);
      if (artist) artists.set(artist, (artists.get(artist) || 0) + sec);
    }
  }
  if (!total) return `<p>${label}: nothing counted yet. Counting starts with this version.</p>`;
  const top = a => a.sort((x, y) => y[1] - x[1]).slice(0, 5).map(([n]) => `<li dir="auto">${esc(n)}</li>`).join('');
  return `<p>${label}: ${Math.round(total / 60)} minutes</p><small>Top songs</small><ol>${top([...songs.values()])}</ol><small>Top artists</small><ol>${top([...artists])}</ol>`;
}
const d = document.createElement('dialog'); d.id = 'cfg'; d.setAttribute('aria-label', 'Settings');
async function draw() {
  const e = await navigator.storage?.estimate?.().catch(() => null);
  d.innerHTML = `<div class="top"><h2>Settings</h2><button data-x="close">Done</button></div>
<h3>Your Taste DNA</h3>${taste()}
<h3>Wrapped</h3>${wrapped('This month', new Date().toLocaleDateString('en-CA').slice(0, 7))}${wrapped('This year', String(new Date().getFullYear()))}
<h3>Suggestions</h3><button data-x="unhide">Show hidden songs again (${Object.keys(get('am_hide', {})).length})</button>
<h3>Discover</h3><button data-x="universe">Open Music Universe</button>
<h3>Appearance</h3><p>${Object.keys(ACCENTS).map(a => `<button data-x="accent" data-v="${a}" aria-pressed="${(prefs.accent || 'Burgundy') === a}">${a}</button>`).join('')}</p>
<button data-x="calm" aria-pressed="${!!prefs.calm}">Reduce motion</button>
<h3>Backup</h3><p>Favorites, playlists and history. Downloaded audio is not included.</p>
<button data-x="export">Save backup</button> <label class="file">Restore backup<input type="file" accept=".json,application/json"></label>
<h3>Privacy</h3><button data-x="wipe">Clear listening history</button>
<h3>Storage</h3><p>${e ? Math.round(e.usage / 1e6) + ' MB used by BODO' : 'Not reported by this browser.'}</p>
<h3>Sources</h3><p>Arabic songs: Albumaty. International songs: MP3.pm. Details and photos: Deezer.</p><p id="msg" role="status"></p>`;
}
const say = m => { const p = d.querySelector('#msg'); p.textContent = m; p.scrollIntoView({ block: 'nearest' }); };
d.addEventListener('click', e => {
  const b = e.target.closest('[data-x]'); if (!b) return;
  const x = b.dataset.x;
  if (x === 'close') return d.close();
  if (x === 'universe') { d.close(); return dispatchEvent(new Event('bodo-universe')); }
  if (x === 'unhide') { localStorage.removeItem('am_hide'); return draw(); }
  if (x === 'accent' || x === 'calm') { if (x === 'calm') prefs.calm = !prefs.calm; else prefs.accent = b.dataset.v; set('bodo_prefs', prefs); apply(); draw(); }
  if (x === 'export') {
    const data = Object.fromEntries(Object.entries(KEYS).map(([k, v]) => [k, get('am_' + k, v)]));
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ bodo: 1, data })], { type: 'application/json' }));
    a.download = 'bodo-backup.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  if (x === 'wipe') {
    if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again to clear. The app restarts.'; return; }
    dispatchEvent(new Event('bodo-wipe'));
    for (const k of ['recent', 'hist', 'ap', 'stats', 'skip']) localStorage.removeItem('am_' + k);
    location.reload();
  }
});
d.addEventListener('change', async e => {
  const f = e.target.files?.[0]; if (!f) return;
  try {
    // ids end up inside HTML attributes, so refuse any that could break out of one
    const j = JSON.parse(await f.text(), (k, v) => { if (/^(id|artistId|albumId)$/.test(k) && /[<>"'`]/.test(v)) throw 0; return v; });
    if (j.bodo !== 1) throw 0;
    const ok = Object.entries(KEYS).filter(([k, v]) => j.data[k] && typeof j.data[k] === 'object' && Array.isArray(j.data[k]) === Array.isArray(v));
    if (!ok.length) throw 0;
    if (!ok.every(([k]) => set('am_' + k, j.data[k]))) return say('Not enough storage to restore this backup.');
    location.reload();
  } catch { say('This is not a valid BODO backup file.'); }
});
const open = document.createElement('button');
open.className = 'hbtn'; open.textContent = '⚙︎'; open.setAttribute('aria-label', 'Settings');
open.onclick = () => { draw().then(() => d.showModal()); };
const search = document.getElementById('hs'), box = document.createElement('div');
box.className = 'hbox'; search.replaceWith(box); box.append(open, search);
document.body.append(d); apply();

// Filter and sort for long song lists, and search suggestions from your own songs.
const view = document.getElementById('view'), memo = {};
function enhance() {
  const q = view.querySelector('#q');
  if (q) {
    if (q.list) return;
    const names = new Set([...get('am_fav', []), ...get('am_recent', [])].flatMap(t => [t.title, t.artist]).filter(Boolean));
    const dl = document.createElement('datalist'); dl.id = 'sug';
    dl.innerHTML = [...names].slice(0, 80).map(n => `<option value="${esc(n)}">`).join('');
    q.after(dl); q.setAttribute('list', 'sug');
    return;
  }
  const rows = [...view.querySelectorAll('.row')];
  // only pages that hold one list of songs, so sorting never mixes sections
  if (view.querySelector('#ftool, .moods') || rows.length < 6 || new Set(rows.map(r => r.querySelector('.m')?.dataset.c)).size !== 1) return;
  const key = view.querySelector('h2')?.textContent || '', m = memo[key] ||= { q: '', s: '' };
  const bar = document.createElement('div'); bar.id = 'ftool';
  bar.innerHTML = `<input type="search" dir="auto" aria-label="Filter these songs" placeholder="Filter these songs"><select aria-label="Sort songs"><option value="">Original order</option><option value="b">Title</option><option value="small">Artist</option></select>`;
  const [input, sel] = bar.children, parent = rows[0].parentNode, end = rows[rows.length - 1].nextSibling;
  const run = () => {
    m.q = input.value; m.s = sel.value;
    const text = r => r.querySelector('.m ' + m.s)?.textContent || '';
    for (const r of m.s ? [...rows].sort((a, b) => text(a).localeCompare(text(b), ['ar', 'en'])) : rows) parent.insertBefore(r, end);
    const needle = norm(m.q);
    for (const r of rows) r.hidden = !!needle && !norm(r.querySelector('.m').textContent).includes(needle);
  };
  input.value = m.q; sel.value = m.s; input.oninput = run; sel.onchange = run;
  parent.insertBefore(bar, rows[0]); run();
}
new MutationObserver(enhance).observe(view, { childList: true, subtree: true }); enhance();

// First run: pick artists you like, so your mixes start from your taste.
if (!prefs.seen && !['am_ap', 'am_recent', 'am_fav'].some(k => localStorage.getItem(k))) {
  const w = document.createElement('dialog'); w.id = 'cfg'; w.setAttribute('aria-labelledby', 'wt');
  w.innerHTML = `<h2 id="wt">Welcome to BODO</h2><p>Pick a few artists you love. You can skip this.</p><div>${['عمرو دياب', 'شيرين', 'تامر حسني', 'محمد حماقي', 'محمد منير', 'ام كلثوم', 'ويجز', 'مروان بابلو', 'اليسا', 'اصالة', 'كاظم الساهر', 'حسين الجسمي'].map(n => `<button aria-pressed="false" dir="rtl">${n}</button>`).join('')}</div><p><button id="go">Start listening</button> <button id="skip">Skip</button></p><p role="status"></p>`;
  const done = () => { prefs.seen = true; set('bodo_prefs', prefs); };
  w.addEventListener('cancel', done);
  w.onclick = async e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.id === 'skip') { done(); return w.close(); }
    if (b.id !== 'go') return b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true');
    const picked = [...w.querySelectorAll('[aria-pressed=true]')].map(x => x.textContent);
    if (!picked.length) { done(); return w.close(); }
    const msg = w.querySelector('[role=status]'); b.disabled = true; msg.textContent = 'Finding your artists…';
    const found = (await Promise.all(picked.map(n => resolveArtist(n).catch(() => null)))).filter(a => a?.id);
    if (!found.length) { b.disabled = false; msg.textContent = 'Could not reach the catalog. Try again or skip.'; return; }
    const ap = get('am_ap', {}); for (const a of found) ap[a.id] = (ap[a.id] || 0) + 3;
    set('am_ap', ap); done(); location.reload();
  };
  document.body.append(w); w.showModal();
}
