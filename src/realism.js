// โหมดสมจริง: ลายกระเบื้องพื้นและผนังห้องน้ำ ผิวปูนฉาบ ลอนและรอยต่อหลังคา ครอบสัน ฝ้าเพดาน บัวเชิงผนัง
// มือจับประตู ดวงโคมและหลอดไฟ หน้ากากสวิตช์และเต้ารับ · ลายวาดด้วย canvas เป็นสีขาวเทา จึงใช้สีที่เลือก (สีทา สินค้าจริง) ได้
import * as THREE from 'three';
import { pt, OUTDOOR, levelOf, storeyView, eachStorey, inPoly } from './model.js';
import { context } from './autogen.js';
import { deviceHeight } from './engineering.js';
import { ceilingOf, lampLevel, forgetCeilings, voidLids } from './ceiling.js';
import { cat } from './catalog.js';
import { V } from './scene3d.js';

const cache = new Map();
const rnd = (seed) => { let s = 0; for (const ch of String(seed)) s = (s * 31 + ch.charCodeAt(0)) >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
// ลายหนึ่งชุดกว้าง pw × ph เมตร (UV ของพื้นและหลังคาเป็นเมตร จึงตั้ง repeat = 1/ขนาด)
function make(key, px, py, pw, ph, draw, color = true) {
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas'); c.width = px; c.height = py; draw(c.getContext('2d'), px, py, rnd(key));
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / pw, 1 / ph); t.anisotropy = 8; if (color) t.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, t); return t;
}
const grey = (v) => `rgb(${v},${v},${v})`;
const speckle = (g, w, h, r, n, lo, hi) => { for (let i = 0; i < n; i++) { g.fillStyle = grey(Math.floor(lo + r() * (hi - lo))); g.fillRect(r() * w, r() * h, 1 + r() * 1.5, 1 + r() * 1.5); } };
// กระเบื้อง n×n แผ่นต่อชุด ร่องยาแนว gw px
function tiles(key, size, n, gw = 3, tone = 14) {
  return make(key, 512, 512, size * n, size * n, (g, w, h, r) => {
    const s = w / n; g.fillStyle = grey(198); g.fillRect(0, 0, w, h);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const v = 242 - Math.floor(r() * tone); g.fillStyle = grey(v); g.fillRect(i * s + gw / 2, j * s + gw / 2, s - gw, s - gw); }
    speckle(g, w, h, r, 2600, 215, 255);
    g.globalAlpha = 0.08; for (let i = 0; i < 18; i++) { g.strokeStyle = '#999'; g.lineWidth = 1 + r() * 2; g.beginPath(); const x = r() * w, y = r() * h; g.moveTo(x, y); g.bezierCurveTo(x + 40, y + r() * 60, x + 90, y - 30, x + 160 * r(), y + 90 * r()); g.stroke(); } g.globalAlpha = 1;
  });
}
// ไม้หรือไม้เทียม: แผ่นยาวเรียงเหลื่อม ลายเสี้ยนไม้
function planks(key, bw, bl, n, gap = 2) {
  return make(key, 512, 512, bl * 2, bw * n, (g, w, h, r) => {
    const s = h / n; g.fillStyle = grey(150); g.fillRect(0, 0, w, h);
    for (let j = 0; j < n; j++) {
      const off = r() * w;
      for (const x0 of [off - w, off - w / 2, off, off + w / 2]) {
        const v = 215 + Math.floor(r() * 35); g.fillStyle = grey(v); g.fillRect(x0 + gap / 2, j * s + gap / 2, w / 2 - gap, s - gap);
        g.save(); g.beginPath(); g.rect(x0 + gap / 2, j * s + gap / 2, w / 2 - gap, s - gap); g.clip();
        for (let k = 0; k < 9; k++) { g.strokeStyle = grey(v - 25 - Math.floor(r() * 25)); g.lineWidth = 0.6 + r() * 1.2; g.beginPath(); const y = j * s + r() * s; g.moveTo(x0, y); for (let x = x0; x < x0 + w / 2; x += 16) g.lineTo(x, y + Math.sin(x * 0.05 + k) * 2.2); g.stroke(); }
        g.restore();
      }
    }
  });
}
// คอนกรีตขัดมัน รอยตัดทุก 2 ม.
const concrete = () => make('concrete', 256, 256, 2, 2, (g, w, h, r) => { g.fillStyle = grey(232); g.fillRect(0, 0, w, h); speckle(g, w, h, r, 5000, 200, 250); g.fillStyle = grey(175); g.fillRect(0, 0, w, 2); g.fillRect(0, 0, 2, h); });
// ปูนฉาบทาสี: เม็ดทรายละเอียด
export const plaster = () => make('plaster', 256, 256, 1.5, 1.5, (g, w, h, r) => { g.fillStyle = grey(246); g.fillRect(0, 0, w, h); speckle(g, w, h, r, 6000, 236, 254); });
const plasterBump = () => make('plasterB', 256, 256, 1.5, 1.5, (g, w, h, r) => { g.fillStyle = grey(128); g.fillRect(0, 0, w, h); speckle(g, w, h, r, 12000, 90, 170); }, false);
// ฝ้ายิปซัมฉาบเรียบ / ฝ้าทีบาร์ 0.60×0.60 ในห้องน้ำ
const gypsum = () => make('gypsum', 128, 128, 1.2, 1.2, (g, w, h, r) => { g.fillStyle = grey(248); g.fillRect(0, 0, w, h); speckle(g, w, h, r, 1500, 236, 255); });
const tbar = () => make('tbar', 256, 256, 1.2, 1.2, (g, w, h, r) => { g.fillStyle = grey(246); g.fillRect(0, 0, w, h); speckle(g, w, h, r, 3000, 225, 255); g.fillStyle = grey(205); for (const v of [0, 127]) { g.fillRect(v, 0, 3, h); g.fillRect(0, v, w, 3); } });
// หลังคา: u ขวางลอน v ตามความลาด (เมตร)
// กระเบื้องลอน: ลอนโค้งกว้าง 0.33 ม. แถวละ 0.32 ม. มีเงาที่รอยซ้อน · เหล็กรีดลอน: สันลอนทุก 0.25 ม. แผ่นยาวต่อเนื่อง
const wave = (g, w, h, period, sharp) => { for (let x = 0; x < w; x++) { const t = (x % period) / period, v = sharp ? (t < 0.12 ? 255 : t < 0.2 ? 170 : 220) : Math.round(185 + 70 * Math.sin(t * Math.PI * 2)); g.fillStyle = grey(v); g.fillRect(x, 0, 1, h); } };
export const roofTex = (fin) => (fin === 'tile'
  ? make('roofTile', 256, 256, 0.66, 0.64, (g, w, h, r) => { wave(g, w, h, 128, false); for (const y of [0, 128]) { const gr = g.createLinearGradient(0, y, 0, y + 22); gr.addColorStop(0, 'rgba(40,40,40,0.55)'); gr.addColorStop(1, 'rgba(40,40,40,0)'); g.fillStyle = gr; g.fillRect(0, y, w, 22); } g.globalAlpha = 0.35; speckle(g, w, h, r, 2500, 150, 255); g.globalAlpha = 1; })
  : make('roofMetal', 256, 64, 1.0, 1.0, (g, w, h) => wave(g, w, h, 64, true)));
const roofBump = (fin) => (fin === 'tile' ? make('roofTileB', 256, 256, 0.66, 0.64, (g, w, h) => { wave(g, w, h, 128, false); g.fillStyle = grey(40); g.fillRect(0, 0, w, 8); g.fillRect(0, 128, w, 8); }, false) : make('roofMetalB', 256, 64, 1.0, 1.0, (g, w, h) => wave(g, w, h, 64, true), false));
// กระเบื้องแผ่นเรียบ: แถวละ 0.32 ม. สลับแนวครึ่งแผ่น เงาบางใต้ขอบซ้อน
const flatDraw = (bump) => (g, w, h, r) => { for (const j of [0, 1]) for (let i = -1; i < 2; i++) { const x = (i + j / 2) * 128, y = j * 128, v = bump ? 150 : 214 + Math.floor(r() * 26); g.fillStyle = grey(v); g.fillRect(x, y, 128, 128); g.fillStyle = grey(bump ? 60 : 165); g.fillRect(x, y, 2, 128); } for (const y of [0, 128]) { const q = g.createLinearGradient(0, y, 0, y + 16); q.addColorStop(0, bump ? '#111' : 'rgba(25,25,30,.6)'); q.addColorStop(1, 'rgba(25,25,30,0)'); g.fillStyle = q; g.fillRect(0, y, w, 16); } };
const flatTile = () => make('roofFlat', 256, 256, 0.66, 0.64, flatDraw(false)), flatBump = () => make('roofFlatB', 256, 256, 0.66, 0.64, flatDraw(true), false);
// กระเบื้องผนังห้องน้ำ 0.30×0.60 (u ตามผนัง v ตามความสูง)
const wallTile = () => make('wallTile', 256, 512, 0.6, 1.2, (g, w, h, r) => { g.fillStyle = grey(205); g.fillRect(0, 0, w, h); for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { g.fillStyle = grey(246 - Math.floor(r() * 8)); g.fillRect(i * 128 + 2, j * 256 + 2, 124, 252); } speckle(g, w, h, r, 900, 228, 255); });

const FLOOR = { tile: () => tiles('t60', 0.6, 2), wet: () => tiles('t30', 0.3, 4, 3, 10), porch: () => tiles('t40', 0.4, 3, 4, 22), vinyl: () => planks('vinyl', 0.18, 1.2, 6), wood: () => planks('wood', 0.1, 1.0, 10, 1.5), plank: () => planks('plank', 0.15, 1.5, 7, 6), concrete, ramp: concrete };

// ไม้ฝาตีนอนลายไม้จริง แผ่นละ 0.15 ม. (UV ผนังเป็นเมตร)
const cladding = () => make('cladding', 512, 512, 2.4, 1.2, (g, w, h, r) => { const s = h / 8; for (let j = 0; j < 8; j++) { const off = r() * w; for (const x0 of [off - w, off]) { const v = 205 + Math.floor(r() * 45); g.fillStyle = grey(v); g.fillRect(x0, j * s, w, s); for (let k = 0; k < 16; k++) { g.strokeStyle = `rgba(90,60,40,${0.08 + r() * 0.16})`; g.lineWidth = 0.6 + r() * 1.6; const y = j * s + r() * s; g.beginPath(); g.moveTo(x0, y); for (let x = 0; x <= w; x += 16) g.lineTo(x0 + x, y + Math.sin(x * 0.02 + k) * 2); g.stroke(); } g.fillStyle = 'rgba(40,25,15,.5)'; g.fillRect(x0, j * s, 1.5, s); } const q = g.createLinearGradient(0, j * s, 0, j * s + 9); q.addColorStop(0, 'rgba(30,18,10,.75)'); q.addColorStop(1, 'rgba(30,18,10,0)'); g.fillStyle = q; g.fillRect(0, j * s, w, 9); } });
// สีตั้งต้นของโหมดสมจริง (สีหรือสินค้าที่ผู้ใช้เลือกมาก่อนเสมอ)
export const REAL = { wallExt: 0xf1ece2, siding: 0xb57a48, roofTile: 0x655249, roof: 0x8d9498, frame: 0x202326, wood: 0x7d4f2d, woodLight: 0xa56c3d, plinth: 0xa8a196, frameBeige: 0xe9e2d5, steel: 0x24272a, porch: 0xbdb6a9 };
// ใส่หรือถอดลายบนวัสดุหลัก
export function applyReal(M, on, look = {}) {
  const set = (mt, map, bump, bs = 0.02, rough) => { if (!mt) return; mt.userData.rough0 ??= mt.roughness; mt.map = on ? map : null; mt.bumpMap = on ? bump || null : null; mt.bumpScale = bs; mt.roughness = on && rough !== undefined ? rough : mt.userData.rough0; mt.needsUpdate = true; };
  for (const [k, mt] of Object.entries(M.floor)) set(mt, FLOOR[k]?.(), null, 0, k === 'tile' || k === 'wet' ? 0.35 : k === 'vinyl' || k === 'wood' ? 0.55 : undefined);
  set(M.wallExt, plaster(), plasterBump(), 0.35); set(M.wallInt, plaster(), plasterBump(), 0.12); set(M.plinth, concrete());
  M.siding.userData.map0 ??= M.siding.map; M.siding.map = on ? cladding() : M.siding.userData.map0; M.siding.needsUpdate = true;
  const flat = look.tile === 'flat'; set(M.roofTile, flat ? flatTile() : roofTex('tile'), flat ? flatBump() : roofBump('tile'), 3); set(M.roof, roofTex('metal'), roofBump('metal'), 2);
}
// UV หลังคาเป็นเมตร: u ขวางความลาด v ตามความลาด (ลอนวิ่งลงตามน้ำ)
export function roofUV(geo, c, bot) {
  let a = 0, b = 0;
  for (let i = 0; i + 2 < c.length && !(a || b); i++) { // ระนาบจากสามจุดที่ไม่อยู่ในแนวเดียวกัน
    const [p, q, s] = [c[i], c[i + 1], c[i + 2]], d = (q[0] - p[0]) * (s[1] - p[1]) - (s[0] - p[0]) * (q[1] - p[1]); if (Math.abs(d) < 1e-6) continue;
    const dh1 = bot[i + 1] - bot[i], dh2 = bot[i + 2] - bot[i];
    a = (dh1 * (s[1] - p[1]) - dh2 * (q[1] - p[1])) / d; b = (dh2 * (q[0] - p[0]) - dh1 * (s[0] - p[0])) / d;
  }
  const L = Math.hypot(a, b), g = L > 1e-6 ? [a / L, b / L] : [0, 1], k = Math.sqrt(1 + L * L), P = geo.attributes.position, uv = [];
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = -P.getZ(i); uv.push(x * -g[1] + y * g[0], (x * g[0] + y * g[1]) * k); }
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
}
// แผ่นสี่เหลี่ยมตั้งตามแนวผนัง: จาก (x0,y0) ถึง (x1,y1) ในแปลน สูง h0–h1 · UV เป็นเมตร
function strip(x0, y0, x1, y1, h0, h1, mat) {
  const L = Math.hypot(x1 - x0, y1 - y0), A = V(x0, h0, y0), B = V(x1, h0, y1), C = V(x1, h1, y1), D = V(x0, h1, y0), geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([...A.toArray(), ...B.toArray(), ...C.toArray(), ...A.toArray(), ...C.toArray(), ...D.toArray()], 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, h0, L, h0, L, h1, 0, h0, L, h1, 0, h1], 2)); geo.computeVertexNormals();
  const o = new THREE.Mesh(geo, mat); o.receiveShadow = true; return o;
}
// ตกแต่งภายในห้อง: ฝ้าเพดาน กระเบื้องผนังห้องน้ำ บัวเชิงผนัง
export function roomFinish(full, mats, { ceilings = true, only = 0 } = {}) {
  const g = new THREE.Group();
  for (const [v, f] of eachStorey(full)) {
    if (only && f > only) continue;
    const c = context(v);
    for (const k of c.rooms) {
      const r = k.r; if (k.out || OUTDOOR.test(r.name)) continue;
      const wet = r.finish === 'wet', Q = ceilingOf(full, f, r, c), H = Math.max(2, (Q.cells.length ? Math.min(...Q.cells.map((q) => q.h)) : r.level + 2.7) - r.level);
      if (ceilings && !(only && f === only)) for (const q of Q.cells) { const sh = new THREE.Shape(q.pts.map(([x, y]) => new THREE.Vector2(x, y))), geo = new THREE.ShapeGeometry(sh); geo.rotateX(-Math.PI / 2); geo.translate(0, q.h - 0.002, 0); const o = new THREE.Mesh(geo, wet ? mats.tbar : mats.ceil); o.receiveShadow = true; o.userData.ceil = r.id; g.add(o); }
      // ผนังรอบห้องทีละด้าน (เฉพาะแนวตั้งฉาก) เว้นช่องเปิด
      const cx = (k.x0 + k.x1) / 2, cy = (k.y0 + k.y1) / 2;
      k.p.forEach((a, i) => {
        const b = k.p[(i + 1) % k.p.length], vert = Math.abs(a[0] - b[0]) < 1e-3, horiz = Math.abs(a[1] - b[1]) < 1e-3; if (!vert && !horiz) return;
        const line = vert ? a[0] : a[1], lo = vert ? Math.min(a[1], b[1]) : Math.min(a[0], b[0]), hi = vert ? Math.max(a[1], b[1]) : Math.max(a[0], b[0]);
        const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], inward = vert ? Math.sign(cx - line) || 1 : Math.sign(cy - line) || 1;
        if (!inPoly(mid[0] + (vert ? inward * 0.2 : 0), mid[1] + (horiz ? inward * 0.2 : 0), k.p, 0)) return;
        for (const w of c.walls) {
          if (w.ob || w.v !== vert || Math.abs(w.c - line) > 0.06) continue;
          const s0 = Math.max(lo, w.a), s1 = Math.min(hi, w.b); if (s1 - s0 < 0.05) continue;
          const off = line + inward * (w.w.t / 2 + 0.004), holes = c.ops.filter((o) => o.k === w).map((o) => { const u = vert ? o.c[1] : o.c[0]; return [u - o.o.w / 2, u + o.o.w / 2, o.o.sill, o.o.sill + o.o.h]; }).sort((p, q) => p[0] - q[0]);
          const run = (u0, u1, h0, h1, mat) => { if (u1 - u0 < 0.02 || h1 - h0 < 0.02) return; g.add(vert ? strip(off, u0, off, u1, r.level + h0, r.level + h1, mat) : strip(u0, off, u1, off, r.level + h0, r.level + h1, mat)); };
          const tileTo = Math.min(H, 2.4), sk = 0.1;
          let u = s0;
          for (const [p0, p1, sill, head] of [...holes, [s1, s1, 0, 0]]) {
            const e0 = Math.max(s0, Math.min(s1, p0)), e1 = Math.max(s0, Math.min(s1, p1));
            if (wet) { run(u, e0, 0, tileTo, mats.wallTile); if (e1 > e0) { run(e0, e1, 0, Math.min(sill, tileTo), mats.wallTile); run(e0, e1, Math.min(head, tileTo), tileTo, mats.wallTile); } }
            else { run(u, e0, 0, sk, mats.skirt); if (e1 > e0 && sill > sk) run(e0, e1, 0, sk, mats.skirt); }
            u = Math.max(u, e1);
          }
        }
      });
    }
  }
  if (ceilings && !only) { const pos = [], uv = []; for (const { pts, h } of voidLids(full)) { const [a, b, c, d] = pts.map(([x, y]) => V(x, h - 0.004, y)); for (const q of [a, b, c, a, c, d]) { pos.push(q.x, q.y, q.z); uv.push(q.x, q.z); } } if (pos.length) { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.computeVertexNormals(); const o = new THREE.Mesh(geo, mats.ceil); o.userData.ceil = 'void'; g.add(o); } }
  return g;
}
// ดวงโคม หลอดไฟ หน้ากากสวิตช์และเต้ารับ
export function fixtures(full, mats, only = 0) {
  const g = new THREE.Group(), { DEVICES } = cat(full); forgetCeilings(full);
  for (const [v, f] of eachStorey(full)) {
    if (only && f > only) continue;
    const c = context(v);
    for (const d of v.elec.devices) {
      const k = DEVICES[d.t]; if (!k) continue; const [x, y] = pt(v, d.at), h = d.h === undefined && (d.t === 'down' || d.t === 'batten') ? lampLevel(full, v, f, x, y, deviceHeight(v, d)) : deviceHeight(v, d);
      if (d.t === 'down') { const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.012, 20), mats.white); ring.position.copy(V(x, h - 0.006, y)); g.add(ring); const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.006, 20), mats.bulb); lens.position.copy(V(x, h - 0.013, y)); g.add(lens); continue; }
      if (d.t === 'batten') { const along = d.dir && Math.abs(d.dir[1]) > Math.abs(d.dir[0]) ? 'y' : 'x', len = 0.62, hs = new THREE.Mesh(new THREE.BoxGeometry(along === 'x' ? len : 0.07, 0.035, along === 'x' ? 0.07 : len), mats.white); hs.position.copy(V(x, h - 0.02, y)); g.add(hs); const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, len - 0.04, 10), mats.bulb); tube.rotation.set(along === 'x' ? 0 : Math.PI / 2, 0, along === 'x' ? Math.PI / 2 : 0); tube.position.copy(V(x, h - 0.055, y)); g.add(tube); continue; }
      const w = c.onWall(x, y, 0.4); if (!w) continue;
      const pos = w.v ? y : x, side = Math.sign((w.v ? x : y) - w.c) || (() => { const r = c.at(x + (w.v ? 0.3 : 0), y + (w.v ? 0 : 0.3)); return r && !r.out ? 1 : -1; })(), face = w.c + side * (w.w.t / 2 + 0.006);
      const at = (dz) => (w.v ? V(face + side * dz, h, pos) : V(pos, h, face + side * dz)), rotY = w.v ? (side > 0 ? Math.PI / 2 : -Math.PI / 2) : side > 0 ? Math.PI : 0;
      // ตั้งค่า rotY ให้หน้าชิ้นหันออกจากผนัง (แกน z ของชิ้น)
      const piece = (geo, mat, dz) => { const o = new THREE.Mesh(geo, mat); o.position.copy(at(dz)); o.rotation.y = rotY + Math.PI; g.add(o); return o; };
      if (d.t === 'wall') { piece(new THREE.BoxGeometry(0.06, 0.12, 0.05), mats.dark, 0.025); const gl = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), mats.bulb); gl.position.copy(at(0.12)); gl.position.y += 0.03; g.add(gl); continue; }
      if (['sw', 'outlet', 'wp', 'tv', 'rj', 'photo'].includes(d.t)) { const n = d.n || (Array.isArray(d.sw) ? d.sw.length : 1), wide = d.t === 'sw' && n > 3 ? 0.13 : 0.075; piece(new THREE.BoxGeometry(wide, 0.12, 0.01), d.t === 'wp' ? mats.dark : mats.white, 0.005); if (d.t !== 'sw') for (const dy of [-0.025, 0.025]) { const s = piece(new THREE.BoxGeometry(0.03, 0.018, 0.004), mats.dark, 0.011); s.position.y += dy; } }
    }
  }
  return g;
}
// มือจับประตูก้านโยก (ทั้งสองหน้าบาน) และมือจับบานเลื่อน
export function lever(mat) {
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    const rose = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.012, 16), mat); rose.rotation.x = Math.PI / 2; rose.position.z = s * 0.026; g.add(rose);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.045, 8), mat); neck.rotation.x = Math.PI / 2; neck.position.z = s * 0.045; g.add(neck);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.016, 0.018), mat); arm.position.set(-0.05, 0, s * 0.065); g.add(arm);
  }
  return g;
}
export function realMats() {
  return {
    soffit: new THREE.MeshStandardMaterial({ color: 0xb98250, map: planks('soffit', 0.1, 2.4, 10, 2), roughness: 0.6, side: THREE.DoubleSide }),
    fascia: new THREE.MeshStandardMaterial({ color: 0x4a3a30, roughness: 0.6, side: THREE.DoubleSide }),
    curtain: new THREE.MeshStandardMaterial({ color: 0xf2eee4, roughness: 0.95, side: THREE.DoubleSide, transparent: true, opacity: 0.93 }),
    ceil: new THREE.MeshStandardMaterial({ color: 0x7d7a74, emissive: 0xf6f1e8, emissiveIntensity: 0.42, envMapIntensity: 0.2, emissiveMap: gypsum(), // ฝ้าขาวจากแสงสะท้อนในห้อง ไม่ใช่สีเขียวของสนามหญ้า
      map: gypsum(), roughness: 0.95, side: THREE.DoubleSide }),
    tbar: new THREE.MeshStandardMaterial({ color: 0x7d7b77, emissive: 0xf4f1ea, emissiveIntensity: 0.42, envMapIntensity: 0.2, emissiveMap: tbar(), map: tbar(), roughness: 0.9, side: THREE.DoubleSide }),
    wallTile: new THREE.MeshStandardMaterial({ color: 0xeeeeea, map: wallTile(), roughness: 0.25, side: THREE.DoubleSide }),
    skirt: new THREE.MeshStandardMaterial({ color: 0x6b5a4a, roughness: 0.6, side: THREE.DoubleSide }),
    white: new THREE.MeshStandardMaterial({ color: 0xf4f4f2, roughness: 0.4 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x3a3d40, roughness: 0.5 }),
    bulb: new THREE.MeshStandardMaterial({ color: 0xfff7e6, emissive: 0xffe2a8, emissiveIntensity: 0.25, roughness: 0.3 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xd8dbde, metalness: 0.9, roughness: 0.18 }),
    bed: new THREE.MeshStandardMaterial({ color: 0x6f665d, roughness: 0.95, side: THREE.DoubleSide }), // ปูนทรายใต้ครอบ
    flash: new THREE.MeshStandardMaterial({ color: 0x7d7f7e, metalness: 0.15, roughness: 0.65, side: THREE.DoubleSide }), // รางตะเข้และแผ่นปิดรอยต่อ
  };
}
export { levelOf, storeyView };
