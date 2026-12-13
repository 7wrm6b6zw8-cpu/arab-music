// BODO sound: equalizer, speed, crossfade and the visualizer.
// Normal playback is direct from the music site (fastest, lightest on battery). The equalizer, crossfade and
// visualizer need the Web Audio API, which only accepts audio the browser is allowed to inspect, so while one of
// them is ON the songs come through our Worker instead. All three are OFF until you switch them on.
export const BANDS = [
  { f: 60, type: 'lowshelf', label: '60 Hz' }, { f: 230, type: 'peaking', label: '230 Hz' }, { f: 910, type: 'peaking', label: '910 Hz' },
  { f: 3600, type: 'peaking', label: '3.6 kHz' }, { f: 14000, type: 'highshelf', label: '14 kHz' }
];
export const PRESETS = [
  { id: 'flat', label: 'Flat', bands: [0, 0, 0, 0, 0] }, { id: 'bass', label: 'Bass Boost', bands: [6, 4.5, 0, 1.5, 2] },
  { id: 'vocal', label: 'Vocal', bands: [-2, 0.5, 4.5, 4, 1.5] }, { id: 'warm', label: 'Warm', bands: [3.5, 2.5, 1, -1.5, -2.5] },
  { id: 'night', label: 'Night Chill', bands: [3, 1.5, -1, 1.5, -1.5] }
];
export const RATES = [0.75, 0.9, 1, 1.15, 1.25, 1.5];
export const FADES = [0, 2, 4, 6];
const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAESsAACJWAAACABAAZGF0YQAAAAA=';

export const clean = j => {
  const o = { preset: 'flat', eq: [0, 0, 0, 0, 0], rate: 1, fade: 0, viz: false };
  if (!j || typeof j !== 'object') return o;
  const eq = Array.isArray(j.eq) ? j.eq : Array.isArray(j.eqBands) ? j.eqBands : null; // (the other BODO app calls these eqBands / playbackRate / crossfadeSec)
  if (eq && eq.length === 5 && eq.every(Number.isFinite)) o.eq = eq.map(v => Math.max(-12, Math.min(12, v)));
  const p = j.preset ?? j.eqPreset; o.preset = PRESETS.some(x => x.id === p) || p === 'custom' ? p : (o.eq.some(Boolean) ? 'custom' : 'flat');
  const r = +(j.rate ?? j.playbackRate); if (r >= 0.5 && r <= 2) o.rate = r;
  const f = +(j.fade ?? j.crossfadeSec); if (FADES.includes(f)) o.fade = f;
  o.viz = j.viz === true;
  return o;
};
export const prefs = (() => { try { return clean(JSON.parse(localStorage.getItem('am_audio'))); } catch { return clean(null); } })();
const save = () => { try { localStorage.setItem('am_audio', JSON.stringify(prefs)); } catch {} };
export const needDsp = () => prefs.eq.some(v => v !== 0) || prefs.fade > 0 || prefs.viz;

let WORKER = ''; export const config = o => { WORKER = o.WORKER || WORKER; };
// the address a song needs so that Web Audio may read it ('' = not possible, play it directly)
export function corsUrl(url) {
  if (!url) return '';
  if (/^(blob|data):/.test(url) || (WORKER && url.startsWith(WORKER))) return url;
  if (/^https:\/\/([a-z0-9-]+\.)*(albumaty\.com|mp3\.pm)\//i.test(url)) return `${WORKER}/file?u=${encodeURIComponent(url)}`;
  return '';
}

/* ---------- Web Audio graph: deck -> deck gain -> 5 EQ filters -> analyser -> master -> speakers ---------- */
const E = { ctx: null, filters: [], analyser: null, master: null, decks: [], active: 0 };
export const dspReady = () => !!E.ctx && E.decks.length === 2;
export const deckEl = i => E.decks[i]?.el || null;
export const isDspEl = el => E.decks.some(d => d.el === el);
export const activeIdx = () => E.active;
export const setActiveIdx = i => { E.active = i; };
export const idxOf = el => E.decks.findIndex(d => d.el === el);

// Call from a tap (iPhone only allows audio to start from one). `wire(el)` gives the new players their events.
export function ensureDsp(wire) {
  if (dspReady()) { if (E.ctx.state === 'suspended') E.ctx.resume().catch(() => {}); return true; }
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return false;
    const ctx = new Ctx(); ctx.resume().catch(() => {});
    const filters = BANDS.map((b, i) => { const f = ctx.createBiquadFilter(); f.type = b.type; f.frequency.value = b.f; if (b.type === 'peaking') f.Q.value = 1.05; f.gain.value = prefs.eq[i]; return f; });
    for (let i = 0; i < filters.length - 1; i++) filters[i].connect(filters[i + 1]);
    const analyser = ctx.createAnalyser(); analyser.fftSize = 128; analyser.smoothingTimeConstant = 0.78;
    const master = ctx.createGain(); master.gain.value = 1;
    filters[filters.length - 1].connect(analyser); analyser.connect(master); master.connect(ctx.destination);
    const decks = [0, 1].map(() => {
      const el = new Audio(); el.preload = 'none'; el.crossOrigin = 'anonymous'; wire(el);
      const gain = ctx.createGain(); ctx.createMediaElementSource(el).connect(gain); gain.connect(filters[0]);
      return { el, gain };
    });
    Object.assign(E, { ctx, filters, analyser, master, decks, active: 0 });
    for (const d of decks) { d.el.src = SILENT; d.el.play().then(() => { if (d.el.src === SILENT) d.el.pause(); }).catch(() => {}); } // lets iPhone start them later
    return true;
  } catch { return false; }
}

export function applyEq() {
  if (!E.ctx) return;
  E.filters.forEach((f, i) => { try { f.gain.setTargetAtTime(prefs.eq[i], E.ctx.currentTime, 0.02); } catch { f.gain.value = prefs.eq[i]; } });
}
export function setBand(i, v) { prefs.eq[i] = Math.max(-12, Math.min(12, +v || 0)); prefs.preset = prefs.eq.some(Boolean) ? 'custom' : 'flat'; applyEq(); save(); }
export function setPreset(id) { const p = PRESETS.find(x => x.id === id); if (!p) return; prefs.preset = id; prefs.eq = p.bands.slice(); applyEq(); save(); }
export function setRate(r) { prefs.rate = r; save(); }
export function setFade(s) { prefs.fade = s; save(); }
export function setViz(on) { prefs.viz = !!on; save(); }
export function reset() { Object.assign(prefs, clean(null)); applyEq(); save(); }
export function restore(j) { Object.assign(prefs, clean(j)); applyEq(); save(); }
export function rateTo(el) { const r = prefs.rate; try { el.defaultPlaybackRate = r; el.playbackRate = r; el.preservesPitch = true; el.mozPreservesPitch = true; el.webkitPreservesPitch = true; } catch {} }

// Fade a deck in (dir = 1) or out (dir = -1) with an equal-power curve, so the middle of a crossfade isn't quieter
export function fade(i, dir, sec) {
  const g = E.decks[i]?.gain.gain; if (!g) return;
  const t = E.ctx.currentTime, n = 32, c = new Float32Array(n);
  for (let k = 0; k < n; k++) { const x = k / (n - 1); c[k] = dir > 0 ? Math.sin(x * Math.PI / 2) : Math.cos(x * Math.PI / 2); }
  try { g.cancelScheduledValues(t); g.setValueCurveAtTime(c, t, Math.max(0.1, sec)); } catch { g.value = dir > 0 ? 1 : 0; }
}
export function setGain(i, v) { const g = E.decks[i]?.gain.gain; if (!g) return; try { g.cancelScheduledValues(E.ctx.currentTime); g.setValueAtTime(v, E.ctx.currentTime); } catch { g.value = v; } }
export function setMaster(v) { if (!E.master) return; try { E.master.gain.cancelScheduledValues(E.ctx.currentTime); E.master.gain.setValueAtTime(v, E.ctx.currentTime); } catch { E.master.gain.value = v; } }

/* ---------- visualizer: a soft spectrum behind the player, about 30 frames a second, only while it can be seen ---------- */
export function startViz(canvas, live) {
  const g = canvas.getContext && canvas.getContext('2d'); if (!g || !E.analyser) return () => {};
  const buf = new Uint8Array(E.analyser.frequencyBinCount), bars = 40, sm = new Float32Array(bars);
  let raf = 0, last = 0, cleared = false;
  const loop = ts => {
    raf = requestAnimationFrame(loop); if (ts - last < 33) return; last = ts;
    const on = live(), w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    const dpr = Math.min(devicePixelRatio || 1, 2); if (canvas.width !== Math.round(w * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    if (!on) { if (!cleared) { g.clearRect(0, 0, canvas.width, canvas.height); cleared = true; } return; }
    cleared = false; E.analyser.getByteFrequencyData(buf);
    g.clearRect(0, 0, canvas.width, canvas.height);
    const gr = g.createLinearGradient(0, canvas.height, 0, canvas.height * 0.55); gr.addColorStop(0, 'rgba(229,96,127,.5)'); gr.addColorStop(1, 'rgba(212,168,90,.05)');
    g.fillStyle = gr; const bw = canvas.width / bars;
    for (let i = 0; i < bars; i++) {
      const v = buf[Math.floor(i * 0.9 * (buf.length / bars)) + 1] / 255; sm[i] += (v - sm[i]) * 0.5;
      const bh = Math.max(2, sm[i] * canvas.height * 0.42);
      g.fillRect(i * bw + bw * 0.18, canvas.height - bh, bw * 0.64, bh);
    }
  };
  raf = requestAnimationFrame(loop);
  return () => cancelAnimationFrame(raf);
}
