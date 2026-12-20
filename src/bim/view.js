// Mini BIM: ภาพ 3 มิติ และแปลน 2 มิติ (กล้องมองลงตรง ตัดที่ความสูง 1.20 ม. เหนือพื้นชั้น แบบ Revit)
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { wallLen, wallFrame } from './model.js';

export const V = (x, h, y) => new THREE.Vector3(x, h, -y);
const CUT = 1.2;

// ---------- ลวดลายวัสดุ (วาดลงผืนผ้าใบ หน่วยลายเป็นเมตร) ----------
function shade(hex, k) {
  const c = new THREE.Color(hex), s = {};
  c.getHSL(s, THREE.SRGBColorSpace); c.setHSL(s.h, s.s, Math.min(1, Math.max(0, s.l + k)), THREE.SRGBColorSpace);
  return '#' + c.getHexString();
}
const unitOf = (f) => (f.pattern === 'wood' ? 4 * f.size : f.pattern === 'stripe' ? 2 * f.size : f.size);
const texCache = new Map();
function texFor(f) {
  const key = [f.pattern, f.color, f.grout, f.size].join('|');
  if (texCache.has(key)) return texCache.get(key);
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'), gr = f.grout || '#cfc9bf', base = f.color;
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const lw = Math.max(1.5, (N * 0.005) / unitOf(f)); // แนวยาแนวประมาณ 5 มม.
  const box = (x, y, w, h, col) => { g.fillStyle = col; for (const dx of [-N, 0, N]) g.fillRect(x + dx + lw / 2, y + lw / 2, w - lw, h - lw); };
  g.fillStyle = gr; g.fillRect(0, 0, N, N);
  if (f.pattern === 'tile') {
    box(0, 0, N, N, base);
    g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(lw, lw, N * 0.6, N * 0.6);
  } else if (f.pattern === 'brick') {
    for (let r = 0; r < 4; r++) for (const k of [-1, 0, 1]) box((r % 2 ? N / 2 : 0) + k * N, (r * N) / 4, N, N / 4, shade(base, (rnd() - 0.5) * 0.1));
  } else if (f.pattern === 'stone') {
    const rows = [0.3, 0.38, 0.32];
    let y = 0;
    for (const hr of rows) {
      const h = hr * N; let x = rnd() * N * 0.5;
      const x0 = x;
      while (x < x0 + N - 1) { const w = Math.min(x0 + N - x, (0.3 + rnd() * 0.5) * N); box(x, y, w, h, shade(base, (rnd() - 0.5) * 0.16)); x += w; }
      y += h;
    }
  } else if (f.pattern === 'wood') {
    for (let r = 0; r < 4; r++) {
      const y = (r * N) / 4, j = rnd() * N, col = shade(base, (rnd() - 0.5) * 0.12);
      box(j - N, y, N, N / 4, col); box(j, y, N, N / 4, shade(col, 0.03));
      g.strokeStyle = 'rgba(60,35,15,.18)'; g.lineWidth = 1;
      for (let k = 0; k < 4; k++) { const yy = y + 6 + rnd() * (N / 4 - 12); g.beginPath(); g.moveTo(0, yy); g.bezierCurveTo(N * 0.3, yy + 3, N * 0.6, yy - 3, N, yy); g.stroke(); }
    }
  } else if (f.pattern === 'stripe') {
    g.fillStyle = base; g.fillRect(0, 0, N / 2, N); g.fillStyle = shade(base, 0.07); g.fillRect(N / 2, 0, N / 2, N);
    g.fillStyle = shade(base, -0.12); g.fillRect(N / 2 - 1, 0, 2, N);
  } else if (f.pattern === 'diamond') {
    g.fillStyle = base; g.fillRect(0, 0, N, N);
    g.fillStyle = shade(base, -0.08);
    g.beginPath(); g.moveTo(N / 2, 0); g.lineTo(N, N / 2); g.lineTo(N / 2, N); g.lineTo(0, N / 2); g.closePath(); g.fill();
    g.strokeStyle = gr; g.lineWidth = lw; g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  t.repeat.set(1 / unitOf(f), 1 / unitOf(f));
  texCache.set(key, t);
  return t;
}
const matCache = new Map();
export function finMat(f) {
  const key = f.pattern === 'plain' ? 'p|' + f.color : [f.pattern, f.color, f.grout, f.size].join('|');
  if (!matCache.has(key)) {
    const plain = f.pattern === 'plain';
    matCache.set(key, new THREE.MeshStandardMaterial({ color: plain ? f.color : '#ffffff', map: plain ? null : texFor(f), roughness: f.pattern === 'tile' || f.pattern === 'diamond' ? 0.45 : 0.85, side: THREE.DoubleSide, shadowSide: THREE.BackSide }));
  }
  return matCache.get(key);
}
const solid = (color, o = {}) => { const k = 's|' + color + JSON.stringify(o); if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial({ color, roughness: 0.7, side: THREE.DoubleSide, ...o })); return matCache.get(k); };
const POCHE = new THREE.MeshBasicMaterial({ color: '#3a4652' });
const GLASS = new THREE.MeshStandardMaterial({ color: '#9fc7dc', transparent: true, opacity: 0.35, roughness: 0.05, metalness: 0.1, side: THREE.DoubleSide, depthWrite: false });

// พิกัดลาย (uv) เป็นเมตรตามแนวผนัง ลายจึงต่อเนื่องทุกชิ้น
function meterUV(geo, uOff = 0, vOff = 0) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (Math.abs(n.getZ(i)) > 0.5) uv.setXY(i, x + uOff, y + vOff);
    else if (Math.abs(n.getX(i)) > 0.5) uv.setXY(i, z, y + vOff);
    else uv.setXY(i, x + uOff, z);
  }
  uv.needsUpdate = true;
  return geo;
}
// กล่องในแกนของผนัง: u ตามแนวผนัง, y สูงจากฐาน, d ตั้งฉาก (ศูนย์กลาง)
function boxAt(u0, u1, y0, y1, depth, mats, vOff = 0, d = 0) {
  const g = new THREE.BoxGeometry(Math.max(0.001, u1 - u0), Math.max(0.001, y1 - y0), depth);
  g.translate((u0 + u1) / 2, (y0 + y1) / 2, d);
  meterUV(g, 0, vOff);
  const m = new THREE.Mesh(g, mats); m.castShadow = m.receiveShadow = true;
  return m;
}

const near = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by) < 0.02;
// ปลายผนังที่ชนผนังอื่น ยืดออกครึ่งความหนา มุมจึงปิดสนิท
function joined(m, w, x, y) {
  return m.walls.some((q) => q !== w && Math.abs(q.z - w.z) < 0.5 && (near(q.x1, q.y1, x, y) || near(q.x2, q.y2, x, y) || (() => {
    const F = wallFrame(q), u = (x - q.x1) * F.ux + (y - q.y1) * F.uy, d = (x - q.x1) * F.nx + (y - q.y1) * F.ny;
    return u > 0 && u < F.L && Math.abs(d) < q.t / 2 + 0.02;
  })()));
}
// ชิ้นผนังรอบช่องเปิด [u0, u1, y0, y1]
function wallPieces(w, ops, e0, e1) {
  const L = wallLen(w), H = w.h, out = [];
  let u = -e0;
  for (const o of [...ops].sort((a, b) => a.at - b.at)) {
    const a = Math.max(0, o.at), b = Math.min(L, o.at + o.w);
    if (b <= a) continue;
    if (a > u) out.push([u, a, 0, H]);
    const s = Math.max(Math.min(o.sill, H), 0), top = Math.min(H, o.sill + o.h), lo = Math.max(u, a);
    if (b > lo) { if (s > 0) out.push([lo, b, 0, s]); if (top < H) out.push([lo, b, top, H]); }
    u = Math.max(u, b);
  }
  if (u < L + e1) out.push([u, L + e1, 0, H]);
  return out;
}

export class BimView {
  constructor(host, labelHost) {
    this.host = host; this.labelHost = labelHost;
    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }));
    r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    host.appendChild(r.domElement);
    this.dom = r.domElement;
    // ตัวรับคลิกของเครื่องมือต้องลงทะเบียนก่อน OrbitControls จึงปิดการหมุนได้ทันเมื่อกดบนชิ้นงาน
    this.dom.addEventListener('pointerdown', (e) => this.onDown?.(e));
    const s = (this.scene = new THREE.Scene());
    s.background = new THREE.Color('#dfe7ee');
    s.add(new THREE.HemisphereLight('#ffffff', '#8b9aa8', 1.6));
    const sun = (this.sun = new THREE.DirectionalLight('#fff6e8', 2.2));
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.04;
    s.add(sun, sun.target);
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#cbd5c0', roughness: 1 }));
    this.ground.position.y = -0.02; this.ground.receiveShadow = true; s.add(this.ground);
    this.grid = new THREE.GridHelper(80, 80, '#9aa7b3', '#c3ccd5'); s.add(this.grid);
    this.root = new THREE.Group(); this.ghost = new THREE.Group(); this.marks = new THREE.Group();
    s.add(this.root, this.ghost, this.marks);
    this.persp = new THREE.PerspectiveCamera(45, 1, 0.05, 2000);
    this.persp.position.set(12, 10, 14);
    this.ortho = new THREE.OrthographicCamera(-10, 10, 10, -10, -500, 500);
    this.ortho.up.set(0, 0, -1); this.ortho.position.set(0, 100, 0); this.ortho.lookAt(0, 0, 0);
    this.cam = this.persp;
    this.controls = new OrbitControls(this.persp, this.dom);
    this.controls.enableDamping = true; this.controls.dampingFactor = 0.12;
    this.controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.ROTATE };
    this.oc = new OrbitControls(this.ortho, this.dom);
    this.oc.enableRotate = false; this.oc.screenSpacePanning = true; this.oc.enabled = false;
    this.oc.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.PAN };
    this.oc.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN };
    this.is2D = false; this.labels = []; this.pickables = []; this.ray = new THREE.Raycaster();
    this.cut = new THREE.Plane(new THREE.Vector3(0, -1, 0), CUT);
    new ResizeObserver(() => this.resize()).observe(host);
    this.resize();
    const loop = () => { requestAnimationFrame(loop); this.ctl.update(); this.renderer.render(this.scene, this.cam); this.placeLabels(); };
    loop();
  }
  get ctl() { return this.is2D ? this.oc : this.controls; }
  resize() {
    const w = this.host.clientWidth || 1, h = this.host.clientHeight || 1, a = w / h;
    this.renderer.setSize(w, h);
    this.persp.aspect = a; this.persp.updateProjectionMatrix();
    const H = 10; Object.assign(this.ortho, { left: -H * a, right: H * a, top: H, bottom: -H }); this.ortho.updateProjectionMatrix();
  }
  set2D(on, levelZ = 0) {
    this.is2D = on; this.levelZ = levelZ;
    this.cam = on ? this.ortho : this.persp;
    this.controls.enabled = !on; this.oc.enabled = on;
    this.cut.constant = levelZ + CUT;
    this.renderer.clippingPlanes = on ? [this.cut] : [];
    this.scene.background.set(on ? '#ffffff' : '#dfe7ee');
    this.ground.visible = !on; this.sun.castShadow = !on;
    this.grid.position.y = levelZ + (on ? -0.01 : 0.001);
  }
  setControlsEnabled(v) { this.ctl.enabled = v; }

  // ---------- สร้างฉากใหม่จากข้อมูล ----------
  build(m, o = {}) {
    for (const c of [...this.root.children]) { this.root.remove(c); c.traverse((q) => q.geometry?.dispose()); }
    this.pickables = []; this.labels.forEach((l) => l.el.remove()); this.labels = [];
    const show = (z) => !this.is2D || (z >= (o.levelZ ?? 0) - 0.35 && z < (o.nextZ ?? Infinity) - 0.35);
    const edges = this.is2D ? new THREE.LineBasicMaterial({ color: '#1b2630' }) : new THREE.LineBasicMaterial({ color: '#2a3540', transparent: true, opacity: 0.18 });
    const tag = (obj, ud) => { obj.traverse((q) => { if (q.isMesh) { q.userData = { ...ud, ...q.userData }; this.pickables.push(q); } }); return obj; };
    const outline = (g) => { const add = []; g.traverse((q) => { if (q.isMesh && !q.userData.noEdge) { const l = new THREE.LineSegments(new THREE.EdgesGeometry(q.geometry, 20), edges); l.applyMatrix4(q.matrix); add.push([q.parent, l]); } }); add.forEach(([p, l]) => p.add(l)); };
    const trimMat = solid(m.trimColor || '#ffffff'), side = solid('#e4e0d8');

    for (const w of m.walls) {
      if (!show(w.z)) continue;
      const F = wallFrame(w), g = new THREE.Group(), ops = m.openings.filter((q) => q.wall === w.id);
      g.position.copy(V(w.x1, w.z, w.y1)); g.rotation.y = Math.atan2(F.uy, F.ux);
      const e0 = joined(m, w, w.x1, w.y1) ? w.t / 2 : 0, e1 = joined(m, w, w.x2, w.y2) ? w.t / 2 : 0;
      // ด้านแกน +z ของกล่องคือด้านขวาของทิศผนัง (b) ด้าน -z คือด้านซ้าย (a)
      const mats = [side, side, side, side, finMat(w.b), finMat(w.a)];
      const cy = (o.levelZ ?? 0) + CUT - w.z;
      for (const [u0, u1, y0, y1] of wallPieces(w, ops, e0, e1)) {
        g.add(boxAt(u0, u1, y0, y1, w.t, mats, w.z));
        if (this.is2D && y0 < cy && y1 > cy) { const p = boxAt(u0, u1, cy - 0.03, cy - 0.005, w.t, POCHE); p.userData.noEdge = true; g.add(p); } // เนื้อผนังที่ถูกตัด
      }
      const tr = w.trim || {}, cutAt = (y0, y1) => ops.filter((q) => q.sill < y1 && q.sill + q.h > y0).map((q) => [q.at, q.at + q.w]).sort((a, b) => a[0] - b[0]);
      const band = (y0, y1, dep, k) => {
        let u = -e0;
        for (const [a, b] of [...cutAt(y0, y1), [F.L + e1, F.L + e1]]) { if (a > u + 0.01) { const b2 = boxAt(u, a, y0, y1, w.t + dep, trimMat); b2.userData = { trim: k, noEdge: !this.is2D }; g.add(b2); } u = Math.max(u, b); }
      };
      if (tr.base) band(0, 0.1, 0.03, 'base');
      if (tr.rail) band(0.9, 0.96, 0.03, 'rail');
      if (tr.top) band(w.h - 0.09, w.h, 0.06, 'top');
      for (const q of ops) g.add(tag(this.openingMesh(q, w, trimMat), { k: 'opening', id: q.id }));
      tag(g, { k: 'wall', id: w.id });
      outline(g);
      this.root.add(g);
      if (o.sel === w.id) this.label(`${F.L.toFixed(2)} ม.`, V((w.x1 + w.x2) / 2, w.z + w.h + 0.3, (w.y1 + w.y2) / 2), 'dim');
    }
    for (const c of m.columns) {
      if (!show(c.z)) continue;
      const geo = new THREE.BoxGeometry(c.w, c.h, c.d); meterUV(geo, 0, c.z + c.h / 2);
      const mesh = new THREE.Mesh(geo, finMat(c.fin)); mesh.castShadow = mesh.receiveShadow = true;
      mesh.position.copy(V(c.x, c.z + c.h / 2, c.y));
      const g = new THREE.Group(); g.add(mesh);
      const cy = (o.levelZ ?? 0) + CUT;
      if (this.is2D && c.z < cy && c.z + c.h > cy) { const p = new THREE.Mesh(new THREE.BoxGeometry(c.w, 0.025, c.d), POCHE); p.position.copy(V(c.x, cy - 0.02, c.y)); p.userData.noEdge = true; g.add(p); }
      tag(g, { k: 'column', id: c.id }); outline(g); this.root.add(g);
    }
    for (const f of m.floors) {
      if (!show(f.z)) continue;
      const sh = new THREE.Shape(f.pts.map(([x, y]) => new THREE.Vector2(x, y)));
      const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.08, bevelEnabled: false }); geo.rotateX(-Math.PI / 2); geo.translate(0, f.z - 0.08 + 0.004, 0);
      const mesh = new THREE.Mesh(geo, [finMat(f.fin), side]); mesh.receiveShadow = true; mesh.userData = { noEdge: !this.is2D };
      const g = new THREE.Group(); g.add(mesh); tag(g, { k: 'floor', id: f.id }); this.root.add(g);
      if (this.is2D || o.sel === f.id) {
        let a = 0, cx = 0, cy = 0; f.pts.forEach(([x, y], i) => { const [x2, y2] = f.pts[(i + 1) % f.pts.length], k = x * y2 - x2 * y; a += k; cx += (x + x2) * k; cy += (y + y2) * k; });
        if (Math.abs(a) > 1e-6) this.label(`<b>${esc(f.name)}</b><br>${(Math.abs(a) / 2).toFixed(2)} ตร.ม.`, V(cx / (3 * a), f.z + 0.05, cy / (3 * a)), 'room');
      }
    }
    // ไฮไลต์ชิ้นที่เลือก
    if (o.sel) {
      const hl = new THREE.LineBasicMaterial({ color: '#ff7a00', depthTest: false, transparent: true });
      this.root.traverse((q) => { if (q.isMesh && q.userData.id === o.sel) { const l = new THREE.LineSegments(new THREE.EdgesGeometry(q.geometry, 20), hl); l.renderOrder = 9; q.add(l); } });
    }
    this.fitSun();
  }
  openingMesh(o, w, trimMat) {
    const g = new THREE.Group(), fr = solid(o.color || '#ffffff'), t = w.t, a = o.at, b = o.at + o.w, s = o.sill, top = o.sill + o.h, k = 0.05;
    const piece = (u0, u1, y0, y1, dep, mat, d = 0) => { const m = boxAt(u0, u1, y0, y1, dep, mat, 0, d); m.userData.noEdge = true; g.add(m); return m; };
    piece(a, a + k, s, top, t + 0.01, fr); piece(b - k, b, s, top, t + 0.01, fr); piece(a, b, top - k, top, t + 0.01, fr);
    if (o.kind === 'door') {
      piece(a + k, b - k, s, top - k, 0.04, solid(o.color || '#8a5a35'));
      const knob = piece(b - k - 0.12, b - k - 0.06, s + 1.0, s + 1.06, 0.1, solid('#c9b37e', { metalness: 0.7, roughness: 0.3 }));
      knob.castShadow = false;
    } else {
      piece(a, b, s, s + k, t + 0.01, fr);
      const mid = (a + b) / 2; if (o.w > 0.8) piece(mid - 0.02, mid + 0.02, s, top, 0.05, fr);
      const gl = piece(a + k, b - k, s + k, top - k, 0.01, GLASS); gl.castShadow = false;
    }
    if (o.trim) { const d = t + 0.05, W = 0.08; piece(a - W, a, s, top + W, d, trimMat); piece(b, b + W, s, top + W, d, trimMat); piece(a - W, b + W, top, top + W, d, trimMat); if (s > 0.05) piece(a - W, b + W, s - 0.05, s, d + 0.02, trimMat); }
    return g;
  }
  fitSun() {
    const b = new THREE.Box3().setFromObject(this.root);
    if (b.isEmpty()) b.set(new THREE.Vector3(-5, 0, -5), new THREE.Vector3(5, 3, 5));
    const c = b.getCenter(new THREE.Vector3()), r = Math.max(6, b.getSize(new THREE.Vector3()).length() / 2 + 2), sc = this.sun.shadow.camera;
    this.sun.position.copy(c).add(new THREE.Vector3(r * 0.6, r * 1.2, r * 0.8)); this.sun.target.position.copy(c);
    Object.assign(sc, { left: -r, right: r, top: r, bottom: -r, near: 0.1, far: r * 4 }); sc.updateProjectionMatrix();
  }
  fit() {
    const b = new THREE.Box3().setFromObject(this.root);
    if (b.isEmpty()) b.set(new THREE.Vector3(-5, 0, -5), new THREE.Vector3(5, 3, 5));
    const c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3()), r = Math.max(4, sz.length() / 2);
    this.persp.position.copy(c).add(new THREE.Vector3(r * 1.1, r * 0.9, r * 1.4)); this.controls.target.copy(c); this.controls.update();
    this.ortho.position.set(c.x, 100, c.z); this.oc.target.set(c.x, 0, c.z);
    this.ortho.zoom = Math.min((this.ortho.top * 2) / (sz.z * 1.25 || 1), (this.ortho.right * 2) / (sz.x * 1.25 || 1));
    this.ortho.updateProjectionMatrix(); this.oc.update();
  }

  // ---------- ป้ายข้อความบนภาพ ----------
  label(html, pos, cls = '') { const el = document.createElement('div'); el.className = 'lbl3 ' + cls; el.innerHTML = html; this.labelHost.appendChild(el); const l = { el, pos }; this.labels.push(l); return l; }
  placeLabels() {
    const w = this.host.clientWidth, h = this.host.clientHeight, v = new THREE.Vector3();
    for (const l of this.labels) {
      v.copy(l.pos).project(this.cam);
      const vis = v.z < 1 && v.z > -1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
      l.el.style.display = vis ? '' : 'none';
      if (vis) l.el.style.transform = `translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px) translate(-50%, -50%)`;
    }
  }

  // ---------- ตำแหน่งเมาส์ ----------
  setRay(e) {
    const r = this.dom.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.cam);
  }
  groundAt(e, z) {
    this.setRay(e);
    const p = new THREE.Vector3();
    if (!this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -z), p)) return null;
    return { x: p.x, y: -p.z };
  }
  pick(e, list = this.pickables) {
    this.setRay(e);
    const hits = this.ray.intersectObjects(list, false);
    return hits.find((h) => !this.is2D || h.point.y <= this.cut.constant + 0.01) || null;
  }
  // เมตรต่อพิกเซลแถวจุดนั้น (ใช้กำหนดระยะดูดจุด)
  mpp(x, y, z) {
    const a = V(x, z, y).project(this.cam), b = V(x + 1, z, y).project(this.cam);
    const px = Math.hypot((b.x - a.x) * this.host.clientWidth / 2, (b.y - a.y) * this.host.clientHeight / 2);
    return 1 / Math.max(px, 1e-6);
  }

  // ---------- ภาพชั่วคราวขณะวาด ----------
  clearGhost() { for (const c of [...this.ghost.children]) { this.ghost.remove(c); c.geometry?.dispose(); } this.ghostLabel?.el.remove(); this.labels = this.labels.filter((l) => l !== this.ghostLabel); this.ghostLabel = null; }
  ghostWall(a, b, t, h, z) {
    this.clearGhost();
    const L = Math.hypot(b.x - a.x, b.y - a.y); if (L < 0.01) return;
    const g = new THREE.Mesh(new THREE.BoxGeometry(L, h, t), solid('#2f6fed', { transparent: true, opacity: 0.45, depthWrite: false }));
    g.position.copy(V((a.x + b.x) / 2, z + h / 2, (a.y + b.y) / 2)); g.rotation.y = Math.atan2(b.y - a.y, b.x - a.x);
    this.ghost.add(g);
    this.ghostLabel = this.label(`${L.toFixed(2)} ม.`, V((a.x + b.x) / 2, z + h + 0.2, (a.y + b.y) / 2), 'dim live');
  }
  ghostBox(x, y, w, d, h, z, rot = 0, color = '#2f6fed') {
    this.clearGhost();
    const g = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), solid(color, { transparent: true, opacity: 0.45, depthWrite: false }));
    g.position.copy(V(x, z + h / 2, y)); g.rotation.y = rot; this.ghost.add(g);
  }
  ghostRect(a, b, z) {
    this.clearGhost();
    const w = Math.abs(b.x - a.x), d = Math.abs(b.y - a.y); if (w < 0.01 || d < 0.01) return;
    this.ghostBox((a.x + b.x) / 2, (a.y + b.y) / 2, w, d, 0.05, z, 0, '#1f6f5c');
    this.ghostLabel = this.label(`${w.toFixed(2)} x ${d.toFixed(2)} ม. = ${(w * d).toFixed(2)} ตร.ม.`, V((a.x + b.x) / 2, z + 0.3, (a.y + b.y) / 2), 'dim live');
  }
  // จุดจับปลายผนังที่เลือก
  setHandles(pts, z) {
    for (const c of [...this.marks.children]) { this.marks.remove(c); c.geometry?.dispose(); }
    this.handles = [];
    for (const [i, x, y] of pts) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), solid('#ff7a00', { depthTest: false }));
      s.renderOrder = 10; s.position.copy(V(x, z + 0.05, y)); s.userData = { handle: i };
      this.marks.add(s); this.handles.push(s);
    }
  }
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
