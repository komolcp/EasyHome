// สวนรอบบ้านในภาพ 3 มิติ: พื้นที่แต่ละชนิด รั้ว และต้นไม้แบบเรียบง่ายตามรูปทรงของแต่ละพันธุ์
import * as THREE from 'three';
import { V } from './scene3d.js';
import { PLANTS, ZONES, zones, gardenOf } from './garden.js';

const mat = new Map(), M = (c, o = {}) => { const k = `${c}|${JSON.stringify(o)}`; if (!mat.has(k)) mat.set(k, new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, ...o })); return mat.get(k); };
const GEO = { trunk: new THREE.CylinderGeometry(0.09, 0.16, 1, 7), ball: new THREE.IcosahedronGeometry(1, 1), dot: new THREE.IcosahedronGeometry(1, 0), box: new THREE.BoxGeometry(1, 1, 1), frond: new THREE.ConeGeometry(0.22, 1, 4, 1, true), post: new THREE.BoxGeometry(0.1, 1.5, 0.1) };
GEO.frond.rotateX(Math.PI / 2); GEO.frond.translate(0, 0, 0.5); GEO.frond.scale(1, 0.25, 1);
// ตัวเลขสุ่มแบบคงที่ต่อต้น ต้นเดิมจึงหน้าตาเหมือนเดิมทุกครั้ง
const rnd = (seed) => { let s = 0; for (const ch of seed) s = (s * 31 + ch.charCodeAt(0)) >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };

function plant(p, P, sel) {
  const g = new THREE.Group(), r = rnd(p.id + p.t), leaf = sel ? M(0x2f6fed, { emissive: 0x2f6fed, emissiveIntensity: 0.4 }) : M(P.leaf), mesh = (geo, m, x, y, z, sx, sy = sx, sz = sx) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.castShadow = true; o.receiveShadow = true; g.add(o); return o; };
  const s = 0.85 + r() * 0.3, H = P.h * s, D = P.d * s, bark = M(P.trunk || 0x6b4f37);
  if (P.kind === 'tree') {
    const th = H * 0.42; mesh(GEO.trunk, bark, 0, th / 2, 0, 1 + D / 6, th, 1 + D / 6);
    for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2 + r(), q = k ? D * 0.22 : 0; mesh(GEO.ball, leaf, Math.cos(a) * q, th + (H - th) * (k ? 0.42 : 0.55), Math.sin(a) * q, D * (k ? 0.32 : 0.42), (H - th) * (k ? 0.3 : 0.4), D * (k ? 0.32 : 0.42)); }
    const dots = P.flower || P.fruit; if (dots) for (let k = 0; k < 26; k++) { const a = r() * Math.PI * 2, e = r() * 1.2 - 0.2; mesh(GEO.dot, M(dots), Math.cos(a) * Math.cos(e) * D * 0.46, th + (H - th) * 0.5 + Math.sin(e) * (H - th) * 0.42, Math.sin(a) * Math.cos(e) * D * 0.46, P.fruit ? 0.09 : 0.16); }
  } else if (P.kind === 'palm' || P.kind === 'clump') {
    const n = P.kind === 'clump' ? 5 : 1;
    for (let c = 0; c < n; c++) {
      const ox = n > 1 ? (r() - 0.5) * 0.5 : 0, oz = n > 1 ? (r() - 0.5) * 0.5 : 0, h = H * (n > 1 ? 0.55 + r() * 0.45 : 1), lean = (r() - 0.5) * 0.12;
      const t = mesh(GEO.trunk, M(n > 1 ? 0xa9a23c : 0x8a7a62), ox + lean * h / 2, h / 2, oz, n > 1 ? 0.35 : 1.2, h, n > 1 ? 0.35 : 1.2); t.rotation.z = -lean;
      for (let k = 0; k < (n > 1 ? 6 : 11); k++) { const f = new THREE.Mesh(GEO.frond, leaf); f.position.set(ox + lean * h, h, oz); f.rotation.set(0.5 + r() * 0.5, (k / 11) * Math.PI * 2 + r(), 0, 'YXZ'); const L = D * (n > 1 ? 0.45 : 0.55); f.scale.set(1.6, 1, L); f.castShadow = true; g.add(f); }
    }
  } else if (P.kind === 'hedge') mesh(GEO.box, leaf, 0, H / 2, 0, P.gap * 1.15, H, D);
  else {
    mesh(GEO.ball, leaf, 0, H * 0.5, 0, D / 2, H / 2, D / 2);
    if (P.flower) for (let k = 0; k < 12; k++) { const a = r() * Math.PI * 2; mesh(GEO.dot, M(P.flower), Math.cos(a) * D * 0.44, H * (0.35 + r() * 0.5), Math.sin(a) * D * 0.44, 0.07); }
  }
  g.position.copy(V(p.at[0], 0, p.at[1]));
  g.rotation.y = r() * Math.PI * 2;
  return g;
}

// พื้นแต่ละชนิดรวมเป็นแผ่นเดียว (ต่อช่องที่อยู่ติดกันในแถวเดียวกันเป็นสี่เหลี่ยม)
function surfaces(Z) {
  const g = new THREE.Group(), by = {};
  for (let j = 0; j < Z.ny; j++) for (let i = 0; i < Z.nx; ) {
    const k = Z.cell[j * Z.nx + i]; let e = i; while (e + 1 < Z.nx && Z.cell[j * Z.nx + e + 1] === k) e++;
    if (ZONES[k]) (by[k] ||= []).push([Z.S.x0 + i * 0.25, Z.S.x0 + (e + 1) * 0.25, Z.S.y0 + j * 0.25, Z.S.y0 + (j + 1) * 0.25]);
    i = e + 1;
  }
  const lift = { lawn: 0.012, gravel: 0.014, bed: 0.016, walk: 0.03, drive: 0.035 };
  for (const [k, R] of Object.entries(by)) {
    const pos = [], h = lift[k];
    for (const [x0, x1, y0, y1] of R) { const a = V(x0, h, y0), b = V(x1, h, y0), c = V(x1, h, y1), d = V(x0, h, y1); pos.push(...a.toArray(), ...b.toArray(), ...c.toArray(), ...a.toArray(), ...c.toArray(), ...d.toArray()); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.computeVertexNormals();
    const o = new THREE.Mesh(geo, M(ZONES[k][1], { side: THREE.DoubleSide })); o.receiveShadow = true; g.add(o);
  }
  return g;
}

export function buildGarden(m, sel) {
  const g = new THREE.Group(), G0 = gardenOf(m), Z = zones(m, G0.style), S = Z.S;
  g.add(surfaces(Z));
  // รั้วโปร่งรอบที่ดิน เว้นช่องทางรถเข้าและทางเดิน
  const gate = (x, y) => Z.lanes.some((r) => x > r.x0 - 0.1 && x < r.x1 + 0.1 && y < S.y0 + 0.3), fence = M(0x8e9399, { metalness: 0.3, roughness: 0.5 });
  const run = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 2.5)); for (let k = 0; k < n; k++) { const p = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n], q = [a[0] + ((b[0] - a[0]) * (k + 1)) / n, a[1] + ((b[1] - a[1]) * (k + 1)) / n], mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; if (gate(...mid)) continue; for (const h of [0.35, 1.35]) { const rail = new THREE.Mesh(GEO.box, fence); rail.position.copy(V(mid[0], h, mid[1])); rail.scale.set(Math.abs(q[0] - p[0]) || 0.05, 0.05, Math.abs(q[1] - p[1]) || 0.05); g.add(rail); } const post = new THREE.Mesh(GEO.post, fence); post.position.copy(V(p[0], 0.75, p[1])); post.castShadow = true; g.add(post); } };
  run([S.x0, S.y0], [S.x1, S.y0]); run([S.x1, S.y0], [S.x1, S.y1]); run([S.x1, S.y1], [S.x0, S.y1]); run([S.x0, S.y1], [S.x0, S.y0]);
  for (const p of G0.plants) { const P = PLANTS[p.t]; if (P) { const o = plant(p, P, sel?.kind === 'plant' && sel.id === p.id); o.userData = { kind: 'plant', id: p.id }; g.add(o); } }
  return g;
}
