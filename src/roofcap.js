// งานปิดรอยต่อหลังคา: ครอบสัน ครอบตะเข้สัน (ลงปูนทราย ซ้อนแผ่นจากล่างขึ้นบน) รางตะเข้โลหะ ครอบข้างปลายจั่ว และแผ่นปิดรอยต่อชนผนัง
// อ่านแนวจาก roofEdges ของแบบ จึงขยับตามเมื่อแก้หลังคา
import * as THREE from 'three';
import { pt, wallInfo, wallTop, wallBase, roofEdges, roofUnderside, roofCovers, inPoly } from './model.js';

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const len = (a) => Math.hypot(...a), unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const grad = (r) => { const t = Math.tan((r.pitch * Math.PI) / 180), s = r.rise[0] === '-' ? -t : t; return r.rise[1] === 'x' ? [s, 0] : [0, s]; };
const thick = (r) => r.thick || 0.15;

// แนวรอยต่อทั้งหมด: kind = ridge (สัน) hip (ตะเข้สัน) valley (ตะเข้ราง) verge (ปลายจั่ว) top (ขอบบนเพิง) eave (ชายคา)
// จุดเป็น [x, y, ระดับผิวบนหลังคา]
export function roofSeams(m) {
  const by = Object.fromEntries(m.roofs.map((r) => [r.id, r])), out = [], seen = new Set();
  const topAt = (r, x, y) => roofUnderside(m, r, x, y) + thick(r);
  const upper = m.rooms.filter((r) => r.f > 1).map((r) => ({ r, p: r.poly.map((q) => pt(m, q)) }));
  for (const e of roofEdges(m)) {
    const r = by[e.r], q = by[e.to], L = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]); if (L < 0.03) continue;
    const c = [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2], key = c.map((v) => v.toFixed(2)).join();
    if (q) { if (seen.has(key + (r.eaveH + q.eaveH).toFixed(1))) continue; seen.add(key + (r.eaveH + q.eaveH).toFixed(1)); }
    let w = [-(e.b[1] - e.a[1]) / L, (e.b[0] - e.a[0]) / L]; if (!roofCovers(m, r, c[0] + w[0] * 0.01, c[1] + w[1] * 0.01)) w = [-w[0], -w[1]]; // ชี้เข้าหาผืน r
    const h = topAt(r, ...c);
    if (m.roofs.some((o) => { if (o === r || o === q || !roofCovers(m, o, ...c)) return false; const u = roofUnderside(m, o, ...c); return u < h - 0.02 && u + thick(o) > h - 0.05; })) continue; // จมอยู่ในหลังคาอีกผืน
    if (upper.some((k) => h > k.r.level + 0.1 && h < k.r.level + 2.4 && inPoly(c[0], c[1], k.p, -0.05))) continue; // อยู่ในตัวบ้านชั้นบน
    const T = q && thick(q) > thick(r) ? q : r, A = [...e.a, topAt(T, ...e.a)], B = [...e.b, topAt(T, ...e.b)], flat = Math.abs(A[2] - B[2]) < 0.02 * L + 0.005;
    let kind;
    if (q) { const s = [c[0] + w[0] * 0.05, c[1] + w[1] * 0.05]; kind = roofUnderside(m, q, ...s) > roofUnderside(m, r, ...s) ? (flat ? 'ridge' : 'hip') : 'valley'; }
    else { const g = grad(r), s = g[0] * w[0] + g[1] * w[1]; kind = Math.abs(s) < 0.02 ? 'verge' : s > 0 ? 'eave' : 'top'; }
    out.push({ kind, a: A, b: B, w, r, q: q || null, tile: r.fin === 'tile' });
  }
  // ต่อช่วงที่อยู่แนวเดียวกันให้เป็นเส้นเดียว ครอบจะได้เรียงต่อเนื่อง
  const same = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 0.02;
  for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
    const s = out[i], t = out[j]; if (s.kind !== t.kind || s.tile !== t.tile || Math.abs(dot(unit(add(s.b, s.a, -1)), unit(add(t.b, t.a, -1)))) < 0.9998) continue;
    const g1 = grad(s.r), g2 = grad(t.r); if (g1[0] !== g2[0] || g1[1] !== g2[1]) { if (!s.q || !t.q) continue; const g3 = grad(t.q); if (g1[0] !== g3[0] || g1[1] !== g3[1]) continue; }
    const m1 = same(s.b, t.a) ? [s.a, t.b] : same(s.b, t.b) ? [s.a, t.a] : same(s.a, t.a) ? [s.b, t.b] : same(s.a, t.b) ? [s.b, t.a] : null;
    if (m1) { [s.a, s.b] = m1; out.splice(j, 1); i = -1; break; }
  }
  return out;
}

// ตัวเก็บสามเหลี่ยม: รวมชิ้นทั้งหมดของวัสดุเดียวกันเป็นเมชเดียว
class Tri {
  constructor() { this.p = []; }
  tri(a, b, c) { for (const q of [a, b, c]) this.p.push(q[0], q[2], -q[1]); }
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
  mesh(mat, uv) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    const n = this.p.length / 3, t = new Float32Array(n * 2); for (let i = 0; i < n; i++) { t[i * 2] = uv[0]; t[i * 2 + 1] = uv[1]; } g.setAttribute('uv', new THREE.BufferAttribute(t, 2));
    g.computeVertexNormals(); const o = new THREE.Mesh(g, mat); o.castShadow = o.receiveShadow = true; o.userData.cap = true; return o;
  }
}
// ทิศในระนาบหลังคา ตั้งฉากกับรอยต่อ ชี้ออกจากรอยต่อไปทาง w
const inPlane = (r, w, d) => { const g = grad(r), v = [w[0], w[1], g[0] * w[0] + g[1] * w[1]]; return unit(add(v, d, -dot(v, d))); };

// แผ่นครอบโค้งหนึ่งแผ่น จาก s0 ถึง s1 ตามแนว d: ปลายล่างกว้างกว่าและทับแผ่นถัดลงไป
function capTile(T, o, d, a1, a2, u, s0, s1, R, H) {
  const N = 8, ring = (s, k, lift) => Array.from({ length: N + 1 }, (_, i) => { const t = i / N, p = add(add(add(o, d, s), a1, R * k * (1 - t) ** 2), a2, R * k * t * t); return add(p, u, 2 * t * (1 - t) * H * k + lift); });
  const lo = ring(s0, 1.1, 0.012), hi = ring(s1, 0.97, 0.002), lip = ring(s0 + 0.035, 1.1, 0.012), neck = ring(s0 + 0.037, 1.03, 0.008);
  for (let i = 0; i < N; i++) { T.quad(lo[i], lo[i + 1], lip[i + 1], lip[i]); T.quad(lip[i], lip[i + 1], neck[i + 1], neck[i]); T.quad(neck[i], neck[i + 1], hi[i + 1], hi[i]); }
  const c0 = add(add(o, d, s0), u, -0.03), c1 = add(add(o, d, s1), u, -0.03);
  for (let i = 0; i < N; i++) { T.tri(lo[i + 1], lo[i], c0); T.tri(hi[i], hi[i + 1], c1); }
}

export function roofCaps(m, mats) {
  const G = new THREE.Group(), K = { tile: new Tri(), metal: new Tri(), bed: new Tri(), flash: new Tri() }, seams = roofSeams(m), ends = [];
  for (const s of seams) {
    if (s.kind === 'eave') continue;
    let { a, b } = s; if (a[2] > b[2] + 1e-4) [a, b] = [b, a]; // เริ่มจากปลายล่างขึ้นบน
    const D = add(b, a, -1), L = len(D), d = unit(D), w2 = [-s.w[0], -s.w[1]], a1 = inPlane(s.r, s.w, d);
    if (s.kind === 'valley') { // รางตะเข้: แผ่นโลหะพับ กว้างข้างละ 0.16 ขอบยกกันน้ำล้น
      const a2 = inPlane(s.q, w2, d), u = unit(add(a1, a2)), o = add(a, u, 0.006), e = add(b, u, 0.006);
      for (const k of [a1, a2]) { const p = add(o, k, 0.16), q = add(e, k, 0.16), n = add(p, u, 0.022), z = add(q, u, 0.022); K.flash.quad(o, e, q, p); K.flash.quad(p, q, z, n); K.flash.quad(n, z, add(z, k, 0.03), add(n, k, 0.03)); }
      continue;
    }
    if (s.kind === 'ridge' || s.kind === 'hip') {
      const a2 = inPlane(s.q, w2, d), u = unit(add([0, 0, 0], add(a1, a2), -1)), mt = s.tile || s.q.fin === 'tile';
      if (mt) {
        const R = 0.15, H = 0.17, n = Math.max(1, Math.round(L / 0.33)), st = L / n;
        for (let i = 0; i < n; i++) capTile(K.tile, a, d, a1, a2, u, i * st - (i ? 0.045 : 0.03), (i + 1) * st + (i === n - 1 ? 0.03 : 0), R, H);
        const o = add(add(a, u, 0.012), d, -0.02), e = add(add(b, u, 0.012), d, 0.02); // ปูนทรายอุดใต้ครอบ
        for (const k of [a1, a2]) { const p = add(o, k, 0.185), q = add(e, k, 0.185); K.bed.quad(add(o, u, 0.03), add(e, u, 0.03), q, p); K.bed.quad(p, q, add(q, u, -0.02), add(p, u, -0.02)); }
        ends.push([a, u], [b, u]);
      } else for (const k of [a1, a2]) { // ครอบแผ่นพับยาวต่อเนื่อง ปลายพับลง
        const o = add(add(a, u, 0.045), d, -0.02), e = add(add(b, u, 0.045), d, 0.02), p = add(add(o, k, 0.2), u, -0.012), q = add(add(e, k, 0.2), u, -0.012), z = [0, 0, -0.035];
        K.metal.quad(o, e, q, p); K.metal.quad(p, q, add(q, z), add(p, z)); K.metal.tri(o, p, add(add(a, d, -0.02), u, -0.02)); K.metal.tri(e, q, add(add(b, d, 0.02), u, -0.02));
      }
      continue;
    }
    // ขอบอิสระ: ชนผนัง = แผ่นปิดรอยต่อ · ไม่ชน = ครอบข้างหรือครอบขอบบน
    const c = add(a, D, 0.5), wall = m.walls.map((w) => ({ w, I: wallInfo(m, w) })).find(({ w, I }) => {
      const v = (c[0] - I.ax) * I.ux + (c[1] - I.ay) * I.uy, n = Math.abs((c[0] - I.ax) * I.nx + (c[1] - I.ay) * I.ny);
      return v > 0 && v < I.L && n < w.t / 2 + 0.15 && Math.abs(I.ux * d[1] - I.uy * d[0]) < 0.05 && wallTop(m, w, c[0], c[1]) > c[2] + 0.05 && wallBase(m, w) < c[2];
    });
    const up = [0, 0, 1];
    if (wall) {
      const { w, I } = wall, n = (c[0] - I.ax) * I.nx + (c[1] - I.ay) * I.ny, sg = Math.sign(I.nx * s.w[0] + I.ny * s.w[1]) || 1, off = Math.max(0, w.t / 2 + 0.008 - n * sg), o = add(a, a1, off), e = add(b, a1, off);
      K.flash.quad(add(o, up, 0.012), add(e, up, 0.012), add(e, up, 0.2), add(o, up, 0.2)); // ขึ้นผนัง
      K.flash.quad(add(o, up, 0.012), add(e, up, 0.012), add(add(e, a1, 0.16), up, 0.012), add(add(o, a1, 0.16), up, 0.012));
      continue;
    }
    const out = [w2[0] * 0.03, w2[1] * 0.03, 0], T = s.tile ? K.tile : K.metal, n = s.tile ? Math.max(1, Math.round(L / 0.33)) : 1, st = L / n;
    for (let i = 0; i < n; i++) { // ครอบข้างรูปตัวแอล ทับกันทีละแผ่นจากชายคาขึ้นไป
      const p = add(a, d, i * st - (i ? 0.03 : 0)), q = add(a, d, (i + 1) * st), l0 = s.tile ? 0.05 : 0.03, l1 = s.tile ? 0.03 : 0.03, dn = -0.16;
      const A = [add(add(p, a1, 0.13), up, l0 - 0.012), add(add(p, out), up, l0), add(add(p, out), up, dn)], B = [add(add(q, a1, 0.13), up, l1 - 0.012), add(add(q, out), up, l1), add(add(q, out), up, dn)];
      T.quad(A[0], A[1], B[1], B[0]); T.quad(A[1], A[2], B[2], B[1]); const b0 = add(p, up, -0.02), b1 = add(q, up, -0.02);
      T.tri(A[0], A[1], b0); T.tri(A[1], A[2], b0); T.tri(B[1], B[0], b1); T.tri(B[2], B[1], b1);
    }
  }
  if (K.tile.p.length) G.add(K.tile.mesh(mats.tile, [0.083, 0.2]));
  if (K.metal.p.length) G.add(K.metal.mesh(mats.metal, [0.2, 0.2]));
  if (K.bed.p.length) G.add(K.bed.mesh(mats.bed, [0, 0]));
  if (K.flash.p.length) G.add(K.flash.mesh(mats.flash, [0, 0]));
  // ครอบสามทาง: จุดที่สันหรือตะเข้สันมาพบกันตั้งแต่สองแนว
  const J = []; for (const [p, u] of ends) { const j = J.find((q) => Math.hypot(q.p[0] - p[0], q.p[1] - p[1], q.p[2] - p[2]) < 0.12); if (j) { j.n++; j.u = unit(add(j.u, u)); } else J.push({ p, u, n: 1 }); }
  for (const j of J) { if (j.n < 2) continue; const o = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), mats.tile); o.scale.y = 0.75; o.position.set(j.p[0], j.p[2] - 0.015, -j.p[1]); const a = o.geometry.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, 0.083, 0.2); o.castShadow = true; o.userData.cap = true; G.add(o); }
  G.userData.caps = true; return G;
}
