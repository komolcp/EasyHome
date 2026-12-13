// สร้างบ้าน 3 มิติจากข้อมูลแบบ (Three.js)
// แกนโลก: x = แกน x ของแปลน, y = ความสูง, z = -y ของแปลน
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { pt, wallInfo, wallTopAt, roofUnderside, rectOf, rectPts, groundAt, rampHeight } from './model.js';

const V = (x, h, y) => new THREE.Vector3(x, h, -y);

function makeMaterials() {
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...o });
  return {
    wallExt: std(0xe6dccb), wallInt: std(0xf4f0e8),
    frame: std(0x4b5259, { roughness: 0.45, metalness: 0.3 }),
    wood: std(0x7a4f2e), woodLight: std(0x9c6b43),
    glass: new THREE.MeshStandardMaterial({ color: 0x9ec9e8, transparent: true, opacity: 0.35, roughness: 0.05, metalness: 0.1, depthWrite: false }),
    roof: std(0x56606a, { side: THREE.DoubleSide, roughness: 0.55, metalness: 0.25 }),
    plinth: std(0x8f8a80),
    floor: { tile: std(0xdcd5c6), wood: std(0xbf946a), wet: std(0xc3d2d8), porch: std(0xa9a197), concrete: std(0xb3ada3) },
    steel: std(0x6f777e, { metalness: 0.6, roughness: 0.35 }),
    frameBeige: std(0xcabca8),
  };
}

function prism(corners, bot, top) {
  const B = corners.map(([x, y], i) => V(x, bot[i], y));
  const T = corners.map(([x, y], i) => V(x, top[i], y));
  const pos = [];
  const tri = (a, b, c) => pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  const quad = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); };
  quad(T[0], T[1], T[2], T[3]);
  quad(B[3], B[2], B[1], B[0]);
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(B[i], B[j], T[j], T[i]); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

function extrudePlan(pts, bottom, top) {
  const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: top - bottom, bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  g.translate(0, bottom, 0);
  return g;
}

function wallMatrix(I) {
  const U = new THREE.Vector3(I.ux, 0, -I.uy), Y = new THREE.Vector3(0, 1, 0);
  const W = new THREE.Vector3().crossVectors(U, Y);
  return new THREE.Matrix4().makeBasis(U, Y, W).setPosition(I.ax, 0, -I.ay);
}

function bar(a, b, r, mat) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8), mat);
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  mesh.castShadow = true;
  return mesh;
}

export class House3D {
  constructor(el) {
    this.el = el;
    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }));
    r.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.localClippingEnabled = true;
    el.appendChild(r.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xdfe9f1);
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.1, 500);
    this.controls = new OrbitControls(this.camera, r.domElement);
    this.controls.enableDamping = true;
    this.controls.maxPolarAngle = Math.PI * 0.495;

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x8a9a70, 1.2));
    const sun = (this.sun = new THREE.DirectionalLight(0xffffff, 2.2));
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 90 });
    sun.shadow.bias = -0.0005;
    this.scene.add(sun, sun.target);

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: 0xa6c287, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.003;
    ground.receiveShadow = true;
    this.scene.add(ground);

    this.group = new THREE.Group();
    this.scene.add(this.group);
    this.mats = makeMaterials();
    this.tmpMats = [];
    this.cutPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 2);
    this.opts = { showRoof: true, cut: false };
    this.framed = false;

    new ResizeObserver(() => this.resize()).observe(el);
    this.resize();
    const loop = () => {
      this.controls.update();
      r.render(this.scene, this.camera);
      requestAnimationFrame(loop);
    };
    loop();
  }

  resize() {
    const w = this.el.clientWidth || 1, h = this.el.clientHeight || 1;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  clear() {
    this.group.traverse((o) => o.geometry && o.geometry.dispose());
    this.group.clear();
    this.tmpMats.forEach((m) => m.dispose());
    this.tmpMats = [];
  }

  build(m, sel) {
    this.clear();
    const g = this.group, M = this.mats, fl = m.floorLevel;
    const clip = this.opts.cut ? [this.cutPlane] : null;
    this.cutPlane.constant = fl + 1.5;
    for (const mt of [M.wallExt, M.wallInt, M.frame, M.wood, M.woodLight, M.glass, M.frameBeige]) {
      mt.clippingPlanes = clip;
      mt.needsUpdate = true;
    }
    const isSel = (kind, id) => sel && sel.kind === kind && sel.id === id;
    const hi = (base) => {
      const c = base.clone();
      c.emissive = new THREE.Color(0x2f6fed);
      c.emissiveIntensity = 0.55;
      c.clippingPlanes = clip;
      this.tmpMats.push(c);
      return c;
    };
    const add = (mesh, shadow = true) => {
      mesh.castShadow = shadow;
      mesh.receiveShadow = true;
      g.add(mesh);
      return mesh;
    };

    // พื้นห้อง (ยกพื้นจากดินถึงระดับพื้นห้อง)
    for (const r of m.rooms) {
      const pts = r.poly.map((p) => pt(m, p));
      if (pts.length < 3) continue;
      const top = M.floor[r.finish] || M.floor.tile;
      add(new THREE.Mesh(extrudePlan(pts, 0, r.level), [isSel('room', r.id) ? hi(top) : top, M.plinth]), false);
    }
    for (const s of m.slabs) add(new THREE.Mesh(extrudePlan(rectPts(rectOf(m, s)), 0, s.top), [M.floor.porch, M.plinth]), false);
    for (const rp of m.ramps) {
      const c = rectPts(rectOf(m, rp));
      const tops = c.map(([x, y]) => Math.max(rampHeight(m, rp, x, y) ?? 0, 0.005));
      add(new THREE.Mesh(prism(c, [0, 0, 0, 0], tops), M.floor.porch), false);
    }

    // ผนัง: รูปตัดด้านข้างตามแนวหลังคา เจาะช่องประตูหน้าต่าง แล้วรีดตามความหนา
    for (const w of m.walls) {
      const I = wallInfo(m, w);
      if (I.L < 0.05) continue;
      const e = w.t / 2;
      const us = new Set([-e, I.L + e]);
      const cross = (val, axis) => {
        const comp = axis === 'x' ? I.ux : I.uy;
        if (Math.abs(comp) < 1e-9) return;
        const u = (val - (axis === 'x' ? I.ax : I.ay)) / comp;
        if (u > -e && u < I.L + e) { us.add(Math.max(-e, u - 1e-4)); us.add(Math.min(I.L + e, u + 1e-4)); }
      };
      for (const r of m.roofs) {
        const b = rectOf(m, r);
        cross(b.x0, 'x'); cross(b.x1, 'x'); cross(b.y0, 'y'); cross(b.y1, 'y');
      }
      const list = [...us].sort((a, b) => a - b);
      const topAt = (u) => wallTopAt(m, I.ax + I.ux * u, I.ay + I.uy * u, w.kind === 'ext');
      const shape = new THREE.Shape();
      shape.moveTo(-e, 0);
      shape.lineTo(I.L + e, 0);
      for (let k = list.length - 1; k >= 0; k--) shape.lineTo(list[k], topAt(list[k]));
      shape.closePath();
      for (const o of m.openings.filter((o) => o.wall === w.id)) {
        const u0 = Math.max(0.01, o.at), u1 = Math.min(I.L - 0.01, o.at + o.w);
        const v0 = fl + o.sill, v1 = Math.min(v0 + o.h, Math.min(topAt(u0), topAt(u1)) - 0.08);
        if (u1 - u0 < 0.05 || v1 - v0 < 0.05) continue;
        const hole = new THREE.Path();
        hole.moveTo(u0, v0); hole.lineTo(u1, v0); hole.lineTo(u1, v1); hole.lineTo(u0, v1); hole.closePath();
        shape.holes.push(hole);
      }
      const geo = new THREE.ExtrudeGeometry(shape, { depth: w.t, bevelEnabled: false, curveSegments: 1 });
      geo.translate(0, 0, -w.t / 2);
      geo.applyMatrix4(wallMatrix(I));
      const base = w.kind === 'ext' ? M.wallExt : M.wallInt;
      add(new THREE.Mesh(geo, isSel('wall', w.id) ? hi(base) : base));
    }

    // ประตู หน้าต่าง
    for (const o of m.openings) {
      const w = m.walls.find((x) => x.id === o.wall);
      if (!w) continue;
      const I = wallInfo(m, w);
      const u0 = Math.max(0.01, o.at), u1 = Math.min(I.L - 0.01, o.at + o.w);
      const topAt = (u) => wallTopAt(m, I.ax + I.ux * u, I.ay + I.uy * u, w.kind === 'ext');
      const v0 = fl + o.sill, v1 = Math.min(v0 + o.h, Math.min(topAt(u0), topAt(u1)) - 0.08);
      const ww = u1 - u0, hh = v1 - v0;
      if (ww < 0.05 || hh < 0.05) continue;
      const grp = new THREE.Group();
      const sel = isSel('opening', o.id);
      const woody = o.kind === 'door' || (o.kind === 'slide' && !o.glass);
      const fm = sel ? hi(woody ? M.wood : M.frame) : woody ? M.wood : M.frame;
      const leaf = sel ? hi(M.woodLight) : M.woodLight;
      const F = 0.05, D = Math.min(w.t, 0.1);
      const box = (sx, sy, sz, x, y, z, mat, shadow = true) => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
        mesh.position.set(x, y, z);
        mesh.castShadow = shadow;
        grp.add(mesh);
      };
      box(ww, F, D, 0, hh / 2 - F / 2, 0, fm);
      if (o.kind === 'window') box(ww, F, D, 0, -hh / 2 + F / 2, 0, fm);
      box(F, hh, D, -ww / 2 + F / 2, 0, 0, fm);
      box(F, hh, D, ww / 2 - F / 2, 0, 0, fm);
      const iw = ww - 2 * F, ih = hh - F - (o.kind === 'window' ? F : 0), cy = o.kind === 'window' ? 0 : -F / 2;
      if (o.kind === 'window') {
        const n = Math.max(1, o.panels || 2);
        for (let k = 1; k < n; k++) box(0.03, ih, D * 0.8, -iw / 2 + (iw * k) / n, cy, 0, fm);
        box(iw, ih, 0.01, 0, cy, 0, M.glass, false);
      } else if (o.kind === 'door') {
        box(iw, ih, 0.04, 0, cy, 0, leaf);
      } else {
        const n = Math.max(1, o.panels || 2), pw = iw / n;
        for (let k = 0; k < n; k++) {
          const x = -iw / 2 + pw * (k + 0.5), z = k % 2 ? 0.02 : -0.02;
          if (o.glass) {
            box(pw, ih, 0.01, x, cy, z, M.glass, false);
            box(0.04, ih, 0.04, x - pw / 2 + 0.02, cy, z, fm);
            box(0.04, ih, 0.04, x + pw / 2 - 0.02, cy, z, fm);
          } else box(pw + 0.02, ih, 0.035, x, cy, z, leaf);
        }
      }
      grp.position.set(u0 + ww / 2, v0 + hh / 2, 0);
      grp.updateMatrix();
      grp.applyMatrix4(wallMatrix(I));
      g.add(grp);
    }

    // เสา กรอบเฉลียง ระแนง
    for (const c of m.columns) {
      const [x, y] = pt(m, c.at);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(c.size, c.top, c.size), M.frameBeige);
      mesh.position.copy(V(x, c.top / 2, y));
      add(mesh);
    }
    for (const f of m.porchFrames) {
      const b = rectOf(m, f), yf = pt(m, [f.x0, f.y0])[1];
      const beamY = f.top - f.beam / 2, cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
      const bx = (sx, sy, sz, x, h, y, mat) => { const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat); mesh.position.copy(V(x, h, y)); add(mesh); };
      bx(b.x1 - b.x0 + 0.2, f.beam, 0.2, cx, beamY, yf, M.frameBeige);
      bx(0.2, f.beam, b.y1 - b.y0, b.x0, beamY, cy, M.frameBeige);
      bx(0.2, f.beam, b.y1 - b.y0, b.x1, beamY, cy, M.frameBeige);
      for (let h = f.louverBottom; h < f.top - f.beam - 0.03; h += 0.12) {
        bx(b.x1 - b.x0 - 0.2, 0.05, 0.06, cx, h, yf, M.woodLight);
        bx(0.06, 0.05, b.y1 - b.y0 - 0.1, b.x0, h, cy, M.woodLight);
        bx(0.06, 0.05, b.y1 - b.y0 - 0.1, b.x1, h, cy, M.woodLight);
      }
    }

    // ราวกันตก
    for (const r of m.railings) {
      const P = r.pts.map((p) => pt(m, p));
      for (let i = 0; i + 1 < P.length; i++) {
        const [ax, ay] = P[i], [bx, by] = P[i + 1];
        const len = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.ceil(len / 1.2));
        const tops = [];
        for (let k = 0; k <= n; k++) {
          const x = ax + ((bx - ax) * k) / n, y = ay + ((by - ay) * k) / n, base = groundAt(m, x, y);
          g.add(bar(V(x, base, y), V(x, base + r.h, y), 0.025, M.steel));
          tops.push([V(x, base + r.h, y), V(x, base + r.h * 0.5, y)]);
        }
        for (let k = 0; k < n; k++) {
          g.add(bar(tops[k][0], tops[k + 1][0], 0.025, M.steel));
          g.add(bar(tops[k][1], tops[k + 1][1], 0.015, M.steel));
        }
      }
    }

    // หลังคา
    if (this.opts.showRoof && !this.opts.cut) {
      for (const r of m.roofs) {
        const c = rectPts(rectOf(m, r));
        const bot = c.map(([x, y]) => roofUnderside(m, r, x, y));
        const top = bot.map((h) => h + (r.thick || 0.15));
        add(new THREE.Mesh(prism(c, bot, top), isSel('roof', r.id) ? hi(M.roof) : M.roof));
      }
    }

    if (!this.framed) this.frame();
  }

  frame() {
    const box = new THREE.Box3().setFromObject(this.group);
    if (box.isEmpty()) return;
    const c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()).length();
    this.controls.target.copy(c);
    this.camera.position.copy(c).add(new THREE.Vector3(-0.6, 0.55, 0.85).normalize().multiplyScalar(size * 1.7));
    this.sun.target.position.copy(c);
    this.sun.position.copy(c).add(new THREE.Vector3(-14, 24, 16));
    this.framed = true;
  }

  snapshot() {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/png');
  }

  async toGLB() {
    const exporter = new GLTFExporter();
    return exporter.parseAsync(this.group, { binary: true });
  }
}
