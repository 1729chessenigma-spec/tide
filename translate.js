// Tide lyric translation: when a song's lyrics aren't in English, each foreign line gets its English meaning underneath,
// smaller and dimmer. Lines already in English are left alone. Translations are remembered, so they work offline later.
(() => {
  const ON = () => !D.settings || D.settings.translate !== false;
  const TR = () => D.trans || (D.trans = {});
  const norm = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '');
  const trim = (o) => { const k = Object.keys(o); if (k.length > 160) for (const x of k.slice(0, k.length - 120)) delete o[x]; };
  const URLBASE = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=en&dt=t&q=';

  async function ask(text) {
    const r = await Native.call('fetch', { url: URLBASE + encodeURIComponent(text) }).catch(() => null);
    if (!r || r.status !== 200) return null;
    try { const j = JSON.parse(r.body); return { segs: (j[0] || []).filter((x) => x && x[1] != null), lang: j[2] || '' }; } catch (_) { return null; }
  }
  // A group of lines in one request: the answer comes back in pieces that cover the text in order, so each piece
  // belongs to the line it starts in.
  async function group(lines) {
    const joined = lines.join('\n'), got = await ask(joined);
    if (!got) return null;
    const starts = []; let p = 0; for (const l of lines) { starts.push(p); p += l.length + 1; }
    const out = lines.map(() => ''); let pos = 0, total = 0;
    for (const s of got.segs) {
      let i = starts.length - 1; while (i > 0 && starts[i] > pos) i--;
      out[i] = (out[i] + ' ' + String(s[0] || '').replace(/\n/g, ' ')).trim();
      pos += String(s[1] || '').length; total = pos;
    }
    if (Math.abs(total - joined.length) > 2) return { lang: got.lang, out: null };
    return { lang: got.lang, out };
  }
  async function single(line) { const g = await ask(line); return g ? { lang: g.lang, text: g.segs.map((s) => s[0]).join(' ').trim() } : null; }
  // A song that is mostly English can still hold a line in another language, and one request has only one detected
  // language. So each distinct line is asked about on its own, a few at a time, and kept only if it wasn't English.
  async function perLine(lines, idx, key) {
    const uniq = new Map(); for (const i of idx) { const n = norm(lines[i]); if (n.length > 2 && !uniq.has(n)) uniq.set(n, lines[i].replace(/\s+/g, ' ').trim()); }
    const found = new Map(), queue = [...uniq.entries()]; let failed = 0;
    const worker = async () => {
      for (let e; (e = queue.shift()) && lyrics.key === key;) {
        const r = await single(e[1]); if (!r) { failed++; continue; }
        if (r.lang && r.lang !== 'en' && norm(r.text) !== e[0]) found.set(e[0], r.text);
      }
    };
    await Promise.all([worker(), worker(), worker(), worker(), worker()]);
    if (lyrics.key !== key || (failed && failed >= uniq.size)) return null;
    return { lang: 'en', tr: lines.map((l) => found.get(norm(l)) || '') };
  }

  // One line, with a second service to try when the first turns it away (too many asks, or a hiccup).
  async function one(text, sl) {
    const tryUrl = async (url, parse) => { const r = await Native.call('fetch', { url }).catch(() => null); if (!r || r.status !== 200) return ''; try { return String(parse(JSON.parse(r.body)) || '').replace(/\s+/g, ' ').trim(); } catch (_) { return ''; } };
    const q = encodeURIComponent(text), hint = sl || 'auto';
    let out = await tryUrl('https://translate.googleapis.com/translate_a/single?client=gtx&sl=' + hint + '&tl=en&dt=t&q=' + q, (j) => (j[0] || []).map((x) => (x && x[0]) || '').join(' '));
    if (!out) out = await tryUrl('https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=' + hint + '&tl=en&q=' + q, (j) => j && j.sentences ? j.sentences.map((x) => x.trans || '').join(' ') : Array.isArray(j) ? (typeof j[0] === 'string' ? j[0] : (j[0] && j[0][0]) || '') : '');
    return out;
  }

  async function translate(lines, key) {
    const idx = []; lines.forEach((l, i) => { if (l && l.trim() && /\p{L}/u.test(l)) idx.push(i); });
    if (!idx.length) return { lang: 'en', tr: [] };
    const tr = lines.map(() => ''); let lang = '';
    for (let a = 0; a < idx.length; a += 30) {
      const part = idx.slice(a, a + 30), texts = part.map((i) => lines[i].replace(/\s+/g, ' ').trim());
      const g = await group(texts); if (!g) break;      // the bulk way was refused: the line-by-line way below takes over
      if (!a) { lang = g.lang; if (lang === 'en') return await perLine(lines, idx, key); }
      if (g.out) part.forEach((i, k) => { tr[i] = g.out[k]; });
      else for (const i of part) { const s = await single(lines[i]); if (s) tr[i] = s.text; }    // pieces didn't line up: one by one
      if (lyrics.key !== key) return null;
    }
    // Some songs (Hindi in particular) come back from the bulk request unchanged: ask line by line, with the script as a hint.
    const foreign = idx.filter((i) => /[^\u0000-\u024F]/.test(lines[i]));
    const done = () => foreign.filter((i) => tr[i] && norm(tr[i]) !== norm(lines[i])).length;
    if (foreign.length && done() < foreign.length * 0.4) {
      const hint = (x) => /[\u0900-\u097F]/.test(x) ? 'hi' : /[\u3040-\u30FF]/.test(x) ? 'ja' : /[\u1100-\u11FF\uAC00-\uD7AF]/.test(x) ? 'ko' : /[\u0600-\u06FF]/.test(x) ? 'ar' : /[\u0400-\u04FF]/.test(x) ? 'ru' : /[\u0E00-\u0E7F]/.test(x) ? 'th' : /[\u0B80-\u0BFF]/.test(x) ? 'ta' : /[\u0980-\u09FF]/.test(x) ? 'bn' : 'auto';
      const queue = foreign.filter((i) => !(tr[i] && norm(tr[i]) !== norm(lines[i])));
      const worker = async () => {
        for (let i; (i = queue.shift()) !== undefined && lyrics.key === key;) {
          const text = lines[i].replace(/\s+/g, ' ').trim();
          const out = await one(text, hint(text));
          if (out && norm(out) !== norm(text)) tr[i] = out;
        }
      };
      await Promise.all([worker(), worker(), worker(), worker(), worker()]);
      if (lyrics.key !== key) return null;
      if (!lang || lang === 'en') lang = 'x';
    }
    return { lang, tr: tr.map((t, i) => (t && norm(t) !== norm(lines[i]) ? t : '')) };
  }

  const linesNow = () => lyrics.state === 'synced' ? lyrics.lines.map((l) => l.text) : lyrics.state === 'plain' ? lyrics.plain.split('\n') : [];
  const sigOf = () => 'v3|' + lyrics.key + '|' + (lyrics.rec ? lyrics.rec.id : '');
  let started = '', retryAt = 0, retrySig = '';
  async function ensure() {
    if (!ON() || !lyrics.rec || !(lyrics.state === 'synced' || lyrics.state === 'plain')) return;
    const sig = sigOf(), key = lyrics.key; if (started === sig) return; if (Date.now() < retryAt && retrySig === sig) return; started = sig;
    const have = TR()[sig];
    if (have && have.tr && have.tr.some(Boolean)) { lyrics.tr = { sig, ...have }; return; }
    lyrics.tr = null;
    const lines = linesNow(), r = await translate(lines, key);
    if (!r || sigOf() !== sig) { if (sigOf() === sig && !r) { started = ''; retryAt = Date.now() + 40000; retrySig = sig; } return; }
    if (r.tr.some(Boolean)) { TR()[sig] = r; trim(TR()); save(); }
    lyrics.tr = { sig, ...r };
    if (r.tr.some(Boolean)) lyrics.draw();
    else if (lines.some((l) => /[^\u0000-\u024F]/.test(l))) { started = ''; retryAt = Date.now() + 40000; retrySig = sig; }   // foreign lyrics and nothing came back: try again in a while
  }
  const _draw = lyrics.draw;
  lyrics.draw = function () { const r = _draw.apply(this, arguments); try { ensure(); } catch (_) {} return r; };
  const _html = lyrics.html;
  lyrics.html = function () {
    let h = _html.apply(this, arguments);
    const t = lyrics.tr; if (!ON() || !t || t.sig !== sigOf() || !t.tr || !t.tr.some(Boolean)) return h;
    const add = (txt) => (txt ? `<small class="tr">${esc(txt)}</small>` : '');
    if (lyrics.state === 'synced') return h.replace(/<p data-l="(\d+)"([^>]*)>([\s\S]*?)<\/p>/g, (m, i, rest, body) => `<p data-l="${i}"${rest}>${body}${add(t.tr[+i])}</p>`);
    let n = 0; return h.replace(/<p>([\s\S]*?)<\/p>/g, (m, body) => `<p>${body}${add(t.tr[n++])}</p>`);
  };
  const css = document.createElement('style');
  css.textContent = '.lyr p small.tr{display:block;margin-top:3px;font-size:13px;font-weight:500;line-height:1.3;letter-spacing:0;color:rgba(255,255,255,.3);transition:color .25s}.lyr p.on small.tr{color:rgba(255,255,255,.58)}.lyr p.past small.tr{color:rgba(255,255,255,.36)}.lyr.plain p small.tr{color:rgba(255,255,255,.45);font-size:12.5px}';
  css.textContent += '.f-lyr p small.tr{display:block;margin-top:6px;font-size:.5em;font-weight:500;letter-spacing:0;line-height:1.3;opacity:.5}.f-lyr p.on small.tr{opacity:.8}';
  document.head.appendChild(css);
  // Settings switch.
  const _set = PAGES.settings;
  PAGES.settings = function (...a) {
    const html = _set.apply(this, a);
    const sec = `<section><div><h3>Translate lyrics to English</h3><p>When a song’s lyrics are in another language, each line gets its English meaning underneath in smaller, dimmer text.</p></div><button class="switch${ON() ? ' on' : ''}" data-tr="toggle" role="switch" aria-checked="${ON()}" aria-label="Translate lyrics to English"></button></section>`;
    return html.replace('<section class="wide" id="keys">', sec + '<section class="wide" id="keys">');
  };
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-tr="toggle"]'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    D.settings.translate = !ON(); save(); started = ''; render.page(); lyrics.draw();
  }, true);
  window.__tideTranslate = { translate, ensure, has: () => !!(ON() && lyrics.tr && lyrics.tr.sig === sigOf() && lyrics.tr.tr && lyrics.tr.tr.some(Boolean)), lines: () => (ON() && lyrics.tr && lyrics.tr.sig === sigOf() ? lyrics.tr.tr : null) };
})();
