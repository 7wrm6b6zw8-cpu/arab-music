// Player artwork: tint taken from the cover, and a sharper cover when Deezer has the exact same song.
import { norm, WORKER } from './bodoApi.js?v=19';
const full = document.getElementById('full');
const readable = u => /^https:\/\/([a-z0-9-]+\.)*(albumaty\.com|mp3\.pm)\//i.test(u) ? `${WORKER}/file?u=${encodeURIComponent(u)}` : u;
const load = src => new Promise((ok, bad) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = bad; i.src = src; });
async function tint(src) {
  const c = document.createElement('canvas'); c.width = c.height = 16;
  const x = c.getContext('2d'); x.drawImage(await load(readable(src)), 0, 0, 16, 16);
  const p = x.getImageData(0, 0, 16, 16).data, sum = [0, 0, 0]; let all = 0;
  for (let i = 0; i < p.length; i += 4) { // colorful pixels count more than grey ones
    const w = 1 + Math.max(p[i], p[i + 1], p[i + 2]) - Math.min(p[i], p[i + 1], p[i + 2]);
    all += w; for (let k = 0; k < 3; k++) sum[k] += p[i + k] * w;
  }
  return sum.map(v => Math.round(v / all)).join(',');
}
async function sharper(img) {
  const m = navigator.mediaSession?.metadata;
  await img.decode().catch(() => {});
  if (!m?.title || !m.artist || !img.naturalWidth || img.naturalWidth >= 400 || !navigator.onLine) return;
  const list = (await (await fetch(`${WORKER}/dz?q=${encodeURIComponent(m.artist + ' ' + m.title)}`)).json()).data || [];
  const hit = list.find(x => x.cover && norm(x.title) === norm(m.title) && norm(x.artist.name) === norm(m.artist));
  if (!hit) return;
  await load(hit.cover);
  if (img.isConnected) img.src = hit.cover;
}
let last = '';
function check() {
  const img = full.querySelector('.fc img.big') || document.querySelector('#mini img'); if (!img || img.src === last) return;
  const src = last = img.src;
  tint(src).then(c => { if (last === src) document.documentElement.style.setProperty('--tint', c); }).catch(() => document.documentElement.style.removeProperty('--tint'));
  if (img.matches('.big')) sharper(img).catch(() => {});
}
for (const el of [full, document.getElementById('mini')]) if (el) new MutationObserver(check).observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
