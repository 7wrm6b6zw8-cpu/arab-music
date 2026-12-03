// BODO player. It looks like an <audio> element (src, paused, currentTime, play(), pause(), onended...), so the rest of the app does not care what is behind it.
//  - online songs  -> YouTube's own IFrame player, hidden. It runs on the phone itself, so YouTube does not block it the way it blocks servers.
//  - downloaded    -> a normal <audio> element playing the saved file (this one keeps playing with the screen locked on iPhone).
const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAESsAACJWAAACABAAZGF0YQAAAAA=';
const WHY = { 2: 'bad video id', 5: 'player error', 100: 'video removed', 101: 'embedding blocked', 150: 'embedding blocked', 153: 'embed needs a referrer' };
const SWAPPABLE = new Set([2, 5, 100, 101, 150]); // errors that belong to this one video, so another copy of the song can work

export function createPlayer() {
  const a = new Audio(); a.preload = 'none'; a.setAttribute('playsinline', '');
  const P = { onended: null, onerror: null, onplay: null, onpause: null, onloadedmetadata: null, ontimeupdate: null, lastError: null };
  const L = {};
  const emit = ev => { try { P['on' + ev] && P['on' + ev](); } catch (e) { console.warn(e); } (L[ev] || []).slice().forEach(f => { try { f(); } catch (e) { console.warn(e); } }); };

  let mode = 'au', yt = null, ytReady = null, apiP = null;
  let state = -1, ytId = '', want = false, pend = null, seq = 0, lastDur = 0, guardMute = false, poll = 0;
  let hiddenAt = 0, sysPaused = false;

  /* ----- plain <audio> (downloaded songs) ----- */
  ['ended', 'error', 'play', 'pause', 'loadedmetadata', 'timeupdate', 'playing'].forEach(ev => a.addEventListener(ev, () => { if (mode === 'au') emit(ev); }));

  /* ----- YouTube IFrame ----- */
  function loadApi() {
    if (window.YT && window.YT.Player) return Promise.resolve();
    if (apiP) return apiP;
    apiP = new Promise((res, rej) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => { try { prev && prev(); } catch {} res(); };
      const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.async = true;
      s.onerror = () => { apiP = null; s.remove(); const e = new Error('The YouTube player could not load'); e.why = 'YouTube player blocked or offline'; rej(e); };
      document.head.appendChild(s);
    });
    return apiP;
  }
  function ensureYt() {
    if (ytReady) return ytReady;
    ytReady = loadApi().then(() => new Promise(res => {
      let box = document.getElementById('ytbox');
      if (!box) { box = document.createElement('div'); box.id = 'ytbox'; box.setAttribute('aria-hidden', 'true'); box.style.cssText = 'position:fixed;left:-10000px;top:0;width:320px;height:180px;overflow:hidden;pointer-events:none'; box.innerHTML = '<div id="ytp"></div>'; document.body.appendChild(box); }
      yt = new window.YT.Player('ytp', {
        width: '320', height: '180', host: 'https://www.youtube-nocookie.com',
        playerVars: { autoplay: 1, controls: 0, disablekb: 1, fs: 0, rel: 0, modestbranding: 1, iv_load_policy: 3, playsinline: 1, origin: location.origin },
        events: { onReady: () => res(), onStateChange: e => onState(e.data), onError: e => onErr(e.data) },
      });
    })).catch(e => { ytReady = null; throw e; });
    return ytReady;
  }
  const stopPoll = () => { clearInterval(poll); poll = 0; };
  const startPoll = () => { if (!poll) poll = setInterval(tick, 500); };
  function clearPend() { if (!pend) return null; const p = pend; pend = null; clearTimeout(p.t1); clearTimeout(p.t2); clearTimeout(p.t3); return p; }
  const abortErr = () => { const e = new Error('superseded'); e.abort = true; return e; };

  function onState(s) {
    const prev = state; state = s;
    if (mode !== 'yt') return;
    if (s === 1 || s === 3) { const p = clearPend(); p && p.res(); }
    if (s === 1) { if (prev !== 1) { emit('play'); emit('playing'); } }
    else if (s === 2) {
      if (prev === 1 || prev === 3) {
        if (document.hidden && want && Date.now() - hiddenAt < 2500) sysPaused = true; // the phone paused us because the screen locked / the app went away
        emit('pause');
      }
    } else if (s === 0) emit('ended');
  }
  function onErr(code) {
    if (mode !== 'yt') return;
    const e = new Error('YouTube error ' + code); e.code = code; e.embed = SWAPPABLE.has(code); e.why = 'YouTube ' + code + (WHY[code] ? ' (' + WHY[code] + ')' : '');
    P.lastError = e;
    const p = clearPend();
    if (p) p.rej(e); else emit('error');
  }
  function tick() {
    if (mode !== 'yt' || !yt || !yt.getPlayerState) return;
    let d = 0; try { d = yt.getDuration() || 0; } catch {}
    if (d && d !== lastDur) { lastDur = d; emit('loadedmetadata'); }
    try { // if YouTube puts an ad in front, the video id is not ours: keep it quiet until the song comes back
      const vd = yt.getVideoData && yt.getVideoData(), bad = state === 1 && vd && vd.video_id && ytId && vd.video_id !== ytId;
      if (bad && !guardMute) { yt.mute(); guardMute = true; } else if (!bad && guardMute) { yt.unMute(); guardMute = false; }
    } catch {}
    if (state === 1) emit('timeupdate');
  }

  // iPhone pauses the hidden player when the screen locks. When the person comes back we resume, but only if that pause was the phone's doing, not theirs.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    if (mode !== 'yt' || !sysPaused) return;
    sysPaused = false;
    setTimeout(() => { if (mode === 'yt' && want && yt && (state === 2 || state === 5 || state === -1)) { try { yt.playVideo(); } catch {} } }, 500);
  });

  /* ----- the audio-element look-alike ----- */
  P.start = async function (o) {
    const me = ++seq;
    const old = clearPend(); if (old) old.rej(abortErr());
    sysPaused = false;
    if (o.url) { // a saved file
      mode = 'au'; stopPoll(); if (yt) { try { yt.stopVideo(); } catch {} } state = -1;
      a.src = o.url; return a.play();
    }
    mode = 'yt'; ytId = o.yt; want = true; try { a.pause(); } catch {}
    await ensureYt();
    if (me !== seq) throw abortErr();
    startPoll(); lastDur = 0;
    if (guardMute) { try { yt.unMute(); } catch {} guardMute = false; }
    return new Promise((res, rej) => {
      const nudge = () => { if (pend && state !== 1 && state !== 3) { try { yt.playVideo(); } catch {} } };
      pend = {
        res, rej,
        t1: setTimeout(nudge, 1500), t2: setTimeout(nudge, 4000),
        // still not playing after 9 s: the phone wants a tap (autoplay blocked). Say "ready" so the play button shows, and the next tap starts it.
        t3: setTimeout(() => { const p = clearPend(); if (p) { want = false; p.res(); } }, 9000),
      };
      try { yt.loadVideoById({ videoId: o.yt }); } catch (e) { clearPend(); rej(e); }
    });
  };
  P.play = () => {
    if (mode === 'yt') { want = true; sysPaused = false; try { yt && yt.playVideo(); } catch {} return Promise.resolve(); }
    return a.play();
  };
  P.pause = () => {
    if (mode === 'yt') { want = false; sysPaused = false; try { yt && yt.pauseVideo(); } catch {} } else a.pause();
  };
  P.unlock = () => { // lets iPhone play saved songs later; harmless for YouTube
    if (a.src) return;
    a.src = SILENT; a.play().then(() => { if (a.src.startsWith('data:')) a.pause(); }).catch(() => {});
  };
  P.warm = () => { loadApi().catch(() => {}); }; // start fetching the YouTube player code on the first tap, so the first song starts sooner
  P.addEventListener = (ev, fn) => { (L[ev] = L[ev] || []).push(fn); };

  Object.defineProperties(P, {
    src: { get: () => mode === 'yt' ? 'yt:' + ytId : a.src },
    paused: { get: () => mode === 'yt' ? !(state === 1 || state === 3 || (pend && want)) : a.paused },
    duration: { get: () => { if (mode !== 'yt') return a.duration; try { return (yt && yt.getDuration && yt.getDuration()) || 0; } catch { return 0; } } },
    currentTime: {
      get: () => { if (mode !== 'yt') return a.currentTime; try { return (yt && yt.getCurrentTime && yt.getCurrentTime()) || 0; } catch { return 0; } },
      set: v => { if (mode !== 'yt') { a.currentTime = v; return; } try { yt && yt.seekTo(+v || 0, true); } catch {} },
    },
    playbackRate: { get: () => a.playbackRate },
    engine: { get: () => mode },
  });
  return P;
}
