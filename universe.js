// Music Universe: your most played artists and the artists in the same style around them.
import { tasteIds } from './bodoApi.js?v=19';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const d = document.createElement('dialog'); d.id = 'cfg'; d.className = 'uni'; d.setAttribute('aria-label', 'Music Universe');
const node = (a, x, y, r) => `<g tabindex="0" role="button" data-artist="${+a.id}" transform="translate(${x} ${y})"><circle r="${r}"/><text dir="auto" y="${r + 13}">${esc(a.name)}</text></g>`;
function cluster(seed, near) {
  const spots = near.map((a, i) => { const t = i / near.length * 2 * Math.PI - Math.PI / 2; return [a, 170 + 125 * Math.cos(t), 140 + 98 * Math.sin(t)]; });
  return `<svg viewBox="0 0 340 280" role="group" aria-label="${esc(seed.name)}">${spots.map(([, x, y]) => `<line x1="170" y1="140" x2="${x}" y2="${y}"/>`).join('')}${spots.map(([a, x, y]) => node(a, x, y, 14)).join('')}<g class="me">${node(seed, 170, 140, 30)}</g></svg>`;
}
async function open() {
  const head = '<div class="top"><h2>Music Universe</h2><button data-close>Done</button></div>';
  d.innerHTML = head + '<p role="status">Loading…</p>'; d.showModal();
  let ap = {}; try { ap = JSON.parse(localStorage.getItem('am_ap')) || {}; } catch {}
  const T = await tasteIds().catch(() => []);
  const seeds = Object.entries(ap).sort((a, b) => b[1] - a[1]).map(([id]) => T.find(a => a.id === +id)).filter(Boolean).slice(0, 4);
  const used = new Set(seeds.map(a => a.id));
  const maps = seeds.map(s => {
    const near = T.filter(a => !used.has(a.id) && a.group === s.group && a.era === s.era).slice(0, 6);
    near.forEach(a => used.add(a.id));
    return cluster(s, near);
  });
  d.innerHTML = head + (maps.join('') || `<p>${T.length ? 'Play a few artists and your map will appear here.' : 'Couldn’t load the artists. Check your connection.'}</p>`);
}
function go(e) {
  if (e.target.closest('[data-close]')) return d.close();
  const g = e.target.closest('[data-artist]'); if (!g) return;
  d.close();
  const b = document.createElement('button'); b.dataset.act = 'artist'; b.dataset.id = g.dataset.artist; b.hidden = true;
  document.getElementById('view').append(b); b.click(); b.remove(); // reuse the app's own navigation
}
d.addEventListener('click', go);
d.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset.artist) { e.preventDefault(); go(e); } });
document.body.append(d);
addEventListener('bodo-universe', open);
