// BODO pictures: sharper covers (from the Worker) and the colours of a cover for the soft glow behind the app.
let WORKER = '';
export const config = o => { WORKER = o.WORKER || WORKER; };

const DAY = 864e5, mem = new Map(), fly = new Map();
// the music site's pictures are small thumbnails; Deezer / iTunes / blob pictures are already sharp
export const isLowRes = url => !url || (/albumaty\.com/i.test(url) && !/^(blob|data):/.test(url));

// type: 'song' | 'album' | 'artist'. Returns '' when no sure match exists. Remembered for 14 days.
export function hdCover(type, title, artist, hint = '') {
  const key = `${type}:${title}:${artist}:${hint}`.toLowerCase().slice(0, 140), ck = 'am_c_hd:' + key;
  if (mem.has(key)) return Promise.resolve(mem.get(key));
  try { const s = JSON.parse(localStorage.getItem(ck)); if (s && Date.now() - s.t < 14 * DAY) { mem.set(key, s.v); return Promise.resolve(s.v); } } catch {}
  if (fly.has(key)) return fly.get(key);
  const p = (async () => {
    try {
      const q = new URLSearchParams({ type, title: title || '', artist: artist || '' }); if (hint) q.set('song', hint);
      const r = await fetch(`${WORKER}/art?${q}`); if (!r.ok) return '';
      const u = ((await r.json()).url || '');
      mem.set(key, u);
      if (u) { try { localStorage.setItem(ck, JSON.stringify({ t: Date.now(), v: u })); } catch {} }
      return u;
    } catch { return ''; } finally { fly.delete(key); }
  })();
  fly.set(key, p); return p;
}

/* ---------- cover colours ---------- */
export const DEFAULT = { primary: '#7D1938', secondary: '#D65479', glow: '#D4A85A' };
export function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; let h = 0, s = 0;
  if (mx !== mn) { const d = mx - mn; s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; }
  return [h, s * 100, l * 100];
}
export function hslToHex(h, s, l) {
  s /= 100; l /= 100; const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return '#' + [f(0), f(8), f(4)].map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join('');
}
// pixels -> { primary, secondary, glow }; picks the most colourful mid-brightness pixel and builds three related tones
export function paletteFrom(data) {
  const c = [];
  for (let i = 0; i < data.length; i += 4) { const [h, s, l] = rgbToHsl(data[i], data[i + 1], data[i + 2]); if (l < 15 || l > 82 || s < 14) continue; c.push({ h, s, score: s * (1 - Math.abs(l - 48) / 60) }); }
  if (!c.length) return DEFAULT;
  c.sort((a, b) => b.score - a.score); const { h, s } = c[0], sat = Math.max(40, Math.min(68, s));
  return { primary: hslToHex(Math.round(h), Math.round(sat), 30), secondary: hslToHex(Math.round((h + 22) % 360), Math.round(Math.min(72, sat + 8)), 56), glow: hslToHex(Math.round((h + 42) % 360), 62, 54) };
}
const pal = new Map();
// Reads the cover through the Worker (the music site's pictures can't be read directly). One small picture per song, remembered.
export async function palette(url) {
  if (!url) return DEFAULT; if (pal.has(url)) return pal.get(url);
  try {
    const via = /^(blob|data):/.test(url) || !/albumaty\.com|mp3\.pm/i.test(url) ? url : `${WORKER}/file?u=${encodeURIComponent(url)}`;
    const img = await new Promise((ok, no) => { const e = new Image(); e.crossOrigin = 'anonymous'; e.referrerPolicy = 'no-referrer'; e.onload = () => ok(e); e.onerror = no; e.src = via; });
    const cv = document.createElement('canvas'); cv.width = cv.height = 16; const g = cv.getContext('2d'); if (!g) return DEFAULT;
    g.drawImage(img, 0, 0, 16, 16); const p = paletteFrom(g.getImageData(0, 0, 16, 16).data);
    pal.set(url, p); return p;
  } catch { return DEFAULT; }
}
