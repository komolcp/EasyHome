// ข้อมูลแบบบ้าน (หน่วย: เมตร, ระดับ ±0.00 = ระดับถนน)
// ทุกพิกัดผูกกับเส้นกริด: { g: 'ชื่อกริด', o: ระยะเยื้องจากกริด }
// ย้ายกริดเมื่อไร ผนัง ห้อง หลังคา ฯลฯ ที่ผูกกับกริดนั้นจะเลื่อนตามทั้งหมด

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
export function wallTopAt(m, x, y, highest = true) {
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

export const KIND_LABEL = { window: 'หน้าต่าง', door: 'ประตูบานเปิด', slide: 'ประตูบานเลื่อน' };
export const FINISHES = {
  tile: 'กระเบื้องเซรามิก', wood: 'ไม้/ลามิเนต', wet: 'กระเบื้องกันลื่น (ห้องน้ำ)', porch: 'กระเบื้องยาง/ผิวขัดหยาบ', concrete: 'ค.ส.ล. ขัดมัน',
};

export function defaultHouse() {
  const W = (id, name, a, b, t = 0.15, kind = 'ext') => ({ id, name, a, b, t, kind });
  const O = (id, wall, tag, kind, at, w, h, sill, extra = {}) => ({ id, wall, tag, kind, at, w, h, sill, panels: 2, glass: false, side: 1, hinge: 'start', ...extra });
  const room = (id, name, poly, level = 0.4, finish = 'tile') => ({ id, name, poly, level, finish });
  return {
    format: 'home_project/1',
    name: 'บ้านอารยสถาปัตย์ 1',
    source: 'ถอดจาก Bann_Araya01.pdf (กรมโยธาธิการและผังเมือง) แผ่น A-05 แปลนพื้นชั้นล่าง และ A-07/A-08 รูปด้าน มาตราส่วน 1:100',
    grids: {
      x: [{ id: '1', pos: 0 }, { id: '2', pos: 5 }, { id: '3', pos: 9 }],
      y: [{ id: 'A', pos: 0 }, { id: 'B', pos: 2.5 }, { id: 'C', pos: 6.5 }, { id: 'D', pos: 9 }, { id: 'E', pos: 13 }],
    },
    floorLevel: 0.4,
    defaultWallTop: 3.5,
    walls: [
      W('w1', 'ผนังทิศตะวันตก (แนว 1)', P('1', 0, 'B', 0), P('1', 0, 'E', 0)),
      W('w2', 'ผนังด้านหลัง (แนว E)', P('1', 0, 'E', 0), P('3', 0, 'E', 0)),
      W('w3', 'ผนังห้องนอน 2 (แนว 3)', P('3', 0, 'E', 0), P('3', 0, 'D', 0)),
      W('w4', 'ผนังห้องนอน 2 / ห้องน้ำ (แนว D)', P('2', -1, 'D', 0), P('3', 1, 'D', 0), 0.15, 'int'),
      W('w5', 'ผนังห้องน้ำด้านนอก', P('3', 1, 'D', 0), P('3', 1, 'C', 0)),
      W('w6', 'ผนังห้องนอน 1 / ห้องน้ำ (แนว C)', P('2', 0, 'C', 0), P('3', 1, 'C', 0), 0.12, 'int'),
      W('w7', 'ผนังห้องนอน 1 (แนว 3)', P('3', 0, 'C', 0), P('3', 0, 'B', 0)),
      W('w8', 'ผนังด้านหน้า (แนว B)', P('1', 0, 'B', 0), P('3', 0, 'B', 0)),
      W('w9', 'ผนังครัว / ทานอาหาร', P('1', 0, 'D', 0), P('2', -1, 'D', 0), 0.12, 'int'),
      W('w10', 'ผนังครัว / ห้องนอน 2', P('2', -1, 'D', 0), P('2', -1, 'E', 0), 0.12, 'int'),
      W('w11', 'ผนังห้องพักผ่อน / ห้องนอน 1', P('2', 0, 'B', 0), P('2', 0, 'C', 0), 0.12, 'int'),
      W('w12', 'ผนังห้องน้ำด้านใน', P('2', 1.3, 'C', 0), P('2', 1.3, 'D', 0), 0.1, 'int'),
    ],
    openings: [
      O('o1', 'w1', 'W1', 'window', 0.8, 2.3, 1.65, 0.45, { panels: 4 }),
      O('o2', 'w1', 'W2', 'window', 4.2, 1.8, 1.65, 0.45),
      O('o3', 'w1', 'W4', 'window', 7.6, 1.6, 1.2, 0.9),
      O('o4', 'w2', 'D2', 'slide', 2.6, 0.9, 2.1, 0),
      O('o5', 'w2', 'W3', 'window', 5.15, 0.5, 1.2, 0.9, { panels: 1 }),
      O('o6', 'w2', 'W1', 'window', 5.75, 2.4, 1.65, 0.45, { panels: 4 }),
      O('o7', 'w2', 'W3', 'window', 8.35, 0.5, 1.2, 0.9, { panels: 1 }),
      O('o8', 'w3', 'W1', 'window', 0.7, 2.4, 1.65, 0.45, { panels: 4 }),
      O('o9', 'w4', 'D2', 'slide', 1.0, 0.9, 2.1, 0),
      O('o10', 'w5', 'W5', 'window', 0.5, 1.3, 0.8, 1.3),
      O('o11', 'w6', 'D3', 'door', 0.15, 0.9, 2.1, 0, { side: -1 }),
      O('o12', 'w7', 'W3', 'window', 0.15, 0.5, 1.2, 0.9, { panels: 1 }),
      O('o13', 'w7', 'W1', 'window', 0.8, 2.4, 1.65, 0.45, { panels: 4 }),
      O('o14', 'w7', 'W3', 'window', 3.35, 0.5, 1.2, 0.9, { panels: 1 }),
      O('o15', 'w8', 'D1', 'slide', 0.9, 3.0, 2.2, 0, { glass: true, panels: 4 }),
      O('o16', 'w8', 'W1', 'window', 5.8, 2.4, 1.65, 0.45, { panels: 4 }),
      O('o17', 'w9', 'D2', 'slide', 2.6, 0.9, 2.1, 0),
      O('o18', 'w12', 'D4', 'slide', 0.4, 1.0, 2.1, 0),
    ],
    rooms: [
      room('r1', 'ห้องครัว', [P('1', 0, 'D', 0), P('2', -1, 'D', 0), P('2', -1, 'E', 0), P('1', 0, 'E', 0)]),
      room('r2', 'ห้องนอน 2', [P('2', -1, 'D', 0), P('3', 0, 'D', 0), P('3', 0, 'E', 0), P('2', -1, 'E', 0)], 0.4, 'wood'),
      room('r3', 'ห้องน้ำ', [P('2', 1.3, 'C', 0), P('3', 1, 'C', 0), P('3', 1, 'D', 0), P('2', 1.3, 'D', 0)], 0.38, 'wet'),
      room('r4', 'ห้องทานอาหาร', [P('1', 0, 'C', 0), P('2', 1.3, 'C', 0), P('2', 1.3, 'D', 0), P('1', 0, 'D', 0)]),
      room('r5', 'ห้องพักผ่อน', [P('1', 0, 'B', 0), P('2', 0, 'B', 0), P('2', 0, 'C', 0), P('1', 0, 'C', 0)]),
      room('r6', 'ห้องนอน 1', [P('2', 0, 'B', 0), P('3', 0, 'B', 0), P('3', 0, 'C', 0), P('2', 0, 'C', 0)], 0.4, 'wood'),
      room('r7', 'เฉลียง', [P('1', 0.7, 'A', 0), P('2', -0.7, 'A', 0), P('2', -0.7, 'B', 0), P('1', 0.7, 'B', 0)], 0.38, 'porch'),
      room('r8', 'ซักล้าง', [P('1', 0, 'E', 0), P('2', -0.95, 'E', 0), P('2', -0.95, 'E', 1.5), P('1', 0, 'E', 1.5)], 0.38, 'concrete'),
    ],
    slabs: [
      { id: 's1', name: 'บันไดหน้า ขั้นบน', x0: R('1', 0.7), x1: R('2', -0.7), y0: R('A', -0.35), y1: R('A', 0), top: 0.25 },
      { id: 's2', name: 'บันไดหน้า ขั้นล่าง', x0: R('1', 0.7), x1: R('2', -0.7), y0: R('A', -0.7), y1: R('A', -0.35), top: 0.1 },
      { id: 's3', name: 'บันไดซักล้าง ขั้นบน', x0: R('2', -0.95), x1: R('2', -0.65), y0: R('E', 0), y1: R('E', 1.5), top: 0.25 },
      { id: 's4', name: 'บันไดซักล้าง ขั้นล่าง', x0: R('2', -0.65), x1: R('2', -0.35), y0: R('E', 0), y1: R('E', 1.5), top: 0.1 },
    ],
    ramps: [
      { id: 'rp1', name: 'ทางลาด', x0: R('2', -0.7), x1: R('3', 0), y0: R('B', -1.2), y1: R('B', -0.2), h0: 0.38, h1: 0 },
    ],
    columns: [
      { id: 'c1', at: P('1', 0.2, 'A', 0), size: 0.3, top: 3.65 },
      { id: 'c2', at: P('2', -0.2, 'A', 0), size: 0.3, top: 3.65 },
    ],
    porchFrames: [
      { id: 'pf1', name: 'กรอบเฉลียง + ระแนงไม้', x0: R('1', 0.05), x1: R('2', -0.05), y0: R('A', 0), y1: R('B', 0), top: 3.65, beam: 0.35, louverBottom: 2.75 },
    ],
    railings: [
      { id: 'rl1', name: 'ราวกันตกเฉลียงซ้าย', pts: [P('1', 0.7, 'A', 0), P('1', 0.7, 'B', 0)], h: 0.9 },
      { id: 'rl2', name: 'ราวกันตกเฉลียงขวา', pts: [P('2', -0.7, 'A', 0), P('2', -0.7, 'B', -1.2)], h: 0.9 },
      { id: 'rl3', name: 'ราวทางลาด', pts: [P('2', -0.7, 'B', -1.2), P('3', 0, 'B', -1.2)], h: 0.9 },
      { id: 'rl4', name: 'ราวกันตกซักล้าง', pts: [P('2', -0.95, 'E', 1.5), P('1', 0, 'E', 1.5), P('1', 0, 'E', 0)], h: 0.9 },
    ],
    roofs: [
      { id: 'rf1', name: 'หลังคา 1 (ลาด 15°)', x0: R('1', -1.2), x1: R('2', 1.25), y0: R('B', -1.2), y1: R('E', 1.1), rise: '+x', pitch: 15, eaveRef: R('1', 0), eaveH: 3.9, thick: 0.15 },
      { id: 'rf2', name: 'หลังคา 2 (ลาด 10°)', x0: R('2', 0.1), x1: R('3', 1.2), y0: R('B', -1.2), y1: R('E', 1.1), rise: '-x', pitch: 10, eaveRef: R('3', 0), eaveH: 3.65, thick: 0.15 },
    ],
    underlay: { src: 'assets/a05_underlay.png', x: -2.614, y: 15.734, w: 14.111, h: 17.639 },
  };
}

// ตรวจไฟล์ที่เปิดเข้ามา และเติมส่วนที่ขาด
export function normalize(m) {
  if (!m || !m.grids || !Array.isArray(m.walls)) throw new Error('ไม่ใช่ไฟล์แบบบ้านของโปรแกรมนี้');
  for (const k of ['openings', 'rooms', 'slabs', 'ramps', 'columns', 'porchFrames', 'railings', 'roofs']) m[k] = m[k] || [];
  m.floorLevel ??= 0.4;
  m.defaultWallTop ??= 3.5;
  return m;
}
