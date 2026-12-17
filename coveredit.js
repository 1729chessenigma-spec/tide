// Tide: make a playlist's cover your own. Pick a colour style (with a symbol or an initial), a picture from this
// computer, or the cover of one of its songs. The result is kept as a picture on the playlist, so it shows everywhere.
(() => {
  const PRESETS = [['#ff6a5c', '#7b2ff7'], ['#ff9a3c', '#d6336c'], ['#f7c948', '#f76b1c'], ['#3ddc97', '#0b7a75'], ['#37c6f4', '#2457d6'], ['#8b7bff', '#3a1c8f'], ['#ff7eb3', '#7a2e7e'], ['#9be15d', '#00a58e'], ['#f0f0f0', '#7a7a7a'], ['#434343', '#000000'], ['#e8cba7', '#8b5e3c'], ['#00c6ff', '#0072ff']];
  const GLYPHS = [['', 'None'], ['initial', 'Initial'], ['♪', '♪'], ['♥', '♥'], ['★', '★'], ['☾', '☾'], ['☀', '☀'], ['✦', '✦'], ['🎧', '🎧'], ['🔥', '🔥'], ['🌊', '🌊'], ['🌙', '🌙']];
  const SIZE = 640;
  const get = (id) => (D.playlists || []).find((p) => p.id === id);
  const canvas = () => { const c = document.createElement('canvas'); c.width = c.height = SIZE; return c; };
  function paint(o, name) {
    const c = canvas(), x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, SIZE, SIZE); g.addColorStop(0, o.c1); g.addColorStop(1, o.c2); x.fillStyle = g; x.fillRect(0, 0, SIZE, SIZE);
    const h = x.createRadialGradient(SIZE * 0.2, SIZE * 0.1, 0, SIZE * 0.2, SIZE * 0.1, SIZE * 0.8); h.addColorStop(0, 'rgba(255,255,255,.38)'); h.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = h; x.fillRect(0, 0, SIZE, SIZE);
    const s = x.createRadialGradient(SIZE, SIZE, 0, SIZE, SIZE, SIZE * 0.9); s.addColorStop(0, 'rgba(0,0,0,.35)'); s.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = s; x.fillRect(0, 0, SIZE, SIZE);
    const glyph = o.glyph === 'initial' ? String(name || '?').trim().slice(0, 1).toUpperCase() : o.glyph;
    if (glyph) { x.fillStyle = 'rgba(255,255,255,.94)'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.shadowColor = 'rgba(0,0,0,.3)'; x.shadowBlur = 30; x.shadowOffsetY = 8; x.font = `700 ${Math.round(SIZE * (o.glyph === 'initial' ? 0.5 : 0.44))}px -apple-system, "SF Pro Display", "Helvetica Neue", sans-serif`; x.fillText(glyph, SIZE / 2, SIZE / 2 + SIZE * 0.03); }
    return c.toDataURL('image/jpeg', 0.9);
  }
  function fromImage(img) {
    const c = canvas(), x = c.getContext('2d'), s = Math.min(img.naturalWidth, img.naturalHeight);
    x.drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, SIZE, SIZE);
    return c.toDataURL('image/jpeg', 0.9);
  }
  const loadFile = (f) => new Promise((res, rej) => { const u = URL.createObjectURL(f), im = new Image(); im.onload = () => { URL.revokeObjectURL(u); res(im); }; im.onerror = () => { URL.revokeObjectURL(u); rej(new Error('bad image')); }; im.src = u; });
  // A song's own cover, drawn through a canvas where the server allows it.
  const fromUrl = (url) => new Promise((res, rej) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => { try { res(fromImage(im)); } catch (e) { rej(e); } }; im.onerror = () => rej(new Error('blocked')); im.src = hiRes(url); });

  // Spotify playlists get their pictures again on a sync: the chosen one is put back.
  const reapply = () => { (D.playlists || []).forEach((p) => { if (p.cvx && p.cvx.data && p.art !== p.cvx.data) p.art = p.cvx.data; }); };
  const wrap = (obj, k) => { const f = obj[k]; if (typeof f === 'function') obj[k] = function (...a) { try { reapply(); } catch (_) {} return f.apply(this, a); }; };
  const paintX = () => {
    const x = D.coverX || {};
    Object.keys(x).forEach((id) => { const d = x[id] && x[id].data; if (!d) return;
      const sel = [`[data-open="${CSS.escape(id)}"] .cv`, ...(View.id === id ? ['.head .cv'] : [])].join(',');
      document.querySelectorAll(sel).forEach((cv) => { if (cv.dataset.cx === d) return; cv.dataset.cx = d; cv.classList.remove('liked', 'gen', 'mosaic', 'frame'); cv.innerHTML = `<img src="${d}" alt="">`; });
    });
  };
  const after = (obj, k) => { const f = obj[k]; if (typeof f === 'function') obj[k] = function (...a) { const r = f.apply(this, a); try { paintX(); } catch (_) {} return r; }; };
  try { wrap(render, 'side'); wrap(render, 'page'); after(render, 'side'); after(render, 'page'); } catch (_) {}

  // What is being edited: a playlist (its picture is kept on it) or anything else with a page (Liked Songs, a mix), kept by id.
  const X = () => (D.coverX = D.coverX || {});
  function target(id) {
    const p = get(id);
    if (p) return { id, name: p.name, tracks: p.tracks || [], art: p.art, cvx: p.cvx,
      save(art, cvx) { if (p.artOrig === undefined && !p.cvx) p.artOrig = p.art || ''; p.art = art; p.cvx = cvx; },
      reset() { p.art = p.artOrig !== undefined ? p.artOrig : (p.cvx ? '' : p.art); delete p.artOrig; delete p.cvx; } };
    const c = View.c && View.c.id === id ? View.c : null;
    if (!c && id !== 'liked') return null;
    const cur = X()[id];
    return { id, name: id === 'liked' ? 'Liked Songs' : c.name, tracks: id === 'liked' ? (D.liked || []) : (c.tracks || []), art: cur ? cur.data : '', cvx: cur,
      save(art, cvx) { X()[id] = { ...cvx, data: art }; }, reset() { delete X()[id]; } };
  }
  function open(id) {
    const p = target(id); if (!p) return;
    const cx = p.cvx || {};
    const st = { c1: cx.c1 || PRESETS[4][0], c2: cx.c2 || PRESETS[4][1], glyph: cx.glyph ?? 'initial', data: p.art || '', kind: cx.kind || (p.art ? 'image' : 'style'), busy: false, note: '' };
    const refresh = () => { if (st.kind === 'style') st.data = paint(st, p.name); Modal.render(); };
    if (st.kind === 'style' && !p.art) st.data = paint(st, p.name);
    const songs = (p.tracks || []).filter((t) => t.art).slice(0, 12);
    Modal.open({
      className: 'covered-edit', state: st,
      render: () => `<div class="ts ce"><h2>Playlist cover</h2>
        <div class="ce-top"><span class="cv ce-prev">${st.data ? `<img src="${st.data}" alt="">` : icon('note')}</span>
          <div class="ce-side"><div class="ce-lab">Colours</div><div class="ce-sw">${PRESETS.map((c, i) => `<button class="ce-dot${st.kind === 'style' && st.c1 === c[0] ? ' on' : ''}" data-a="preset" data-i="${i}" style="background:linear-gradient(135deg,${c[0]},${c[1]})" aria-label="Colours ${i + 1}"></button>`).join('')}</div>
            <div class="ce-pick"><label>From <input type="color" data-in="c1" value="${st.c1}"></label><label>to <input type="color" data-in="c2" value="${st.c2}"></label></div></div></div>
        <div class="ce-lab">Symbol</div><div class="ce-gl">${GLYPHS.map(([v, l]) => `<button class="chip2${st.glyph === v && st.kind === 'style' ? ' on' : ''}" data-a="glyph" data-v="${esc(v)}">${esc(l)}</button>`).join('')}</div>
        ${songs.length ? `<div class="ce-lab">Or use a song’s cover</div><div class="ce-songs">${songs.map((t, i) => `<button class="ce-song" data-a="song" data-i="${i}" title="${esc(t.title)}"><span class="cv"><img src="${esc(t.art)}" alt="" loading="lazy"></span></button>`).join('')}</div>` : ''}
        ${st.note ? `<p class="ce-note">${esc(st.note)}</p>` : ''}
        <div class="ts-foot"><span><button class="btn ghost small" data-a="upload">Choose a picture…</button> <button class="btn ghost small" data-a="reset">Back to automatic</button></span><button class="btn" data-a="save">${st.busy ? 'Working…' : 'Save'}</button></div></div>`,
      ins: { c1: (v) => { st.c1 = v; st.kind = 'style'; st.data = paint(st, p.name); const i = Modal.el && Modal.el.querySelector('.ce-prev'); if (i) i.innerHTML = `<img src="${st.data}" alt="">`; }, c2: (v) => { st.c2 = v; st.kind = 'style'; st.data = paint(st, p.name); const i = Modal.el && Modal.el.querySelector('.ce-prev'); if (i) i.innerHTML = `<img src="${st.data}" alt="">`; } },
      acts: {
        x: () => Modal.close(),
        preset: (t) => { const c = PRESETS[+t.dataset.i]; st.c1 = c[0]; st.c2 = c[1]; st.kind = 'style'; refresh(); },
        glyph: (t) => { st.glyph = t.dataset.v; st.kind = 'style'; refresh(); },
        song: async (t) => { const s = songs[+t.dataset.i]; if (!s) return; st.busy = true; st.note = ''; Modal.render(); try { st.data = await fromUrl(s.art); st.kind = 'image'; } catch (_) { st.data = s.art; st.kind = 'link'; } st.busy = false; Modal.render(); },
        upload: () => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.onchange = async () => { const f = i.files && i.files[0]; if (!f) return; try { st.data = fromImage(await loadFile(f)); st.kind = 'image'; st.note = ''; } catch (_) { st.note = 'That picture could not be opened.'; } Modal.render(); }; i.click(); },
        reset: () => { p.reset(); save(); render.side(); render.page(); Modal.close(); toast('Cover set back to automatic'); },
        save: () => { if (!st.data) { Modal.close(); return; } p.save(st.data, { kind: st.kind, c1: st.c1, c2: st.c2, glyph: st.glyph, data: st.kind === 'link' ? '' : st.data }); save(); render.side(); render.page(); Modal.close(); toast('Cover saved'); },
      },
    });
  }
  // The button on a playlist's page, and the cover itself.
  const _pc = PAGES.collection;
  PAGES.collection = function (...a) {
    let html = _pc.apply(this, a); const c = View.c;
    if (!c || c.artist || c.album) return html;
    return html.replace('<div class="actions">', '<div class="actions"><button class="btn ghost small" data-act="edit-cover">Change cover</button>').replace('<div class="head"><span class="cv', '<div class="head"><span data-act="edit-cover" title="Change cover" role="button" class="cv editable');
  };
  const _act = act;
  act = function (a, b) { if (a === 'edit-cover') { open(View.id); return; } return _act(a, b); };
  // A "Change cover" item in a playlist's right-click menu, where the app has one for playlists.
  window.CoverEdit = { open };
})();
