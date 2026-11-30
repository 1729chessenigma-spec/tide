// A tiny LED dot-matrix display: 5x7 glyphs drawn as round dots on a canvas, with a scrolling marquee.
(() => {
  const G = {};
  const def = (ch, rows) => { G[ch] = rows.split(' '); };
  def('A', '.###. #...# #...# ##### #...# #...# #...#'); def('B', '####. #...# #...# ####. #...# #...# ####.'); def('C', '.#### #.... #.... #.... #.... #.... .####');
  def('D', '####. #...# #...# #...# #...# #...# ####.'); def('E', '##### #.... #.... ####. #.... #.... #####'); def('F', '##### #.... #.... ####. #.... #.... #....');
  def('G', '.#### #.... #.... #..## #...# #...# .###.'); def('H', '#...# #...# #...# ##### #...# #...# #...#'); def('I', '##### ..#.. ..#.. ..#.. ..#.. ..#.. #####');
  def('J', '..### ...#. ...#. ...#. ...#. #..#. .##..'); def('K', '#...# #..#. #.#.. ##... #.#.. #..#. #...#'); def('L', '#.... #.... #.... #.... #.... #.... #####');
  def('M', '#...# ##.## #.#.# #.#.# #...# #...# #...#'); def('N', '#...# ##..# #.#.# #..## #...# #...# #...#'); def('O', '.###. #...# #...# #...# #...# #...# .###.');
  def('P', '####. #...# #...# ####. #.... #.... #....'); def('Q', '.###. #...# #...# #...# #.#.# #..#. .##.#'); def('R', '####. #...# #...# ####. #.#.. #..#. #...#');
  def('S', '.#### #.... #.... .###. ....# ....# ####.'); def('T', '##### ..#.. ..#.. ..#.. ..#.. ..#.. ..#..'); def('U', '#...# #...# #...# #...# #...# #...# .###.');
  def('V', '#...# #...# #...# #...# #...# .#.#. ..#..'); def('W', '#...# #...# #...# #.#.# #.#.# ##.## #...#'); def('X', '#...# #...# .#.#. ..#.. .#.#. #...# #...#');
  def('Y', '#...# #...# .#.#. ..#.. ..#.. ..#.. ..#..'); def('Z', '##### ....# ...#. ..#.. .#... #.... #####');
  def('0', '.###. #...# #..## #.#.# ##..# #...# .###.'); def('1', '..#.. .##.. ..#.. ..#.. ..#.. ..#.. .###.'); def('2', '.###. #...# ....# ...#. ..#.. .#... #####');
  def('3', '####. ....# ....# .###. ....# ....# ####.'); def('4', '...#. ..##. .#.#. #..#. ##### ...#. ...#.'); def('5', '##### #.... ####. ....# ....# #...# .###.');
  def('6', '..##. .#... #.... ####. #...# #...# .###.'); def('7', '##### ....# ...#. ..#.. .#... .#... .#...'); def('8', '.###. #...# #...# .###. #...# #...# .###.');
  def('9', '.###. #...# #...# .#### ....# ...#. .##..');
  def(' ', '..... ..... ..... ..... ..... ..... .....'); def('.', '..... ..... ..... ..... ..... .##.. .##..'); def(',', '..... ..... ..... ..... .##.. ..#.. .#...');
  def(':', '..... .##.. .##.. ..... .##.. .##.. .....'); def('-', '..... ..... ..... ##### ..... ..... .....'); def('+', '..... ..#.. ..#.. ##### ..#.. ..#.. .....');
  def('/', '....# ...#. ...#. ..#.. .#... .#... #....'); def("'", '..#.. ..#.. .#... ..... ..... ..... .....'); def('!', '..#.. ..#.. ..#.. ..#.. ..#.. ..... ..#..');
  def('?', '.###. #...# ....# ...#. ..#.. ..... ..#..'); def('(', '...#. ..#.. .#... .#... .#... ..#.. ...#.'); def(')', '.#... ..#.. ...#. ...#. ...#. ..#.. .#...');
  def('&', '.##.. #..#. #.#.. .#... #.#.# #..#. .##.#'); def('*', '..... #.#.# .###. ##### .###. #.#.# .....'); def('_', '..... ..... ..... ..... ..... ..... #####');
  def('=', '..... ..... ##### ..... ##### ..... .....'); def('>', '#.... .#... ..#.. ...#. ..#.. .#... #....'); def('<', '....# ...#. ..#.. .#... ..#.. ...#. ....#');
  def('#', '.#.#. ##### .#.#. .#.#. ##### .#.#. .....'); def('%', '##..# ##.#. ...#. ..#.. .#... .#.## #..##'); def('•', '..... ..... .###. .###. .###. ..... .....');
  def('▶', '#.... ##... ###.. ####. ###.. ##... #....'); def('❚', '##.## ##.## ##.## ##.## ##.## ##.## ##.##'); def('♥', '.#.#. ##### ##### ##### .###. ..#.. .....');
  def('~', '..... ..... .#... #.#.# ...#. ..... .....'); def('"', '.#.#. .#.#. ..... ..... ..... ..... .....'); def(';', '..... .##.. .##.. ..... .##.. ..#.. .#...');
  const fold = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[‘’´`]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').toUpperCase();
  const glyph = (c) => G[c] || (/[A-Z0-9]/.test(c) ? G[c] : G['•']);

  class Dot {
    constructor(canvas, o = {}) {
      this.c = canvas; this.o = Object.assign({ cols: 40, rows: 7, dot: 0.34, on: '#fff', off: 'rgba(255,255,255,.07)', hot: '', glow: 0 }, o);
      this.text = ''; this.x = 0; this.pause = 0; this.cells = null; this.lit = null; this.t0 = performance.now();
      this.size(); new ResizeObserver(() => { this.size(); this.draw(); }).observe(canvas);
    }
    size() { const r = this.c.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1); this.w = r.width; this.h = r.height; this.c.width = Math.round(r.width * d); this.c.height = Math.round(r.height * d); this.d = d; }
    set(text, opts) { text = fold(text); if (text === this.text && !opts) return; Object.assign(this.o, opts || {}); this.text = text; this.x = 0; this.pause = 40; this.build(); this.draw(); }
    build() { // one column list of 7-bit columns, 1 blank between glyphs
      const cols = []; for (const ch of this.text) { const g = glyph(ch); for (let x = 0; x < 5; x++) { let v = 0; for (let y = 0; y < 7; y++) if (g[y][x] === '#') v |= 1 << y; cols.push(v); } cols.push(0); }
      this.cells = cols; this.len = cols.length;
    }
    // cols to scroll: only when the text is wider than the display
    tick() { if (!this.cells || window.__still) return; const over = this.len - this.o.cols; if (over <= 0) { if (this.x) { this.x = 0; this.draw(); } return; }
      if (this.pause > 0) { this.pause--; return; } this.x += 0.14; if (this.x > over + 6) { this.x = 0; this.pause = 50; } this.draw(); }
    draw() {
      const { cols, rows, dot, on, off } = this.o, ctx = this.c.getContext('2d'), d = this.d, cw = this.w / cols, ch = this.h / rows;
      ctx.setTransform(d, 0, 0, d, 0, 0); ctx.clearRect(0, 0, this.w, this.h); const r = Math.min(cw, ch) * dot;
      const base = Math.floor(this.x), vo = Math.max(0, Math.floor((rows - 7) / 2)), pad = this.o.pad || 0;
      for (let cx = 0; cx < cols; cx++) for (let ry = 0; ry < rows; ry++) {
        const idx = base + cx - pad, v = this.cells && idx >= 0 && idx < this.len ? this.cells[idx] : 0, y = ry - vo;
        const lit = y >= 0 && y < 7 && (v >> y) & 1;
        ctx.beginPath(); ctx.arc((cx + .5) * cw, (ry + .5) * ch, r, 0, 7); ctx.fillStyle = lit ? (this.o.hot && this.o.hotFn && this.o.hotFn(cx, ry) ? this.o.hot : on) : off;
        if (lit && this.o.glow) { ctx.shadowColor = on; ctx.shadowBlur = this.o.glow; } else ctx.shadowBlur = 0; ctx.fill();
      }
    }
  }
  // A free-form dot grid (progress, signal bars): the caller says which dots are lit.
  class Grid {
    constructor(canvas, o = {}) { this.c = canvas; this.o = Object.assign({ cols: 48, rows: 3, dot: 0.34, on: '#fff', off: 'rgba(255,255,255,.1)' }, o); this.fn = () => 0; this.size(); new ResizeObserver(() => { this.size(); this.draw(); }).observe(canvas); }
    size() { const r = this.c.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1); this.w = r.width; this.h = r.height; this.c.width = Math.round(r.width * d); this.c.height = Math.round(r.height * d); this.d = d; }
    draw(fn) { if (fn) this.fn = fn; const { cols, rows, dot } = this.o, ctx = this.c.getContext('2d'), cw = this.w / cols, ch = this.h / rows, r = Math.min(cw, ch) * dot;
      ctx.setTransform(this.d, 0, 0, this.d, 0, 0); ctx.clearRect(0, 0, this.w, this.h);
      for (let x = 0; x < cols; x++) for (let y = 0; y < rows; y++) { const v = this.fn(x, y); ctx.beginPath(); ctx.arc((x + .5) * cw, (y + .5) * ch, r, 0, 7); ctx.fillStyle = v ? (v === 2 ? (this.o.hot || this.o.on) : this.o.on) : this.o.off; ctx.fill(); } }
  }
  window.Dot = Dot; window.DotGrid = Grid; window.dotFold = fold;
})();
