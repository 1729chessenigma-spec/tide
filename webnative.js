// Tide on the web: answers the same calls the Mac and Windows apps do. Songs come from the site's own /api (search),
// and play in YouTube's official embedded player, which stays visible in a small window (YouTube requires that).
window.TideDev = {
  native(emit) {
    const KEY = 'tide.data.v1', meta = new Map(), byQ = new Map(), real = new Map();   // meta: id -> { title, artist, art }; byQ: search text -> song; real: asked-for id -> YouTube video
    let yt = null, ready = null, vol = 0.8, rate = 1, ended = 0, video = '', want = null, lastState = -1;
    const box = document.createElement('div'); box.id = 'ytbox'; box.innerHTML = '<div id="ytp"></div>'; document.addEventListener('DOMContentLoaded', () => document.body.appendChild(box));
    if (document.body) document.body.appendChild(box);
    const clean = (t) => String(t || '').replace(/\s*[(\[][^)\]]*(official|lyric|audio|video|visuali[sz]er|remaster|explicit|clean|hd|4k|mv)[^)\]]*[)\]]/gi, '').replace(/\s*[-–]\s*topic$/i, '').trim();
    const first = (a) => String(a || '').split(/\s*(?:,|&|\sfeat\.?\s|\sft\.?\s|\sx\s)\s*/i)[0].trim();
    const remember = (list) => (list || []).forEach((t) => { const id = t.videoId || t.id; if (id) meta.set(id, { title: t.title, artist: t.artist, art: t.art, album: t.album || '', duration: t.duration || 0 }); byQ.set(((clean(t.title) + ' ' + first(t.artist)).trim()).toLowerCase(), t); });
    // A song from the catalogue has no video yet: ask the site which one it is (answered once per song for everyone).
    const videoOf = async (id) => {
      if (real.has(id)) return real.get(id);
      let t = meta.get(id), title = t && t.title, artist = t && t.artist, dur = (t && t.duration) || 0;
      const m = /^it:(.*)\|(.*)$/.exec(id); if (m && !t) { title = m[1]; artist = m[2]; }
      if (!title) return id;
      const r = await api('/api/resolve?title=' + encodeURIComponent(title) + '&artist=' + encodeURIComponent(artist) + '&dur=' + dur);
      if (r.videoId) real.set(id, r.videoId); return r.videoId || '';
    };
    window.__tideReal = (id) => real.get(id) || id;
    const api = async (path) => { const r = await fetch(path); const j = await r.json(); if (!r.ok) throw new Error(j.error || 'failed'); return j; };
    const load = () => ready || (ready = new Promise((resolve) => {
      window.onYouTubeIframeAPIReady = () => {
        yt = new YT.Player('ytp', { width: 320, height: 180, playerVars: { playsinline: 1, controls: 0, disablekb: 1, rel: 0, modestbranding: 1, origin: location.origin },
          events: { onReady: () => { yt.setVolume(vol * 100); resolve(yt); }, onStateChange: (e) => { if (e.data === 0) ended++; lastState = e.data; setTimeout(push, 30); }, onError: () => { ended += 0; emit('player', { video, playing: false, error: true }); } } });
      };
      const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; document.head.appendChild(s);
    }));
    const push = () => {
      if (!yt || !yt.getPlayerState || !video) return;
      let pos = 0, dur = 0; try { pos = yt.getCurrentTime() || 0; dur = yt.getDuration() || 0; } catch (_) {}
      const m = meta.get(video) || {}, st = yt.getPlayerState();
      emit('player', { title: m.title || '', artist: m.artist || '', art: m.art || '', video, page: video, playing: st === 1 || st === 3, position: pos, duration: dur, ad: false, ended });
      mediaSession(m, st, pos, dur);
    };
    // Keyboard media keys, headphone buttons and the phone's lock screen control the player, and show what is playing.
    let msFor = '', msHooked = false;
    const mediaSession = (m, st, pos, dur) => {
      const ms = navigator.mediaSession; if (!ms) return;
      try {
        if (!msHooked) {
          msHooked = true;
          for (const [a, act] of [['play', 'play'], ['pause', 'pause'], ['nexttrack', 'next'], ['previoustrack', 'previous']]) { try { ms.setActionHandler(a, () => emit('command', { action: act })); } catch (_) {} }
          try { ms.setActionHandler('seekto', (d) => { if (yt && d && d.seekTime != null) yt.seekTo(d.seekTime, true); }); } catch (_) {}
          try { ms.setActionHandler('seekbackward', () => { if (yt) yt.seekTo(Math.max(0, yt.getCurrentTime() - 10), true); }); ms.setActionHandler('seekforward', () => { if (yt) yt.seekTo(yt.getCurrentTime() + 10, true); }); } catch (_) {}
        }
        const k = video + '|' + (m.title || '');
        if (k !== msFor && m.title) { msFor = k; ms.metadata = new MediaMetadata({ title: m.title, artist: m.artist || '', album: m.album || '', artwork: m.art ? [{ src: m.art, sizes: '512x512' }] : [] }); }
        ms.playbackState = st === 1 || st === 3 ? 'playing' : st === 2 ? 'paused' : 'none';
        if (dur > 0 && ms.setPositionState) ms.setPositionState({ duration: dur, position: Math.min(pos, dur), playbackRate: rate || 1 });
      } catch (_) {}
    };
    setInterval(push, 500);
    return {
      platform: 'web',
      async call(cmd, args = {}) {
        switch (cmd) {
          case 'boot': { let data = ''; try { data = localStorage.getItem(KEY) || ''; } catch (_) {} return { data, version: 'web', formaClientId: '' }; }
          case 'save': try { localStorage.setItem(KEY, args.data); } catch (_) {} return true;
          case 'search': { const q = String(args.q || '').trim(); if (q.length < 2) return []; const l = await api('/api/search?q=' + encodeURIComponent(q)); remember(l); return l; }
          case 'resolve': {
            const q = String(args.q || '').toLowerCase(); let s = byQ.get(q);
            if (!s) { const l = await api('/api/search?q=' + encodeURIComponent(args.q)); remember(l); s = l[0]; }
            if (!s) return args.all ? [] : '';
            const r = await api('/api/resolve?title=' + encodeURIComponent(s.title) + '&artist=' + encodeURIComponent(s.artist) + '&dur=' + (s.duration || 0));
            if (!r.videoId) return args.all ? [] : '';
            meta.set(r.videoId, { title: s.title, artist: s.artist, art: s.art });
            return args.all ? [{ videoId: r.videoId, title: s.title, artist: s.artist, album: s.album || '', art: s.art, duration: s.duration }] : r.videoId;
          }
          case 'radio': { const m = meta.get(args.videoId) || {}; const l = await api('/api/radio?v=' + encodeURIComponent(args.videoId) + '&title=' + encodeURIComponent(m.title || '') + '&artist=' + encodeURIComponent(m.artist || ''));
            // catalogue songs have no video yet: give each a stand-in id ("it:title|artist") that play() turns into a real video the first time it is needed
            const out = (Array.isArray(l) ? l : []).filter((x) => x && x.title).map((x) => { const id = x.videoId || x.id || ('it:' + x.title + '|' + (x.artist || '')); return { ...x, id, videoId: id }; });
            remember(out); return out; }
          case 'play': { video = args.videoId; const vid = await videoOf(video); if (!vid) throw new Error('no video'); if (vid !== video && meta.get(video)) meta.set(vid, meta.get(video)); await load(); want = video;
            if (args.reload && yt.getVideoData && yt.getVideoData().video_id === vid) yt.seekTo(0, true); else yt.loadVideoById(vid); yt.setPlaybackRate(rate); setTimeout(push, 300); return true; }
          case 'toggle': if (yt) { yt.getPlayerState() === 1 ? yt.pauseVideo() : yt.playVideo(); setTimeout(push, 60); } return true;
          case 'resume': if (yt) yt.playVideo(); setTimeout(push, 60); return true;
          case 'pause': if (yt) yt.pauseVideo(); setTimeout(push, 60); return true;
          case 'seek': if (yt) { yt.seekTo(+args.t || 0, true); setTimeout(push, 60); } return true;
          case 'volume': vol = Math.max(0, Math.min(1, +args.v || 0)); if (yt) yt.setVolume(vol * 100); return true;
          case 'rate': rate = +args.v || 1; if (yt) yt.setPlaybackRate(rate); return true;
          case 'fetch': { const r = await api('/api/fetch?url=' + encodeURIComponent(args.url)); return r; }
          case 'copy': try { await navigator.clipboard.writeText(args.text); } catch (_) {} return true;
          case 'open': window.open(args.url, '_blank', 'noopener'); return true;
          case 'ytnext': case 'ytprev': return false;
          default: return true;      // link, nowplaying, discord, account, fastAds, restartPlayer, log, eq…: nothing to do here
        }
      },
    };
  },
};
