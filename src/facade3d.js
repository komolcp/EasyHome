// ผิวตกแต่งหน้าบ้านแบบสมัยใหม่: ระแนง ไม้ฝา แถบสี บัวรอบช่องเปิด แถบฐานผนัง ช่องลม กรอบจั่ว ครีบ กระบะต้นไม้ โคมผนัง
// ข้อมูลอยู่ที่ w.skin (ผิวบนผนัง) และ m.facade (ชิ้นลอย ผูกกริด x0 x1 y0 y1) · ทุกชิ้นรวมเป็นเมชเดียวต่อชนิด ให้แบบเส้นและภาพ 3 มิติทำงานเร็ว
import * as THREE from 'three';
import { pt, rectOf, rectPts, wallInfo, wallTop, levelOf, roofUnderside, roofCovers, onWall, inPoly, OUTDOOR } from './model.js';

const V = (x, h, y) => new THREE.Vector3(x, h, -y);
export const SKINS = { slat: 'ระแนงไม้แนวตั้ง', lap: 'ไม้ฝาตีซ้อนแนวนอน', paint: 'แถบสี', wood: 'แผ่นไม้เรียบ', trim: 'เสาอิง/บัว' };

// ---------- รูปช่องเปิด ----------
// เส้นรอบช่องในพิกัดผนัง (u จากขอบซ้ายช่อง, h จากขอบล่างช่อง) เรียงทวนเข็ม · o.tops = [[u,h],...] ขอบบนเอียงหรือยอดแหลม
export function openingOutline(o, w = o.w, h = o.h) {
  const top = o.tops ? [...o.tops].reverse().map(([u, v]) => [Math.min(w, u), v]) : o.peak ? [[w, h], [w / 2, h + o.peak], [0, h]] : [[w, h], [0, h]];
  return [[0, 0], [w, 0], ...top];
}
// ย่อ (d > 0) หรือขยาย (d < 0) รูปหลายเหลี่ยมนูน
export function inset(P, d) {
  const n = P.length, L = P.map((a, i) => { const b = P[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return { p: [a[0] - (dy / l) * d, a[1] + (dx / l) * d], d: [dx / l, dy / l] }; });
  return P.map((_, i) => { const a = L[(i + n - 1) % n], b = L[i], c = a.d[0] * b.d[1] - a.d[1] * b.d[0]; if (Math.abs(c) < 1e-6) return b.p; const t = ((b.p[0] - a.p[0]) * b.d[1] - (b.p[1] - a.p[1]) * b.d[0]) / c; return [a.p[0] + a.d[0] * t, a.p[1] + a.d[1] * t]; });
}
const shapeOf = (P) => new THREE.Shape(P.map(([x, y]) => new THREE.Vector2(x, y)));
export function ring(outer, inner, depth) { // กรอบหนา depth กึ่งกลางที่ z = 0
  const s = shapeOf(outer); s.holes.push(new THREE.Path(inner.map(([x, y]) => new THREE.Vector2(x, y))));
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }); g.translate(0, 0, -depth / 2); return g;
}
export const plate = (P, depth) => { const g = new THREE.ExtrudeGeometry(shapeOf(P), { depth, bevelEnabled: false }); g.translate(0, 0, -depth / 2); return g; };
// ความสูงขอบบนที่ระยะ u ของรูปช่อง
export function topOf(P, u) { let v = 0; P.forEach((a, i) => { const b = P[(i + 1) % P.length]; if (Math.abs(a[0] - b[0]) > 1e-6 && u >= Math.min(a[0], b[0]) - 1e-6 && u <= Math.max(a[0], b[0]) + 1e-6) v = Math.max(v, a[1] + ((b[1] - a[1]) * (u - a[0])) / (b[0] - a[0])); }); return v; }

// ตัวเก็บสามเหลี่ยมของวัสดุเดียวกัน
class Bag {
  constructor() { this.p = []; this.uv = []; }
  face(pts, uv) { for (let i = 1; i + 1 < pts.length; i++) for (const k of [0, i, i + 1]) { const q = pts[k]; this.p.push(q.x, q.y, q.z); this.uv.push(...(uv ? uv[k] : [0, 0])); } }
  // แท่งจากผัง 4 จุด: ระดับล่างและบนรายจุด
  prism(c, bot, top) {
    const n = c.length, B = c.map(([x, y], i) => V(x, bot[i], y)), T = c.map(([x, y], i) => V(x, top[i], y)); this.face(T, c); this.face([...B].reverse(), [...c].reverse());
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, l = Math.hypot(c[j][0] - c[i][0], c[j][1] - c[i][1]); if (l > 1e-6) this.face([B[i], B[j], T[j], T[i]], [[0, bot[i]], [l, bot[j]], [l, top[j]], [0, top[i]]]); }
  }
  get geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.computeVertexNormals(); return g; }
}

// ด้านนอกบ้านของผนังที่ระยะ u: +1 = ซ้ายของทิศผนัง, -1 = ขวา
export function outside(m, w, I, u) {
  const fl = levelOf(m, w.f), [x, y] = onWall(I, u, 0.6);
  return m.rooms.some((r) => (r.f || 1) === (w.f || 1) && r.level >= fl - 0.021 && !OUTDOOR.test(r.name) && inPoly(x, y, r.poly.map((p) => pt(m, p)), 0)) ? -1 : 1;
}

// ค่าสีจากชื่อหรือรหัสสี
export const tone = (look, c, none = '#f4f2ec') => (/^#/.test(c || '') ? c : { trim: look.trim || '#fbfbf8', case: look.case || look.trim || '#fbfbf8', accent: look.accent || '#a87443', frame: look.frame || '#2a2d30', wall: look.wallExt || none, base: look.base || '#9a9ca0', step: look.step || '#cfcac0', door: look.door || '#8a5630', soffit: look.soffit || '#a87443' }[c] || look.accent || '#a87443');

export function buildFacade(m, { add, mat, lap, R, hideRoof, only }) {
  const look = m.look || {}, bags = new Map();
  const bag = (k, c) => { const id = `${k}|${c}`; if (!bags.has(id)) bags.set(id, { k, c, b: new Bag() }); return bags.get(id).b; };
  const shade = (c, k) => `#${new THREE.Color(c).multiplyScalar(k).getHexString()}`;

  for (const w of m.walls) {
    const I = wallInfo(m, w), skins = [...(w.skin || [])]; if (I.L < 0.05) continue;
    const fl = levelOf(m, w.f), e = w.t / 2, ops = m.openings.filter((o) => o.wall === w.id);
    if (look.base && w.kind === 'ext' && (w.f || 1) === 1 && !(w.base > 0) && fl > 0.2) { skins.unshift({ u0: -e, u1: I.L + e, h0: 0, h1: fl - 0.06, k: 'paint', c: 'base', low: 1 }, { u0: -e, u1: I.L + e, h0: fl - 0.06, h1: fl, k: 'trim', c: 'case', low: 1 }); }
    if (!skins.length) continue;
    const sg = outside(m, w, I, I.L / 2), top = (u) => wallTop(m, w, I.ax + I.ux * u, I.ay + I.uy * u);
    // ช่วงความสูงที่ว่างจากช่องเปิด ณ ระยะ u
    const free = (u, h0, h1, gap) => { let F = [[h0, h1]]; for (const o of ops) {
      const a = u - o.at, v = fl + o.sill; if (a < -gap || a > o.w + gap) continue; let lo = v, hi;
      if (o.shape === 'round') { const r = o.w / 2 + gap, d = r * r - (a - o.w / 2) ** 2; if (d <= 0) continue; lo = v + o.w / 2 - Math.sqrt(d); hi = v + o.w / 2 + Math.sqrt(d); } else { hi = v + topOf(openingOutline(o), Math.max(0, Math.min(o.w, a))) + gap; lo -= gap; }
      F = F.flatMap(([p, q]) => (hi <= p || lo >= q ? [[p, q]] : [[p, lo], [hi, q]].filter((s) => s[1] - s[0] > 0.01))); } return F; };
    const seg = (B, u0, u1, h0, hA, hB, n0, n1) => B.prism([onWall(I, u0, sg * n0), onWall(I, u1, sg * n0), onWall(I, u1, sg * n1), onWall(I, u0, sg * n1)][sg > 0 ? 'slice' : 'reverse'](), [h0, h0, h0, h0], sg > 0 ? [hA, hB, hB, hA] : [hA, hB, hB, hA]);
    const cover = (B, s, u0, u1, h0, h1, n0, n1, gap) => { // ปูเต็มพื้นที่ เว้นช่องเปิด ตัดตามหลังคา
      const cut = new Set([u0, u1]), inr = (u) => { if (u > u0 + 0.004 && u < u1 - 0.004) cut.add(u); };
      for (const o of ops) { if (o.shape === 'round') for (let k = 0; k <= 24; k++) inr(o.at + o.w / 2 - (o.w / 2 + gap) * Math.cos((Math.PI * k) / 24)); else { inr(o.at - gap); inr(o.at + o.w + gap); for (const [u] of openingOutline(o)) inr(o.at + u); } }
      const N = Math.max(1, Math.ceil((u1 - u0) / 0.05)); let p = top(u0 + 1e-3), slope = null; // จุดหักของแนวหลังคา
      for (let k = 1; k <= N; k++) { const u = u0 + ((u1 - u0) * k) / N, t = top(Math.min(u, u1 - 1e-3)), q = (t - p) / ((u1 - u0) / N); if (slope !== null && Math.abs(q - slope) > 0.02) inr(u - (u1 - u0) / N); slope = q; p = t; }
      const U = [...cut].sort((a, b) => a - b);
      for (let i = 0; i + 1 < U.length; i++) {
        const a = U[i], b = U[i + 1], tA = top(a + 1e-3), tB = top(b - 1e-3), roof = h1 === 'roof', H = roof ? Math.max(tA, tB) : h1;
        for (const [lo, hi] of free((a + b) / 2, h0, H, gap)) { const cap = (t) => Math.max(lo, Math.min(hi, t)); seg(B, a, b, lo, cap(tA), cap(tB), n0, n1); }
      }
    };
    for (const s of skins) {
      const u0 = s.u0 ?? -e, u1 = s.u1 ?? I.L + e, h0 = s.h0 ?? fl, h1 = s.h1 ?? 'roof', c = tone(look, s.c || 'accent', '#f4f2ec'), cas = s.low ? 0 : 0.02;
      if (s.k === 'lap') cover(bag('lap', c), s, u0, u1, h0, h1, e - 0.01, e + 0.022, cas);
      else if (s.k === 'wood' || s.k === 'paint') cover(bag('flat', c), s, u0, u1, h0, h1, e - 0.01, e + (s.low ? 0.016 : 0.012), cas);
      else if (s.k === 'trim') cover(bag('flat', c), s, u0, u1, h0, h1, e - 0.01, e + 0.045, cas);
      else { // ระแนงแนวตั้ง 6 ซม. เว้นร่อง 4 ซม. บนแผ่นรองสีเข้ม
        cover(bag('flat', shade(c, 0.42)), s, u0, u1, h0, h1, e - 0.01, e + 0.008, cas);
        const B = bag('flat', c), n = Math.max(1, Math.round((u1 - u0) / (s.gap || 0.1))), st = (u1 - u0) / n, bw = st * 0.6;
        for (let i = 0; i < n; i++) { const a = u0 + st * i + (st - bw) / 2, b = a + bw, tA = top(a), tB = top(b), H = h1 === 'roof' ? Math.max(tA, tB) : h1; for (const [lo, hi] of free((a + b) / 2, h0, H, 0.02)) { const cap = (t) => Math.max(lo, Math.min(hi, t)); seg(B, a, b, lo, cap(tA), cap(tB), e, e + 0.045); } }
      }
    }
  }

  // ---------- ชิ้นลอย ----------
  const under = (x, y, h) => { let v = Infinity; for (const r of m.roofs) if (roofCovers(m, r, x, y)) v = Math.min(v, roofUnderside(m, r, x, y)); return v < Infinity ? v : h; };
  const tuft = [], bloom = [];
  for (const f of m.facade || []) {
    const b = rectOf(m, f), h0 = f.h0 ?? 0, c = tone(look, f.c || 'case'), cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, dx = b.x1 - b.x0, dy = b.y1 - b.y0; if (only && h0 > levelOf(m, only) + 1.5) continue;
    const roof = f.h1 === 'roof', tall = (p) => (roof ? under(p[0], p[1], 3) + 0.02 : f.h1), block = (B, q, lo) => { const P = rectPts(q), m2 = rectPts({ x0: q.x0 + 1e-3, x1: q.x1 - 1e-3, y0: q.y0 + 1e-3, y1: q.y1 - 1e-3 }); B.prism(P, P.map(() => lo ?? h0), m2.map(tall)); };
    if (f.t === 'box') { // กล่องทั่วไป: ขากรอบจั่ว เสา แผ่นพื้นยื่น · หลังคาหักสันกลางกล่อง: แบ่งครึ่ง
      if (roof && dx > 0.5) { const n = Math.ceil(dx / 0.1); for (let i = 0; i < n; i++) block(bag('flat', c), { ...b, x0: b.x0 + (dx * i) / n, x1: b.x0 + (dx * (i + 1)) / n }); } else block(bag('flat', c), b);
    } else if (f.t === 'fin') { // ครีบตั้งเรียงกัน
      const n = f.n || 4, x = dx >= dy, bw = f.b || 0.06; for (let i = 0; i < n; i++) { const q = x ? { ...b, x0: b.x0 + ((dx - bw) * i) / Math.max(1, n - 1) } : { ...b, y0: b.y0 + ((dy - bw) * i) / Math.max(1, n - 1) }; if (x) q.x1 = q.x0 + bw; else q.y1 = q.y0 + bw; block(bag('flat', c), q); }
    } else if (f.t === 'screen') { // ผนังช่องลม: บล็อกรูสี่เหลี่ยม
      const x = dx >= dy, L = x ? dx : dy, t = Math.max(0.06, x ? dy : dx), st = f.gap || 0.2, sh = new THREE.Shape(), at = (u) => (x ? [b.x0 + u, cy] : [cx, b.y0 + u]), tp = (u) => tall(at(Math.max(0.005, Math.min(L - 0.005, u)))), N = roof ? 24 : 1;
      sh.moveTo(0, h0); sh.lineTo(L, h0); for (let i = N; i >= 0; i--) sh.lineTo((L * i) / N, tp((L * i) / N)); sh.closePath();
      const nx = Math.max(1, Math.round(L / st)), sx = L / nx, r = 0.28; for (let i = 0; i < nx; i++) for (let h = h0 + (f.solid ?? 0.1); h + st < Math.min(tp(sx * i), tp(sx * (i + 1))) - 0.03; h += st) { const p = new THREE.Path(), a = sx * (i + r), d = sx * (i + 1 - r), q = h + st * r, z = h + st * (1 - r); p.moveTo(a, q); p.lineTo(d, q); p.lineTo(d, z); p.lineTo(a, z); p.closePath(); sh.holes.push(p); }
      const g = new THREE.ExtrudeGeometry(sh, { depth: t, bevelEnabled: false }); g.translate(0, 0, -t / 2); if (!x) g.rotateY(Math.PI / 2); g.translate(x ? b.x0 : cx, 0, x ? -cy : -b.y0);
      add(new THREE.Mesh(g, mat(c)));
    } else if (f.t === 'planter') { // กระบะต้นไม้: ขอบปูน ดิน และพุ่มเตี้ย
      const B = bag('flat', c), t = 0.08, H = f.h1; for (const q of [{ ...b, y1: b.y0 + t }, { ...b, y0: b.y1 - t }, { ...b, x1: b.x0 + t, y0: b.y0 + t, y1: b.y1 - t }, { ...b, x0: b.x1 - t, y0: b.y0 + t, y1: b.y1 - t }]) block(B, q);
      bag('flat', '#5a4633').prism(rectPts({ x0: b.x0 + t, x1: b.x1 - t, y0: b.y0 + t, y1: b.y1 - t }), [h0, h0, h0, h0], Array(4).fill(H - 0.05));
      const nx = Math.max(1, Math.round((dx - 2 * t) / 0.12)), ny = Math.max(1, Math.round((dy - 2 * t) / 0.13)); for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const k = ((i * 7 + j * 13) % 10) / 10, p = [b.x0 + t + ((dx - 2 * t) * (i + 0.5)) / nx + (k - 0.5) * 0.04, b.y0 + t + ((dy - 2 * t) * (j + 0.5)) / ny, H - 0.06, 0.2 + k * 0.12]; tuft.push(p); if (f.flower && k > 0.25) bloom.push([p[0], p[1], p[2] + p[3] * 0.62, p[3] * 0.62, f.flower]); }
    } else if (f.t === 'pot') { // กระถางพร้อมพุ่มกลม
      const o = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.12, 0.38, 20), mat(c)); o.position.copy(V(cx, h0 + 0.19, cy)); add(o);
      const g = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.2, 2), mat('#3f7a34'), 3), M4 = new THREE.Matrix4(); [[0, 0.5, 1], [0.03, 0.68, 0.85], [-0.02, 0.84, 0.55]].forEach(([a, h, k], i) => g.setMatrixAt(i, M4.makeScale(k, k, k).setPosition(cx + a, h0 + h, -cy))); add(g);
    } else if (f.t === 'lamp') { // โคมผนังทรงกระบอกดำ
      const k = f.h1; bag('flat', '#26282a').prism(rectPts({ x0: cx - 0.05, x1: cx + 0.05, y0: cy - 0.05, y1: cy + 0.05 }), Array(4).fill(k - 0.13), Array(4).fill(k + 0.13));
      if (R) { const o = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.01, 0.075), R.bulb); o.position.copy(V(cx, k - 0.136, cy)); add(o, false); }
    } else if (f.t === 'down') { const o = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.014, 20), R ? R.bulb : mat('#fffbe8')); o.position.copy(V(cx, f.h1 - 0.012, cy)); add(o, false); }
  }
  for (const { k, c, b } of bags.values()) if (b.p.length) add(new THREE.Mesh(b.geo, k === 'lap' ? lap(c) : mat(c)));
  const inst = (L, geo, color, set) => { if (!L.length) return; const o = new THREE.InstancedMesh(geo, mat(color), L.length), M4 = new THREE.Matrix4(); L.forEach((p, i) => { M4.makeScale(1, p[3], 1).setPosition(p[0], p[2] + p[3] / 2, -p[1]); o.setMatrixAt(i, M4); }); add(o); };
  inst(tuft, new THREE.ConeGeometry(0.075, 1, 6), '#4e8a3a'); for (const c of new Set(bloom.map((p) => p[4]))) inst(bloom.filter((p) => p[4] === c), new THREE.ConeGeometry(0.035, 1, 6), c);
}

// บัวรอบช่องเปิด (o.trim = true หรือสี) ด้านนอกผนัง: กรอบกว้าง 10 ซม. มีธรณีล่างยื่น · พิกัดกลุ่ม: จุดกำเนิดที่ขอบล่างซ้ายของช่อง
export function casing(o, z, mt) {
  const g = new THREE.Group(), put = (geo) => { const q = new THREE.Mesh(geo, mt); q.position.z = z; q.castShadow = q.receiveShadow = true; g.add(q); };
  if (o.shape === 'round') { const t = new THREE.TorusGeometry(o.w / 2 + 0.05, 0.075, 12, 48); t.scale(1, 1, 0.7); t.translate(o.w / 2, o.w / 2, 0); put(t); return g; }
  const P = openingOutline(o), foot = o.sill > 0.15, Q = inset(P, -0.11); if (!foot) Q[0][1] = Q[1][1] = 0;
  put(plate([...Q.slice(1), Q[0], P[0], ...P.slice(1).reverse()], 0.05)); // แถบรอบช่อง เปิดด้านล่าง
  if (foot) { const s = new THREE.BoxGeometry(o.w + 0.36, 0.1, 0.1); s.translate(o.w / 2, -0.09, 0); put(s); }
  if (!o.tops && !o.peak) { const s = new THREE.BoxGeometry(o.w + 0.12, 0.06, 0.05); s.translate(o.w / 2, o.h + 0.14, 0); put(s); }
  return g;
}
