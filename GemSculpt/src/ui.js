// DOM side: HUD, tray panel, chips, toasts, overlays, and the pixel layout
// shared with the 3D view.

const $ = (id) => document.getElementById(id);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export class UI {
  constructor({ trayCapacity, palette, title, stacked }) {
    this.cap = trayCapacity;
    this.stacked = stacked;
    this.badges = [];
    this.countLayer = $('tray-counts');
    this.palette = palette;
    this.cols = 10;
    this.rows = Math.ceil(trayCapacity / this.cols);
    this.trayHidden = false;
    this.el = {
      stage: $('stage'), hud: $('hud'), tray: $('tray'), bottom: $('bottom'), chip: $('chip'),
      fill: $('progress-fill'), count: $('progress-count'), toast: $('toast'),
      intro: $('intro'), win: $('win'), again: $('btn-again'), hint: $('btn-hint'),
      sound: $('btn-sound'),
    };
    if (title) $('level-title').textContent = title;
    this.cells = Array.from({ length: trayCapacity }, () => {
      const d = document.createElement('div');
      d.className = 'cell';
      this.el.tray.appendChild(d);
      if (stacked) {
        const count = document.createElement('span');
        count.hidden = true;
        this.countLayer.appendChild(count);
        this.badges.push(count);
      }
      return d;
    });
  }

  // Safe-area insets (notches, home indicator) in px.
  #insets() {
    if (!this.probe) {
      this.probe = document.createElement('div');
      this.probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
      document.body.appendChild(this.probe);
    }
    const cs = getComputedStyle(this.probe);
    return { t: parseFloat(cs.paddingTop) || 0, r: parseFloat(cs.paddingRight) || 0, b: parseFloat(cs.paddingBottom) || 0, l: parseFloat(cs.paddingLeft) || 0 };
  }

  // Portrait: tray under the sculpture, buttons along the bottom.
  // Short landscape (phones on their side): buttons down the left edge, tray
  // as a column on the right, sculpture in between.
  computeLayout() {
    const W = window.innerWidth, H = window.innerHeight;
    const landscape = W > H * 1.15 && H < 640;
    this.landscape = landscape;
    document.getElementById('app').classList.toggle('landscape', landscape);
    const ins = this.#insets();
    const hudBottom = this.el.hud.getBoundingClientRect().bottom;
    const bar = this.el.bottom.getBoundingClientRect();
    const padX = 12, padY = 10;
    let cols, rows, cell, tx, ty, tw, th, sculpt, clip, chip;
    if (landscape) {
      cols = this.stacked ? 2 : 4;
      rows = Math.ceil(this.cap / cols);
      cell = Math.floor(clamp((H - hudBottom - 12 - ins.b - padY * 2) / rows, 22, 50));
      tw = cell * cols + padX * 2;
      th = cell * rows + padY * 2;
      tx = Math.round(W - tw - 10 - ins.r);
      ty = Math.round(hudBottom + Math.max(0, (H - ins.b - hudBottom - th) / 2));
      const left = bar.right + 6;
      const right = this.trayHidden ? W - 10 - ins.r : tx - 10;
      sculpt = { top: hudBottom + 2, bottom: H - 8 - ins.b, left, right };
      clip = this.trayHidden ? null : { x: 0, y: 0, w: tx - 6, h: H };
      chip = { x: (left + right) / 2, y: H - 44 - ins.b };
    } else {
      cols = this.stacked ? Math.ceil(this.cap / 2) : W < 560 ? 7 : 10;
      rows = Math.ceil(this.cap / cols);
      cell = Math.floor(clamp((Math.min(W - 24, 620) - padX * 2) / cols, 26, this.stacked ? 66 : 54));
      tw = cell * cols + padX * 2;
      th = cell * rows + padY * 2;
      tx = Math.round((W - tw) / 2);
      ty = Math.round(bar.top - 14 - th);
      sculpt = { top: hudBottom + 4, bottom: this.trayHidden ? bar.top - 12 : ty - 48, left: 0, right: W };
      clip = this.trayHidden ? null : { x: 0, y: 0, w: W, h: ty - 4 };
      chip = { x: W / 2, y: ty - 44 };
    }
    if (this.winShown) {
      const r = this.el.win.querySelector('.card').getBoundingClientRect();
      if (landscape) sculpt.right = Math.min(sculpt.right, r.left - 8);
      else sculpt.bottom = Math.min(sculpt.bottom, r.top - 8);
    }
    this.cols = cols;
    this.rows = rows;

    const t = this.el.tray.style;
    t.left = `${tx}px`; t.top = `${ty}px`; t.width = `${tw}px`; t.height = `${th}px`;
    const cells = [];
    for (let j = 0; j < this.cap; j++) {
      const col = j % cols, row = Math.floor(j / cols);
      const x = tx + padX + (col + 0.5) * cell;
      const y = ty + padY + (row + 0.5) * cell;
      cells.push({ x, y });
      if (this.stacked) {
        this.badges[j].style.left = `${x + cell * 0.21}px`;
        this.badges[j].style.top = `${y + cell * 0.23}px`;
      }
      const s = this.cells[j].style;
      const d = cell * 0.86;
      s.width = s.height = `${d}px`;
      s.left = `${x - tx - d / 2}px`;
      s.top = `${y - ty - d / 2}px`;
    }
    this.trayRect = { x: tx, y: ty, w: tw, h: th, padX, padY, cell };
    this.el.chip.style.left = `${chip.x}px`;
    this.el.chip.style.top = `${chip.y}px`;
    return { W, H, sculpt, clip, tray: { cells, cell } };
  }

  // Tray cell under the pointer, or -1.
  trayHit(px, py) {
    if (this.trayHidden || !this.trayRect) return -1;
    const r = this.trayRect;
    const m = 8;
    if (px < r.x - m || px > r.x + r.w + m || py < r.y - m || py > r.y + r.h + m) return -1;
    const col = clamp(Math.floor((px - r.x - r.padX) / r.cell), 0, this.cols - 1);
    const row = clamp(Math.floor((py - r.y - r.padY) / r.cell), 0, this.rows - 1);
    const j = row * this.cols + col;
    return j < this.cap ? j : -1;
  }

  setTrayCounts(counts) {
    this.badges.forEach((badge, j) => {
      badge.hidden = counts[j] < 2;
      badge.textContent = counts[j] > 1 ? `×${counts[j]}` : '';
    });
  }

  setTrayHidden(h) {
    this.countLayer.hidden = h;
    this.trayHidden = h;
    this.el.tray.classList.toggle('hidden', h);
  }

  setProgress(done, total) {
    const pct = total ? Math.round((done / total) * 100) : 100;
    this.el.fill.style.width = `${pct}%`;
    this.el.count.textContent = `${done}/${total}`;
    this.el.fill.parentElement.parentElement.setAttribute('aria-valuenow', String(pct));
  }

  showChip(color, text) {
    const c = this.el.chip;
    c.innerHTML = '';
    if (color != null) {
      const dot = document.createElement('span');
      dot.className = 'dot';
      dot.style.background = this.palette[color].hex;
      c.appendChild(dot);
    }
    const span = document.createElement('span');
    span.textContent = text;
    c.appendChild(span);
    c.classList.add('show');
  }

  hideChip() { this.el.chip.classList.remove('show'); }

  hideToast() {
    clearTimeout(this.toastTimer);
    this.el.toast.classList.remove('show');
  }

  toast(text, ms = 2200) {
    const t = this.el.toast;
    t.textContent = text;
    t.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => t.classList.remove('show'), ms);
  }

  setTitle(text) { $('level-title').textContent = text; }

  setHintNudge(on) { this.el.hint.classList.toggle('nudge', on); }

  setMuted(m) { this.el.sound.classList.toggle('muted', m); }

  hideIntro() {
    const o = this.el.intro;
    o.classList.add('fade');
    setTimeout(() => { o.hidden = true; }, 360);
  }

  showWin({ title, moves, seconds, hints }) {
    if (title) $('win-title').textContent = title;
    $('stat-moves').textContent = String(moves);
    $('stat-time').textContent = `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
    $('stat-hints').textContent = String(hints);
    $('stat-hints').nextElementSibling.textContent = hints === 1 ? 'hint' : 'hints';
    $('stat-moves').nextElementSibling.textContent = moves === 1 ? 'move' : 'moves';
    const w = this.el.win;
    w.hidden = false;
    w.classList.remove('fade');
    this.winShown = true;
    const conf = w.querySelector('.confetti');
    conf.innerHTML = '';
    const colors = ['#ffcf4d', '#ff9fb0', '#8fc8ff', '#a6e3a1', '#f4a95b', '#c9a7ff'];
    for (let k = 0; k < 40; k++) {
      const i = document.createElement('i');
      const a = Math.random() * Math.PI * 2;
      const r = 120 + Math.random() * 160;
      i.style.setProperty('--dx', `${Math.cos(a) * r}px`);
      i.style.setProperty('--dy', `${Math.sin(a) * r - 60}px`);
      i.style.setProperty('--rot', `${Math.random() * 720 - 360}deg`);
      i.style.background = colors[k % colors.length];
      i.style.animationDelay = `${Math.random() * 0.15}s`;
      conf.appendChild(i);
    }
  }

  hideWin() {
    this.winShown = false;
    const w = this.el.win;
    w.classList.add('fade');
    setTimeout(() => { w.hidden = true; }, 360);
  }

  setPlayAgainVisible(v) {
    this.el.again.hidden = !v;
    for (const id of ['btn-left', 'btn-hint', 'btn-reset', 'btn-right']) $(id).hidden = v;
  }
}
