// Pointer input: a quick tap selects/places, a drag spins the sculpture,
// pinch or wheel zooms. Works the same for mouse, pen and touch.

export class Controls {
  constructor(el, handlers) {
    this.el = el;
    this.h = handlers;
    this.pointers = new Map();
    this.dragging = false;
    this.multi = false;
    this.samples = [];
    this.pinchDist = 0;

    el.addEventListener('pointerdown', (e) => this.#down(e));
    el.addEventListener('pointermove', (e) => this.#move(e));
    el.addEventListener('pointerup', (e) => this.#up(e, false));
    el.addEventListener('pointercancel', (e) => this.#up(e, true));
    el.addEventListener('lostpointercapture', (e) => { if (this.pointers.has(e.pointerId)) this.#up(e, true); });
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      const d = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      this.h.onZoom?.(Math.exp(-d * 0.0015));
    }, { passive: false });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  #down(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    try { this.el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, type: e.pointerType });
    this.h.onPointerDown?.();
    if (this.pointers.size === 1) {
      this.dragging = false;
      this.multi = false;
      this.samples = [{ x: e.clientX, y: e.clientY, t: performance.now() }];
      this.h.onGrab?.();
    } else if (this.pointers.size === 2) {
      this.multi = true;
      this.pinchDist = this.#pinchDistance();
    }
  }

  #move(e) {
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;

    if (this.pointers.size >= 2) {
      const d = this.#pinchDistance();
      if (this.pinchDist > 0 && d > 0) this.h.onZoom?.(d / this.pinchDist);
      this.pinchDist = d;
      // Two-finger drag also spins, at half speed.
      this.h.onRotate?.(dx * 0.5, dy * 0.5);
      return;
    }
    if (this.multi) return;
    const threshold = p.type === 'touch' ? 10 : 6;
    if (!this.dragging && Math.hypot(p.x - p.sx, p.y - p.sy) > threshold) {
      this.dragging = true;
      this.h.onDragStart?.();
    }
    if (this.dragging) {
      this.h.onRotate?.(dx, dy);
      const now = performance.now();
      this.samples.push({ x: p.x, y: p.y, t: now });
      while (this.samples.length > 2 && now - this.samples[0].t > 90) this.samples.shift();
    }
  }

  #up(e, cancelled) {
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    this.pointers.delete(e.pointerId);
    if (this.pointers.size > 0) {
      this.pinchDist = this.pointers.size >= 2 ? this.#pinchDistance() : 0;
      return;
    }
    if (!cancelled && !this.dragging && !this.multi) {
      this.h.onTap?.(p.x, p.y);
    } else if (this.dragging) {
      const s = this.samples;
      let vx = 0, vy = 0;
      if (s.length >= 2) {
        const a = s[0], b = s[s.length - 1];
        const dt = Math.max(16, b.t - a.t);
        if (performance.now() - b.t < 80) { vx = ((b.x - a.x) / dt) * 1000; vy = ((b.y - a.y) / dt) * 1000; }
      }
      this.h.onRelease?.(vx, vy);
    }
    this.dragging = false;
    this.multi = false;
  }

  #pinchDistance() {
    const pts = [...this.pointers.values()];
    if (pts.length < 2) return 0;
    return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
  }
}
