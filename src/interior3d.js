// เฟอร์นิเจอร์และครุภัณฑ์ในภาพ 3 มิติ · สุขภัณฑ์ตามตำแหน่งในแบบสุขาภิบาล
// พิกัดในชิ้น: x = กว้าง, y = สูง, z = ลึก (หลังชิดผนังที่ z = -d/2 หน้าอยู่ที่ +z)
import * as THREE from 'three';
import { pt, inPoly, eachStorey, levelOf } from './model.js';
import { context } from './autogen.js';
import { V } from './scene3d.js';
import { FURN, sizeOf, interiorOf } from './interior.js';

const mats = new Map(), M = (color, o = {}) => { const k = `${color}|${JSON.stringify(o)}`; if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...o })); return mats.get(k); };
const C = {
  oak: () => M(0xa47a50, { roughness: 0.55 }), walnut: () => M(0x5b3a26, { roughness: 0.5 }), white: () => M(0xf3f2ee, { roughness: 0.45 }), cab: () => M(0xe8e2d6, { roughness: 0.5 }),
  linen: () => M(0xf7f5f0, { roughness: 0.95 }), duvet: () => M(0xb9c7d3, { roughness: 0.95 }), fabric: () => M(0x7b8794, { roughness: 1 }), cushion: () => M(0xc9a86a, { roughness: 1 }), head: () => M(0x8f8170, { roughness: 1 }),
  steel: () => M(0xc4c8cc, { metalness: 0.85, roughness: 0.25 }), chrome: () => M(0xe0e3e6, { metalness: 0.95, roughness: 0.12 }), black: () => M(0x1b1c1e, { roughness: 0.35 }), screen: () => M(0x0b0e14, { roughness: 0.08, metalness: 0.6 }),
  stone: () => M(0xd9d4cc, { roughness: 0.25 }), ceramic: () => M(0xfbfbf8, { roughness: 0.12 }), glass: () => M(0xcfe6ee, { transparent: true, opacity: 0.25, roughness: 0.05, metalness: 0.1, depthWrite: false }),
  mirror: () => M(0xc9d3d8, { metalness: 0.55, roughness: 0.08 }), rug: () => M(0x9a7b62, { roughness: 1 }), red: () => M(0x8e1b1b, { roughness: 0.6 }), gold: () => M(0xc9a43a, { metalness: 0.8, roughness: 0.3 }),
  shade: () => M(0xf6ead2, { emissive: 0xffd9a0, emissiveIntensity: 0.25, roughness: 0.9 }), plant: () => M(0x3f7a35, { roughness: 0.9 }),
};
// กล่อง: กว้าง w สูง h ลึก d วางที่ (x, ฐาน y, z)
function kit(g) {
  const B = (w, h, d, x, y, z, mat) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); o.position.set(x, y + h / 2, z); o.castShadow = true; o.receiveShadow = true; g.add(o); return o; };
  const Cy = (r0, r1, h, x, y, z, mat, seg = 16) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, h, seg), mat); o.position.set(x, y + h / 2, z); o.castShadow = true; g.add(o); return o; };
  const legs = (w, d, h, r, mat, inset = 0.04) => { for (const sx of [-1, 1]) for (const sz of [-1, 1]) Cy(r, r, h, sx * (w / 2 - inset), 0, sz * (d / 2 - inset), mat, 8); };
  return { B, Cy, legs };
}
// เก้าอี้หันหน้าไปทาง +z
function chair(g, x, z, rot, mat = C.walnut(), seat = C.fabric()) {
  const c = new THREE.Group(), { B, legs } = kit(c); legs(0.42, 0.42, 0.44, 0.015, mat); B(0.44, 0.05, 0.44, 0, 0.44, 0, seat); B(0.44, 0.45, 0.04, 0, 0.49, -0.2, mat);
  c.position.set(x, 0, z); c.rotation.y = rot; g.add(c);
}

const MODEL = {
  bed(g, w, d, h, it) { const { B, legs } = kit(g); legs(w - 0.06, d - 0.08, 0.12, 0.025, C.walnut()); B(w, 0.22, d - 0.06, 0, 0.1, 0.03, C.oak()); B(w - 0.08, 0.24, d - 0.16, 0, 0.32, 0.05, C.linen()); B(w - 0.02, 0.07, (d - 0.16) * 0.66, 0, 0.53, 0.05 + (d - 0.16) * 0.17, C.duvet()); B(w + 0.02, 0.05, 0.35, 0, 0.555, 0.05 + (d - 0.16) * 0.5 - 0.2, M(0x8aa1b5, { roughness: 1 }));
    const n = w > 1.3 ? 2 : 1; for (let i = 0; i < n; i++) B(n > 1 ? w / 2 - 0.16 : w - 0.3, 0.13, 0.36, n > 1 ? (i ? 1 : -1) * (w / 4) : 0, 0.56, -d / 2 + 0.33, C.linen()).rotation.x = -0.25;
    B(w + 0.06, h, 0.1, 0, 0, -d / 2 + 0.05, C.head()); },
  night(g, w, d) { const { B, Cy } = kit(g); B(w, 0.5, d, 0, 0.02, 0, C.oak()); B(w - 0.06, 0.008, 0.004, 0, 0.3, d / 2 + 0.002, C.walnut()); Cy(0.05, 0.035, 0.22, 0, 0.52, -0.04, C.white()); Cy(0.13, 0.09, 0.18, 0, 0.74, -0.04, C.shade()); },
  wardrobe(g, w, d, h) { const { B } = kit(g); B(w, 0.08, d - 0.02, 0, 0, 0, C.walnut()); B(w, h - 0.08, d, 0, 0.08, 0, C.cab()); B(0.008, h - 0.2, 0.004, 0, 0.14, d / 2 + 0.002, C.walnut()); for (const s of [-1, 1]) B(0.015, 0.28, 0.025, s * 0.05, 0.95, d / 2 + 0.012, C.chrome()); },
  dresser(g, w, d) { const { B, legs } = kit(g); legs(w, d, 0.72, 0.018, C.walnut()); B(w, 0.05, d, 0, 0.72, 0, C.oak()); B(w - 0.1, 0.12, d - 0.05, 0, 0.6, 0.02, C.oak()); B(0.62, 0.82, 0.03, 0, 0.8, -d / 2 + 0.04, C.walnut()); B(0.56, 0.76, 0.01, 0, 0.83, -d / 2 + 0.06, C.mirror()); const s = new THREE.Group(); kit(s).legs(0.36, 0.3, 0.42, 0.012, C.walnut()); kit(s).B(0.38, 0.05, 0.32, 0, 0.42, 0, C.cushion()); s.position.z = d / 2 + 0.25; g.add(s); },
  desk(g, w, d) { const { B, legs } = kit(g); legs(w, d, 0.72, 0.02, C.black()); B(w, 0.035, d, 0, 0.72, 0, C.oak()); B(0.55, 0.33, 0.02, 0.1, 0.9, -d / 2 + 0.12, C.black()); B(0.5, 0.29, 0.005, 0.1, 0.92, -d / 2 + 0.133, C.screen()); B(0.08, 0.15, 0.06, 0.1, 0.755, -d / 2 + 0.12, C.black()); chair(g, 0, d / 2 + 0.1, Math.PI); },
  sofa(g, w, d) { const { B, legs } = kit(g); legs(w - 0.06, d - 0.06, 0.1, 0.02, C.walnut()); B(w, 0.3, d, 0, 0.1, 0, C.fabric()); const n = w > 1.7 ? 3 : 2, inner = w - 0.36; for (let i = 0; i < n; i++) B(inner / n - 0.02, 0.14, d - 0.28, -inner / 2 + (inner / n) * (i + 0.5), 0.4, 0.1, C.fabric()); B(w - 0.32, 0.42, 0.2, 0, 0.4, -d / 2 + 0.12, C.fabric()); for (const s of [-1, 1]) { B(0.16, 0.6, d, s * (w / 2 - 0.08), 0.1, 0, C.fabric()); B(0.4, 0.38, 0.12, s * (w / 2 - 0.42), 0.52, -d / 2 + 0.3, C.cushion()).rotation.x = -0.2; } },
  coffee(g, w, d) { const { B, legs } = kit(g); B(w + 1.0, 0.012, d + 1.0, 0, 0, 0, C.rug()); legs(w, d, 0.38, 0.018, C.black()); B(w, 0.04, d, 0, 0.38, 0, C.oak()); const v = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 12), C.plant()); v.position.set(w * 0.25, 0.5, 0); g.add(v); kit(g).Cy(0.05, 0.06, 0.1, w * 0.25, 0.42, 0, C.white()); },
  tv(g, w, d) { const { B } = kit(g); B(w, 0.06, d - 0.02, 0, 0, 0, C.black()); B(w, 0.4, d, 0, 0.06, 0, C.oak()); for (const x of [-w / 4, w / 4]) B(0.004, 0.3, 0.004, x, 0.11, d / 2 + 0.002, C.walnut()); B(0.3, 0.03, 0.2, 0, 0.46, -0.04, C.black()); B(0.06, 0.1, 0.04, 0, 0.48, -0.08, C.black()); B(1.23, 0.72, 0.05, 0, 0.56, -0.08, C.black()); B(1.19, 0.68, 0.004, 0, 0.58, -0.053, C.screen()); B(0.8, 0.06, 0.08, 0, 0.46, 0.08, C.black()); },
  dining(g, w, d, h, it) { const { B, legs } = kit(g); const six = it.t === 'dining6', tw = six ? 1.6 : 1.2, td = six ? 0.9 : 0.8; legs(tw, td, 0.72, 0.03, C.walnut(), 0.08); B(tw, 0.04, td, 0, 0.72, 0, C.oak()); const n = six ? 3 : 2; for (let i = 0; i < n; i++) { const x = -tw / 2 + (tw / n) * (i + 0.5); chair(g, x, td / 2 + 0.14, Math.PI); chair(g, x, -td / 2 - 0.14, 0); } B(tw * 0.5, 0.005, 0.3, 0, 0.76, 0, C.linen()); },
  counter(g, w, d, h, it, ctx) { const { B, Cy } = kit(g); B(w - 0.02, 0.1, d - 0.08, 0, 0, -0.03, C.black()); B(w, 0.74, d - 0.02, 0, 0.1, 0, C.cab()); for (let x = -w / 2 + 0.5; x < w / 2 - 0.1; x += 0.5) B(0.004, 0.7, 0.004, x, 0.12, d / 2 + 0.002, C.walnut()); for (let x = -w / 2 + 0.25; x < w / 2; x += 0.5) B(0.12, 0.012, 0.02, x, 0.78, d / 2 + 0.01, C.chrome());
    B(w + 0.02, 0.04, d + 0.02, 0, 0.84, 0.01, C.stone());
    const sx = -w / 2 + Math.min(0.55, w * 0.25), hx = w / 2 - 0.45; B(0.7, 0.006, 0.44, sx, 0.88, 0.02, C.steel()); B(0.62, 0.004, 0.36, sx, 0.884, 0.02, M(0x7d8389, { metalness: 0.8, roughness: 0.35 })); Cy(0.018, 0.018, 0.3, sx, 0.88, -0.19, C.chrome(), 10); B(0.03, 0.03, 0.2, sx, 1.16, -0.1, C.chrome());
    B(0.68, 0.012, 0.46, hx, 0.88, 0.02, C.black()); for (const [dx, r] of [[-0.16, 0.08], [0.16, 0.1]]) { const t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.012, 6, 24), C.steel()); t.rotation.x = Math.PI / 2; t.position.set(hx + dx, 0.9, 0.02); g.add(t); }
    // ตู้แขวนและเครื่องดูดควัน (เว้นช่วงที่ผนังด้านหลังมีหน้าต่าง)
    const free = (x0, x1) => !(ctx?.winOver?.(x0, x1));
    if (free(hx - 0.38, hx + 0.38)) { B(0.75, 0.1, 0.5, hx, 1.55, -d / 2 + 0.25, C.steel()); B(0.3, 0.6, 0.25, hx, 1.65, -d / 2 + 0.13, C.steel()); }
    for (let x = -w / 2; x < w / 2 - 0.1; x += 0.6) { const x1 = Math.min(w / 2, x + 0.6); if (x1 > hx - 0.4 && x < hx + 0.4) continue; if (!free(x, x1)) continue; B(x1 - x - 0.01, 0.7, 0.35, (x + x1) / 2, 1.5, -d / 2 + 0.175, C.cab()); B(0.1, 0.012, 0.02, (x + x1) / 2, 1.53, -d / 2 + 0.36, C.chrome()); } },
  fridge(g, w, d, h) { const { B } = kit(g); B(w, h, d - 0.04, 0, 0, -0.02, C.steel()); B(w - 0.004, 0.006, 0.004, 0, h * 0.62, d / 2 - 0.02, C.black()); for (const y of [h * 0.65, h * 0.2]) B(0.02, 0.35, 0.03, w / 2 - 0.08, y, d / 2, C.chrome()); },
  washer(g, w, d, h) { const { B } = kit(g); B(w, h, d, 0, 0, 0, C.white()); B(w - 0.04, 0.08, 0.004, 0, h - 0.11, d / 2 + 0.002, M(0xc9cdd1, { roughness: 0.4 })); const r = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.025, 8, 28), M(0xb4b9be, { metalness: 0.6, roughness: 0.3 })); r.position.set(0, 0.4, d / 2 + 0.01); g.add(r); const gl = new THREE.Mesh(new THREE.CircleGeometry(0.16, 28), C.screen()); gl.position.set(0, 0.4, d / 2 + 0.005); g.add(gl); },
  wc(g, w, d) { const { B, Cy } = kit(g); B(0.4, 0.36, 0.17, 0, 0.4, -d / 2 + 0.09, C.ceramic()); B(0.42, 0.03, 0.19, 0, 0.76, -d / 2 + 0.09, C.ceramic()); Cy(0.015, 0.015, 0.012, 0, 0.79, -d / 2 + 0.09, C.chrome()); const bowl = Cy(0.13, 0.19, 0.38, 0, 0, 0.07, C.ceramic(), 24); bowl.scale.z = 1.3; const seat = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.03, 8, 24), C.ceramic()); seat.rotation.x = Math.PI / 2; seat.scale.y = 1.25; seat.position.set(0, 0.4, 0.07); g.add(seat); B(0.36, 0.02, 0.44, 0, 0.63, -d / 2 + 0.21, C.ceramic()).rotation.x = -1.4; },
  lav(g, w, d) { const { B, Cy } = kit(g); B(w - 0.02, 0.5, d - 0.04, 0, 0.28, -0.02, C.oak()); B(w, 0.1, d, 0, 0.78, 0, C.ceramic()); const s = Cy(0.17, 0.17, 0.01, 0, 0.875, 0.03, M(0xe9ecee, { roughness: 0.2 }), 24); s.scale.z = 0.7; Cy(0.015, 0.015, 0.16, 0, 0.88, -d / 2 + 0.07, C.chrome(), 10); B(0.02, 0.02, 0.1, 0, 1.02, -d / 2 + 0.11, C.chrome()); B(w, 0.75, 0.02, 0, 1.15, -d / 2 + 0.01, C.mirror()); },
  shower(g, w, d) { const { B, Cy } = kit(g); B(w, 0.04, d, 0, 0, 0, C.ceramic()); B(w, 1.9, 0.01, 0, 0.05, d / 2 - 0.005, C.glass()); B(0.01, 1.9, d, w / 2 - 0.005, 0.05, 0, C.glass()); B(0.02, 1.9, 0.02, w / 2 - 0.01, 0.05, d / 2 - 0.01, C.chrome()); Cy(0.012, 0.012, 2.05, 0, 0, -d / 2 + 0.04, C.chrome(), 8); B(0.02, 0.02, 0.3, 0, 2.03, -d / 2 + 0.17, C.chrome()); Cy(0.11, 0.11, 0.015, 0, 2.0, -d / 2 + 0.3, C.chrome(), 24); B(0.1, 0.06, 0.04, 0, 1.05, -d / 2 + 0.04, C.chrome()); },
  altar(g, w, d) { const { B, Cy } = kit(g); B(w, 0.7, d, 0, 0, 0, C.red()); B(w + 0.02, 0.03, d + 0.02, 0, 0.7, 0, C.gold()); B(w * 0.66, 0.16, d * 0.7, 0, 0.73, -0.03, C.red()); B(w * 0.4, 0.14, d * 0.45, 0, 0.89, -0.06, C.red()); Cy(0.06, 0.03, 0.2, 0, 1.03, -0.06, C.gold(), 12); const head = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 10), C.gold()); head.position.set(0, 1.26, -0.06); g.add(head); for (const s of [-1, 1]) Cy(0.03, 0.02, 0.14, s * w * 0.28, 0.73, 0.05, C.gold(), 10); },
};
const MODEL_OF = { bed6: 'bed', bed5: 'bed', bed35: 'bed', sofa3: 'sofa', sofa2: 'sofa', dining4: 'dining', dining6: 'dining' };

function build(it, sel, ctx) {
  const g = new THREE.Group(), [w, d, h] = sizeOf(it), f = MODEL[MODEL_OF[it.t] || it.t];
  if (f) f(g, w, d, h, it, ctx);
  if (sel) g.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.emissive = new THREE.Color(0x2f6fed); o.material.emissiveIntensity = 0.45; } });
  return g;
}

// ระดับพื้นห้องที่ชิ้นวางอยู่
function floorAt(full, f, x, y) {
  const r = full.rooms.find((q) => (q.f || 1) === f && inPoly(x, y, q.poly.map((p) => pt(full, p)), 0.02));
  return r ? r.level : levelOf(full, f);
}

export function buildInterior(full, sel, { only = 0, sanitary = true } = {}) {
  const root = new THREE.Group(), I = interiorOf(full);
  const wins = {}; for (const [v, f] of eachStorey(full)) { const c = context(v); wins[f] = c.ops.filter((o) => o.o.kind === 'window').map((o) => ({ c: o.c, w: o.o.w, v: o.k.v })); }
  for (const it of I.items) {
    const f = it.f || 1; if (only && f > only) continue;
    const a = ((it.rot || 0) * Math.PI) / 180, ux = Math.cos(a), uy = Math.sin(a), bx = -Math.sin(a), by = Math.cos(a), [, d] = sizeOf(it);
    // หน้าต่างบนผนังด้านหลังของชิ้นในช่วง x0–x1 (พิกัดตามความกว้างของชิ้น)
    const winOver = (x0, x1) => (wins[f] || []).some((o) => { const rx = o.c[0] - it.at[0], ry = o.c[1] - it.at[1], back = rx * bx + ry * by, u = rx * ux + ry * uy; return Math.abs(back - d / 2 - 0.1) < 0.25 && u + o.w / 2 > x0 && u - o.w / 2 < x1; });
    const g = build(it, sel?.kind === 'furn' && sel.id === it.id, { winOver });
    g.position.copy(V(it.at[0], floorAt(full, f, it.at[0], it.at[1]), it.at[1])); g.rotation.y = a; g.userData = { kind: 'furn', id: it.id };
    root.add(g);
  }
  // สุขภัณฑ์ตามแบบสุขาภิบาล: หันหลังชิดผนังที่ใกล้ที่สุด
  if (sanitary) for (const [v, f] of eachStorey(full)) {
    if (only && f > only) continue;
    const c = context(v);
    for (const e of full.sanitary.equipment.filter((q) => (q.f || 1) === f && (q.t === 'wc' || q.t === 'lav' || q.t === 'sh'))) {
      const [x, y] = pt(full, e.at), room = c.at(x, y); if (!room || room.out) continue;
      let best = null; for (const k of c.walls) { if (k.ob) continue; const [u, n] = k.v ? [y, x] : [x, y]; if (u < k.a - 0.05 || u > k.b + 0.05) continue; const dd = Math.abs(n - k.c); if (dd < 1.0 && (!best || dd < best.dd)) best = { k, dd, side: Math.sign(n - k.c) || 1 }; }
      if (!best) continue;
      const t = e.t === 'sh' ? 'shower' : e.t, F = FURN[t], k = best.k, perp = k.c + best.side * (k.w.t / 2 + 0.02 + (e.t === 'sh' ? 0.01 : F.d / 2)), at = k.v ? [perp, y] : [x, perp];
      const rot = k.v ? (best.side > 0 ? 90 : 270) : best.side > 0 ? 180 : 0, it = { id: `san_${e.id}`, t, at, rot, f };
      if (e.t === 'sh') { // ฝักบัว: เฉพาะชุดฝักบัวบนผนัง ไม่มีฉาก
        const g = new THREE.Group(), { B, Cy } = kit(g), dd = -0.01; Cy(0.012, 0.012, 2.05, 0, 0, dd, C.chrome(), 8); B(0.02, 0.02, 0.3, 0, 2.03, dd + 0.13, C.chrome()); Cy(0.11, 0.11, 0.015, 0, 2.0, dd + 0.26, C.chrome(), 24); B(0.12, 0.07, 0.05, 0, 1.05, dd + 0.02, C.chrome());
        g.position.copy(V(at[0], room.r.level, at[1])); g.rotation.y = (rot * Math.PI) / 180; root.add(g); continue;
      }
      const g = build(it, false, {}); g.position.copy(V(at[0], room.r.level, at[1])); g.rotation.y = (rot * Math.PI) / 180; root.add(g);
    }
  }
  return root;
}
