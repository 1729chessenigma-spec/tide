// Tide's sound: the equaliser, loudness boost, the stream-quality readout and the headphone test.
// The effects themselves run inside the YouTube Music page (player/player.js); this file holds the settings,
// pushes them to it, and runs the headphone test with Web Audio in Tide's own window.
'use strict';
const EQ_BANDS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
const EQ_LABELS = ['31', '62', '125', '250', '500', '1k', '2k', '4k', '8k', '16k'];
const EQ_PRESETS = {
  Flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  'Bass boost': [6, 5, 4, 2, 0, 0, 0, 0, 0, 0],
  'Treble boost': [0, 0, 0, 0, 0, 0, 1, 3, 5, 6],
  Vocal: [-2, -2, -1, 0, 2, 3, 3, 2, 0, -1],
  Rock: [4, 3, 2, 0, -1, -1, 1, 3, 4, 4],
  Electronic: [5, 4, 1, 0, -2, 2, 1, 2, 4, 5],
  Acoustic: [3, 3, 2, 1, 1, 1, 2, 3, 3, 2],
  Classical: [2, 1, 0, 0, 0, 0, 0, 1, 2, 3],
  'Late night': [-4, -3, -1, 0, 0, 0, 0, 0, -1, -2],
  'Lo-fi': [3, 2, 2, 1, 0, -1, -2, -3, -5, -8],
};
const SND = () => {
  const d = D.sound || {};
  D.sound = { on: false, preset: 'Flat', gains: Array(10).fill(0), boost: 0, profiles: [], active: '', strength: 100, ...d };
  if (!Array.isArray(D.sound.gains) || D.sound.gains.length !== 10) D.sound.gains = Array(10).fill(0);
  return D.sound;
};
const tunedProfile = () => { const s = SND(); return s.profiles.find((p) => p.id === s.active) || null; };
/// What the player is told: the chosen curve plus the headphone correction (scaled by its strength).
function eqConfig() {
  const s = SND(), p = tunedProfile(), k = (s.strength || 0) / 100;
  const gains = s.gains.map((g, i) => Math.max(-15, Math.min(15, g + (p ? p.bands[i] * k : 0))));
  return { on: !!s.on, gains, boost: s.boost || 0 };
}
let eqTimer = 0;
function pushEq(now) {
  clearTimeout(eqTimer);
  const go = () => Native.call('eq', eqConfig()).catch(() => {});
  if (now) go(); else eqTimer = setTimeout(go, 60);
}

// ---------- Settings section ----------
function soundSettings() {
  const s = SND(), p = tunedProfile(), q = S.quality;
  const kb = q && q.kbps ? `~${q.kbps} kbps` : '';
  const badge = q ? `${esc(q.codec.toUpperCase())} ${kb}` : 'Plays a song to show it';
  const note = !q ? '' : q.itag === 141 || q.itag === 774 ? 'That is the top quality YouTube Music offers.' : q.itag === 251 ? 'That is YouTube Music’s high quality without Premium. YouTube Music Premium unlocks a 256 kbps stream.' : 'YouTube Music chose a lower stream for this song.';
  const chip = (on, a, attrs, label) => `<button class="chip${on ? ' on' : ''}" data-eqa="${a}" ${attrs}>${label}</button>`;
  return `<section class="wide" id="sound"><div class="appear"><h3>Sound</h3><p>An equaliser, a loudness boost and a test that tunes the sound to your headphones. They work on everything Tide plays.</p>
    <div class="row-sw"><span>Equaliser and boost</span><button class="switch${s.on ? ' on' : ''}" data-eqa="on" role="switch" aria-checked="${!!s.on}"></button></div>
    <h4>Curve</h4>
    <div class="chips">${Object.keys(EQ_PRESETS).map((n) => chip(s.preset === n, 'preset', `data-n="${esc(n)}"`, esc(n))).join('')}${s.preset === 'Custom' ? chip(true, 'preset', 'data-n="Custom"', 'Custom') : ''}</div>
    <div class="eqrow">${EQ_BANDS.map((f, i) => `<div class="eqband"><b>${s.gains[i] > 0 ? '+' : ''}${s.gains[i]}</b><div class="eqslide"><input type="range" min="-12" max="12" step="1" value="${s.gains[i]}" data-eq="${i}" aria-label="${EQ_LABELS[i]} Hz"></div><small>${EQ_LABELS[i]}</small></div>`).join('')}</div>
    <h4>Louder</h4>
    <div class="sliders"><label>Boost <input type="range" min="0" max="12" step="1" value="${s.boost}" data-eq="boost"><span class="eqval">${s.boost ? '+' + s.boost + ' dB' : 'Off'}</span></label></div>
    <p class="muted" style="margin-top:6px">Adds volume past the usual maximum. A soft limiter keeps loud passages from clipping, but more than about +6 dB can start to sound harsh.</p>
    <h4>Your headphones</h4>
    ${s.profiles.length ? `<div class="profiles">${s.profiles.map((pr) => `<div class="prof${pr.id === s.active ? ' on' : ''}"><div><b>${esc(pr.name)}</b><small>${esc(new Date(pr.at).toLocaleDateString())} · ${pr.sure === 'good' ? 'consistent answers' : 'answers varied, worth repeating'}</small></div><span>${pr.id === s.active ? '<button class="btn ghost small" data-eqa="unuse">Stop using</button>' : `<button class="btn ghost small" data-eqa="use" data-id="${esc(pr.id)}">Use</button>`}<button class="icon-btn" data-eqa="del" data-id="${esc(pr.id)}" title="Delete">${icon('close')}</button></span></div>`).join('')}</div>` : '<p class="muted">Not tested yet.</p>'}
    ${p ? `<div class="sliders"><label>Strength <input type="range" min="0" max="100" step="5" value="${s.strength}" data-eq="strength"><span class="eqval">${s.strength}%</span></label></div>` : ''}
    <div style="margin-top:12px"><button class="btn" data-eqa="test">Test my headphones…</button></div>
    <p class="muted" style="margin-top:8px">Takes about 3 minutes. You compare how loud different tones sound and Tide works out which ranges your headphones play too quietly. It is a listening test rather than a lab measurement, but it is a good guide.</p>
    <h4>Stream quality</h4>
    <div class="qline"><span class="qbadge">${badge}</span><span class="muted">Tide asks YouTube Music for its highest audio setting on every song. ${note}</span></div>
  </div></section>`;
}
document.addEventListener('input', (e) => {
  const t = e.target, k = t.dataset && t.dataset.eq; if (k === undefined) return;
  const s = SND();
  if (k === 'boost') { s.boost = +t.value; t.parentElement.querySelector('.eqval').textContent = s.boost ? '+' + s.boost + ' dB' : 'Off'; }
  else if (k === 'strength') { s.strength = +t.value; t.parentElement.querySelector('.eqval').textContent = s.strength + '%'; }
  else { const i = +k; s.gains[i] = +t.value; s.preset = 'Custom'; const b = t.closest('.eqband').querySelector('b'); b.textContent = (s.gains[i] > 0 ? '+' : '') + s.gains[i]; }
  if (!s.on && (k === 'boost' || !isNaN(+k))) s.on = true;
  save(); pushEq();
}, true);
document.addEventListener('change', (e) => { if (e.target.dataset && e.target.dataset.eq !== undefined) redrawSettings(); }, true);
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-eqa]'); if (!b || b.closest('.modal')) return;
  const s = SND(), a = b.dataset.eqa;
  if (a === 'on') s.on = !s.on;
  else if (a === 'preset') { const n = b.dataset.n; s.preset = n; if (EQ_PRESETS[n]) s.gains = EQ_PRESETS[n].slice(); s.on = true; }
  else if (a === 'use') { s.active = b.dataset.id; s.on = true; }
  else if (a === 'unuse') s.active = '';
  else if (a === 'del') { s.profiles = s.profiles.filter((p) => p.id !== b.dataset.id); if (s.active === b.dataset.id) s.active = ''; }
  else if (a === 'test') { HeadTest.open(); return; }
  save(); pushEq(true); redrawSettings();
}, true);

// ---------- Headphone test ----------
// For each of eight bands, a narrow noise at that pitch is compared with a reference at 1 kHz. The listener sets the
// level at which both sound equally loud. A person with ordinary hearing needs a known amount more level at low and
// high pitches (the ISO 226 equal-loudness contour for about 60 phon); whatever the listener needs beyond that is what
// the headphones fail to deliver, and that is what the equaliser adds back.
const ISO226 = {
  f: [20, 25, 31.5, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000, 10000, 12500],
  af: [0.532, 0.506, 0.480, 0.455, 0.432, 0.409, 0.387, 0.367, 0.349, 0.330, 0.315, 0.301, 0.288, 0.276, 0.267, 0.259, 0.253, 0.250, 0.246, 0.244, 0.243, 0.243, 0.243, 0.242, 0.242, 0.245, 0.254, 0.271, 0.301],
  Lu: [-31.6, -27.2, -23.0, -19.1, -15.9, -13.0, -10.3, -8.1, -6.2, -4.5, -3.1, -2.0, -1.1, -0.4, 0.0, 0.3, 0.5, 0.0, -2.7, -4.1, -1.0, 1.7, 2.5, 1.2, -2.1, -7.1, -11.2, -10.7, -3.1],
  Tf: [78.5, 68.7, 59.5, 51.1, 44.0, 37.5, 31.5, 26.5, 22.1, 17.9, 14.4, 11.4, 8.6, 6.2, 4.4, 3.0, 2.2, 2.4, 3.5, 1.7, -1.3, -4.2, -6.0, -5.4, -1.5, 6.0, 12.6, 13.9, 12.3],
};
/// How many dB louder than 1 kHz a tone must be to sound equally loud, at 60 phon, for an average listener.
function isoOffset(freq) {
  const spl = (i) => { const a = ISO226.af[i], Af = 4.47e-3 * (Math.pow(10, 0.025 * 60) - 1.15) + Math.pow(0.4 * Math.pow(10, (ISO226.Tf[i] + ISO226.Lu[i]) / 10 - 9), a); return (10 / a) * Math.log10(Af) - ISO226.Lu[i] + 94; };
  return spl(ISO226.f.indexOf(freq)) - spl(ISO226.f.indexOf(1000));
}
const TEST_FREQS = [63, 125, 250, 500, 2000, 4000, 8000, 12500];
const TEST_REF_DB = -50;           // reference level, dBFS RMS: quiet; the listener raises their own volume to suit
const TEST_MAX_DB = -10;           // never louder than this, dBFS RMS
/// The corrections for the ten equaliser bands from the eight answers (dB the headphones need added, per test pitch).
function curveFromAnswers(ans) {                  // ans: { freq: dB the listener needed beyond an average ear }
  const f = TEST_FREQS, v = f.map((x) => ans[x]);
  const mid = (ans[500] + ans[2000]) / 2;          // the pitches either side of the 1 kHz reference are the anchor: a steady offset is just the volume
  let d = v.map((x) => x - mid);
  d = d.map((x, i) => { const a = d[i - 1] ?? x, c = d[i + 1] ?? x; return 0.25 * a + 0.5 * x + 0.25 * c; });   // light smoothing
  d = d.map((x) => Math.max(-9, Math.min(9, +(x * 0.85).toFixed(1))));
  const [c63, c125, c250, c500, c2k, c4k, c8k, c12k] = d;
  return [c63, c63, c125, c250, c500, 0, c2k, c4k, c8k, +(c12k * 0.6).toFixed(1)];
}
const HeadTest = {
  ctx: null, st: null, timer: 0, wasPlaying: false, norm: {},
  open() {
    this.wasPlaying = !!(S.playing && !S.ad); if (this.wasPlaying) toggle();
    this.st = { step: 'intro', passes: 2, order: [], at: 0, slider: 0, results: {}, name: '', raw: null, sure: 'good', warn: '' };
    Modal.open({ className: 'htest', state: this.st, render: (st) => this.draw(st), acts: this.acts(), ins: this.ins() });
    Modal.onClose = () => { this.stop(); if (this.wasPlaying && !S.playing) toggle(); this.wasPlaying = false; };
  },
  close() { Modal.close(); },
  draw(st) {
    const step = st.step;
    if (step === 'intro') return `<h2>Test your headphones</h2>
      <p>Put on the headphones you want to tune, and turn off any other equaliser or spatial sound on your computer. Then:</p>
      <ol class="ht-list"><li>Press <b>Start</b>. You will hear a soft hiss, then a short pause.</li><li>Set your volume so that first hiss is <b>quiet but clearly audible</b>, like a conversation in the next room. Don’t change it again.</li><li>For eight pitches, drag the slider until the <b>second sound is exactly as loud as the first</b>, then press Next.</li></ol>
      <p class="muted">It takes about ${st.passes === 2 ? '4' : '2'} minutes. Go for what sounds equally <i>loud</i>, not equally pleasant.</p>
      <div class="chips"><button class="chip${st.passes === 2 ? ' on' : ''}" data-a="passes" data-n="2">Careful (two rounds)</button><button class="chip${st.passes === 1 ? ' on' : ''}" data-a="passes" data-n="1">Quick (one round)</button></div>
      <div class="ht-actions"><button class="btn" data-a="start">Start</button></div>`;
    if (step === 'run') {
      const n = st.order.length, i = st.at, f = st.order[i];
      return `<h2>${i + 1} of ${n}</h2>
        <p>Listen to the first sound, then the second. Drag until the <b>second</b> matches the <b>first</b> in loudness.</p>
        <div class="ht-vis" aria-hidden="true"><i class="a"></i><i class="b"></i></div>
        <div class="sliders ht-slider"><label><small>Quieter</small><input type="range" min="-12" max="12" step="0.5" value="${st.slider}" data-in="slide" autofocus><small>Louder</small></label></div>
        <div class="ht-actions"><button class="btn ghost" data-a="skip">Can’t tell</button><button class="btn" data-a="next">${i + 1 === n ? 'Finish' : 'Next'}</button></div>`;
    }
    if (step === 'result') {
      const c = st.curve, w = 520, h = 120, x = (i) => 20 + i * (w - 40) / 9, y = (g) => h / 2 - g * (h / 2 - 12) / 9;
      const path = c.map((g, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(g).toFixed(1)).join(' ');
      return `<h2>Your headphones</h2>
        <p>${st.sure === 'good' ? 'Your answers were consistent.' : 'Some answers differed between rounds, so this is a rougher guess. It is worth running the test again somewhere quiet.'} Here is what Tide will add or take away:</p>
        <svg viewBox="0 0 ${w} ${h + 18}" class="ht-curve" role="img" aria-label="Correction curve"><line x1="20" x2="${w - 20}" y1="${h / 2}" y2="${h / 2}" stroke="currentColor" opacity=".25"/><path d="${path}" fill="none" stroke="var(--acc)" stroke-width="2.5" stroke-linejoin="round"/>${c.map((g, i) => `<circle cx="${x(i)}" cy="${y(g)}" r="3.5" fill="var(--acc)"/><text x="${x(i)}" y="${h + 14}" text-anchor="middle" font-size="10" fill="currentColor" opacity=".6">${EQ_LABELS[i]}</text>`).join('')}</svg>
        <p class="muted">${c.some((g) => Math.abs(g) >= 2) ? '' : 'Your headphones look quite even already, so the change will be small. '}Applied at full strength it is gentle by design (never more than ±9 dB). You can lower it in Settings → Sound.</p>
        <label class="ht-name">Name <input class="textin" data-in="name" value="${esc(st.name)}" placeholder="e.g. AirPods Pro"></label>
        <div class="ht-actions"><button class="btn ghost" data-a="again">Run again</button><button class="btn" data-a="save">Use these settings</button></div>`;
    }
    return '';
  },
  acts() {
    return {
      x: () => this.close(),
      passes: (t) => { this.st.passes = +t.dataset.n; Modal.render(); },
      start: () => this.begin(),
      skip: () => this.record(null),
      next: () => this.record(+this.st.slider),
      again: () => { this.st.step = 'intro'; Modal.render(); },
      save: () => this.save(),
    };
  },
  ins() { return { slide: (v) => { this.st.slider = +v; this.level(+v); }, name: (v) => { this.st.name = v; } }; },
  // --- audio ---
  async begin() {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) { toast('This window can’t make test sounds'); return; }
    this.stop(); this.ctx = new AC(); try { await this.ctx.resume(); } catch (_) {}
    const sr = this.ctx.sampleRate, n = sr * 2, buf = this.ctx.createBuffer(1, n, sr), d = buf.getChannelData(0);
    let seed = 12345; for (let i = 0; i < n; i++) { seed = (seed * 1664525 + 1013904223) >>> 0; d[i] = seed / 2147483648 - 1; }
    this.noise = buf;
    for (const f of [1000, ...TEST_FREQS]) this.norm[f] = await this.measure(f);
    const st = this.st; st.results = {}; st.curve = null;
    const order = () => TEST_FREQS.slice().sort(() => Math.random() - 0.5);
    st.order = []; for (let p = 0; p < st.passes; p++) st.order.push(...order().map((f) => ({ f, pass: p })));
    st.at = 0; this.setStep();
    st.step = 'run'; Modal.render(); this.play();
  },
  setStep() { const o = this.st.order[this.st.at]; this.st.slider = o.pass ? 6 : -6; this.cur = o.f; },
  /// A noise filtered to a third of an octave at `f`, scaled so its level is 1 (RMS), by rendering it first.
  async measure(f) {
    const sr = this.ctx.sampleRate, off = new OfflineAudioContext(1, sr, sr), s = off.createBufferSource(); s.buffer = this.noise; s.loop = true;
    let last = s; for (let k = 0; k < 2; k++) { const b = off.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = 6; last.connect(b); last = b; }
    last.connect(off.destination); s.start(); const out = (await off.startRendering()).getChannelData(0);
    let sum = 0; for (let i = sr / 4; i < out.length; i++) sum += out[i] * out[i];
    return 1 / Math.sqrt(sum / (out.length - sr / 4));
  },
  voice(f) {
    const c = this.ctx, s = c.createBufferSource(); s.buffer = this.noise; s.loop = true;
    let last = s; for (let k = 0; k < 2; k++) { const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = 6; last.connect(b); last = b; }
    const lvl = c.createGain(), env = c.createGain(); env.gain.value = 0; last.connect(lvl); lvl.connect(env); env.connect(this.master);
    s.start(); return { s, lvl, env, f };
  },
  play() {
    const c = this.ctx; if (!c) return;
    if (!this.master) {
      const clip = c.createWaveShaper(), curve = new Float32Array(2048); for (let i = 0; i < 2048; i++) { const x = i / 1023.5 - 1, a = Math.abs(x); curve[i] = a < 0.7 ? x : Math.sign(x) * (0.7 + 0.3 * Math.tanh((a - 0.7) / 0.3)); }
      clip.curve = curve; clip.connect(c.destination); this.master = c.createGain(); this.master.connect(clip);
      this.ref = this.voice(1000); this.ref.lvl.gain.value = this.norm[1000] * Math.pow(10, TEST_REF_DB / 20);
    }
    if (this.tv) { try { this.tv.s.stop(); } catch (_) {} this.tv.env.disconnect(); }
    this.tv = this.voice(this.cur); this.level(this.st.slider);
    clearTimeout(this.timer); this.cycle();
  },
  /// What the listener's slider means: dB beyond an average ear's need at this pitch.
  level(sliderDb) {
    if (!this.tv) return;
    const db = Math.min(TEST_MAX_DB, TEST_REF_DB + isoOffset(this.cur) + sliderDb);
    this.tv.lvl.gain.setTargetAtTime(this.norm[this.cur] * Math.pow(10, db / 20), this.ctx.currentTime, 0.03);
  },
  cycle() {
    const c = this.ctx; if (!c || !this.tv) return; const t = c.currentTime + 0.05, ramp = 0.03;
    const gate = (g, a, b) => { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + a + ramp); g.gain.setValueAtTime(1, t + a + b); g.gain.linearRampToValueAtTime(0, t + a + b + ramp); };
    this.ref.env.gain.cancelScheduledValues(t); this.ref.env.gain.setValueAtTime(0, t); this.ref.env.gain.linearRampToValueAtTime(1, t + ramp); this.ref.env.gain.setValueAtTime(1, t + 0.9); this.ref.env.gain.linearRampToValueAtTime(0, t + 0.9 + ramp);
    this.tv.env.gain.cancelScheduledValues(t); this.tv.env.gain.setValueAtTime(0, t); this.tv.env.gain.setValueAtTime(0, t + 1.2); this.tv.env.gain.linearRampToValueAtTime(1, t + 1.2 + ramp); this.tv.env.gain.setValueAtTime(1, t + 2.1); this.tv.env.gain.linearRampToValueAtTime(0, t + 2.1 + ramp);
    this.timer = setTimeout(() => this.cycle(), 2900);
  },
  stop() { clearTimeout(this.timer); if (this.ctx) { try { this.ctx.close(); } catch (_) {} } this.ctx = null; this.master = null; this.tv = null; this.ref = null; },
  record(v) {
    const st = this.st, o = st.order[st.at]; (st.results[o.f] = st.results[o.f] || []).push(v);
    if (st.at + 1 >= st.order.length) { this.finish(); return; }
    st.at++; this.setStep(); Modal.render(); this.play();
  },
  finish() {
    const st = this.st, ans = {}; let spread = 0, missing = 0;
    for (const f of TEST_FREQS) {
      const v = (st.results[f] || []).filter((x) => x !== null && isFinite(x));
      if (!v.length) { ans[f] = 0; missing++; continue; }
      ans[f] = v.reduce((a, b) => a + b, 0) / v.length; if (v.length > 1) spread = Math.max(spread, Math.max(...v) - Math.min(...v));
    }
    st.sure = spread > 6 || missing > 2 ? 'rough' : 'good';
    st.curve = curveFromAnswers(ans); st.step = 'result'; this.stop(); Modal.render();
  },
  save() {
    const s = SND(), st = this.st, id = 'hp' + Date.now();
    s.profiles.push({ id, name: st.name.trim() || 'My headphones', at: Date.now(), bands: st.curve, sure: st.sure });
    s.active = id; s.on = true; s.strength = 100; save(); pushEq(true);
    Modal.close();
    redrawSettings(); toast('Tuned to your headphones');
  },
};

// What the native sound engine is doing (macOS), written to the log so it can be checked.
try { Native.on('sound', (d) => dbg('sound', d)); } catch (_) {}
// Settings are applied again whenever the app starts, and a few seconds after, once the player's audio process exists.
setTimeout(() => pushEq(true), 3000); setTimeout(() => pushEq(true), 12000);
