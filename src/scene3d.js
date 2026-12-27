// สร้างบ้าน 3 มิติจากข้อมูลแบบ (Three.js)
// แกนโลก: x = แกน x ของแปลน, y = ความสูง, z = -y ของแปลน
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { pt, wallInfo, wallTop, wallBase, roofUnderside, roofPolys, rectOf, rectPts, groundAt, inPoly, onWall as onWallPt, rampHeight, stairTreads, levelOf, OUTDOOR, allPosts, roofCovers } from './model.js';
import { cat } from './catalog.js';
import { roofSteel } from './engineering.js';
import { SLOT_MAT } from './products.js';
import { sunVector } from './sun.js';
import { buildSystems, buildLamps } from './systems3d.js';
import { buildGarden } from './garden3d.js';
import { buildInterior } from './interior3d.js';
import { applyReal, roofUV, roomFinish, fixtures, lever, realMats, REAL } from './realism.js';
import { roofCaps } from './roofcap.js';
import { buildFacade, casing, openingOutline, inset, ring, plate, topOf, tone } from './facade3d.js';
import { Scenery, LITE } from './scenery.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export const V = (x, h, y) => new THREE.Vector3(x, h, -y);

// ลายไม้ฝาซ้อนเกล็ด 6" (line = true: เฉพาะเส้น ใช้ในรูปด้าน)
function sidingMap(line) {
  const c = document.createElement('canvas'); c.width = 4; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 4, 64); g.fillStyle = line ? '#777' : '#8d8577'; g.fillRect(0, 0, 4, 6);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 1 / 0.15); t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function makeMaterials() {
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...o });
  return {
    wallExt: std(0xe6dccb), wallInt: std(0xf4f0e8), siding: std(0xdfc79a, { map: sidingMap() }), pvc: std(0xeef1f2), block: std(0xc9c3b8), roofTile: std(0x8a4b38, { side: THREE.DoubleSide, roughness: 0.8 }),
    frame: std(0x4b5259, { roughness: 0.45, metalness: 0.3 }),
    wood: std(0x7a4f2e), woodLight: std(0x9c6b43),
    glass: new THREE.MeshStandardMaterial({ color: 0x9ec9e8, transparent: true, opacity: 0.35, roughness: 0.05, metalness: 0.1, depthWrite: false }),
    roof: std(0x56606a, { side: THREE.DoubleSide, roughness: 0.55, metalness: 0.25 }),
    plinth: std(0x8f8a80),
    floor: { vinyl: std(0xc9a77c), ramp: std(0x9b9389), tile: std(0xdcd5c6), wood: std(0xbf946a), wet: std(0xc3d2d8), porch: std(0xa9a197), concrete: std(0xb3ada3), plank: std(0xc4bfb3) },
    steel: std(0x6f777e, { metalness: 0.6, roughness: 0.35 }),
    frameBeige: std(0xcabca8),
  };
}

export function prism(corners, bot, top) {
  const B = corners.map(([x, y], i) => V(x, bot[i], y));
  const T = corners.map(([x, y], i) => V(x, top[i], y));
  const pos = [];
  const tri = (a, b, c) => pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  const quad = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); };
  const n = corners.length;
  for (let i = 1; i + 1 < n; i++) tri(T[0], T[i], T[i + 1]);
  for (let i = n - 2; i > 0; i--) tri(B[n - 1], B[i], B[i - 1]);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; quad(B[i], B[j], T[j], T[i]); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

export function extrudePlan(pts, bottom, top) {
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

export function bar(a, b, r, mat) {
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
    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, stencil: true }));
    r.setPixelRatio(Math.min(window.devicePixelRatio, LITE ? 1.6 : 2));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.localClippingEnabled = true;
    el.appendChild(r.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xdfe9f1);
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.1, 2800);
    this.controls = new OrbitControls(this.camera, r.domElement);
    this.controls.enableDamping = true;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.sunTime = { date: '2026-03-21', hour: 9 };

    this.sky = new THREE.HemisphereLight(0xffffff, 0x9b9788, 1.2);
    this.scene.add(this.sky);
    const sun = (this.sun = new THREE.DirectionalLight(0xffffff, 2.2));
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(LITE ? 2048 : 4096);
    Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 120 });
    sun.shadow.bias = -0.0003;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun, sun.target);

    const ground = this.ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: 0xa6c287, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.003;
    ground.receiveShadow = true;
    this.scene.add(ground);

    this.scenery = new Scenery(this.scene, r); // ฉากธรรมชาติของโหมดสมจริง
    this.group = new THREE.Group();
    this.scene.add(this.group);
    this.mats = makeMaterials();
    this.tmpMats = [];
    this.casterMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide });
    this.cutPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 2);
    this.opts = { showRoof: true, cut: false, arch: 'solid', struct: false, steel: false, elec: false, san: false, hvac: false, lamps: true, garden: true, openDoors: false, real: true, nature: true, furn: true };
    this.framed = false;

    new ResizeObserver(() => this.resize()).observe(el);
    this.resize();
    let fr = 0, last = 0, slow = 0, n0 = 0;
    const loop = (now = 0) => {
      // เครื่องช้า: ลดความละเอียดลงทีละขั้น · เงาไม้ไหวคำนวณใหม่ทุก 4 เฟรม
      const dt = now - last; last = now; if (dt > 0 && dt < 180) { slow += dt; if (++n0 === 45) { const pr = r.getPixelRatio(); if (slow / 45 > 42 && pr > 1 && !this.drive) r.setPixelRatio(Math.max(1, pr * 0.8)); slow = n0 = 0; } }
      if (this.nature) { r.shadowMap.autoUpdate = false; if (fr++ % 4 === 0) r.shadowMap.needsUpdate = true; } else r.shadowMap.autoUpdate = true;
      if (this.guide) this.guide.visible = !this.drive;
      if (this.drive) this.drive(); else { this.controls.update(); const n = THREE.MathUtils.clamp(this.camera.position.distanceTo(this.controls.target) * 0.02, 0.08, 0.6); if (Math.abs(n - this.camera.near) > n * 0.1) { this.camera.near = n; this.camera.updateProjectionMatrix(); } }
      if (this.nature) this.scenery.tick(performance.now() / 1000);
      this.garden?.userData.tick?.(performance.now() / 1000, this.camera);
      r.render(this.scene, this.camera);
      if (this.afterRender) this.afterRender();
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
    this.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.isLight || o.isInstancedMesh) o.dispose?.(); });
    this.group.clear();
    this.tmpMats.forEach((m) => m.dispose());
    this.tmpMats = [];
  }

  // ชิ้นที่คลิกใน 3 มิติ: { point: [x, y, z] ตามพิกัดแบบ, pick } · ข้ามกระจก ผนังแบบโปร่ง และส่วนที่ถูกตัดออก
  pick(clientX, clientY) {
    const r = this.renderer.domElement.getBoundingClientRect(), ray = (this.ray ||= new THREE.Raycaster()), list = [];
    ray.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, 1 - ((clientY - r.top) / r.height) * 2), this.camera);
    const walk = (o) => { if (!o.visible || o === this.garden) return; if (o.isMesh && !o.isInstancedMesh && o.material !== this.casterMat && !(o.material.transparent && o.material.opacity < 0.5)) list.push(o); o.children.forEach(walk); }; walk(this.group);
    const hit = ray.intersectObjects(list, false).find((h) => !(h.object.material.clippingPlanes || []).some((p) => p.distanceToPoint(h.point) < 0)); if (!hit) return null;
    return { point: [hit.point.x, -hit.point.z, hit.point.y], pick: hit.object.userData.pick || null };
  }
  // กรอบเสาที่เลือกกับเส้นบอกระยะ เห็นทะลุผนัง · build() ทุกครั้งล้างออก จึงไม่ติดไปในชุดแบบ
  setGuide(g) {
    if (this.guide) { this.scene.remove(this.guide); this.guide.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); }); this.guide = null; }
    if (!g) return; const G = (this.guide = new THREE.Group()), at = ([x, y, z]) => V(x, z, y), line = (P, c, w = 1) => { const l = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(P), new THREE.LineBasicMaterial({ color: c, depthTest: false, transparent: true, opacity: w })); l.renderOrder = 998; G.add(l); };
    const b = g.box, box = new THREE.BoxGeometry(b.b + 0.02, b.hi - b.lo + 0.02, b.h + 0.02), e = new THREE.LineSegments(new THREE.EdgesGeometry(box), new THREE.LineBasicMaterial({ color: 0x1d4ed8, depthTest: false, transparent: true })), f = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: 0x2f6fed, transparent: true, opacity: 0.38, depthTest: false }));
    for (const o of [f, e]) { o.position.copy(V(b.x, (b.lo + b.hi) / 2, b.y)); o.renderOrder = 997; G.add(o); }
    for (const q of g.lines) {
      const A = at(q.a), B = at(q.b), c = q.soft ? 0xb45309 : 0x1d4ed8, u = B.clone().sub(A).normalize(), n = Math.abs(u.y) > 0.5 ? new THREE.Vector3(0.08, 0, 0) : new THREE.Vector3(0, 0.08, 0); line([A, B, A.clone().sub(n), A.clone().add(n), B.clone().sub(n), B.clone().add(n)], c);
      const cv = document.createElement('canvas'), x = cv.getContext('2d'), font = '600 34px Sarabun,Tahoma,sans-serif'; x.font = font; const w = Math.ceil(x.measureText(q.text).width) + 24; cv.width = w; cv.height = 48; x.font = font; x.fillStyle = '#fff'; x.fillRect(0, 0, w, 48); x.strokeStyle = x.fillStyle = `#${c.toString(16).padStart(6, '0')}`; x.lineWidth = 3; x.strokeRect(1.5, 1.5, w - 3, 45); x.textBaseline = 'middle'; x.fillText(q.text, 12, 26);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, sizeAttenuation: false, toneMapped: false })); s.scale.set((0.021 * w) / 48, 0.021, 1); s.position.copy(A).lerp(B, q.tick ? 0.85 : 0.7); s.renderOrder = 999; G.add(s);
    }
    this.scene.add(G);
  }

  build(full, sel) {
    this.setGuide(null);
    // ดูทีละชั้นขณะตัดผนัง: ไม่แสดงชั้นที่อยู่เหนือชั้นที่เลือก
    const only = this.opts.cut && full.upper?.length ? this.opts.storey || full.upper.at(-1).f : 0, keep = (o) => (o.f || 1) <= only;
    const m = only && only < full.upper.at(-1).f ? { ...full, walls: full.walls.filter(keep), openings: full.openings.filter((o) => keep(full.walls.find((w) => w.id === o.wall) || {})), rooms: full.rooms.filter(keep), slabs: full.slabs.filter(keep), railings: full.railings.filter(keep), structure: { ...full.structure, beams: full.structure.beams.filter((b) => keep(b) && b.level !== 'roof'), posts: full.structure.posts.filter((p) => !(p.base > levelOf(full, only) + 1)) } } : full;
    this.clear();
    this.doors = []; // บานประตูที่ทัวร์เปิดปิดได้
    const root = this.group, g = new THREE.Group(), M = this.mats, fl = m.floorLevel;
    this.arch = g;
    root.add(g);
    this.model = full;
    // เอ็กซเรย์: ทำวัสดุสถาปัตย์ให้โปร่งเพื่อดูโครงสร้างและงานระบบ
    const xray = this.opts.arch === 'xray';
    for (const mt of [...Object.values(M.floor), ...Object.values(M).filter((x) => x.isMaterial)]) {
      const glass = mt === M.glass;
      mt.transparent = xray || glass;
      mt.opacity = xray ? 0.13 : glass ? 0.35 : 1;
      mt.depthWrite = !xray && !glass;
      mt.needsUpdate = true;
    }
    // โหมดสมจริง: ลายวัสดุ แสงสะท้อนรอบตัว และโทนสีแบบภาพถ่าย
    const real = this.opts.real && !xray, R = (this.R ||= realMats());
    const look = m.look || {};
    applyReal(M, real, look);
    this.renderer.toneMapping = real ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
    this.renderer.toneMappingExposure = 1.2;
    this.nature = real && this.opts.nature && !this.opts.struct && !this.opts.san && !!full.site;
    this.scene.environment = real && !this.nature ? this.env() : null; // มีฉากธรรมชาติ: updateSun ใส่แสงสะท้อนจากท้องฟ้า
    this.scene.environmentIntensity = 0.35;
    this.scenery.root.visible = this.nature; this.ground.visible = !this.nature; this.scene.fog = this.nature ? this.scenery.fog : null;
    if (this.nature) this.scenery.build(full, false);
    { const c = this.sun.shadow.camera, s = this.nature ? 23 : 17; if (c.right !== s) { Object.assign(c, { left: -s, right: s, top: s, bottom: -s }); c.updateProjectionMatrix(); } }
    const clip = this.opts.cut ? [this.cutPlane] : null;
    this.cutPlane.constant = (only ? levelOf(m, only) : fl) + 1.5;
    for (const mt of [M.wallExt, M.wallInt, M.siding, M.pvc, M.block, M.frame, M.wood, M.woodLight, M.glass, M.frameBeige, R.curtain, R.wallTile, R.skirt, R.white, R.dark, R.bulb, R.chrome]) {
      mt.clippingPlanes = clip;
      mt.needsUpdate = true;
    }
    // สีของสินค้าจริงที่เลือก (ไม่ได้เลือก = สีตั้งต้น)
    const paint = (mt, p, k) => { mt.userData.base ??= mt.color.getHex(); p?.color ? mt.color.set(p.color) : mt.color.setHex((real && REAL[k]) || mt.userData.base); };
    const P = m.products || {}, byMat = {}; for (const [s, k] of Object.entries(SLOT_MAT)) if (P[s]) byMat[k] = P[s];
    const L = { wallExt: look.wallExt, wallInt: look.wallInt, roofTile: look.roof, roof: look.roof }; // สีที่เลือกเอง (สินค้าจริงมาก่อน)
    for (const k of new Set([...Object.values(SLOT_MAT), 'wallExt', 'wallInt', 'roofTile', 'roof', ...Object.keys(REAL)])) if (M[k]?.isMaterial) paint(M[k], byMat[k] || (L[k] ? { color: L[k] } : null), k);
    for (const [k, mt] of Object.entries(M.floor)) paint(mt, P[`fl_${k}`], k);
    M.glass.color.setHex(real ? 0x6f8f98 : 0x9ec9e8); M.glass.envMapIntensity = real ? 2.4 : 1; if (real) M.glass.opacity = 0.42;
    // สีตกแต่งแบบสมัยใหม่จาก m.look: ขอบหลังคา ฝ้าชายคา วงกบ บานประตู ขั้นบันได แถบฐาน (ไม่ระบุ = ของเดิม)
    R.fascia.color.set(look.trim || 0x4a3a30); R.soffit.color.set(look.soffit || 0xb98250);
    { const c = R.soffit.color, pale = !!look.soffit && c.r + c.g + c.b > 2.1; R.soffit.userData.map0 ??= R.soffit.map; const mp = pale ? null : R.soffit.userData.map0; if (R.soffit.map !== mp) { R.soffit.map = mp; R.soffit.needsUpdate = true; } } // ฝ้าสีขาว: เรียบ ไม่มีลายไม้
    const skins = {}, skinMat = (c, lap) => (skins[`${lap ? 'L' : ''}${c}`] ||= (() => { const x = new THREE.MeshStandardMaterial({ color: c, roughness: 0.82, ...(lap ? { map: (this.lapMap ||= sidingMap()) } : {}), transparent: xray, opacity: xray ? 0.13 : 1, depthWrite: !xray, clippingPlanes: clip }); if (lap) x.userData.siding = true; this.tmpMats.push(x); return x; })());
    const lookMat = (k, base) => (look[k] ? skinMat(look[k]) : base);
    const shopMat = {}, opMat = (o, base) => { // ประตูหน้าต่างแยกสีตามรหัส
      const c = P[`op_${o.tag}`]?.color; if (!c) return base;
      return (shopMat[`${o.tag}|${base.uuid}`] ||= (() => { const x = base.clone(); x.color.set(c); x.clippingPlanes = clip; this.tmpMats.push(x); return x; })());
    };
    const isSel = (kind, id) => sel && sel.kind === kind && sel.id === id;
    const hi = (base) => {
      const c = base.clone();
      c.emissive = new THREE.Color(0x2f6fed);
      c.emissiveIntensity = 0.55;
      c.clippingPlanes = clip;
      this.tmpMats.push(c);
      return c;
    };
    let part = '', pf = 1; const tag = (p, f = 1, x) => { part = p; pf = f || 1; extra = x; }; let extra; // ชนิดชิ้นงาน ใช้กับตัวอย่างลำดับการก่อสร้าง
    const add = (mesh, shadow = true) => {
      mesh.userData.part = part; mesh.userData.f = pf; if (extra) Object.assign(mesh.userData, extra);
      mesh.castShadow = shadow;
      mesh.receiveShadow = true;
      g.add(mesh);
      return mesh;
    };

    // พื้นห้อง (ยกพื้นจากดินถึงระดับพื้นห้อง)
    for (const r of m.rooms) {
      const pts = r.poly.map((p) => pt(m, p));
      if (pts.length < 3) continue;
      const top = M.floor[r.finish] || M.floor.tile; tag('floor', r.f);
      add(new THREE.Mesh(extrudePlan(pts, m.raised || r.f > 1 ? r.level - 0.1 : r.float ? r.level - 0.22 : 0, r.level), [isSel('room', r.id) ? hi(top) : r.finish === 'porch' && look.step ? skinMat(look.step) : top, r.finish === 'porch' && look.step ? skinMat(look.step) : M.plinth]), false);
    }
    const canopy = (s) => s.t && s.top > levelOf(m, s.f) + 1.8; // แผ่นสูงเหนือพื้น = กันสาดหรือหลังคาแบน ไม่ใช่ขั้นบันได
    const slabMat = (s) => (canopy(s) && (look.canopy || look.trim) ? [skinMat(look.canopy || look.trim), skinMat(look.canopy || look.trim)] : !canopy(s) && look.step ? [skinMat(look.step), skinMat(look.step)] : [M.floor.porch, s.f > 1 ? M.wallExt : M.plinth]);
    for (const s of m.slabs) if (!only || s.top < levelOf(m, only) + 1.4) tag('slab', s.f, { top: s.top }), add(new THREE.Mesh(extrudePlan(rectPts(rectOf(m, s)), s.t || s.f > 1 ? s.top - (s.t || 0.1) : 0, s.top), slabMat(s)), s.f > 1 || canopy(s));
    if (look.under || look.soffit) for (const s of m.slabs) if (canopy(s) && !only) { const b = rectOf(m, s), k = 0.06; tag('slab', s.f, { top: s.top }); add(new THREE.Mesh(extrudePlan(rectPts({ x0: b.x0 + k, x1: b.x1 - k, y0: b.y0 + k, y1: b.y1 - k }), s.top - s.t - 0.012, s.top - s.t + 0.01), real && !look.under ? R.soffit : skinMat(look.under || look.soffit)), false); } // ฝ้าใต้กันสาด
    for (const s of m.stairs || []) { // บันไดไม้: ขั้น 2"×10" แม่บันได 2"×8"
      const T = stairTreads(m, s), w = T[0].x1 - T[0].x0; tag('stair', 1, { top: s.h1, timber: s.axis !== 'x' });
      if (s.axis === 'x') { // บันได ค.ส.ล. ในบ้าน: ขั้นต่อกันเป็นแผ่นพับผ้า
        for (const t of T) add(new THREE.Mesh(new THREE.BoxGeometry(s.going, 0.25, t.y1 - t.y0), M.floor.porch)).position.copy(V((t.x0 + t.x1) / 2, t.top - 0.125, (t.y0 + t.y1) / 2));
        continue;
      }
      for (const t of T) add(new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, s.going), M.woodLight)).position.copy(V((t.x0 + t.x1) / 2, t.top - 0.025, (t.y0 + t.y1) / 2));
      const y0 = pt(m, [s.x0, s.yTop])[1], y1 = y0 + s.dir * s.going * (s.n - 1), [lo, hi2, a, b] = s.dir < 0 ? [y1, y0, s.h0, s.h1] : [y0, y1, s.h1, s.h0];
      for (const x of [T[0].x0, T[0].x1]) add(new THREE.Mesh(prism([[x - 0.025, lo], [x + 0.025, lo], [x + 0.025, hi2], [x - 0.025, hi2]], [a, a, b, b].map((h) => Math.max(0.02, h - 0.2)), [a, a, b, b].map((h) => h + 0.02)), M.wood));
    }
    // เสาทุกต้นตามแบบโครงสร้าง (ค.ส.ล. ไม้ เหล็ก) · บ้านยกพื้นหรือหลายชั้นเห็นคานและตงใต้พื้นด้วย
    if (tag('post'), m.structure && !this.opts.struct) {
      const { BEAMS, STEEL } = cat(m), steel = roofSteel(m), high = m.raised || m.upper?.length, metal = () => skinMat(look.frame || '#3b3f43');
      for (const p of allPosts(m, cat(m), steel)) {
        if (!high && p.inOp) continue; const s = Math.max(p.b, p.h) / 2, k = p.mat === 'conc' ? 0 : 0.002; let hi2 = p.top;
        for (const r of m.roofs) if (roofCovers(m, r, p.x, p.y, 0.2)) { const h = roofUnderside(m, r, p.x, p.y) - s * Math.tan((r.pitch * Math.PI) / 180); if (h > p.top - 0.6 && h < hi2) hi2 = h; } // หัวเสาไม่ทะลุหลังคา
        if (hi2 - p.base < 0.05) continue;
        add(new THREE.Mesh(new THREE.BoxGeometry(p.b - k, hi2 - p.base, p.h - k), p.mat === 'wood' ? M.wood : p.mat === 'steel' ? metal() : M.wallExt)).position.copy(V(p.x, (hi2 + p.base) / 2, p.y));
      }
      if (high) for (const b of m.structure.beams) {
        if (b.level !== 'floor' || b.top < 0.3 || (!m.raised && !(b.f > 1))) continue;
        const B = BEAMS[b.type], p = pt(m, b.a), q = pt(m, b.b), d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < 0.05) continue;
        const n = [(-(q[1] - p[1]) / d) * (B.b / 2 - 0.001), ((q[0] - p[0]) / d) * (B.b / 2 - 0.001)], t = b.top - 0.004;
        add(new THREE.Mesh(prism([[p[0] - n[0], p[1] - n[1]], [q[0] - n[0], q[1] - n[1]], [q[0] + n[0], q[1] + n[1]], [p[0] + n[0], p[1] + n[1]]], Array(4).fill(t - B.h), Array(4).fill(t)), M.wallExt));
      }
      // หลังคา ค.ส.ล. และคานลอยนอกห้องที่มีเฉพาะในแบบโครงสร้าง เช่น หลังคาเฉลียง ดาดฟ้า
      const { SLABS } = cat(m), rooms = m.rooms.filter((r) => !OUTDOOR.test(r.name)).map((r) => ({ f: r.f || 1, p: r.poly.map((q) => pt(m, q)) })), inHouse = (x, y, h) => rooms.some((r) => inPoly(x, y, r.p, 0.06) && levelOf(m, r.f) < h - 0.5);
      for (const p of only ? [] : m.structure.panels || []) {
        const b = rectOf(m, p), cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2; if (!p.roof && p.top < levelOf(m, p.f) + 1.6) continue;
        if (m.roofs.some((r) => roofCovers(m, r, cx, cy) && roofUnderside(m, r, cx, cy) < p.top + 1) || m.slabs.some((s) => { const q = rectOf(m, s); return cx > q.x0 && cx < q.x1 && cy > q.y0 && cy < q.y1 && Math.abs(s.top - p.top) < 0.6; }) || m.rooms.some((r) => Math.abs(r.level - p.top) < 0.4 && inPoly(cx, cy, r.poly.map((q) => pt(m, q))))) continue;
        const e = 0.1, c = rectPts({ x0: b.x0 - e, x1: b.x1 + e, y0: b.y0 - e, y1: b.y1 + e }), t = SLABS[p.type]?.t || 0.1, a1 = p.top2 ?? p.top; tag('slab', p.f, { top: p.top, rc: true });
        add(new THREE.Mesh(prism(c, [p.top - t, a1 - t, a1 - t, p.top - t], [p.top, a1, a1, p.top]), look.canopy || look.trim ? skinMat(look.canopy || look.trim) : M.wallExt)); tag('post');
      }
      if (!only) for (const b of m.structure.beams) {
        const B = BEAMS[b.type], p = pt(m, b.a), q = pt(m, b.b), d = Math.hypot(q[0] - p[0], q[1] - p[1]), lv = levelOf(m, b.f); if (!B || d < 0.05 || b.top < lv + 1.8 || (b.level === 'floor' && b.f > 1)) continue;
        const cx = (p[0] + q[0]) / 2, cy = (p[1] + q[1]) / 2; if (inHouse(cx, cy, b.top)) continue;
        const n = [(-(q[1] - p[1]) / d) * (B.b / 2 - 0.002), ((q[0] - p[0]) / d) * (B.b / 2 - 0.002)], cut = (x, y, h) => Math.min(h, ...m.roofs.filter((r) => roofCovers(m, r, x, y)).map((r) => roofUnderside(m, r, x, y)).filter((v) => v > h - 0.5)) - 0.004, low = b.top2 === undefined || b.top2 === b.top ? Math.min(...[0, 0.25, 0.5, 0.75, 1].map((k) => cut(p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, b.top))) : null, t1 = low ?? cut(...p, b.top), t2 = low ?? cut(...q, b.top2);
        add(new THREE.Mesh(prism([[p[0] - n[0], p[1] - n[1]], [q[0] - n[0], q[1] - n[1]], [q[0] + n[0], q[1] + n[1]], [p[0] + n[0], p[1] + n[1]]], [t1 - B.h, t2 - B.h, t2 - B.h, t1 - B.h], [t1, t2, t2, t1]), M.wallExt));
      }
      const deck = Math.max(m.floorLevel, ...(m.upper || []).map((u) => u.level)); // คานและตงไม้/เหล็กใต้พื้น
      if (high) for (const t of steel) {
        const S = STEEL[t.type]; if (S.draw === 'post' || Math.max(t.a[2], t.b[2]) > deck + 0.05 || Math.min(t.a[2], t.b[2]) < 0.3) continue;
        const a = V(t.a[0], t.a[2], t.a[1]), b = V(t.b[0], t.b[2], t.b[1]), L = a.distanceTo(b); if (L < 0.05) continue;
        const o = new THREE.Mesh(new THREE.BoxGeometry(S.b - 0.002, S.h - 0.002, L), /ไม้/.test(S.name || '') ? M.wood : metal()); o.position.copy(a.clone().lerp(b, 0.5)); o.lookAt(b); add(o);
      }
    }
    for (const rp of m.ramps) { tag('ramp', 1, { top: 0 });
      const c = rectPts(rectOf(m, rp));
      const tops = c.map(([x, y]) => Math.max(rampHeight(m, rp, x, y) ?? 0, 0.005));
      add(new THREE.Mesh(prism(c, [0, 0, 0, 0], tops), M.floor.porch), false);
    }

    // ผนัง: รูปตัดด้านข้างตามแนวหลังคา เจาะช่องประตูหน้าต่าง แล้วรีดตามความหนา
    for (const w of m.walls) {
      const I = wallInfo(m, w);
      if (I.L < 0.05) continue;
      const e = w.t / 2;
      const ea = w.ea ?? e, eb = w.eb ?? e;
      const us = new Set([-ea, I.L + eb]);
      const cross = (val, axis) => {
        const comp = axis === 'x' ? I.ux : I.uy;
        if (Math.abs(comp) < 1e-9) return;
        const u = (val - (axis === 'x' ? I.ax : I.ay)) / comp;
        if (u > -ea && u < I.L + eb) { us.add(Math.max(-ea, u - 1e-4)); us.add(Math.min(I.L + eb, u + 1e-4)); }
      };
      for (const r of m.roofs) {
        const b = rectOf(m, r);
        if (!r.pieces) { cross(b.x0, 'x'); cross(b.x1, 'x'); cross(b.y0, 'y'); cross(b.y1, 'y'); continue; }
        for (const P of roofPolys(m, r)) P.forEach((a, i) => { // จุดที่ผนังตัดสัน/ตะเฆ่
          const c = P[(i + 1) % P.length], ex = c[0] - a[0], ey = c[1] - a[1], den = I.ux * ey - I.uy * ex;
          if (Math.abs(den) < 1e-9) return;
          const u = ((a[0] - I.ax) * ey - (a[1] - I.ay) * ex) / den, v = Math.abs(ex) > Math.abs(ey) ? (I.ax + I.ux * u - a[0]) / ex : (I.ay + I.uy * u - a[1]) / ey;
          if (v > -1e-6 && v < 1 + 1e-6 && u > -ea && u < I.L + eb && ![...us].some((k) => Math.abs(k - u) < 1e-4)) us.add(u);
        });
      }
      const list = [...us].sort((a, b) => a - b);
      const topAt = (u) => wallTop(m, w, I.ax + I.ux * u, I.ay + I.uy * u);
      const shape = new THREE.Shape();
      const wb = wallBase(m, w);
      shape.moveTo(-ea, wb);
      shape.lineTo(I.L + eb, wb);
      for (let k = list.length - 1; k >= 0; k--) shape.lineTo(list[k], topAt(list[k]));
      shape.closePath();
      const fl = levelOf(m, w.f); // ระดับพื้นของชั้นที่ผนังอยู่
      for (const [k, o] of m.openings.filter((o) => o.wall === w.id).entries()) {
        const u0 = Math.max(0.01, o.at), u1 = Math.min(I.L - 0.01, o.at + o.w);
        const v0 = fl + o.sill + k * 4e-4, /* เลี่ยงสามเหลี่ยมแบนเมื่อขอบล่างตรงกัน */ v1 = Math.min(fl + o.sill + o.h - k * 4e-4, Math.min(topAt(u0), topAt(u1)) - 0.08);
        if (u1 - u0 < 0.05 || v1 - v0 < 0.05) continue;
        const hole = new THREE.Path();
        if (o.tops) { shape.holes.push(new THREE.Path(openingOutline(o).map(([a, b]) => new THREE.Vector2(u0 + a, v0 + b)))); continue; }
        if (o.shape === 'round') { const r = o.w / 2; hole.absarc(u0 + r, fl + o.sill + r, r, 0, Math.PI * 2, false); shape.holes.push(hole); continue; }
        if (o.shape === 'arch') { const r = (u1 - u0) / 2, s = fl + o.sill + o.h - r; hole.moveTo(u0, v0); hole.lineTo(u1, v0); hole.lineTo(u1, s); hole.absarc(u0 + r, s, r, 0, Math.PI, false); hole.closePath(); shape.holes.push(hole); continue; }
        hole.moveTo(u0, v0); hole.lineTo(u1, v0); hole.lineTo(u1, v1); if (o.peak) hole.lineTo((u0 + u1) / 2, v1 + o.peak); hole.lineTo(u0, v1); hole.closePath();
        shape.holes.push(hole);
      }
      const geo = new THREE.ExtrudeGeometry(shape, { depth: w.t, bevelEnabled: false, curveSegments: 1 + (shape.holes.some((h) => h.curves.some((c) => c.isEllipseCurve)) ? 31 : 0) });
      geo.translate(0, 0, -w.t / 2);
      geo.applyMatrix4(wallMatrix(I));
      tag('wall', w.f); const base = w.fin === 'siding' ? M.siding : w.kind === 'ext' ? M.wallExt : M.wallInt;
      add(new THREE.Mesh(geo, isSel('wall', w.id) ? hi(base) : base));
    }

    // ประตู หน้าต่าง
    for (const o of m.openings) {
      const w = m.walls.find((x) => x.id === o.wall);
      if (!w) continue;
      const I = wallInfo(m, w);
      const u0 = Math.max(0.01, o.at), u1 = Math.min(I.L - 0.01, o.at + o.w);
      const topAt = (u) => wallTop(m, w, I.ax + I.ux * u, I.ay + I.uy * u), fl = levelOf(m, w.f);
      const v0 = fl + o.sill, v1 = o.tops ? v0 + o.h : Math.min(v0 + o.h, Math.min(topAt(u0), topAt(u1)) - 0.08);
      const ww = u1 - u0, hh = v1 - v0;
      if (ww < 0.05 || hh < 0.05) continue;
      const grp = new THREE.Group(); grp.userData.part = 'opening'; grp.userData.kind = o.kind;
      const sel = isSel('opening', o.id);
      const woody = o.wood || o.kind === 'door' || (o.kind === 'slide' && !o.glass);
      const fb = opMat(o, o.pvc ? M.pvc : o.kind === 'vent' && !o.louver ? M.block : w.kind === 'ext' && look.frame ? skinMat(look.frame) : woody ? M.wood : M.frame), fm = sel ? hi(fb) : fb;
      const lb = opMat(o, o.pvc ? M.pvc : o.louver && look.frame ? skinMat(look.frame) : w.kind === 'ext' && look.door ? skinMat(look.door) : M.woodLight), leaf = sel ? hi(lb) : lb;
      const F = 0.05, D = Math.min(w.t, 0.1);
      const box = (sx, sy, sz, x, y, z, mat, shadow = true) => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
        mesh.position.set(x, y, z);
        mesh.castShadow = shadow;
        grp.add(mesh);
      };
      if (o.trim && w.kind === 'ext') { // บัวรอบช่องเปิดด้านนอก
        const q = onWallPt(I, u0 + ww / 2, 0.6), out = m.rooms.some((r) => (r.f || 1) === (w.f || 1) && r.level >= fl - 0.021 && !OUTDOOR.test(r.name) && inPoly(q[0], q[1], r.poly.map((p) => pt(m, p)), 0)) ? 1 : -1;
        const c = casing(o, out * (w.t / 2 + 0.035), skinMat(o.trim === true ? tone(look, 'case') : o.trim)); c.userData.part = 'opening'; c.userData.kind = o.kind; c.position.set(u0, v0, 0); c.updateMatrix(); c.applyMatrix4(wallMatrix(I)); g.add(c);
      }
      // เส้นแบ่งกระจกเป็นตาราง (grid=คอลัมน์xแถว) ในกรอบ x0..x1, y0..y1
      const muntin = (x0, x1, y0, y1, cols = o.grid?.[0], rows = o.grid?.[1], dz = o.kind === 'slide' ? 0.09 : 0.03) => { if (!cols) return; for (let k = 1; k < cols; k++) box(0.022, y1 - y0, dz, x0 + ((x1 - x0) * k) / cols, (y0 + y1) / 2, 0, fm); for (let k = 1; k < rows; k++) box(x1 - x0, 0.022, dz, (x0 + x1) / 2, y0 + ((y1 - y0) * k) / rows, 0, fm); };
      if (o.tops) { // กระจกขอบบนเอียงตามหลังคาหรือยอดแหลม
        const P = openingOutline(o), Q = inset(P, F), put = (geo, mt, sh = true) => { const q = new THREE.Mesh(geo, mt); q.castShadow = sh; grp.add(q); }, n = Math.max(1, o.panels || 1);
        put(ring(P, Q, D), fm); put(plate(Q, 0.01), M.glass, false);
        for (let k = 1; k < n; k++) { const u = (ww * k) / n, t = topOf(Q, u); box(0.04, t - F, D * 0.8, u, (t + F) / 2, 0, fm); }
        if (o.fix) box(ww - 2 * F, 0.04, D * 0.8, ww / 2, o.fix, 0, fm);
        grp.position.set(u0, v0, 0); grp.updateMatrix(); grp.applyMatrix4(wallMatrix(I)); g.add(grp);
        continue;
      }
      if (o.shape) { // หน้าต่างกลม / ประตูหน้าต่างยอดโค้ง: วงกบโค้งตามช่อง
        const r = ww / 2, add2 = (geo, mat, x, y, shadow = true) => { const mesh = new THREE.Mesh(geo, mat); mesh.position.set(x, y, 0); mesh.castShadow = shadow; grp.add(mesh); return mesh; };
        const glassy = o.kind === 'window' || o.glass;
        if (o.shape === 'round') {
          const H = o.h; // ช่องกลมไม่ถูกตัดตามแนวหลังคา
          add2(new THREE.TorusGeometry(r - F / 2, look.frame ? 0.045 : F / 2, 12, 48), fm, 0, 0);
          add2(new THREE.CircleGeometry(r - F / 2, 40), M.glass, 0, 0, false);
          box(0.03, ww - F, D * 0.8, 0, 0, 0, fm); box(ww - F, 0.03, D * 0.8, 0, 0, 0, fm);
          grp.position.set(u0 + r, v0 + H / 2, 0);
        } else {
          const H = o.h, sp = H - r; // ช่วงตรงใต้โค้ง
          box(F, sp, D, -r + F / 2, -H / 2 + sp / 2, 0, fm); box(F, sp, D, r - F / 2, -H / 2 + sp / 2, 0, fm);
          add2(new THREE.TorusGeometry(r - F / 2, F / 2, 8, 32, Math.PI), fm, 0, H / 2 - r);
          if (o.kind === 'window') box(ww, F, D, 0, -H / 2 + F / 2, 0, fm);
          const ir = r - F, lm = glassy ? M.glass : leaf, z = glassy ? 0 : 0;
          const panel = add2(new THREE.PlaneGeometry(2 * ir, sp - (o.kind === 'window' ? F : 0)), lm, 0, -H / 2 + (o.kind === 'window' ? F : 0) / 2 + sp / 2, !glassy); panel.position.z = z;
          const top = add2(new THREE.CircleGeometry(ir, 32, 0, Math.PI), lm, 0, H / 2 - r, !glassy); top.position.z = z;
          if (!glassy) { panel.material = leaf; panel.geometry = new THREE.BoxGeometry(2 * ir, sp, 0.04); top.geometry = new THREE.CylinderGeometry(ir, ir, 0.04, 32, 1, false, -Math.PI / 2, Math.PI); top.rotation.x = Math.PI / 2; }
          box(F * 0.8, H - F, D * 0.8, 0, -F / 2, 0, fm); // ไม้แบ่งกลาง
          box(ww - F, 0.03, D * 0.8, 0, H / 2 - r, 0, fm); // คานใต้โค้ง
          grp.position.set(u0 + r, v0 + H / 2, 0);
        }
        grp.updateMatrix(); grp.applyMatrix4(wallMatrix(I)); g.add(grp);
        continue;
      }
      if (o.kind === 'vent') {
        if (o.louver) { // เกล็ดไม้ติดตายใต้จั่ว
          const pk = o.peak || 0, top = (x) => hh / 2 + pk * (1 - Math.abs(x) / (ww / 2));
          for (const x of [-ww / 2 + 0.025, 0, ww / 2 - 0.025]) { const t = top(x) - 0.03; box(x ? 0.05 : 0.1, t + hh / 2, D, x, (t - hh / 2) / 2, 0, fm); }
          box(ww, 0.05, D, 0, -hh / 2 + 0.025, 0, fm);
          for (let y = -hh / 2 + 0.09; y < hh / 2 + pk - 0.06; y += 0.07) { const half = pk ? (ww / 2) * Math.min(1, 1 - (y + 0.02 - hh / 2) / pk) : ww / 2; box(half * 2, 0.055, 0.02, 0, y, 0, leaf); }
        } else { // คอนกรีตบล็อกระบายอากาศ 0.20×0.20
          const nx = Math.max(1, Math.round(ww / 0.2)), ny = Math.max(1, Math.round(hh / 0.2));
          for (let k = 0; k <= nx; k++) box(0.035, hh, D, -ww / 2 + 0.0175 + ((ww - 0.035) * k) / nx, 0, 0, fm);
          for (let k = 0; k <= ny; k++) box(ww, 0.035, D, 0, -hh / 2 + 0.0175 + ((hh - 0.035) * k) / ny, 0, fm);
          for (let k = 0; k < ny; k++) box(ww, 0.012, D * 0.5, 0, -hh / 2 + ((k + 0.5) * hh) / ny, 0, fm);
        }
        grp.position.set(u0 + ww / 2, v0 + hh / 2, 0); grp.updateMatrix(); grp.applyMatrix4(wallMatrix(I)); g.add(grp);
        continue;
      }
      box(ww, F, D, 0, hh / 2 - F / 2, 0, fm);
      if (o.kind === 'window') box(ww, F, D, 0, -hh / 2 + F / 2, 0, fm);
      box(F, hh, D, -ww / 2 + F / 2, 0, 0, fm);
      box(F, hh, D, ww / 2 - F / 2, 0, 0, fm);
      const iw = ww - 2 * F, ih = hh - F - (o.kind === 'window' ? F : 0), cy = o.kind === 'window' ? 0 : -F / 2;
      if (o.kind === 'window') {
        const n = Math.max(1, o.panels || 2);
        for (let k = 1; k < n; k++) { box(0.03, ih, D * 0.8, -iw / 2 + (iw * k) / n, cy, 0, fm); if (real) box(0.025, 0.06, D * 0.8 + 0.03, -iw / 2 + (iw * k) / n, cy, 0, R.chrome, false); }
        if (o.fixTop) box(iw, 0.05, D * 0.9, 0, hh / 2 - o.fixTop, 0, fm);
        if (o.fix) box(iw, 0.04, D * 0.9, 0, -hh / 2 + o.fix, 0, fm);
        box(iw, ih, 0.01, 0, cy, 0, M.glass, false); muntin(-iw / 2, iw / 2, cy - ih / 2, cy + ih / 2);
      } else if (o.kind === 'door' && !o.glass && o.panels > 1) { // ประตูบานคู่: บานจริงสองบาน กระจกข้างถ้ามี (side=)
        const sw = Math.min(o.sideLight || 0, iw * 0.3), dw = iw - 2 * sw, hw = dw / 2;
        if (sw) for (const s of [-1, 1]) { const x = s * (dw / 2 + sw / 2); box(sw, ih, 0.01, x, cy, 0, M.glass, false); box(0.045, ih, D, s * (dw / 2 + 0.01), cy, 0, fm); muntin(x - sw / 2, x + sw / 2, cy - ih / 2, cy + ih / 2, 2, 4); }
        for (const s of [-1, 1]) {
          const pv = new THREE.Group(), lw = hw - 0.004, bx = (a, b, t, x, y, z, mt, sh = true) => { const q = new THREE.Mesh(new THREE.BoxGeometry(a, b, t), mt); q.position.set(x, y, z); q.castShadow = sh; pv.add(q); return q; }, c = -s * hw / 2; let lf;
          if (o.oval) { // ช่องกระจกมนหัวท้าย
            const a = lw * 0.24, H = ih * 0.36, P = [[-lw / 2, -ih / 2], [lw / 2, -ih / 2], [lw / 2, ih / 2], [-lw / 2, ih / 2]], q = []; for (let k = 0; k <= 32; k++) { const t = (Math.PI * k) / 16; if (k < 32) q.push([a * Math.cos(t), ih * 0.03 + (k <= 16 ? 1 : -1) * (H - a) + a * Math.sin(t)]); }
            lf = new THREE.Mesh(ring(P, q, 0.045), leaf); lf.position.x = c; lf.castShadow = true; pv.add(lf); const gl = new THREE.Mesh(plate(q, 0.01), M.glass); gl.position.x = c; pv.add(gl);
          } else { lf = bx(lw, ih, 0.04, c, 0, 0, leaf); const dark = skinMat(`#${leaf.color.clone().multiplyScalar(0.7).getHexString()}`); for (const [y, h] of [[ih * 0.22, ih * 0.42], [-ih * 0.25, ih * 0.38]]) for (const z of [-1, 1]) { bx(lw * 0.7, h, 0.006, c, y, z * 0.021, dark, false); bx(lw * 0.7 - 0.03, h - 0.03, 0.006, c, y, z * 0.024, leaf, false); } }
          for (const z of [-1, 1]) bx(0.025, hh < 1.6 ? 0.14 : 0.42, 0.025, -s * (hw - 0.07), -hh / 2 + Math.min(1.05, hh * 0.52) - cy, z * 0.06, real ? R.dark : fm, false);
          pv.position.set(s * hw, cy, 0); grp.add(pv);
          if (this.opts.openDoors) { const u = u0 + ww / 2; this.doors.push({ pv, open: 1.45 * s, at: [I.ax + I.ux * u, I.ay + I.uy * u], lv: fl, a: 0, leaf: lf }); }
        }
      } else if (o.kind === 'door' && (this.opts.openDoors || !(o.glass && o.panels > 1))) {
        if (this.opts.openDoors) { // ทัวร์: บานหมุนรอบบานพับได้ เริ่มจากปิด
          const hx = o.hinge === 'end' ? iw / 2 : -iw / 2, pv = new THREE.Group(), lf = new THREE.Mesh(new THREE.BoxGeometry(iw, ih, 0.04), leaf);
          lf.position.set(-hx, 0, 0); lf.castShadow = true; pv.add(lf); pv.position.set(hx, cy, 0); grp.add(pv);
          if (real) { const hd = lever(R.chrome); hd.position.set(-hx + Math.sign(hx) * 0.07, -hh / 2 + 1.0 - cy, 0); hd.scale.x = -Math.sign(hx); lf.add(hd); }
          const u = u0 + ww / 2; this.doors.push({ pv, open: (o.hinge === 'end' ? -1 : 1) * (o.side >= 0 ? -1 : 1) * 1.45, at: [I.ax + I.ux * u, I.ay + I.uy * u], lv: fl, a: 0, leaf: lf });
        } else {
          box(iw, ih, 0.04, 0, cy, 0, leaf);
          if (real) { const hx = o.hinge === 'end' ? iw / 2 : -iw / 2, hd = lever(R.chrome); hd.position.set(-hx + Math.sign(hx) * 0.07, -hh / 2 + 1.0, 0); hd.scale.x = -Math.sign(hx); grp.add(hd); }
        }
      } else {
        const n = Math.max(1, o.panels || 2), pw = iw / n;
        for (let k = 0; k < n; k++) {
          const x = -iw / 2 + pw * (k + 0.5), z = k % 2 ? 0.02 : -0.02;
          if (o.glass) {
            box(pw, ih, 0.01, x, cy, z, M.glass, false);
            box(0.04, ih, 0.04, x - pw / 2 + 0.02, cy, z, fm);
            box(0.04, ih, 0.04, x + pw / 2 - 0.02, cy, z, fm);
          } else box(pw + 0.02, ih, 0.035, x, cy, z, leaf);
          if (real) { const e = x + (x < 0 ? 1 : -1) * (pw / 2 - 0.05); for (const s of [-1, 1]) box(0.02, Math.min(0.4, ih * 0.3), 0.02, e, -hh / 2 + 1.0, z + s * 0.035, R.chrome, false); }
        }
      }
      if (o.kind === 'slide' && o.glass) { if (o.fixTop) box(iw, 0.05, D * 0.9, 0, hh / 2 - o.fixTop, 0, fm); muntin(-iw / 2, iw / 2, cy - ih / 2, cy + ih / 2); }
      // ผ้าม่านโปร่งด้านในของหน้าต่างและบานเลื่อนกระจก
      if (real && w.kind === 'ext' && (o.kind === 'window' || o.glass) && ww >= 0.9 && hh >= 0.9) {
        const q = onWallPt(I, u0 + ww / 2, 0.6), inn = m.rooms.some((r) => (r.f || 1) === (w.f || 1) && r.level >= fl - 0.021 && !OUTDOOR.test(r.name) && inPoly(q[0], q[1], r.poly.map((p) => pt(m, p)), 0)) ? -1 : 1, cw = ww * 0.27;
        for (const s of [-1, 1]) { const geo = new THREE.PlaneGeometry(cw, hh, 40, 1), a = geo.attributes.position; for (let k = 0; k < a.count; k++) a.setZ(k, 0.028 * Math.sin(a.getX(k) * 62)); geo.computeVertexNormals(); const c = new THREE.Mesh(geo, R.curtain); c.position.set(s * (ww - cw) / 2, 0, inn * (w.t / 2 + 0.05)); c.receiveShadow = true; grp.add(c); }
      }
      // บัวปูนปั้นเหนือช่องเปิดภายนอก 10×10 ซม. ยื่นข้างละ 10 ซม. (A-17, A-18)
      if (w.kind === 'ext' && !m.raised && look.hood !== 'none' && !o.trim) {
        const mid = onWallPt(I, u0 + ww / 2, 0.6), inside = m.rooms.some((r) => (r.f || 1) === (w.f || 1) && r.level >= fl - 0.021 && !OUTDOOR.test(r.name) && inPoly(mid[0], mid[1], r.poly.map((p) => pt(m, p)), 0));
        box(ww + 0.2, 0.1, 0.1, 0, hh / 2 + 0.05, (inside ? 1 : -1) * (w.t / 2 + 0.05), M.wallExt);
      }
      grp.position.set(u0 + ww / 2, v0 + hh / 2, 0);
      grp.updateMatrix();
      grp.applyMatrix4(wallMatrix(I));
      g.add(grp);
    }

    // ผิวตกแต่งหน้าบ้านแบบสมัยใหม่
    tag('rail'); if ((m.facade?.length || look.base || m.walls.some((w) => w.skin?.length)) && !this.opts.struct) buildFacade(m, { add, mat: skinMat, lap: (c) => skinMat(c, true), R: real ? R : null, only });
    // เสา กรอบเฉลียง ระแนง
    tag('column'); for (const c of m.columns) {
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
      if (f.slabTop) add(new THREE.Mesh(extrudePlan(rectPts(b), f.slabTop - 0.1, f.slabTop), M.frameBeige));
      for (let h = f.louverBottom; h < f.top - f.beam - 0.03; h += 0.12) {
        bx(b.x1 - b.x0 - 0.2, 0.05, 0.06, cx, h, yf, M.woodLight);
        bx(0.06, 0.05, b.y1 - b.y0 - 0.1, b.x0, h, cy, M.woodLight);
        bx(0.06, 0.05, b.y1 - b.y0 - 0.1, b.x1, h, cy, M.woodLight);
      }
    }

    // ราวกันตก
    const railMat = look.rail ? skinMat(look.rail) : M.steel;
    const nRail = g.children.length; tag('rail'); for (const r of m.railings) {
      const P = r.pts.map((p) => pt(m, p)), cap = levelOf(m, r.f || 1) + 1.2, gAt = (x, y) => groundAt(m, x, y, r.f, cap); // ราววางบนพื้นของชั้นตัวเอง ไม่ขึ้นไปบนกันสาด
      if (r.fin === 'wood') { // ราวไม้: เสา 4"×4" ราว 2"×4" ลูกกรง 2"×2" @0.25 ม. (A-15)
        for (let i = 0; i + 1 < P.length; i++) {
          const [ax, ay] = P[i], [bx, by] = P[i + 1], len = Math.hypot(bx - ax, by - ay), turn = Math.atan2(by - ay, bx - ax);
          const hb = r.slope || [gAt(ax, ay), gAt(bx, by)], H = (t) => hb[0] + (hb[1] - hb[0]) * t;
          const stick = (t, b, h0, h1) => { const e = add(new THREE.Mesh(new THREE.BoxGeometry(b, h1 - h0, b), M.wood)); e.position.copy(V(ax + (bx - ax) * t, H(t) + (h0 + h1) / 2, ay + (by - ay) * t)); e.rotation.y = turn; };
          const np = r.slope ? 1 : Math.max(1, Math.ceil(len / 2)), nb = Math.max(1, Math.round(len / 0.25));
          for (let k = 0; k <= np; k++) stick(k / np, 0.1, 0, r.h + 0.175);
          for (let k = 1; k < nb; k++) stick(k / nb, 0.05, r.slope ? 0.02 : 0.1, r.h - 0.04);
          for (const h of r.slope ? [r.h - 0.025] : [r.h - 0.025, 0.125]) { const a = V(ax, hb[0] + h, ay), b = V(bx, hb[1] + h, by), e = add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, a.distanceTo(b)), M.wood)); e.position.copy(a).lerp(b, 0.5); e.lookAt(b); }
        }
        continue;
      }
      if (r.fin === 'glass' || r.fin === 'bars') { // ราวกระจก / ราวเหล็กซี่ตั้ง
        for (let i = 0; i + 1 < P.length; i++) {
          const [ax, ay] = P[i], [bx, by] = P[i + 1], L = Math.hypot(bx - ax, by - ay), turn = Math.atan2(by - ay, bx - ax), h = r.slope || [gAt(ax, ay), gAt(bx, by)], put = (t, w2, d, lo, hi, mt, sh = true) => { const e = add(new THREE.Mesh(new THREE.BoxGeometry(w2, hi - lo, d), mt), sh), b0 = h[0] + (h[1] - h[0]) * t; e.position.copy(V(ax + (bx - ax) * t, b0 + (lo + hi) / 2, ay + (by - ay) * t)); e.rotation.y = turn; };
          const rod = (lo, d) => { const a = V(ax, h[0] + lo, ay), b = V(bx, h[1] + lo, by), e = add(new THREE.Mesh(new THREE.BoxGeometry(d, d, a.distanceTo(b)), railMat)); e.position.copy(a).lerp(b, 0.5); e.lookAt(b); };
          if (r.fin === 'glass') { put(0.5, L, 0.012, 0.03, r.h, M.glass, false); rod(r.h, 0.03); const n = Math.max(1, Math.round(L / 1.2)); for (let k = 0; k <= n; k++) put(k / n, 0.03, 0.03, 0, 0.16, railMat); }
          else { const n = Math.max(1, Math.round(L / 0.12)); for (let k = 0; k <= n; k++) put(k / n, k && k < n ? 0.018 : 0.04, k && k < n ? 0.018 : 0.04, k && k < n ? 0.08 : 0, r.h, railMat); rod(r.h, 0.045); rod(0.08, 0.03); }
        }
        continue;
      }
      for (let i = 0; i + 1 < P.length; i++) {
        const [ax, ay] = P[i], [bx, by] = P[i + 1];
        const len = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.ceil(len / 1.2));
        const tops = [];
        for (let k = 0; k <= n; k++) {
          const x = ax + ((bx - ax) * k) / n, y = ay + ((by - ay) * k) / n, base = r.slope ? r.slope[0] + ((r.slope[1] - r.slope[0]) * k) / n : gAt(x, y);
          g.add(bar(V(x, base, y), V(x, base + r.h, y), 0.025, M.steel));
          tops.push([V(x, base + r.h, y), V(x, base + r.h * 0.5, y)]);
        }
        for (let k = 0; k < n; k++) {
          g.add(bar(tops[k][0], tops[k + 1][0], 0.025, M.steel));
          g.add(bar(tops[k][1], tops[k + 1][1], 0.015, M.steel));
        }
      }
    }

    // หลังคา: ตอนซ่อน/ตัดผนัง ยังใช้บังแดดเพื่อให้แสงที่ลอดเข้าบ้านถูกต้อง
    for (const o of g.children.slice(nRail)) o.userData.part = 'rail'; tag('roof');
    const hideRoof = !this.opts.showRoof || this.opts.cut, veil = {};
    // เปิดชั้นโครงหลังคา: กระเบื้องโปร่ง มองเห็นแปและจันทันที่อยู่ข้างใต้
    const thin = (x) => (this.opts.steel && !xray ? (veil[x.uuid] ||= (() => { const c = x.clone(); Object.assign(c, { transparent: true, opacity: 0.3, depthWrite: false }); this.tmpMats.push(c); return c; })()) : x);
    for (const r of m.roofs) {
      for (const c of roofPolys(m, r)) {
        const bot = c.map(([x, y]) => roofUnderside(m, r, x, y)), top = bot.map((h) => h + (r.thick || 0.15)), mt = r.fin === 'tile' ? M.roofTile : M.roof, geo = prism(c, bot, top);
        roofUV(geo, c, bot);
        const top1 = isSel('roof', r.id) ? hi(mt) : mt, nt = (c.length - 2) * 3;
        if (real && !hideRoof) { geo.addGroup(0, nt, 0); geo.addGroup(nt, nt, 1); geo.addGroup(nt * 2, c.length * 6, 2); } // ผิวบน · ฝ้าชายคาไม้ · เชิงชาย
        add(new THREE.Mesh(geo, hideRoof ? this.casterMat : real ? [thin(top1), thin(R.soffit), R.fascia] : thin(top1))).userData.roof = true;
      }
    }
    const group = (o, p) => { o.userData.part = p; g.add(o); };
    if (real && !hideRoof) group(roofCaps(m, { tile: M.roofTile, metal: M.roof, bed: R.bed, flash: R.flash }), 'cap');
    // ฝ้าเพดาน กระเบื้องผนังห้องน้ำ บัวเชิงผนัง ดวงโคม สวิตช์และเต้ารับ
    if (real && this.opts.arch === 'solid') { group(roomFinish(full, R, { ceilings: !hideRoof, only }), 'finish'); group(fixtures(full, R, only), 'fixture'); }
    g.visible = this.opts.arch !== 'hide';
    if (xray) g.traverse((o) => { o.castShadow = false; });

    root.add(buildSystems(full, this.opts, sel));
    this.garden = null;
    if (this.opts.garden && full.site) { const gd = buildGarden(full, sel, this.nature); gd.visible = this.opts.arch === 'solid'; root.add(gd); this.garden = gd; }
    if (this.opts.furn && this.opts.arch === 'solid') { const fu = buildInterior(full, sel, { only, sanitary: !this.opts.san }); fu.userData.interior = true; fu.traverse((o) => { if (o.isMesh && o.material.clippingPlanes !== clip) { o.material.clippingPlanes = clip; o.material.needsUpdate = true; } }); root.add(fu); }
    const under = this.opts.struct || this.opts.san;
    this.ground.material.transparent = under;
    this.ground.material.opacity = under ? 0.28 : 1;
    this.ground.material.depthWrite = !under;
    this.ground.material.needsUpdate = true;
    this.controls.maxPolarAngle = Math.PI * (under ? 0.75 : 0.495);
    this.updateSun();
    if (!this.framed) this.frame();
    this.onBuilt && this.onBuilt();
  }

  // ดวงอาทิตย์ตามพิกัด วัน เวลา และทิศของบ้าน
  updateSun() {
    const m = this.model;
    if (!m) return null;
    const s = (this.sunInfo = sunVector(m.site, this.sunTime.date, this.sunTime.hour));
    const c = this.center || new THREE.Vector3(4.5, 1.5, -6.5), up = s.alt > 0;
    this.sun.target.position.copy(c);
    this.sun.position.copy(c).add(V(s.v[0], s.v[2], s.v[1]).multiplyScalar(55));
    const k = Math.max(0, Math.sin((s.alt * Math.PI) / 180));
    this.sun.visible = up;
    this.sun.intensity = up ? 0.6 + 3.1 * Math.pow(k, 0.35) : 0;
    this.sun.color.setHSL(0.1, 0.75 * (1 - Math.min(1, k * 2)), 0.6 + 0.4 * Math.min(1, k * 2));
    this.sky.intensity = up ? 0.35 + 0.75 * Math.min(1, k * 2.5) : 0.13;
    const k0 = Math.min(1, k * 2);
    this.sky.color.set(this.nature ? 0xffeeda : 0xffffff);
    if (this.nature) { // แดดอุ่น ฟ้าสว่าง เงานุ่ม
      const d = V(s.v[0], s.v[2], s.v[1]).normalize(); this.scene.environment = this.scenery.light(d, up, k); this.scene.environmentIntensity = up ? 0.75 : 0.5;
      this.scenery.lampOn(!up && this.opts.lamps);
      this.sun.color.setRGB(1, 0.80 + 0.14 * k0, 0.56 + 0.30 * k0); this.sun.intensity = up ? 1.2 + 3.4 * Math.pow(k, 0.4) : 0; this.sky.intensity = up ? 0.45 + 0.45 * k0 : 0.12;
    }
    if (this.R) this.R.ceil.emissiveIntensity = this.R.tbar.emissiveIntensity = up ? 0.42 : this.opts.lamps ? 0.2 : 0.03;
    if (this.R) this.R.bulb.emissiveIntensity = !up && this.opts.lamps ? 2.4 : 0.25; // หลอดไฟสว่างตอนกลางคืน
    this.scene.background.set(up ? (k < 0.17 ? 0xf3d9c0 : 0xdfe9f1) : 0x1c2740);
    if (this.lamps) { this.lamps.traverse((o) => o.dispose?.()); this.scene.remove(this.lamps); this.lamps = null; }
    if (!up && this.opts.lamps) this.scene.add((this.lamps = buildLamps(m)));
    return s;
  }

  // แสงสะท้อนรอบตัวสำหรับโลหะ กระจก และผิวมัน (สร้างครั้งเดียว)
  env() {
    if (!this._env) { const pm = new THREE.PMREMGenerator(this.renderer); this._env = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); }
    return this._env;
  }

  frame() {
    const box = new THREE.Box3().setFromObject(this.arch || this.group);
    if (box.isEmpty()) return;
    const c = (this.center = box.getCenter(new THREE.Vector3())), size = box.getSize(new THREE.Vector3()).length();
    this.controls.target.copy(c);
    if (this.nature) { // ระดับสายตาจากหน้าบ้าน แบบภาพถ่ายบ้าน (จอแนวตั้งถอยออกให้เห็นทั้งหลัง)
      this.controls.target.y = Math.max(1.2, c.y * 0.95);
      const D = size * 1.1 * Math.max(1, 1.25 / this.camera.aspect), trees = (this.garden?.children || []).filter((o) => o.userData.sway?.tree).map((o) => o.position); let best = null; // เลือกมุมที่ต้นไม้บังบ้านน้อยที่สุด
      for (const a of [-0.52, 0.52, -0.36, 0.36, -0.68, 0.68, -0.2, 0.2]) { const e = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)); let b = Math.abs(Math.abs(a) - 0.52) * 0.5; for (const t of trees) { const q = t.clone().sub(c), z = q.dot(e), side = Math.abs(q.x * e.z - q.z * e.x); if (z > 0) b += Math.max(0, 1 - side / (size * 0.3)) * (1 + z / D); } if (!best || b < best.b - 1e-6) best = { a, b }; }
      this.camera.position.copy(c).add(new THREE.Vector3(Math.sin(best.a), 0.1, Math.cos(best.a)).multiplyScalar(D));
    } else this.camera.position.copy(c).add(new THREE.Vector3(-0.6, 0.55, 0.85).normalize().multiplyScalar(size * 1.7));
    this.updateSun();
    this.framed = true;
  }

  // ยกกล้องขึ้นมองลงในบ้าน เมื่อซ่อนหลังคาหรือตัดผนังขณะกล้องอยู่ระดับสายตา
  lift() {
    const t = this.controls.target, d = this.camera.position.clone().sub(t), L = d.length(); if (d.y / L > 0.55) return;
    const f = Math.hypot(d.x, d.z) || 1; this.camera.position.set(t.x + (d.x / f) * L * 0.72, t.y + L * 0.7, t.z + (d.z / f) * L * 0.72);
  }

  // เรนเดอร์ภาพขนาดที่กำหนดโดยไม่รบกวนจอ
  capture(w, h, cam, type = 'image/png') {
    const r = this.renderer, pr = r.getPixelRatio();
    r.setPixelRatio(1);
    r.setSize(w, h, false);
    r.shadowMap.needsUpdate = true;
    r.render(this.scene, cam);
    const url = r.domElement.toDataURL(type, 0.88);
    r.setPixelRatio(pr);
    this.resize();
    return url;
  }
  perspective(w, h, dir = [-0.6, 0.55, 0.85], dist = 1.08) {
    // หาระยะกล้องให้เห็นครบทุกจุดยอดของโมเดล (dist = ส่วนเผื่อรอบภาพ)
    const P = [], v = new THREE.Vector3();
    this.group.updateMatrixWorld(true);
    this.group.traverse((o) => {
      if (!o.isMesh || o.material === this.casterMat) return;
      const a = o.geometry.attributes.position, st = Math.max(1, Math.floor(a.count / 60));
      for (let i = 0; i < a.count; i += st) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); if (v.y > -2.4) P.push(v.clone()); }
    });
    const box = new THREE.Box3().setFromPoints(P), d = new THREE.Vector3(...dir).normalize(), cam = new THREE.PerspectiveCamera(30, w / h, 0.3, 2800);
    const c = box.getCenter(new THREE.Vector3()), T = Math.tan((15 * Math.PI) / 180);
    cam.position.copy(d); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
    const X = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), Y = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
    let L = 0;
    for (let k = 0; k < 4; k++) { // เลื่อนจุดมองให้ภาพอยู่กลางแล้วคำนวณซ้ำ
      const e = [Infinity, -Infinity, Infinity, -Infinity];
      L = 0;
      for (const p of P) { const q = p.clone().sub(c), z = q.dot(d); L = Math.max(L, z + (Math.abs(q.dot(Y)) / T) * dist, z + (Math.abs(q.dot(X)) / (T * cam.aspect)) * dist); }
      for (const p of P) { const q = p.clone().sub(c), z = L - q.dot(d), x = q.dot(X) / z, y = q.dot(Y) / z; e[0] = Math.min(e[0], x); e[1] = Math.max(e[1], x); e[2] = Math.min(e[2], y); e[3] = Math.max(e[3], y); }
      if (k < 3) c.addScaledVector(X, ((e[0] + e[1]) / 2) * L).addScaledVector(Y, ((e[2] + e[3]) / 2) * L);
    }
    cam.position.copy(c).addScaledVector(d, L);
    cam.lookAt(c);
    return this.capture(w, h, cam, 'image/jpeg');
  }
  topView(w, h, b) {
    const hw = (b.x1 - b.x0) / 2, hh = (b.y1 - b.y0) / 2, cam = new THREE.OrthographicCamera(-hw, hw, hh, -hh, 0.1, 100);
    cam.position.copy(V(b.x0 + hw, 50, b.y0 + hh));
    cam.up.set(0, 0, -1);
    cam.lookAt(V(b.x0 + hw, 0, b.y0 + hh));
    return this.capture(w, h, cam, 'image/jpeg');
  }
  // รูปด้าน/รูปตัดแบบเส้น: from = ทิศที่ผู้มองยืน ('-y' = ด้านหน้า) · cut = ระยะแนวตัด
  lineView(from, b, ppm, cut) {
    const sgn = from[0] === '-' ? -1 : 1, ax = from[1], white = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    const glass = new THREE.MeshBasicMaterial({ color: 0xe9f1f5, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    const roof = new THREE.MeshBasicMaterial({ color: 0xeeeeee, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    const side = new THREE.MeshBasicMaterial({ map: sidingMap(true), side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    const lm = new THREE.LineBasicMaterial({ color: 0x222222 }), scene = new THREE.Scene();
    scene.background = new THREE.Color(0xffffff);
    this.arch.updateMatrixWorld(true);
    const tmp = [];
    this.arch.traverse((o) => {
      if (!o.isMesh) return;
      const mesh = new THREE.Mesh(o.geometry, o.material === this.mats.glass ? glass : o.userData.roof || o.material === this.mats.roof || o.material === this.mats.roofTile || o.material === this.casterMat ? roof : o.material === this.mats.siding || o.material.userData?.siding ? side : white);
      mesh.matrixAutoUpdate = false; mesh.matrix.copy(o.matrixWorld);
      const e = new THREE.EdgesGeometry(o.geometry, 25), ln = new THREE.LineSegments(e, lm);
      ln.matrixAutoUpdate = false; ln.matrix.copy(o.matrixWorld);
      tmp.push(e); scene.add(mesh, ln);
    });
    const hw = (b.u1 - b.u0) / 2, hh = (b.h1 - b.h0) / 2, cam = new THREE.OrthographicCamera(-hw, hw, hh, -hh, 0.1, 200);
    const ch = (b.h0 + b.h1) / 2, cu = (b.u0 + b.u1) / 2, at = (d) => (ax === 'y' ? V(cu, ch, d) : V(d, ch, cu));
    cam.position.copy(at(sgn * 80)); cam.lookAt(at(sgn * 80 - sgn));
    if (cut !== undefined) this.renderer.clippingPlanes = [ax === 'y' ? new THREE.Plane(new THREE.Vector3(0, 0, sgn), sgn * cut) : new THREE.Plane(new THREE.Vector3(-sgn, 0, 0), sgn * cut)];
    const keep = this.scene, tm = this.renderer.toneMapping;
    this.scene = scene; this.renderer.toneMapping = THREE.NoToneMapping;
    const url = this.capture(Math.round(2 * hw * ppm), Math.round(2 * hh * ppm), cam);
    this.scene = keep; this.renderer.toneMapping = tm;
    this.renderer.clippingPlanes = [];
    tmp.forEach((e) => e.dispose());
    side.map.dispose();
    [white, glass, roof, side, lm].forEach((x) => x.dispose());
    return url;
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
