// Tide search cleanup: drops spam (karaoke, tributes, slowed/sped-up edits, loops, mixes, ringtones), collapses duplicates,
// and ranks real matches first. Words you type yourself ("karaoke", "slowed") switch the matching filter off.
(() => {
  const SPAM = [
    ['karaoke', /\bkaraoke\b|\bsing[- ]?along\b|backing track|minus one/i], ['instrumental', /\binstrumental\b/i],
    ['tribute', /\btribute\b|made famous|originally performed|in the style of|as made popular|cover version|\bcovered by\b/i],
    ['slowed', /\bslowed\b|\bsped[- ]?up\b|\bspeed up\b|nightcore|\breverb\b|\b8d\b|bass[- ]?boost|\bdaycore\b|\bchipmunk\b/i],
    ['loop', /\b\d+\s*(hours?|hrs?)\b|\bon loop\b|\bloop\b|\bten hours\b/i],
    ['mix', /\bmegamix\b|\bnon[- ]?stop\b|\bplaylist\b|\bfull album\b|\bcompilation\b|\bbest of\b|\btop \d+\b|\bmashup\b/i],
    ['ringtone', /\bringtone\b|\bsound effect\b|\btype beat\b|\breaction\b|\breacts?\b|\btutorial\b|\bhow to play\b|\bpiano cover\b|\bguitar cover\b|\blullaby\b/i],
  ];
  const SOFT = /\b(live|remix|acoustic|demo|session|version|edit|sped|cover|stripped|unplugged)\b|\(.*\blive\b.*\)/i;
  const wants = (q) => { q = String(q || '').toLowerCase(); return (re) => { const m = re.source.replace(/\\./g, ' ').match(/[a-z]{4,}/g) || []; return m.some((w) => q.includes(w)); }; };
  function clean(list, q) {
    if (!Array.isArray(list)) return list;
    const asked = wants(q), ql = low(q), words = ql.split(/\s+/).filter((w) => w.length > 1);
    const seen = new Map(), kept = [];
    list.forEach((t, i) => {
      if (!t || !t.title) return;
      const text = t.title + ' ' + (t.album || '') + ' ' + (t.artist || '');
      if (SPAM.some(([, re]) => re.test(text) && !asked(re))) return;
      if (t.duration && (t.duration < 40 || (t.duration > 15 * 60 && !/mix|hour|album/.test(ql)))) return;
      const sig = normT(t.title) + '|' + low(lead(t.artist)) + '|' + ((t.title.match(SOFT) || [''])[0].toLowerCase());
      const hay = low(t.title + ' ' + t.artist);
      let score = -i * 0.05 + (words.length && words.every((w) => hay.includes(w)) ? 3 : words.filter((w) => hay.includes(w)).length * 0.7);
      if (low(lead(t.artist)) && ql.includes(low(lead(t.artist)))) score += 1.5;
      if (SOFT.test(t.title) && !SOFT.test(ql)) score -= 1.2;
      if (t.album) score += 0.3;
      const at = seen.get(sig);
      if (at !== undefined) { if (score > kept[at].score) kept[at] = { t, score, i }; return; }   // the same song twice: keep the better one
      seen.set(sig, kept.length); kept.push({ t, score, i });
    });
    if (kept.length < 2 && list.length > kept.length) return list;                              // never leave an empty page: show the raw list
    // on the website the server has already ranked by plays and relevance: keep its order
    if (document.documentElement.dataset.platform === 'web') return kept.sort((a, b) => a.i - b.i).map((x) => x.t);
    return kept.sort((a, b) => b.score - a.score || a.i - b.i).map((x) => x.t);
  }
  window.__tideSearchClean = clean;
  const o = Native.call;
  Native.call = function (name, args) {
    const p = o.apply(this, arguments);
    if (name !== 'search' || !p || !p.then) return p;
    return p.then((r) => { try { return clean(r, args && args.q); } catch (_) { return r; } });
  };
})();
