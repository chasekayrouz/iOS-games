// Three.js view: the gem sculpture, the tray, flying gems, sparkles and
// layout. The camera is fixed; the sculpture group turns (yaw then pitch), so
// the tray can live in plain world space under it.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SLOT, TRAY } from './game.js';

const FOV = 24;
const CAM_Z = 44;
const PITCH_MIN = -0.22;
const PITCH_MAX = 1.05;
const GEM = 0.9;

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const _e = new THREE.Euler();
const flightPosition = new THREE.Vector3(), flightNormal0 = new THREE.Vector3(), flightNormal1 = new THREE.Vector3();
const flightAxis = new THREE.Vector3(0.3, 1, 0.2).normalize();
const WHITE = new THREE.Color(1, 1, 1);

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOutBack = (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

function canvasTexture(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const starTexture = () => canvasTexture(128, (g, s) => {
  const h = s / 2;
  const glow = g.createRadialGradient(h, h, 0, h, h, h);
  glow.addColorStop(0, 'rgba(255,255,255,1)');
  glow.addColorStop(0.18, 'rgba(255,255,255,0.75)');
  glow.addColorStop(0.45, 'rgba(255,255,255,0.12)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, s, s);
  g.fillStyle = 'rgba(255,255,255,0.95)';
  g.beginPath();
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    const r = k % 2 === 0 ? h * 0.98 : h * 0.1;
    g.lineTo(h + Math.cos(a) * r, h + Math.sin(a) * r);
  }
  g.closePath();
  g.fill();
});

const markerTexture = (color) => canvasTexture(128, (g, s) => {
  const h = s / 2;
  // Dark halo, then a bright white ring: readable on light and dark gems.
  g.lineWidth = s * 0.17;
  g.strokeStyle = 'rgba(30,40,70,0.45)';
  g.beginPath();
  g.arc(h, h, h * 0.66, 0, Math.PI * 2);
  g.stroke();
  g.lineWidth = s * 0.1;
  g.strokeStyle = 'rgba(255,255,255,1)';
  g.beginPath();
  g.arc(h, h, h * 0.66, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = color.getStyle();
  g.beginPath();
  g.arc(h, h, h * 0.3, 0, Math.PI * 2);
  g.fill();
});

const shadowTexture = () => canvasTexture(128, (g, s) => {
  const h = s / 2;
  const grad = g.createRadialGradient(h, h, 0, h, h, h);
  grad.addColorStop(0, 'rgba(0,0,0,0.85)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.35)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, s, s);
});

export class SculptureView {
  constructor(canvas, analysis, palette, puzzle, { defaultView = {}, secret = [], disguise = -1 } = {}) {
    this.canvas = canvas;
    this.analysis = analysis;
    this.puzzle = puzzle;
    this.surface = analysis.surface;
    this.n = this.surface.length;
    this.colors = palette.map((p) => new THREE.Color(p.hex));
    // Secret word slots: their sockets wear the disguise color until the
    // right gem locks in (a dark socket in the gaps would hint at the
    // letters). Camouflaged ("calm") slots sit still instead of wiggling.
    this.secretSlots = secret;
    this.secretSet = new Set(secret);
    this.disguise = disguise;
    this.revealed = false;
    this.calm = new Set();
    this.defaultYaw = defaultView.yaw ?? -0.35;
    this.defaultPitch = defaultView.pitch ?? 0.26;

    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }));
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.setClearColor(0x000000, 0);
    r.toneMapping = THREE.NeutralToneMapping;
    r.toneMappingExposure = 1.05;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 1, 300);
    this.camera.position.set(0, 0, CAM_Z);
    this.camera.lookAt(0, 0, 0);

    const pmrem = new THREE.PMREMGenerator(r);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
    this.scene.environmentIntensity = 0.85;
    pmrem.dispose();
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(-6, 10, 12);
    key.layers.enableAll();
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0xcfe3ff, 0.7);
    rim.position.set(8, 3, -6);
    rim.layers.enableAll();
    this.scene.add(rim);
    const hemi = new THREE.HemisphereLight(0xffffff, 0xb9c8e6, 0.55);
    hemi.layers.enableAll();
    this.scene.add(hemi);
    r.autoClear = false;

    this.group = new THREE.Group();
    this.group.visible = false;
    this.scene.add(this.group);

    this.dirtyGem = new Set();
    this.dirtySock = new Set();
    this.dirtyGemColor = new Set();
    this.dirtySockColor = new Set();
    this.#buildMeshes();
    this.#buildFx();

    // Rotation and zoom state (current values ease toward targets).
    this.yaw = this.tYaw = this.defaultYaw;
    this.pitch = this.tPitch = this.defaultPitch;
    this.spin = 0;          // inertial yaw velocity (rad/s)
    this.autoSpin = 0;      // showcase spin after winning
    this.zoom = this.tZoom = 1;
    this.baseScale = this.tBaseScale = 1;
    this.centerY = this.tCenterY = 0;
    this.centerX = this.tCenterX = 0;

    this.selected = null;
    this.targets = [];
    this.flights = [];
    this.pops = new Map();    // slot -> start time
    this.nudges = new Map();  // slot -> start time
    this.intro = null;
    this.wave = null;
    this.time = 0;
    this.layoutInfo = null;
    this.trayVisible = 1;
    this.tTrayVisible = 1;

    this.syncFromPuzzle();
    for (const m of [this.gems, this.sockets, this.core]) {
      m.computeBoundingSphere();
      m.boundingSphere.radius += 2;
    }
  }

  // ---------------------------------------------------------------- meshes

  #buildMeshes() {
    const n = this.n;
    const gemGeo = (this.gemGeo = new RoundedBoxGeometry(GEM, GEM, GEM, 1, 0.17));
    this.gemMat = new THREE.MeshPhysicalMaterial({
      roughness: 0.2,
      metalness: 0.0,
      clearcoat: 1,
      clearcoatRoughness: 0.06,
      flatShading: true,
      envMapIntensity: 1.15,
      sheen: 0.35,
      sheenRoughness: 0.4,
      sheenColor: new THREE.Color(0xffffff),
    });

    this.gems = new THREE.InstancedMesh(gemGeo, this.gemMat, n);
    this.gems.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.gems.setColorAt(0, WHITE);
    this.gems.frustumCulled = false;
    this.group.add(this.gems);

    // Sockets: a smaller dark tile behind every gem. Visible in the gaps
    // between gems, and as a colored hole when a slot is empty.
    const sockGeo = new RoundedBoxGeometry(0.82, 0.82, 0.82, 1, 0.08);
    this.sockMat = new THREE.MeshStandardMaterial({ roughness: 0.65, metalness: 0 });
    this.sockets = new THREE.InstancedMesh(sockGeo, this.sockMat, n);
    this.sockets.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.sockets.setColorAt(0, WHITE);
    this.sockets.frustumCulled = false;
    this.group.add(this.sockets);

    // Interior filler, one layer deep, so the shell never looks hollow.
    const inner = this.analysis.inner;
    const coreMat = new THREE.MeshStandardMaterial({ roughness: 0.9 });
    this.core = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), coreMat, Math.max(1, inner.length));
    inner.forEach((v, k) => {
      _m.makeTranslation(v.pos[0], v.pos[1], v.pos[2]);
      this.core.setMatrixAt(k, _m);
      this.core.setColorAt(k, _c.copy(this.colors[v.c] || WHITE).multiplyScalar(0.28));
    });
    this.core.count = inner.length;
    this.core.frustumCulled = false;
    this.group.add(this.core);

    this.slotPos = this.surface.map((s) => new THREE.Vector3(...s.pos));
    this.slotNormal = this.surface.map((s) => new THREE.Vector3(...s.normal));
    this.slotPhase = this.surface.map((_, i) => (i * 2.399) % (Math.PI * 2));
    // Wobble axis: perpendicular to the normal.
    this.slotAxis = this.slotNormal.map((nrm) => {
      const a = Math.abs(nrm.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
      return a.cross(nrm).normalize();
    });

    // Contact shadow under the sculpture.
    const { min, max } = this.analysis;
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: shadowTexture(), color: 0x24345a, transparent: true, opacity: 0.32, depthWrite: false }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set((min[0] + max[0]) / 2, min[1] - 0.52, (min[2] + max[2]) / 2);
    shadow.scale.set((max[0] - min[0]) * 1.35 + 4, (max[2] - min[2]) * 1.5 + 4, 1);
    shadow.renderOrder = -1;
    this.group.add(shadow);

    // Tray gems live in world space, positioned by layout().
    const cap = this.puzzle.trayCapacity;
    this.trayGems = new THREE.InstancedMesh(gemGeo, this.gemMat, cap);
    this.trayGems.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.trayGems.setColorAt(0, WHITE);
    this.trayGems.frustumCulled = false;
    this.trayGems.layers.set(1);
    this.scene.add(this.trayGems);
    this.trayPos = Array.from({ length: cap }, () => new THREE.Vector3());
    this.trayQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.45, -0.62, 0.1));
    this.trayScale = 1;

    // All airborne gems share one draw call, including a whole tray stack.
    this.flyers = new THREE.InstancedMesh(gemGeo, this.gemMat, this.n * 2);
    this.flyers.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.flyers.setColorAt(0, WHITE);
    this.flyers.count = 0;
    this.flyers.frustumCulled = false;
    this.flyers.layers.set(1);
    this.scene.add(this.flyers);
  }

  #buildFx() {
    const star = starTexture();
    // A dense scramble can expose hundreds of destinations of one color.
    // Draw all their camera-facing rings in one batch.
    this.markerTextures = this.colors.map(markerTexture);
    const markerMat = new THREE.MeshBasicMaterial({
      map: this.markerTextures[0], transparent: true, depthWrite: false,
    });
    this.markers = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.4, 2.4), markerMat, this.n);
    this.markers.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.markers.count = 0;
    this.markers.frustumCulled = false;
    this.markers.renderOrder = 5;
    this.group.add(this.markers);

    this.sparks = Array.from({ length: 140 }, () => {
      const mat = new THREE.SpriteMaterial({ map: star, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending });
      const s = new THREE.Sprite(mat);
      s.visible = false;
      s.renderOrder = 10;
      s.userData = { life: 0, age: 0, vel: new THREE.Vector3(), size: 1, spin: 0 };
      s.layers.set(1);
      this.scene.add(s);
      return s;
    });
    this.sparkCursor = 0;

    this.twinkles = Array.from({ length: 16 }, () => {
      const mat = new THREE.SpriteMaterial({ map: star, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
      const s = new THREE.Sprite(mat);
      s.visible = false;
      s.renderOrder = 6;
      s.userData = { age: 0, life: 0 };
      this.group.add(s);
      return s;
    });
    this.twinkleTimer = 0;
  }

  // ------------------------------------------------------------ state sync

  // Copy the puzzle's state into the visual state (used at start / restart).
  syncFromPuzzle() {
    const p = this.puzzle;
    this.calm = p.hiddenSecret ? p.hiddenSecret() : new Set();
    this.shownSlot = Int8Array.from(p.slot);
    this.shownLocked = Uint8Array.from(p.locked);
    this.shownTray = Int8Array.from(p.tray);
    this.shownCounts = p.trayCounts ? Uint16Array.from(p.trayCounts) : Uint16Array.from(p.tray, (c) => c < 0 ? 0 : 1);
    this.trayCountsDirty = true;
    this.selectedSlots = new Set();
    this.flyers.count = 0;
    this.flights = [];
    this.pops.clear();
    this.nudges.clear();
    this.selected = null;
    this.setTargets([], null);
    for (let i = 0; i < this.n; i++) {
      this.#writeSlot(i);
      this.#writeSocket(i);
    }
    this.#writeTray();
  }

  #isDisguised(i) { return this.disguise >= 0 && this.secretSet.has(i) && !this.shownLocked[i]; }
  #gemColor(i) { return this.colors[this.shownSlot[i]] || WHITE; }

  // Re-read which secret slots stay camouflaged (call after moves land).
  refreshCalm() {
    const before = this.calm;
    this.calm = this.puzzle.hiddenSecret ? this.puzzle.hiddenSecret() : new Set();
    for (const i of before) if (!this.calm.has(i)) this.#writeSlot(i);
  }

  #writeSlot(i, t = this.time) {
    const c = this.shownSlot[i];
    const p = this.slotPos[i];
    let scale = c < 0 ? 0 : 1;
    _q.identity();
    _v.copy(p);
    if (scale > 0) {
      const loose = !this.shownLocked[i] && !this.calm.has(i);
      const sel = this.selectedSlots.has(i);
      if (this.intro) {
        const d = this.intro.delay[i];
        scale *= easeOutBack(clamp((t - this.intro.t0 - d) / 0.42, 0, 1));
      }
      if (sel) {
        _v.addScaledVector(this.slotNormal[i], 0.42 + 0.06 * Math.sin(t * 7));
        scale *= 1.12;
        _q.setFromAxisAngle(this.slotAxis[i], 0.18 * Math.sin(t * 5));
      } else if (loose) {
        // Loose gems sit slightly proud and wiggle, a gentle "I'm not set yet" cue.
        _v.addScaledVector(this.slotNormal[i], 0.14);
        _q.setFromAxisAngle(this.slotAxis[i], 0.13 * Math.sin(t * 3.2 + this.slotPhase[i]));
      }
      const pop = this.pops.get(i);
      if (pop !== undefined) {
        const u = (t - pop) / 0.42;
        if (u >= 1) this.pops.delete(i);
        else scale *= 1 + 0.42 * Math.sin(Math.PI * u) * (1 - u * 0.4);
      }
      const nudge = this.nudges.get(i);
      if (nudge !== undefined) {
        const u = (t - nudge) / 0.35;
        if (u >= 1) this.nudges.delete(i);
        else {
          _q2.setFromAxisAngle(this.slotAxis[i], 0.22 * Math.sin(u * Math.PI * 4) * (1 - u));
          _q.multiply(_q2);
        }
      }
      if (this.wave) {
        const u = (t - this.wave.t0 - this.wave.delay[i]) / 0.5;
        if (u > 0 && u < 1) scale *= 1 + 0.3 * Math.sin(Math.PI * u);
      }
    }
    _s.setScalar(Math.max(scale, 0));
    _m.compose(_v, _q, _s);
    this.gems.setMatrixAt(i, _m);
    this.dirtyGem.add(i);
    const col = this.#gemColor(i);
    if (this.selectedSlots.has(i)) {
      _c.copy(col).lerp(WHITE, 0.18 + 0.12 * Math.sin(t * 7));
    } else {
      _c.copy(col);
    }
    this.#setColor(this.gems, this.dirtyGemColor, i, _c);
  }

  // Only flag a color for upload when it actually changed (wobbling gems
  // rewrite their matrix every frame but keep their color).
  #setColor(mesh, dirty, i, color) {
    const a = mesh.instanceColor.array, k = i * 3;
    const f = Math.fround;
    if (a[k] === f(color.r) && a[k + 1] === f(color.g) && a[k + 2] === f(color.b)) return;
    mesh.setColorAt(i, color);
    dirty.add(i);
  }

  #writeSocket(i, t = this.time) {
    const empty = this.shownSlot[i] < 0;
    const tc = this.#isDisguised(i) ? this.colors[this.disguise] : this.colors[this.puzzle.target[i]] || WHITE;
    let s = 1;
    if (empty) {
      // An empty hole: a small, dark, recessed pit tinted with the color it
      // wants. It brightens and pulses when the held gem matches.
      _c.copy(tc).multiplyScalar(0.4);
      s = 0.6;
      if (this.targetSet && this.targetSet.has(i)) {
        const k = 0.5 + 0.5 * Math.sin(t * 6 + this.slotPhase[i]);
        _c.copy(tc).lerp(WHITE, 0.1 + 0.3 * k);
        s = 0.64 + 0.1 * k;
      }
    } else {
      _c.copy(tc).multiplyScalar(0.38);
    }
    if (this.intro) s *= clamp((t - this.intro.t0 - this.intro.delay[i]) / 0.3, 0, 1);
    _s.setScalar(s);
    _m.compose(this.slotPos[i], _q.identity(), _s);
    this.sockets.setMatrixAt(i, _m);
    this.#setColor(this.sockets, this.dirtySockColor, i, _c);
    this.dirtySock.add(i);
  }

  #writeTray(t = this.time) {
    const cap = this.puzzle.trayCapacity;
    const vis = this.trayVisible;
    for (let j = 0; j < cap; j++) {
      const c = this.shownTray[j];
      let scale = c < 0 ? 0 : this.trayScale * vis;
      _v.copy(this.trayPos[j]);
      _q.copy(this.trayQuat);
      const sel = this.selected && this.selected.kind === TRAY && this.selected.i === j;
      if (sel && scale > 0) {
        _v.y += this.trayScale * (0.35 + 0.06 * Math.sin(t * 7));
        _v.z += this.trayScale * 0.8;
        scale *= 1.15;
        _q2.setFromAxisAngle(_v2.set(0, 1, 0), t * 2.2);
        _q.premultiply(_q2);
      }
      _s.setScalar(scale);
      _m.compose(_v, _q, _s);
      this.trayGems.setMatrixAt(j, _m);
      const col = this.colors[c] || WHITE;
      if (sel) this.trayGems.setColorAt(j, _c.copy(col).lerp(WHITE, 0.15 + 0.1 * Math.sin(t * 7)));
      else this.trayGems.setColorAt(j, col);
    }
    this.trayGems.instanceMatrix.needsUpdate = true;
    this.trayGems.instanceColor.needsUpdate = true;
  }

  // --------------------------------------------------------------- layout

  // `L`: { W, H, sculpt: {top, bottom}, tray: {cells: [{x, y}], cell} } in CSS px.
  layout(L) {
    this.layoutInfo = L;
    const { W, H } = L;
    this.renderer.setSize(W, H, false);
    this.camera.aspect = W / H;
    this.camera.updateProjectionMatrix();
    const k = (this.pxToWorld = (2 * CAM_Z * Math.tan(THREE.MathUtils.degToRad(FOV / 2))) / H);
    const toWorld = (px, py, out) => out.set((px - W / 2) * k, (H / 2 - py) * k, 0);

    const { top, bottom, left = 0, right = W } = L.sculpt;
    this.#fitHomeView(left, right, top, bottom);
    if (!this.layoutDone) {
      this.baseScale = this.tBaseScale;
      this.centerY = this.tCenterY;
      this.centerX = this.tCenterX;
      this.layoutDone = true;
    }

    if (L.tray) {
      L.tray.cells.forEach((cell, j) => toWorld(cell.x, cell.y, this.trayPos[j]));
      this.trayScale = (L.tray.cell * k * 0.56) / GEM;
    }
    this.#writeTray();
  }

  // Find a translation and scale that put the whole default silhouette
  // inside the available rectangle, including the book nearest the camera.
  #fitHomeView(left, right, top, bottom) {
    const { W, H } = this.layoutInfo;
    const k = this.pxToWorld;
    const cx = ((left + right - W) / 2) * k, cy = ((H - top - bottom) / 2) * k;
    const halfW = Math.max(20, (right-left)/2) * 0.94 * k;
    const halfH = Math.max(20, (bottom-top)/2) * 0.90 * k;
    if (!this.homePoints) {
      _q.setFromEuler(_e.set(this.defaultPitch, this.defaultYaw, 0, 'XYZ'));
      this.homePoints = this.slotPos.map((p) => p.clone().applyQuaternion(_q));
    }
    let low = 0, high = 1.25*halfW/this.analysis.radiusXZ;
    this.tCenterX = cx;
    this.tCenterY = cy;
    for (let step = 0; step < 10; step++) {
      const scale = (low+high)/2;
      let xMin = -Infinity, xMax = Infinity, yMin = -Infinity, yMax = Infinity;
      for (const p of this.homePoints) {
        // A projected coordinate is (translation + scale * p) / depth.
        const depth = 1 - p.z*scale/CAM_Z;
        xMin = Math.max(xMin, (cx-halfW)*depth - p.x*scale);
        xMax = Math.min(xMax, (cx+halfW)*depth - p.x*scale);
        yMin = Math.max(yMin, (cy-halfH)*depth - p.y*scale);
        yMax = Math.min(yMax, (cy+halfH)*depth - p.y*scale);
      }
      if (xMin <= xMax && yMin <= yMax) {
        low = scale;
        this.tCenterX = (xMin+xMax)/2;
        this.tCenterY = (yMin+yMax)/2;
      } else high = scale;
    }
    this.tBaseScale = low;
  }

  setTrayVisible(v) { this.tTrayVisible = v ? 1 : 0; }

  // ------------------------------------------------------------- rotation

  rotateBy(dxPx, dyPx) {
    const k = 0.0088;
    this.tYaw += dxPx * k;
    this.tPitch = clamp(this.tPitch + dyPx * k, PITCH_MIN, PITCH_MAX);
    this.spin = 0;
    this.autoSpin = 0;
  }

  release(vxPx) { this.spin = clamp(vxPx * 0.0088 * 0.8, -6, 6); }
  grab() { this.spin = 0; this.autoSpin = 0; }
  rotateStep(dir) {
    this.spin = 0;
    this.autoSpin = 0;
    const step = Math.PI / 4;
    this.tYaw = (Math.round(this.tYaw / step) + dir) * step;
  }
  zoomBy(f) { this.tZoom = clamp(this.tZoom * f, 0.7, 2.8); }
  resetView() {
    this.tYaw = this.yaw + wrapAngle(this.defaultYaw - this.yaw);
    this.tPitch = this.defaultPitch;
    this.tZoom = 1;
    this.spin = 0;
  }
  startShowcase() {
    this.autoSpin = this.puzzle.patches ? 0.16 : 0.45;
    this.tPitch = this.defaultPitch;
    this.tZoom = 1;
  }

  // Turn the sculpture so slot i faces the player. Resolves when mostly there.
  focusSlot(i, ms = 520) {
    const dir = this.puzzle.patches && this.surface[i].clearView;
    const nrm = this.slotNormal[i];
    const yaw = dir ? Math.atan2(-dir[0], dir[2]) : Math.atan2(-nrm.x, nrm.z);
    const pitch = dir ? Math.asin(dir[1]) : clamp(Math.asin(nrm.y) * 0.8 + 0.15, PITCH_MIN, PITCH_MAX);
    this.spin = 0;
    this.autoSpin = 0;
    this.tYaw = this.yaw + wrapAngle(yaw - this.yaw);
    this.tPitch = pitch;
    return new Promise((res) => setTimeout(res, ms));
  }

  // --------------------------------------------------------------- picking

  #ray(px, py) {
    const L = this.layoutInfo;
    const ndc = new THREE.Vector2((px / L.W) * 2 - 1, -(py / L.H) * 2 + 1);
    this.raycaster ??= new THREE.Raycaster();
    this.raycaster.setFromCamera(ndc, this.camera);
    return this.raycaster;
  }

  // Slot under the pointer (a visible gem or an empty hole), or null.
  pickSlot(px, py) {
    this.group.updateMatrixWorld();
    const rc = this.#ray(px, py);
    const hits = rc.intersectObjects([this.gems, this.sockets, this.core], false);
    for (const h of hits) {
      if (h.instanceId == null) continue;
      // Hitting interior filler means the ray went through a gap: no slot.
      if (h.object === this.core) return { slot: null, distance: h.distance };
      return { slot: h.instanceId, distance: h.distance };
    }
    return null;
  }

  // Screen position of a slot and whether it faces the camera.
  projectSlot(i) {
    this.group.updateMatrixWorld();
    const world = _v.copy(this.slotPos[i]).applyMatrix4(this.group.matrixWorld);
    const nrm = _v2.copy(this.slotNormal[i]).applyQuaternion(this.group.quaternion);
    const toCam = this.camera.position.clone().sub(world).normalize();
    const facing = nrm.dot(toCam);
    const ndc = world.clone().project(this.camera);
    const L = this.layoutInfo;
    return { x: (ndc.x + 1) / 2 * L.W, y: (1 - ndc.y) / 2 * L.H, facing, world: world.clone() };
  }

  // True if nothing else is in front of slot i along the camera ray.
  isUnobstructed(i, proj = this.projectSlot(i)) {
    const hit = this.pickSlot(proj.x, proj.y);
    if (!hit || hit.slot === i) return true;
    const d = this.camera.position.distanceTo(proj.world);
    return hit.distance > d - 0.7 * this.groupScale;
  }

  get groupScale() { return this.baseScale * this.zoom; }
  gemPixelSize() { return this.groupScale / this.pxToWorld; }
  facingScore(i) { return clamp(this.projectSlot(i).facing, 0, 1); }

  // ------------------------------------------------------- selection / fx

  setSelected(loc, members = []) {
    const prev = this.selected;
    this.selected = loc;
    this.selectedSlots = new Set(loc?.kind === SLOT ? (members.length ? members : [loc.i]) : []);
    if (!loc) this.setTargets([], null);
    // Settle whatever was lifted before (the per-frame update stops touching it).
    if (prev?.kind === TRAY || loc?.kind === TRAY) this.#writeTray();
    if (prev?.kind === SLOT) this.#writeSlot(prev.i);
  }

  setTargets(slots, color) {
    this.targets = slots;
    this.targetSet = new Set(slots);
    if (color != null) this.markers.material.map = this.markerTextures[color];
    this.markers.count = slots.length;
    for (let i = 0; i < this.n; i++) if (this.shownSlot[i] < 0) this.#writeSocket(i);
  }

  nudge(i) { this.nudges.set(i, this.time); }

  // Animate the result of puzzle.move(). Calls onLand(flight, lockedNow) per gem
  // and onDone() when all its flights have landed.
  animateMove(res, { onLand, onDone } = {}) {
    let pending = res.flights.length;
    const lockedSet = new Set(res.locked);
    this.group.updateMatrixWorld();
    // Clear departing gems before any land. A tray well can be both an
    // origin and a destination, or retain part of its original stack.
    for (const f of res.flights) this.#transferShown(f.from, f.color, -1);
    res.flights.forEach((f, k) => {
      const dist = this.#worldOf(f.from, _v).distanceTo(this.#worldOf(f.to, _v2));
      const stagger = Math.min(0.034, 0.34 / res.flights.length);
      this.flights.push({
        ...f,
        t0: this.time + k * stagger,
        dur: clamp(0.3 + dist * 0.012, 0.34, 0.6),
        land: () => {
          this.#transferShown(f.to, f.color, 1);
          const lockedNow = f.to.kind === SLOT && lockedSet.has(f.to.i);
          if (lockedNow) {
            this.shownLocked[f.to.i] = 1;
            this.#writeSocket(f.to.i);
            this.pops.set(f.to.i, this.time);
            this.burst(f.to.i, f.color, res.locked.length > 3 ? 0.4 : 1);
          }
          onLand?.(f, lockedNow);
          if (--pending === 0) onDone?.();
        },
      });
    });
  }

  get busy() { return this.flights.length > 0; }

  #transferShown(l, color, delta) {
    if (l.kind === SLOT) {
      this.shownSlot[l.i] = delta > 0 ? color : -1;
      this.#writeSlot(l.i);
      this.#writeSocket(l.i);
    } else {
      this.shownCounts[l.i] += delta;
      this.shownTray[l.i] = this.shownCounts[l.i] ? color : -1;
      this.trayCountsDirty = true;
      this.#writeTray();
    }
  }

  // Instance changes are batched and uploaded once per frame.
  #commit() {
    const upload = (attr, dirty, stride) => {
      if (!dirty.size) return;
      // A few scattered changes: upload just those. Many: one full upload is
      // cheaper than hundreds of tiny ones.
      if (dirty.size > 48) attr.clearUpdateRanges();
      else for (const i of dirty) attr.addUpdateRange(i * stride, stride);
      attr.needsUpdate = true;
      dirty.clear();
    };
    upload(this.gems.instanceMatrix, this.dirtyGem, 16);
    upload(this.gems.instanceColor, this.dirtyGemColor, 3);
    upload(this.sockets.instanceMatrix, this.dirtySock, 16);
    upload(this.sockets.instanceColor, this.dirtySockColor, 3);
  }

  #worldOf(l, out) {
    if (l.kind === TRAY) return out.copy(this.trayPos[l.i]);
    return out.copy(this.slotPos[l.i]).applyMatrix4(this.group.matrixWorld);
  }

  #worldNormal(l, out) {
    if (l.kind === TRAY) return out.set(0, 0.55, 0.85);
    return out.copy(this.slotNormal[l.i]).applyQuaternion(this.group.quaternion);
  }

  #scaleOf(l) { return l.kind === TRAY ? this.trayScale : this.groupScale; }
  #quatOf(l, out) { return l.kind === TRAY ? out.copy(this.trayQuat) : out.copy(this.group.quaternion); }

  // Sparkle burst at a slot.
  burst(i, color, strength = 1) {
    const world = _v.copy(this.slotPos[i]).applyMatrix4(this.group.matrixWorld).clone();
    const nrm = _v2.copy(this.slotNormal[i]).applyQuaternion(this.group.quaternion).clone();
    const s = this.groupScale;
    const col = this.colors[color] || WHITE;
    const count = Math.round(9 * strength);
    for (let k = 0; k < count + 1; k++) {
      const sp = this.sparks[this.sparkCursor];
      this.sparkCursor = (this.sparkCursor + 1) % this.sparks.length;
      const d = sp.userData;
      sp.visible = true;
      sp.position.copy(world).addScaledVector(nrm, s * 0.6);
      if (k === 0) {
        // Central flash.
        d.vel.set(0, 0, 0);
        d.size = s * 3.2;
        d.life = 0.38;
        sp.material.color.copy(WHITE);
      } else {
        d.vel.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize()
          .addScaledVector(nrm, 0.9).normalize().multiplyScalar(s * (3.5 + Math.random() * 3));
        d.size = s * (0.9 + Math.random() * 0.8);
        d.life = 0.55 + Math.random() * 0.35;
        sp.material.color.copy(col).lerp(WHITE, 0.55);
      }
      d.age = 0;
      d.spin = (Math.random() - 0.5) * 6;
    }
  }

  // Victory sweep along the secret word, left to right, with sparkles.
  // Resolves when done.
  revealSecret(stepMs = 45) {
    const order = this.secretSlots.slice().sort((a, b) => this.slotPos[a].x - this.slotPos[b].x || this.slotPos[b].y - this.slotPos[a].y);
    if (!order.length) { this.revealed = true; return Promise.resolve(); }
    return new Promise((res) => {
      order.forEach((i, k) => setTimeout(() => {
        this.pops.set(i, this.time);
        this.#writeSlot(i);
        if (k % 2 === 0) this.burst(i, this.shownSlot[i], 0.7);
        if (k === order.length - 1) { this.revealed = true; res(); }
      }, k * stepMs));
    });
  }

  hideSecret() { this.revealed = false; }

  // Build-up animation: gems pop in from the bottom up.
  playIntro() {
    this.group.visible = true;
    // The interior has the finished colors. Keep it behind the scrambled
    // shell until the gems and sockets have grown to full size.
    this.core.visible = false;
    const { min, max } = this.analysis;
    const h = max[1] - min[1] || 1;
    this.intro = {
      t0: this.time + 0.1,
      delay: Float32Array.from(this.surface, (s) => ((s.pos[1] - min[1]) / h) * 1.0 + Math.random() * 0.18),
    };
    this.tYaw = this.defaultYaw;
    this.yaw = this.defaultYaw - 1.4;
  }

  // Victory ripple across the sculpture, from the head outward.
  playWave() {
    let head = 0;
    this.surface.forEach((s, i) => { if (s.pos[1] > this.surface[head].pos[1]) head = i; });
    const hp = this.slotPos[head];
    let maxD = 1;
    const d = this.slotPos.map((p) => { const v = p.distanceTo(hp); maxD = Math.max(maxD, v); return v; });
    this.wave = { t0: this.time, delay: Float32Array.from(d, (v) => (v / maxD) * 1.3) };
    // A shower of sparkles across visible gems.
    for (let k = 0; k < 26; k++) {
      setTimeout(() => {
        const i = Math.floor(Math.random() * this.n);
        if (this.projectSlot(i).facing > 0.2) this.burst(i, this.shownSlot[i], 0.6);
      }, k * 55);
    }
  }

  // ---------------------------------------------------------------- frame

  update(dt) {
    this.time += dt;
    const t = this.time;

    // Rotation easing + inertia.
    if (Math.abs(this.spin) > 0.01) {
      this.tYaw += this.spin * dt;
      this.spin *= Math.exp(-dt * 2.6);
    } else this.spin = 0;
    if (this.autoSpin) this.tYaw += this.autoSpin * dt;
    const ease = 1 - Math.exp(-dt * 14);
    this.yaw += (this.tYaw - this.yaw) * ease;
    this.pitch += (this.tPitch - this.pitch) * ease;
    this.zoom += (this.tZoom - this.zoom) * ease;
    const ease2 = 1 - Math.exp(-dt * 5);
    this.baseScale += (this.tBaseScale - this.baseScale) * ease2;
    this.centerY += (this.tCenterY - this.centerY) * ease2;
    this.centerX += (this.tCenterX - this.centerX) * ease2;
    this.group.quaternion.setFromEuler(_e.set(this.pitch, this.yaw, 0, 'XYZ'));
    this.group.position.set(this.centerX, this.centerY, 0);
    this.group.scale.setScalar(this.groupScale);
    this.group.updateMatrixWorld();

    const prevTray = this.trayVisible;
    this.trayVisible += (this.tTrayVisible - this.trayVisible) * (1 - Math.exp(-dt * 8));

    // Per-frame gem updates. Full refresh during intro/wave, otherwise only
    // the handful of loose, selected, popping or nudged gems.
    const full = this.intro || this.wave;
    if (full) {
      for (let i = 0; i < this.n; i++) { this.#writeSlot(i, t); if (this.intro) this.#writeSocket(i, t); }
      if (this.intro && t - this.intro.t0 > 1.8) {
        this.intro = null;
        this.core.visible = true;
        for (let i = 0; i < this.n; i++) this.#writeSocket(i, t);
      }
      if (this.wave && t - this.wave.t0 > 2.0) this.wave = null;
    } else {
      for (const i of this.puzzle.puzzleSlots) {
        if ((!this.shownLocked[i] && !this.calm.has(i)) || this.pops.has(i) || this.nudges.has(i)) this.#writeSlot(i, t);
      }
      for (const i of this.pops.keys()) this.#writeSlot(i, t);
      for (const i of this.nudges.keys()) this.#writeSlot(i, t);
      for (const i of this.targets) if (this.shownSlot[i] < 0) this.#writeSocket(i, t);
    }
    if ((this.selected && this.selected.kind === TRAY) || Math.abs(prevTray - this.trayVisible) > 1e-4) this.#writeTray(t);

    // Target markers bob above the slots that want the selected color.
    if (this.targets.length) {
      _q.copy(this.group.quaternion).invert().multiply(this.camera.quaternion);
      this.targets.forEach((i, k) => {
        const ph = Math.sin(t * 5 + this.slotPhase[i]);
        _v.copy(this.slotPos[i]).addScaledVector(this.slotNormal[i], 1.15 + 0.22 * ph);
        _s.setScalar((this.puzzle.patches ? 0.53 : 1) * (1 + 0.1 * ph));
        this.markers.setMatrixAt(k, _m.compose(_v, _q, _s));
      });
      this.markers.instanceMatrix.addUpdateRange(0, this.targets.length * 16);
      this.markers.instanceMatrix.needsUpdate = true;
    }

    this.#updateFlights(t);
    this.#updateSparks(dt);
    this.#updateTwinkles(dt);

    this.#commit();
    this.#render();
  }

  // Two passes: the sculpture (layer 0) is clipped to the area above the tray,
  // so zooming in never covers it; tray gems, flying gems and sparkles
  // (layer 1) draw on top, unclipped.
  #render() {
    const r = this.renderer;
    const L = this.layoutInfo;
    r.clear();
    this.camera.layers.set(0);
    const clip = L && L.clip && this.tTrayVisible > 0 ? L.clip : null;
    if (clip) {
      // Scissor origin is bottom-left.
      r.setScissorTest(true);
      r.setScissor(clip.x, L.H - clip.y - clip.h, Math.max(0, clip.w), Math.max(0, clip.h));
    }
    r.render(this.scene, this.camera);
    if (clip) r.setScissorTest(false);
    r.clearDepth();
    this.camera.layers.set(1);
    r.render(this.scene, this.camera);
    this.camera.layers.set(0);
  }

  #updateFlights(t) {
    this.flyers.count = this.flights.length;
    if (!this.flights.length) return;
    const done = [];
    for (const [k, f] of this.flights.entries()) {
      const u = clamp((t - f.t0) / f.dur, 0, 1);
      const e = easeInOut(u), a = 1 - e;
      const p0 = this.#worldOf(f.from, _v);
      const p3 = this.#worldOf(f.to, _v2);
      const lift = Math.max(1.5, p0.distanceTo(p3) * 0.35);
      const n0 = this.#worldNormal(f.from, flightNormal0);
      const n3 = this.#worldNormal(f.to, flightNormal1);
      // Cubic with controls lifted off each surface and toward the camera.
      flightPosition.copy(p0).multiplyScalar(a*a*(1+2*e))
        .addScaledVector(p3, e*e*(1+2*a))
        .addScaledVector(n0, 3*a*a*e*lift).addScaledVector(n3, 3*a*e*e*lift);
      flightPosition.z += 1.5*a*e*lift;
      const s0 = this.#scaleOf(f.from), s3 = this.#scaleOf(f.to);
      _s.setScalar((s0 + (s3-s0)*e) * (1 + 0.25*Math.sin(Math.PI*u)));
      this.#quatOf(f.from, _q).slerp(this.#quatOf(f.to, _q2), e);
      _q2.setFromAxisAngle(flightAxis, Math.sin(Math.PI*u)*2.2);
      this.flyers.setMatrixAt(k, _m.compose(flightPosition, _q.multiply(_q2), _s));
      this.flyers.setColorAt(k, this.colors[f.color]);
      if (u >= 1) done.push(f);
    }
    for (const [attribute, stride] of [[this.flyers.instanceMatrix, 16], [this.flyers.instanceColor, 3]]) {
      attribute.addUpdateRange(0, this.flyers.count * stride);
      attribute.needsUpdate = true;
    }
    if (done.length) {
      this.flights = this.flights.filter((f) => !done.includes(f));
      for (const f of done) f.land();
    }
  }

  #updateSparks(dt) {
    for (const sp of this.sparks) {
      if (!sp.visible) continue;
      const d = sp.userData;
      d.age += dt;
      const u = d.age / d.life;
      if (u >= 1) { sp.visible = false; continue; }
      sp.position.addScaledVector(d.vel, dt);
      d.vel.multiplyScalar(Math.exp(-dt * 3));
      d.vel.y -= dt * this.groupScale * 2;
      const grow = Math.min(1, u * 6);
      sp.scale.setScalar(d.size * grow * (1 - u) * (1 - u) + 1e-4);
      sp.material.rotation += d.spin * dt;
      sp.material.opacity = 1 - u * u;
    }
  }

  #updateTwinkles(dt) {
    this.twinkleTimer -= dt;
    if (this.twinkleTimer <= 0 && !this.intro) {
      this.twinkleTimer = 0.09 + Math.random() * 0.1;
      const tw = this.twinkles.find((s) => !s.visible);
      if (tw) {
        for (let tries = 0; tries < 6; tries++) {
          const i = Math.floor(Math.random() * this.n);
          if (!this.shownLocked[i] || this.shownSlot[i] < 0) continue;
          const nrm = _v2.copy(this.slotNormal[i]).applyQuaternion(this.group.quaternion);
          if (nrm.z < 0.35) continue;
          tw.visible = true;
          tw.position.copy(this.slotPos[i]).addScaledVector(this.slotNormal[i], 0.5)
            .add(_v.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.5));
          tw.userData.age = 0;
          tw.userData.life = 0.5 + Math.random() * 0.5;
          tw.userData.size = 0.9 + Math.random() * 0.9;
          tw.material.color.copy(this.#gemColor(i)).lerp(WHITE, 0.7);
          break;
        }
      }
    }
    for (const tw of this.twinkles) {
      if (!tw.visible) continue;
      const d = tw.userData;
      d.age += dt;
      const u = d.age / d.life;
      if (u >= 1) { tw.visible = false; continue; }
      tw.scale.setScalar(d.size * Math.sin(Math.PI * u) + 1e-4);
      tw.material.rotation += dt * 2;
      tw.material.opacity = 0.9;
    }
  }
}
