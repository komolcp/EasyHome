// ข้อมูลแบบบ้าน (หน่วย: เมตร, ระดับ ±0.00 = ระดับถนน)
// ทุกพิกัดผูกกับเส้นกริด: { g: 'ชื่อกริด', o: ระยะเยื้องจากกริด }
// ย้ายกริดเมื่อไร ผนัง ห้อง หลังคา ฯลฯ ที่ผูกกับกริดนั้นจะเลื่อนตามทั้งหมด

import { systemRefs } from './engineering.js';

export const R = (g, o = 0) => ({ g, o });
export const P = (gx, ox, gy, oy) => [R(gx, ox), R(gy, oy)];

export const clone = (o) => JSON.parse(JSON.stringify(o));
export const round = (v, d = 2) => Math.round(v * 10 ** d) / 10 ** d;
export const snap = (v, s = 0.05) => Math.round(Math.round(v / s) * s * 1000) / 1000;
export const fmt = (v) => (+v).toFixed(2);
export const fmtL = (v) => (Math.abs(v * 100 - Math.round(v * 100)) > 0.04 ? (+v).toFixed(3) : (+v).toFixed(2)); // ระยะที่ละเอียดถึงมิลลิเมตรแสดง 3 ตำแหน่ง

export function gridPos(m, axis, id) {
  const g = m.grids[axis].find((g) => g.id === id);
  return g ? g.pos : 0;
}
export const rx = (m, r) => (typeof r === 'number' ? r : gridPos(m, 'x', r.g) + (r.o || 0));
export const ry = (m, r) => (typeof r === 'number' ? r : gridPos(m, 'y', r.g) + (r.o || 0));
export const pt = (m, p) => [rx(m, p[0]), ry(m, p[1])];

// ---------- หลายชั้น ----------
// m.upper = [{ f: 2, level: 3.75 }] · ของที่อยู่ชั้นบนมี f: 2 (ไม่มี f = ชั้นล่าง) · บ้านชั้นเดียวไม่มี m.upper
export const storeys = (m) => [1, ...(m.upper || []).map((u) => u.f)];
export const levelOf = (m, f = 1) => (f > 1 ? (m.upper || []).find((u) => u.f === f)?.level ?? m.floorLevel : m.floorLevel);
export const SLAB = 0.1; // ความหนาพื้นชั้นบนโดยประมาณ ใช้หาท้องพื้น
const nextLevel = (m, f) => (m.upper || []).filter((u) => u.f > f).map((u) => u.level)[0];
// มุมมองรายชั้น: โมเดลที่มีเฉพาะของชั้นนั้น ใช้กับฟังก์ชันที่คิดทีละชั้น (แปลน ตรวจแบบ เติมงานระบบ)
export function storeyView(m, f = 1) {
  if (!m.upper?.length) return m;
  const level = levelOf(m, f), next = nextLevel(m, f), in1 = (o) => (o.f || 1) === f, top = !next, s = m.structure, e = m.elec, w = m.sanitary, h = m.hvac;
  const ids = new Set(e.devices.filter(in1).map((d) => d.id)), walls = m.walls.filter((q) => in1(q) || ((q.f || 1) < f && (q.top ?? 0) > level + 1)), wid = new Set(walls.map((q) => q.id));
  const low = (r) => next !== undefined && r.eaveH < next + 0.5;
  return {
    ...m, storey: f, full: m, upper: undefined, floorLevel: level, raised: m.raised || f > 1, defaultWallTop: next === undefined ? m.defaultWallTop : next - SLAB, underlay: f === 1 ? m.underlay : undefined,
    walls, openings: m.openings.filter((o) => wid.has(o.wall)), rooms: m.rooms.filter(in1), roofs: m.roofs.filter((r) => (top ? r.eaveH > level + 0.5 : low(r) && r.eaveH > level + 0.5)), slabs: m.slabs.filter(in1), railings: m.railings.filter(in1),
    stairs: (m.stairs || []).filter((q) => (q.f || 1) === f || (q.h1 > level - 1.6 && q.h1 < level + 0.1 && f > 1)), ramps: f === 1 ? m.ramps : [], columns: f === 1 ? m.columns : [], porchFrames: f === 1 ? m.porchFrames : [], ...(m.facade ? { facade: f === 1 ? m.facade : [] } : {}),
    structure: { ...s, footings: f === 1 ? s.footings : [], posts: s.posts.filter((p) => p.top > level + 0.5 && (p.base === undefined ? f === 1 || p.top > level + 0.5 : p.base < level + 0.5)), beams: s.beams.filter((b) => (b.level === 'roof' ? top : in1(b))), panels: s.panels.filter((p) => (p.roof ? top : in1(p))), ties: top ? s.ties : [], rafters: top ? s.rafters : [] },
    elec: { ...e, devices: e.devices.filter(in1), links: e.links.filter(([a, b]) => ids.has(a) && ids.has(b)) },
    sanitary: { ...w, equipment: w.equipment.filter(in1), pipes: w.pipes.filter((p) => in1(p) || p.riser), gutters: f === 1 ? w.gutters : [] }, hvac: { ...h, units: h.units.filter(in1), lines: h.lines.filter(in1) },
  };
}
// มุมมองทุกชั้น [[มุมมอง, ชั้น], ...]
export const eachStorey = (m) => storeys(m).map((f) => [storeyView(m, f), f]);

export function wallInfo(m, w) {
  const [ax, ay] = pt(m, w.a);
  const [bx, by] = pt(m, w.b);
  const dx = bx - ax, dy = by - ay;
  const L = Math.hypot(dx, dy) || 1e-9;
  return { ax, ay, bx, by, L, ux: dx / L, uy: dy / L, nx: -dy / L, ny: dx / L };
}
export const wallSpot = (m, w) => [...pt(m, w.a), ...pt(m, w.b)].map((v) => v.toFixed(2)).join(' ');
// เสาทุกต้นของบ้านจากแบบโครงสร้าง (ค.ส.ล. ไม้ เหล็ก) สำหรับแปลนและภาพสถาปัตย์
// steel = ชิ้นส่วนไม้/เหล็กจาก roofSteel · mat: conc | wood | steel · inWall = อยู่ในแนวผนังของมุมมองนี้
export function allPosts(m, { COLUMNS, STEEL } = {}, steel = []) {
  const W = m.walls.map((w) => ({ I: wallInfo(m, w), w, t: w.t || 0.1 })), top = Math.max(m.floorLevel || 0, ...(m.upper || []).map((u) => u.level)), out = [];
  const put = (id, x, y, b, h, base, hi, mat) => {
    const s = Math.max(b, h), hit = W.find(({ I, t }) => { const u = (x - I.ax) * I.ux + (y - I.ay) * I.uy, n = Math.abs((x - I.ax) * I.nx + (y - I.ay) * I.ny); return u > -(t + s) / 2 && u < I.L + (t + s) / 2 && n < (t + s) / 2 - 0.02; });
    const inOp = hit && m.openings.some((o) => { if (o.wall !== hit.w.id) return false; const u = (x - hit.I.ax) * hit.I.ux + (y - hit.I.ay) * hit.I.uy; return u > o.at + 0.02 && u < o.at + o.w - 0.02; });
    out.push({ id, x, y, b, h, base, top: hi, mat, inWall: !!hit, inOp: !!inOp });
  };
  for (const p of m.structure?.posts || []) { const C = COLUMNS?.[p.type]; if (C) put(p.id, ...pt(m, p.at), C.b, C.h, p.base ?? -0.1, p.top, 'conc'); }
  steel.forEach((t, i) => { const S = STEEL?.[t.type]; if (S?.draw !== 'post') return; const lo = Math.min(t.a[2], t.b[2]); if (lo > top + 1.2) return; put('cp' + (i + 1), t.a[0], t.a[1], S.b, S.h, lo, Math.max(t.a[2], t.b[2]), /ไม้/.test(S.name || '') ? 'wood' : 'steel'); }); // ดั้งในโครงหลังคาไม่นับเป็นเสา
  return out;
}
// เสาที่เห็นในแปลนของชั้นนี้: สูงพ้นพื้นห้อง (ตอม่อใต้พื้นไม่นับ) และโคนไม่อยู่เหนือระดับตัดแปลน
export function planPosts(m, c, steel) {
  const fl = m.floorLevel || 0, seen = [];
  return allPosts(m, c, steel).filter((p) => { if (p.top < fl + 1.2 || p.base > fl + 1.2 || p.inOp || seen.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 0.03 && q.b >= p.b)) return false; seen.push(p); return true; });
}
// จุดบนผนัง: u = ระยะตามแนวผนังจากจุดเริ่ม, n = ระยะตั้งฉาก (ไปทางซ้ายของทิศผนัง)
// พื้นที่ช่องเปิด (ตร.ม.): ช่องกลม = วงกลม, ยอดโค้ง = สี่เหลี่ยม + ครึ่งวงกลมกว้างเท่าช่อง
export const opArea = (o) => (o.tops ? polyArea([[0, 0], [o.w, 0], ...[...o.tops].reverse()]) : o.shape === 'round' ? (Math.PI / 4) * o.w * o.w : o.shape === 'arch' ? o.w * (o.h - o.w / 2) + (Math.PI / 8) * o.w * o.w : o.w * o.h);
export const onWall = (I, u, n = 0) => [I.ax + I.ux * u + I.nx * n, I.ay + I.uy * u + I.ny * n];

export function polyArea(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length];
    a += x1 * y2 - x2 * y1;
  }
  return Math.abs(a) / 2;
}
export function polyCenter(pts) {
  let A = 0, cx = 0, cy = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length];
    const f = x1 * y2 - x2 * y1;
    A += f; cx += (x1 + x2) * f; cy += (y1 + y2) * f;
  }
  if (Math.abs(A) < 1e-9) return pts[0];
  return [cx / (3 * A), cy / (3 * A)];
}
function segDist(x, y, [x1, y1], [x2, y2]) {
  const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy || 1e-12;
  const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / l2));
  return Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
}
export function inPoly(x, y, pts, tol = 0.01) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    if (segDist(x, y, pts[i], pts[j]) <= tol) return true;
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export const rectOf = (m, o) => {
  const x0 = rx(m, o.x0), x1 = rx(m, o.x1), y0 = ry(m, o.y0), y1 = ry(m, o.y1);
  return { x0: Math.min(x0, x1), x1: Math.max(x0, x1), y0: Math.min(y0, y1), y1: Math.max(y0, y1) };
};
export const rectPts = (b) => [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]];

// ความสูงใต้หลังคา ณ จุด (x,y)
export function roofUnderside(m, roof, x, y) {
  const t = Math.tan((roof.pitch * Math.PI) / 180);
  let s;
  if (roof.rise === '+x') s = x - rx(m, roof.eaveRef);
  else if (roof.rise === '-x') s = rx(m, roof.eaveRef) - x;
  else if (roof.rise === '+y') s = y - ry(m, roof.eaveRef);
  else s = ry(m, roof.eaveRef) - y;
  return roof.eaveH + s * t;
}
// ยอดผนัง ณ จุด (x,y): ผนังภายนอกขึ้นถึงใต้หลังคาที่สูงที่สุด (ปิดช่องระหว่างหลังคาสองชั้น)
// ผนังภายในหยุดที่ใต้หลังคาที่ต่ำที่สุด (ไม่ทะลุหลังคา) · ไม่มีหลังคาคลุม ใช้ความสูงตั้งต้น
// ผนังทั่วไปจบใต้หลังคาผืนล่าง · ผนังที่มี base (ตั้งบนอะเส) ขึ้นไปถึงผืนบน
export function wallTopAt(m, x, y, highest = false) {
  const hs = [];
  for (const r of m.roofs) if (roofCovers(m, r, x, y)) hs.push(roofUnderside(m, r, x, y));
  if (!hs.length) return m.defaultWallTop;
  return highest ? Math.max(...hs) : Math.min(...hs);
}
// ยอดผนังของผนัง w: ผนังภายในบางผืนหยุดที่ระดับฝ้า (w.top)
export function wallTop(m, w, x, y) {
  if (!m.upper?.length) return m.storey ? w.top > m.defaultWallTop + 0.5 ? w.top : Math.min(wallTopAt(m, x, y), m.storey > 1 || w.top === undefined ? Infinity : w.top) : Math.min(wallTopAt(m, x, y, !!w.base), w.top ?? Infinity);
  const f = w.f || 1, lv = levelOf(m, f), next = nextLevel(m, f);
  if (w.top !== undefined) return w.top; // ผนังที่ระบุยอดเอง เช่น ผนังโถงบันไดสูงสองชั้น
  const under = (tol) => m.roofs.filter((r) => r.eaveH > lv + 0.5 && roofCovers(m, r, x, y, tol)).map((r) => roofUnderside(m, r, x, y));
  let hs = under(); if (!hs.length && next === undefined) hs = under(0.2); // หัวผนังพ้นแนวชายคาเล็กน้อย: หยุดใต้ชายคา ไม่โผล่เหนือกระเบื้อง
  const cap = next === undefined || (w.base && hs.length) ? (hs.length ? Infinity : m.defaultWallTop) : next - SLAB;
  return Math.min(cap, ...hs);
}
// ฐานผนัง: บ้านยกพื้นเริ่มที่ระดับพื้นภายใน · บ้านติดดินเริ่มที่ ±0.00
export const wallBase = (m, w) => w.base || (w.f > 1 ? levelOf(m, w.f) - (m.storey ? 0.02 : SLAB) : m.raised && !(m.storey > 1) ? m.floorLevel - 0.02 : 0);

// ---------- หลังคาหลายผืนต่อกัน (จั่ว ปั้นหยา ตะเข้ราง) ----------
// r.pieces = [[ [ก, ข], ... ], ...]: ผืนนี้ปรากฏตรงที่ระนาบ ก ไม่สูงกว่าระนาบ ข ครบทุกคู่ (ของชิ้นใดชิ้นหนึ่ง)
// จั่ว = แต่ละผืนต่ำกว่าผืนตรงข้าม · ปั้นหยา = ต่ำกว่าทุกผืน · ตะเข้ราง = สลับด้าน
// เส้นสัน ตะเข้สัน ตะเข้รางจึงคำนวณใหม่เองเมื่อย้ายกริดหรือเปลี่ยนความลาด
// เงื่อนไขแบบ [ก, ข, e] = ก ต่ำกว่า ข อย่างน้อย e (กันผืนที่ระนาบเดียวกันซ้อนกัน)
// เงื่อนไขแบบ { e: 'x0', r: ข, o: 1 } = อยู่นอก (o=1) หรือใน (o=0) ขอบนั้นของผืน ข
const planeGap = (m, c, x, y) => {
  if (!Array.isArray(c)) {
    const r = m.roofs.find((q) => q.id === c.r); if (!r) return -1;
    const d = (c.e[0] === 'x' ? x : y) - rectOf(m, r)[c.e], lo = c.e[1] === '0'; // d<0 = นอกขอบล่าง
    return (lo ? d : -d) * (c.o ? 1 : -1);
  }
  const [a, b, e = 0] = c;
  const A = m.roofs.find((r) => r.id === a), B = m.roofs.find((r) => r.id === b);
  return A && B ? roofUnderside(m, A, x, y) - roofUnderside(m, B, x, y) + e : -1;
};
export function roofCovers(m, r, x, y, tol = 1e-6) {
  const b = rectOf(m, r);
  if (x < b.x0 - tol || x > b.x1 + tol || y < b.y0 - tol || y > b.y1 + tol) return false;
  return !r.pieces || r.pieces.some((p) => p.every((c) => planeGap(m, c, x, y) <= tol));
}
function clipPoly(pts, f) { // เก็บด้านที่ f(x,y) <= 0 (f เป็นเชิงเส้น)
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], fa = f(a), fb = f(b);
    if (fa <= 1e-9) out.push(a);
    if ((fa < -1e-9 && fb > 1e-9) || (fa > 1e-9 && fb < -1e-9)) { const t = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return out.filter((p, i) => { const q = out[(i + 1) % out.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-6; });
}
// รูปหลายเหลี่ยมในแปลนของหลังคาหนึ่งผืน (ผืนสี่เหลี่ยมธรรมดาได้ 1 รูป)
export function roofPolys(m, r) {
  const base = rectPts(rectOf(m, r));
  if (!r.pieces) return [base];
  return r.pieces.map((cs) => cs.reduce((p, c) => (p.length < 3 ? p : clipPoly(p, ([x, y]) => planeGap(m, c, x, y))), base)).filter((p) => p.length >= 3 && polyArea(p) > 0.001);
}
// ขอบจริงของหลังคา (ตัดรอยต่อระหว่างรูปย่อยของผืนเดียวกันออก) · to = ผืนที่ต่อกันตรงขอบนั้น (สัน/ตะเฆ่)
export function roofEdges(m) {
  const same = (a, b) => a.rise === b.rise && a.pitch === b.pitch; // เรียกเฉพาะเมื่อความสูงตรงกัน ทิศและลาดเท่ากันจึงเป็นระนาบเดียวกัน
  const all = m.roofs.map((r) => [r, roofPolys(m, r)]), V = all.flatMap(([, ps]) => ps.flat()), out = [];
  for (const [r, ps] of all) for (const P of ps) {
    const s = P.reduce((a, p, i) => { const q = P[(i + 1) % P.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0) > 0 ? 1 : -1;
    P.forEach((a, i) => {
      const b = P[(i + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-3) return;
      const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], at = (t) => [a[0] + u[0] * t, a[1] + u[1] * t];
      const ts = [0, L, ...V.filter((v) => Math.abs((v[0] - a[0]) * u[1] - (v[1] - a[1]) * u[0]) < 1e-3).map((v) => (v[0] - a[0]) * u[0] + (v[1] - a[1]) * u[1]).filter((t) => t > 0.01 && t < L - 0.01)].sort((x, y) => x - y);
      for (let k = 1; k < ts.length; k++) {
        if (ts[k] - ts[k - 1] < 0.01) continue;
        const c = at((ts[k] + ts[k - 1]) / 2), o = [c[0] + u[1] * s * 0.005, c[1] - u[0] * s * 0.005];
        if (roofCovers(m, r, ...o)) continue;
        const h = roofUnderside(m, r, ...c), to = m.roofs.find((q) => q !== r && roofCovers(m, q, ...o) && Math.abs(roofUnderside(m, q, ...c) - h) < 0.02);
        if (to && same(r, to)) continue; // ระนาบเดียวกันของหลังคาคนละชุด ไม่ใช่สันหรือตะเฆ่
        out.push({ r: r.id, to: to?.id, a: at(ts[k - 1]), b: at(ts[k]) });
      }
    });
  }
  return out;
}
export const roofArea = (m, r) => roofPolys(m, r).reduce((a, p) => a + polyArea(p), 0) / Math.cos((r.pitch * Math.PI) / 180);

// ห้องที่อยู่นอกตัวบ้าน (ไม่มีฝ้า ไม่นับเป็นห้องภายใน)
export const OUTDOOR = /เฉลียง|ซักล้าง|ระเบียง/;
export function rampHeight(m, rp, x, y) {
  const b = rectOf(m, rp);
  if (x < b.x0 - 0.01 || x > b.x1 + 0.01 || y < b.y0 - 0.01 || y > b.y1 + 0.01) return null;
  const ax = rx(m, rp.x0), bx = rx(m, rp.x1);
  const t = Math.max(0, Math.min(1, (x - ax) / (bx - ax || 1e-9)));
  return rp.h0 + (rp.h1 - rp.h0) * t;
}
// ระดับพื้น ณ จุด (x,y)
export function groundAt(m, x, y, f = 1, cap = Infinity) { // cap: ไม่นับพื้นที่สูงกว่านี้ เช่น กันสาดหรือหลังคา ค.ส.ล. เหนือระเบียง
  let h = f > 1 ? levelOf(m, f) - 0.1 : 0; const in1 = (o) => m.storey || (o.f || 1) === f;
  for (const r of m.rooms) if (in1(r) && r.level <= cap && inPoly(x, y, r.poly.map((p) => pt(m, p)))) h = Math.max(h, r.level);
  for (const s of [...m.slabs.filter(in1), ...(m.stairs || []).filter(in1).flatMap((t) => stairTreads(m, t))]) {
    if (s.top > cap) continue;
    const b = s.x0.g ? rectOf(m, s) : s;
    if (x >= b.x0 - 0.01 && x <= b.x1 + 0.01 && y >= b.y0 - 0.01 && y <= b.y1 + 0.01) h = Math.max(h, s.top);
  }
  for (const rp of m.ramps) {
    const v = rampHeight(m, rp, x, y);
    if (v !== null) h = Math.max(h, v);
  }
  return h;
}

// บันได: ขั้นบันไดจากระดับบน (h1 ที่ yTop) ลงไปถึงระดับล่าง (h0) ตามแกน y · n = จำนวนลูกตั้ง
export function stairTreads(m, s) {
  if (s.axis === 'x') { // บันไดที่วิ่งตามแกน x: xTop = ขอบบน
    const y0 = ry(m, s.y0), y1 = ry(m, s.y1), x = rx(m, s.xTop), rise = (s.h1 - s.h0) / s.n;
    return Array.from({ length: s.n - 1 }, (_, i) => { const a = x + s.dir * s.going * i, b = a + s.dir * s.going; return { x0: Math.min(a, b), x1: Math.max(a, b), y0, y1, top: s.h1 - rise * (i + 1) }; });
  }
  const x0 = rx(m, s.x0), x1 = rx(m, s.x1), y = ry(m, s.yTop), rise = (s.h1 - s.h0) / s.n, d = s.dir;
  return Array.from({ length: s.n - 1 }, (_, i) => { const a = y + d * s.going * i, b = a + d * s.going; return { x0, x1, y0: Math.min(a, b), y1: Math.max(a, b), top: s.h1 - rise * (i + 1) }; });
}

// รายการพิกัดทั้งหมดที่ผูกกับแกน x หรือ y (ใช้ตอนย้ายแนวผนังให้ทุกอย่างที่อยู่แนวเดียวกันเลื่อนตาม)
export function refsOnAxis(m, axis) {
  const out = [];
  const i = axis === 'x' ? 0 : 1;
  const addP = (p) => out.push(p[i]);
  m.walls.forEach((w) => { addP(w.a); addP(w.b); });
  m.rooms.forEach((r) => r.poly.forEach(addP));
  m.columns.forEach((c) => addP(c.at));
  m.railings.forEach((r) => r.pts.forEach(addP));
  const keys = axis === 'x' ? ['x0', 'x1'] : ['y0', 'y1'];
  [...m.slabs, ...m.ramps, ...m.roofs, ...m.porchFrames].forEach((o) => keys.forEach((k) => out.push(o[k])));
  (m.facade || []).forEach((o) => keys.forEach((k) => out.push(o[k])));
  m.roofs.forEach((r) => { if (r.rise.endsWith(axis)) out.push(r.eaveRef); });
  (m.stairs || []).forEach((s) => (s.axis === 'x' ? (axis === 'x' ? out.push(s.xTop) : out.push(s.y0, s.y1)) : axis === 'x' ? out.push(s.x0, s.x1) : out.push(s.yTop)));
  systemRefs(m).forEach(([ax, r]) => { if (ax === axis) out.push(r); });
  return out.filter((r) => r && typeof r === 'object');
}
// ปริมาณงานตกแต่งหน้าบ้าน: พื้นที่ผิวบนผนัง (หักช่องเปิดที่ทับ) และชิ้นลอย
export function facadeQty(m) {
  const q = { slat: 0, lap: 0, wood: 0, paint: 0, screen: 0, planter: 0, frame: 0 };
  for (const w of m.walls) for (const s of w.skin || []) {
    if (!(s.k in q)) continue; const I = wallInfo(m, w), a = Math.max(0, s.u0 ?? 0), b = Math.min(I.L, s.u1 ?? I.L), fl = levelOf(m, w.f), h0 = s.h0 ?? fl, N = 24;
    for (let i = 0; i < N; i++) { const u = a + ((b - a) * (i + 0.5)) / N, h1 = Math.min(wallTop(m, w, I.ax + I.ux * u, I.ay + I.uy * u), typeof s.h1 === 'number' ? s.h1 : Infinity); let h = Math.max(0, h1 - h0); for (const o of m.openings) if (o.wall === w.id && u > o.at && u < o.at + o.w) h -= Math.max(0, Math.min(h1, fl + o.sill + o.h) - Math.max(h0, fl + o.sill)); q[s.k] += (Math.max(0, h) * (b - a)) / N; }
  }
  for (const f of m.facade || []) {
    const b = rectOf(m, f), dx = b.x1 - b.x0, dy = b.y1 - b.y0, H = (f.h1 === 'roof' ? Math.min(...m.roofs.filter((r) => roofCovers(m, r, (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2)).map((r) => roofUnderside(m, r, (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2)), 6) : f.h1 || 0) - (f.h0 || 0);
    if (f.t === 'screen') q.screen += Math.max(dx, dy) * H; else if (f.t === 'planter') q.planter += 2 * (dx + dy); else if (f.t === 'box' && H > 0.5) q.frame += 2 * (dx + dy) * H; else if (f.t === 'fin') q.wood += (f.n || 4) * 2 * (Math.min(dx, dy) + 0.06) * H;
  }
  return q;
}
export function moveAlignment(m, axis, g, o, newO) {
  for (const r of refsOnAxis(m, axis)) if (r.g === g && Math.abs((r.o || 0) - o) < 1e-6) r.o = newO;
}

export function nextId(list, prefix) {
  let n = 1;
  const ids = new Set(list.map((x) => x.id));
  while (ids.has(prefix + n)) n++;
  return prefix + n;
}

// ตำแหน่งอ้างอิงที่ใกล้ที่สุด: ผูกกับกริดที่ใกล้ที่สุด + ระยะเยื้อง (ปัดทีละ 5 ซม.)
export function refNear(m, axis, v) {
  let best = m.grids[axis][0];
  for (const g of m.grids[axis]) if (Math.abs(g.pos - v) < Math.abs(best.pos - v)) best = g;
  const d = v - best.pos;
  return R(best.id, Math.abs(d) < 0.15 ? 0 : snap(d));
}

// ตำแหน่งตรงตามค่าที่ให้ (ละเอียด 1 มม.) ผูกกับกริดที่ใกล้ที่สุด
export function refAt(m, axis, v) {
  const g = m.grids[axis].reduce((a, q) => (Math.abs(q.pos - v) < Math.abs(a.pos - v) ? q : a)), d = Math.round((v - g.pos) * 1000) / 1000;
  return R(g.id, Math.abs(d) < 0.0015 ? 0 : d);
}

export const KIND_LABEL = { window: 'หน้าต่าง', door: 'ประตูบานเปิด', slide: 'ประตูบานเลื่อน', vent: 'ช่องระบายอากาศ' };
