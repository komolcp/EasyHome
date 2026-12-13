// ข้อมูลแบบบ้าน (หน่วย: เมตร, ระดับ ±0.00 = ระดับถนน)
// ทุกพิกัดผูกกับเส้นกริด: { g: 'ชื่อกริด', o: ระยะเยื้องจากกริด }
// ย้ายกริดเมื่อไร ผนัง ห้อง หลังคา ฯลฯ ที่ผูกกับกริดนั้นจะเลื่อนตามทั้งหมด

import { defaultSystems, systemRefs } from './engineering.js';

export const R = (g, o = 0) => ({ g, o });
export const P = (gx, ox, gy, oy) => [R(gx, ox), R(gy, oy)];

export const clone = (o) => JSON.parse(JSON.stringify(o));
export const round = (v, d = 2) => Math.round(v * 10 ** d) / 10 ** d;
export const snap = (v, s = 0.05) => Math.round(Math.round(v / s) * s * 1000) / 1000;
export const fmt = (v) => (+v).toFixed(2);

export function gridPos(m, axis, id) {
  const g = m.grids[axis].find((g) => g.id === id);
  return g ? g.pos : 0;
}
export const rx = (m, r) => (typeof r === 'number' ? r : gridPos(m, 'x', r.g) + (r.o || 0));
export const ry = (m, r) => (typeof r === 'number' ? r : gridPos(m, 'y', r.g) + (r.o || 0));
export const pt = (m, p) => [rx(m, p[0]), ry(m, p[1])];

export function wallInfo(m, w) {
  const [ax, ay] = pt(m, w.a);
  const [bx, by] = pt(m, w.b);
  const dx = bx - ax, dy = by - ay;
  const L = Math.hypot(dx, dy) || 1e-9;
  return { ax, ay, bx, by, L, ux: dx / L, uy: dy / L, nx: -dy / L, ny: dx / L };
}
// จุดบนผนัง: u = ระยะตามแนวผนังจากจุดเริ่ม, n = ระยะตั้งฉาก (ไปทางซ้ายของทิศผนัง)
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
  for (const r of m.roofs) {
    const b = rectOf(m, r);
    if (x >= b.x0 - 1e-6 && x <= b.x1 + 1e-6 && y >= b.y0 - 1e-6 && y <= b.y1 + 1e-6) hs.push(roofUnderside(m, r, x, y));
  }
  if (!hs.length) return m.defaultWallTop;
  return highest ? Math.max(...hs) : Math.min(...hs);
}
export function rampHeight(m, rp, x, y) {
  const b = rectOf(m, rp);
  if (x < b.x0 - 0.01 || x > b.x1 + 0.01 || y < b.y0 - 0.01 || y > b.y1 + 0.01) return null;
  const ax = rx(m, rp.x0), bx = rx(m, rp.x1);
  const t = Math.max(0, Math.min(1, (x - ax) / (bx - ax || 1e-9)));
  return rp.h0 + (rp.h1 - rp.h0) * t;
}
// ระดับพื้น ณ จุด (x,y)
export function groundAt(m, x, y) {
  let h = 0;
  for (const r of m.rooms) if (inPoly(x, y, r.poly.map((p) => pt(m, p)))) h = Math.max(h, r.level);
  for (const s of m.slabs) {
    const b = rectOf(m, s);
    if (x >= b.x0 - 0.01 && x <= b.x1 + 0.01 && y >= b.y0 - 0.01 && y <= b.y1 + 0.01) h = Math.max(h, s.top);
  }
  for (const rp of m.ramps) {
    const v = rampHeight(m, rp, x, y);
    if (v !== null) h = Math.max(h, v);
  }
  return h;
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
  m.roofs.forEach((r) => { if (r.rise.endsWith(axis)) out.push(r.eaveRef); });
  systemRefs(m).forEach(([ax, r]) => { if (ax === axis) out.push(r); });
  return out.filter((r) => r && typeof r === 'object');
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

// ขนาดตามตารางประตู A-17 และตารางหน้าต่าง A-18 (fix = ความสูงช่องแสงติดตายด้านล่าง)
export const OPENING_TYPES = {
  D1: { kind: 'slide', w: 3.1, h: 2.05, sill: 0, panels: 4, glass: true, spec: 'บานเลื่อนสลับพร้อมช่องแสงติดตาย วงกบ/กรอบอลูมิเนียมอบสีขาว กระจกใสสีเขียว 6 มม.' },
  D2: { kind: 'slide', w: 1.1, h: 2.05, sill: 0, panels: 1, glass: false, spec: 'บานเลื่อน วงกบและบาน UPVC พร้อมช่องกระจก 6 มม. มือจับสแตนเลส' },
  D3: { kind: 'door', w: 0.9, h: 2.05, sill: 0, panels: 1, glass: false, spec: 'บานเปิดเดี่ยว วงกบและบาน UPVC มือจับก้านโยก' },
  D4: { kind: 'slide', w: 1.1, h: 2.05, sill: 0, panels: 1, glass: false, spec: 'บานเลื่อน วงกบและบาน UPVC พร้อมเกล็ดระบายอากาศ' },
  W1: { kind: 'window', w: 2.4, h: 1.6, sill: 0.45, panels: 4, fix: 0.4, glass: false, spec: 'บานเลื่อนสลับพร้อมช่องแสงติดตาย อลูมิเนียมอบสีขาว กระจกใสสีเขียว 6 มม.' },
  W2: { kind: 'window', w: 1.75, h: 1.6, sill: 0.45, panels: 2, fix: 0.4, glass: false, spec: 'บานเลื่อนสลับพร้อมช่องแสงติดตาย อลูมิเนียมอบสีขาว กระจกใสสีเขียว 6 มม.' },
  W3: { kind: 'window', w: 0.6, h: 1.6, sill: 0.45, panels: 1, fix: 0.4, glass: false, spec: 'บานเปิดเดี่ยว อลูมิเนียมอบสีขาว กระจกใสสีเขียว 6 มม.' },
  W4: { kind: 'window', w: 1.6, h: 1.2, sill: 0.85, panels: 2, glass: false, spec: 'บานเลื่อนสลับ อลูมิเนียมอบสีขาว กระจกใสสีเขียว 6 มม.' },
  W5: { kind: 'window', w: 1.75, h: 0.6, sill: 1.45, panels: 2, glass: false, spec: 'บานกระทุ้ง อลูมิเนียมอบสีขาว กระจกใสสีเขียว 6 มม.' },
};

export const KIND_LABEL = { window: 'หน้าต่าง', door: 'ประตูบานเปิด', slide: 'ประตูบานเลื่อน' };
export const FINISHES = {
  vinyl: 'พ1 กระเบื้องยาง 6"×36" หนา 2.5 มม.', wet: 'พ2 เซรามิกผิวด้าน 12"×12"', tile: 'พ3 เซรามิกผิวด้าน 16"×16"',
  ramp: 'พ4 ผิวทางลาดกันลื่น', wood: 'ไม้/ลามิเนต', porch: 'ผิวขัดหยาบ', concrete: 'ค.ส.ล. ขัดมัน',
};

// พิกัดและขนาดด้านล่างอ่านจากแบบต้นฉบับ: แปลน A-05, รูปด้าน A-07/A-08, บันได-ทางลาด A-10..A-12,
// ตารางประตู A-17 และตารางหน้าต่าง A-18
export function defaultHouse() {
  const W = (id, name, a, b, t = 0.1, kind = 'ext', extra = {}) => ({ id, name, a, b, t, kind, ...extra });
  const O = (id, wall, tag, at, extra = {}) => ({ id, wall, tag, ...OPENING_TYPES[tag], at, side: 1, hinge: 'start', ...extra });
  const room = (id, name, poly, level = 0.4, finish = 'vinyl', ceiling = 2.7) => ({ id, name, poly, level, finish, ceiling });
  const X1 = ['1', -0.05], K = ['2', -1.05], X2 = ['2', 0.05], BT = ['2', 1.55], X3 = ['3', 0.05], BX = ['3', 1.05];
  const YB = ['B', -0.05], YC = ['C', 0.05], DK = ['D', -0.05], YD = ['D', 0], YE = ['E', 0.05];
  const Q = (x, y) => P(x[0], x[1], y[0], y[1]);
  return {
    format: 'home_project/2',
    name: 'บ้านอารยสถาปัตย์ 1',
    source: 'ถอดจากแบบมาตรฐานบ้านอารยสถาปัตย์ 1 กรมโยธาธิการและผังเมือง (แบบเลขที่ AR-61140, S-62076, SN-62040, EE-62060, M-62026)',
    grids: {
      x: [{ id: '1', pos: 0 }, { id: '2', pos: 5 }, { id: '3', pos: 9 }],
      y: [{ id: 'A', pos: 0 }, { id: 'B', pos: 2.5 }, { id: 'C', pos: 6.5 }, { id: 'D', pos: 9 }, { id: 'E', pos: 13 }],
    },
    floorLevel: 0.4,
    defaultWallTop: 3.5,
    walls: [
      W('w1', 'ผนังด้านซ้าย (แนว 1)', Q(X1, YB), Q(X1, YE)),
      W('w2', 'ผนังด้านหลัง ครัว (แนว E)', Q(X1, YE), Q(K, YE)),
      W('w13', 'ผนังด้านหลัง ห้องนอน 2 (แนว E)', Q(K, ['E', 0]), Q(X3, ['E', 0]), 0.2, 'ext', { ea: 0.05, eb: 0.05 }),
      W('w3', 'ผนังห้องนอน 2 (แนว 3)', Q(X3, YE), Q(X3, YD)),
      W('w4', 'ผนังห้องนอน 2 / ห้องน้ำ (แนว D)', Q(K, YD), Q(BX, YD), 0.2, 'int', { ea: 0.05, eb: 0.05 }),
      W('w5', 'ผนังห้องน้ำด้านนอก', Q(BX, YD), Q(BX, YC), 0.1, 'ext', { ea: 0.1 }),
      W('w6', 'ผนังห้องนอน 1 / ห้องน้ำ (แนว C)', Q(X2, YC), Q(BX, YC), 0.1, 'int'),
      W('w7', 'ผนังห้องนอน 1 (แนว 3)', Q(X3, YC), Q(X3, YB)),
      W('w8', 'ผนังด้านหน้า (แนว B)', Q(X1, YB), Q(X3, YB)),
      W('w9', 'ผนังครัว / ทานอาหาร', Q(X1, DK), Q(K, DK), 0.1, 'int'),
      W('w10', 'ผนังครัว / ห้องนอน 2', Q(K, DK), Q(K, YE), 0.1, 'int'),
      W('w11', 'ผนังห้องพักผ่อน / ห้องนอน 1', Q(X2, YB), Q(X2, YC), 0.1, 'int'),
      W('w12', 'ผนังห้องน้ำด้านใน', Q(BT, YC), Q(BT, YD), 0.1, 'int'),
      W('w14', 'ผนังปิดช่องระหว่างหลังคา (แนว 2)', Q(X2, YC), Q(X2, YE), 0.1, 'ext', { ea: -0.05, base: 3.65 }), // A-09, A-13 แบบขยาย 2
    ],
    openings: [
      O('o1', 'w1', 'W1', 0.85), O('o2', 'w1', 'W2', 4.42), O('o3', 'w1', 'W4', 7.73),
      O('o4', 'w2', 'D2', 2.8),
      O('o5', 'w13', 'W3', 1.15), O('o6', 'w13', 'W3', 4.35),
      O('o7', 'w3', 'W1', 0.85),
      O('o8', 'w4', 'D2', 1.18),
      O('o9', 'w5', 'W5', 0.38),
      O('o10', 'w6', 'D3', 0.1, { side: -1 }),
      O('o11', 'w7', 'W3', 0.13), O('o12', 'w7', 'W3', 3.35),
      O('o13', 'w8', 'D1', 1.0), O('o14', 'w8', 'W1', 5.85),
      O('o15', 'w9', 'D2', 2.8),
      O('o16', 'w12', 'D4', 0.05),
    ],
    rooms: [
      room('r1', 'ห้องครัว', [Q(X1, DK), Q(K, DK), Q(K, YE), Q(X1, YE)], 0.4, 'tile'),
      room('r2', 'ห้องนอน 2', [Q(K, YD), Q(X3, YD), Q(X3, YE), Q(K, YE)]),
      room('r3', 'ห้องน้ำ', [Q(BT, YC), Q(BX, YC), Q(BX, YD), Q(BT, YD)], 0.38, 'wet'),
      room('r4', 'ห้องทานอาหาร', [Q(X1, YC), Q(BT, YC), Q(BT, YD), Q(K, YD), Q(K, DK), Q(X1, DK)]),
      room('r5', 'ห้องพักผ่อน', [Q(X1, YB), Q(X2, YB), Q(X2, YC), Q(X1, YC)]),
      room('r6', 'ห้องนอน 1', [Q(X2, YB), Q(X3, YB), Q(X3, YC), Q(X2, YC)]),
      room('r7', 'เฉลียง', [P('1', 0.7, 'A', -0.1), P('2', -0.7, 'A', -0.1), P('2', -0.7, 'B', -1.3), P('2', -0.5, 'B', -1.3), P('2', -0.5, 'B', -0.05), P('1', 0.7, 'B', -0.05)], 0.38, 'tile'),
      room('r8', 'ซักล้าง', [P('1', -0.1, 'E', 0.05), P('2', -1, 'E', 0.05), P('2', -1, 'E', 1.5), P('1', -0.1, 'E', 1.5)], 0.38, 'tile'),
    ],
    slabs: [
      { id: 's1', name: 'บันไดหน้า ขั้นบน', x0: R('1', 0.7), x1: R('2', -0.7), y0: R('A', -0.4), y1: R('A', -0.1), top: 0.25 },
      { id: 's2', name: 'บันไดหน้า ขั้นล่าง', x0: R('1', 0.7), x1: R('2', -0.7), y0: R('A', -0.7), y1: R('A', -0.4), top: 0.1 },
      { id: 's3', name: 'บันไดซักล้าง ขั้นบน', x0: R('2', -1), x1: R('2', -0.7), y0: R('E', 0.1), y1: R('E', 1.5), top: 0.25 },
      { id: 's4', name: 'บันไดซักล้าง ขั้นล่าง', x0: R('2', -0.7), x1: R('2', -0.4), y0: R('E', 0.1), y1: R('E', 1.5), top: 0.1 },
      { id: 's5', name: 'ที่วางแอร์ (ห้องนอน 1)', x0: R('3', 0.1), x1: R('3', 1.1), y0: R('B', -0.1), y1: R('C', 0), top: 0.3 },
      { id: 's6', name: 'ที่วางแอร์ (ห้องนอน 2)', x0: R('3', 0.1), x1: R('3', 1.1), y0: R('D', 0.1), y1: R('E', 0.1), top: 0.3 },
    ],
    ramps: [
      { id: 'rp1', name: 'ทางลาด', x0: R('2', -0.5), x1: R('3', 0.1), y0: R('B', -1.3), y1: R('B', -0.1), h0: 0.38, h1: 0 },
    ],
    columns: [
      { id: 'c1', at: P('1', 0.15, 'A', 0.15), size: 0.5, top: 3.25 },
      { id: 'c2', at: P('2', -0.15, 'A', 0.15), size: 0.5, top: 3.25 },
    ],
    porchFrames: [
      { id: 'pf1', name: 'หลังคา ค.ส.ล. เฉลียง + ระแนง', x0: R('1', 0), x1: R('2', 0), y0: R('A', 0), y1: R('B', -0.1), top: 3.65, beam: 0.4, slabTop: 3.55, louverBottom: 2.63 },
    ],
    railings: [
      { id: 'rl1', name: 'ราวกันตกเฉลียงซ้าย', pts: [P('1', 0.78, 'A', -0.65), P('1', 0.78, 'B', -0.2)], h: 0.9 },
      { id: 'rl2', name: 'ราวกันตกเฉลียงขวา', pts: [P('2', -0.78, 'A', -0.65), P('2', -0.78, 'B', -1.23)], h: 0.9 },
      { id: 'rl3', name: 'ราวทางลาดด้านนอก', pts: [P('2', -0.78, 'B', -1.23), P('3', 0.1, 'B', -1.23)], h: 0.9 },
      { id: 'rl5', name: 'ราวทางลาดด้านใน', pts: [P('2', -0.4, 'B', -0.18), P('3', 0.1, 'B', -0.18)], h: 0.9 },
      { id: 'rl4', name: 'ราวกันตกซักล้าง', pts: [P('2', -0.45, 'E', 1.43), P('1', -0.03, 'E', 1.43), P('1', -0.03, 'E', 0.2)], h: 0.9 },
    ],
    roofs: [
      { id: 'rf1', name: 'หลังคา 1 (ลาด 15°)', x0: R('1', -1.2), x1: R('2', 1.2), y0: R('B', -1.2), y1: R('E', 1.2), rise: '+x', pitch: 15, eaveRef: R('1', 0), eaveH: 3.9, thick: 0.28 },
      { id: 'rf2', name: 'หลังคา 2 (ลาด 10°)', x0: R('2', 0.1), x1: R('3', 1.2), y0: R('B', -1.2), y1: R('E', 1.2), rise: '-x', pitch: 10, eaveRef: R('3', 0), eaveH: 3.65, thick: 0.28 },
      { id: 'rf3', name: 'หลังคาคลุมซักล้าง (ลาด 10°)', x0: R('1', -0.1), x1: R('2', 0.1), y0: R('E', 0.1), y1: R('E', 1.2), rise: '-y', pitch: 10, eaveRef: R('E', 1.2), eaveH: 2.85, thick: 0.2 },
    ],
    underlay: { src: 'assets/a05_underlay.png', x: -2.614, y: 15.734, w: 14.111, h: 17.639 },
    ...defaultSystems(),
  };
}

// ตรวจไฟล์ที่เปิดเข้ามา และเติมส่วนที่ขาด
export function normalize(m) {
  if (!m || !m.grids || !Array.isArray(m.walls)) throw new Error('ไม่ใช่ไฟล์แบบบ้านของโปรแกรมนี้');
  for (const k of ['openings', 'rooms', 'slabs', 'ramps', 'columns', 'porchFrames', 'railings', 'roofs']) m[k] = m[k] || [];
  m.floorLevel ??= 0.4;
  m.defaultWallTop ??= 3.5;
  // ไฟล์รุ่นแรกไม่มีโครงสร้างและงานระบบ: เติมของแบบต้นฉบับ (ผูกกับกริดชื่อเดียวกัน)
  const sys = defaultSystems();
  for (const k of Object.keys(sys)) if (!m[k]) m[k] = sys[k];
  m.format = 'home_project/2';
  return m;
}
