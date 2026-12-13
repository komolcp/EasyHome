// โครงสร้าง งานระบบ และการตรวจสอบ
// ค่าทั้งหมดอ่านจากแบบต้นฉบับ (ระบุเลขแผ่นไว้) จุดที่ต้นฉบับไม่ระบุค่าจะมีคำว่า "อ่านจากรูป" หรือ "สมมติ"
import { rx, ry, pt, rectOf, rectPts, wallInfo, polyArea, inPoly, roofUnderside, defaultHouse, fmt } from './model.js';

// ---------- ฐานราก S-07 ถึง S-10 (ความลึกถึงใต้ฐาน 1.05 ม. จาก ±0.00) ----------
const grid = (xs, ys) => xs.flatMap((x) => ys.map((y) => [x, y]));
const hexagon = (w, h, cut, s) => [[-w, -s], [-w + cut, -h], [w - cut, -h], [w, -s], [w, s], [w - cut, h], [-w + cut, h], [-w, s]];
const box = (w, h) => [[-w, -h], [w, -h], [w, h], [-w, h]];
export const FOOTING_BOTTOM = -1.05;
export const FOOTINGS = {
  F5: { w: 1.35, d: 1.35, t: 0.2, shape: box(0.675, 0.675), piles: [...grid([-0.4, 0.4], [-0.4, 0.4]), [0, 0]], bars: 6, tie: 9, ref: 'S-07' },
  F6: { w: 1.65, d: 1.1, t: 0.25, shape: box(0.825, 0.55), piles: grid([-0.55, 0, 0.55], [-0.275, 0.275]), bars: 7, tie: 9, ref: 'S-07' },
  F7: { w: 1.65, d: 1.55, t: 0.25, shape: hexagon(0.825, 0.775, 0.388, 0.073), piles: [...grid([-0.275, 0.275], [-0.5, 0.5]), [-0.55, 0], [0, 0], [0.55, 0]], bars: 8, tie: 9, ref: 'S-08' },
  F8: { w: 1.65, d: 1.55, t: 0.25, shape: box(0.825, 0.775), piles: [...grid([-0.55, 0, 0.55], [-0.5, 0.5]), [-0.275, 0], [0.275, 0]], bars: 9, tie: 9, ref: 'S-08' },
  F10: { w: 2.2, d: 1.55, t: 0.25, shape: hexagon(1.1, 0.775, 0.387, 0.073), piles: [...grid([-0.55, 0, 0.55], [-0.5, 0.5]), [-0.825, 0], [-0.275, 0], [0.275, 0], [0.825, 0]], bars: 13, tie: 9, ref: 'S-09' },
  F15: { w: 2.55, d: 1.55, t: 0.3, shape: box(1.275, 0.775), piles: grid([-1, -0.5, 0, 0.5, 1], [-0.5, 0, 0.5]), bars: 16, tie: 12, ref: 'S-10' },
};
export const PILE = { d: 0.15, L: 6, cap: 1.7, soil: 6 };

// ---------- เสา S-10 / คาน S-11 ถึง S-15 ----------
// top/bot = เหล็กบน/ล่างตลอดความยาว [จำนวน, ขนาด มม.]; extra = เหล็กเสริมพิเศษ [จำนวน, ขนาด, ความยาวรวมต่อคาน, ตำแหน่ง]
export const COLUMNS = { C1: { b: 0.2, h: 0.2, bars: [4, 12], stir: [6, 0.2], ref: 'S-10' } };
export const BEAMS = {
  B1: { b: 0.15, h: 0.3, top: [[2, 12]], bot: [[2, 12]], stir: [6, 0.15], ref: 'S-11' },
  B2: { b: 0.15, h: 0.3, top: [[2, 16]], bot: [[2, 16]], stir: [6, 0.15], ref: 'S-11' },
  B3: { b: 0.2, h: 0.4, top: [[2, 16]], bot: [[2, 16], [1, 12]], stir: [6, 0.175], sup: 'หัวเสา: เหล็กบน 2DB16+1DB12 ยาว 1.00–1.50 ม. จากศูนย์เสา', ref: 'S-11' },
  B3A: { b: 0.2, h: 0.4, top: [[2, 16], [1, 12]], bot: [[2, 16]], stir: [6, 0.175], ref: 'S-11' },
  B3X: { b: 0.2, h: 0.4, top: [[2, 16], [1, 12]], bot: [[2, 16]], stir: [6, 0.175], ref: 'S-11' },
  B4: { b: 0.2, h: 0.4, top: [[2, 16]], bot: [[3, 16]], stir: [6, 0.175, 0.125], sup: 'หัวเสา: เหล็กบน 3DB16 ยาว 1.00–1.50 ม. ปลอก @0.125', ref: 'S-12' },
  B4X: { b: 0.2, h: 0.4, top: [[3, 16]], bot: [[2, 16]], stir: [6, 0.125], ref: 'S-12' },
  B5: { b: 0.15, h: 0.5, top: [[2, 16]], bot: [[2, 16]], mid: [2, 12, 3.0], stir: [6, 0.15], sup: 'กลางคาน: เสริมเหล็กล่าง 2DB12 ยาว 3.00 ม.', ref: 'S-12' },
  B6: { b: 0.2, h: 0.5, top: [[2, 20]], bot: [[3, 20]], stir: [6, 0.15, 0.1], sup: 'หัวเสาแนว 2: เหล็กบน 3DB20 ยาวข้างละ 1.25 ม. ปลอก @0.10', ref: 'S-13' },
  B6X: { b: 0.2, h: 0.5, top: [[2, 20]], bot: [[2, 20]], stir: [6, 0.1], ref: 'S-13' },
  B7: { b: 0.2, h: 0.55, top: [[3, 20]], bot: [[3, 20]], mid: [2, 16, 3.5], stir: [9, 0.15, 0.1], sup: 'หัวเสาแนว 2: เสริมบน 2DB16 ยาว 1.00/1.25 ม. กลางคาน: เสริมล่าง 2DB16 ปลอกหัวเสา @0.10', ref: 'S-14' },
  B7X: { b: 0.2, h: 0.55, top: [[2, 20]], bot: [[2, 20]], stir: [9, 0.1], ref: 'S-14' },
  B8: { b: 0.15, h: 0.78, top: [[2, 16], [2, 16]], bot: [[2, 16], [2, 16]], stir: [6, 0.15], sup: 'ลึก 0.78 ม. ช่วงพื้นเฉลียง และ 0.40 ม. ช่วง 0.70 ม. ติดเสา ท้องคาน −0.40', ref: 'S-15' },
  B9: { b: 0.15, h: 0.4, top: [[2, 16]], bot: [[2, 16]], mid: [2, 12, 4.0], stir: [6, 0.15], sup: 'กลางคาน: เสริมล่าง 2DB12 ยาว 4.00 ม.', ref: 'S-15' },
  BZ: { b: 0.15, h: 0.4, top: [[2, 16]], bot: [[2, 12]], stir: [6, 0.15], sup: 'คานยื่นลดระดับ มีลิ่มเอียง 1:1 ใต้ B4/B5 ยาว 0.60 ม.', ref: 'S-15' },
};
// ---------- แผ่นพื้น S-16 และ S-01 ----------
export const SLABS = {
  SP: { t: 0.1, text: 'SOLID PLANK หนา 5 ซม. + คอนกรีตทับหน้า 5 ซม. เสริม RB6 @0.20 # หรือ WIRE MESH Ø4 @0.15 # (รับ นน.จรรวมวัสดุตกแต่ง ≥ 300 กก./ตร.ม.)', ref: 'S-01' },
  S1: { t: 0.1, text: 'RB9 @0.20 (ทางสั้น) และ RB9 @0.25 (ทางยาว) ตรง 1 คอม้า 1, หัวคานเสริมพิเศษ RB9 @0.40 ยาว 0.65 ม.', bars: [[9, 0.2], [9, 0.25]], ref: 'S-16' },
  S2: { t: 0.1, text: 'RB9 @0.25 # สองชั้น (ช่วงไม่เกิน 1.50 ม.)', bars: [[9, 0.25], [9, 0.25], [9, 0.25], [9, 0.25]], ref: 'S-16' },
  S3: { t: 0.1, text: 'บน RB9 @0.25 # ล่าง RB9 @0.15 และ RB9 @0.25 (หลังคา ค.ส.ล. เฉลียง ระดับ +3.55)', bars: [[9, 0.25], [9, 0.25], [9, 0.15], [9, 0.25]], ref: 'S-16' },
  SX: { t: 0.1, text: 'แผ่นยื่นข้างเสาเฉลียง 0.40 ม. RB6 @0.10 และ RB6 @0.20', bars: [[6, 0.1], [6, 0.2]], ref: 'S-16' },
  ST: { t: 0.1, text: 'บันได หนา 0.10 ม. RB9 @0.20, RB6 @0.20, RB9 มุมขั้น', bars: [[9, 0.2], [6, 0.2]], ref: 'S-16' },
};
// ---------- เหล็กรูปพรรณ S-04 ถึง S-06, S-17 (กก./ม. คิดจากหน้าตัด 7,850 กก./ลบ.ม.) ----------
export const STEEL = {
  RAF: { name: 'จันทัน [ 150x75x6.5x10', b: 0.075, h: 0.15, kg: 18.6, ref: 'S-05, S-06' },
  BS1: { name: 'อะเส [ 150x75x20x3.2', b: 0.075, h: 0.15, kg: 8.01, ref: 'S-04' },
  PUR: { name: 'แป [ 125x50x20x3.2', b: 0.05, h: 0.125, kg: 6.13, ref: 'S-05, S-06' },
  CX: { name: 'ดั้ง กล่อง 100x75x3.2', b: 0.1, h: 0.075, kg: 8.27, ref: 'S-04, S-17' },
};
// ปริมาณในบัญชี ปร.4 ของแบบต้นฉบับ (ฉบับเสาเข็ม แผ่นที่ 2–3) ใช้เทียบความถูกต้องของการถอดแบบ
export const ORIGINAL_BOQ = { piles: 133, concrete: 31, lean: 2, RB6: 327, RB9: 616, DB12: 1182, DB16: 707, DB20: 593, plank: 88, RAF: 1116, BS1: 529, PUR: 1141, CX: 106, roof: 209 };

// ---------- อุปกรณ์ไฟฟ้า EE-01 ----------
export const DEVICES = {
  down: { name: 'ดาวน์ไลท์ LED E27 ≤ 7 วัตต์ ฝังฝ้า (≥ 600 ลูเมน)', sys: 'light', lm: 600, w: 7, unit: 'ดวง' },
  batten: { name: 'โคมกล่องเหล็ก LED T8 1×20 วัตต์ (≥ 1,600 ลูเมน)', sys: 'light', lm: 1600, w: 20, unit: 'ดวง' },
  wall: { name: 'โคมติดผนังกันน้ำ LED E27 ≤ 7 วัตต์ สูง 2.30 ม.', sys: 'light', lm: 600, w: 7, unit: 'ดวง' },
  sw: { name: 'สวิตช์เดี่ยว 16A 250V สูง 0.90 ม.', sys: 'light', unit: 'จุด' },
  photo: { name: 'สวิตช์แสงแดด 10A 220V สูง 2.50 ม.', sys: 'light', unit: 'จุด' },
  cu: { name: 'แผงสวิตช์อัตโนมัติ (CU) สูง 1.80 ม. ถึงส่วนบนสุด', sys: 'both', unit: 'ชุด' },
  rb: { name: 'ตำแหน่ง ROUTER อินเทอร์เน็ต สูง 1.80 ม.', sys: 'both', unit: 'จุด' },
  outlet: { name: 'เต้ารับคู่ 16A 250V มีขาดิน สูง 0.45 ม.', sys: 'power', unit: 'จุด' },
  wp: { name: 'เต้ารับคู่กันน้ำ 16A 250V มีขาดิน สูง 1.30 ม.', sys: 'power', unit: 'จุด' },
  rj: { name: 'เต้ารับคอมพิวเตอร์ RJ45 CAT6 สูง 0.45 ม.', sys: 'power', unit: 'จุด' },
  tv: { name: 'เต้ารับทีวี สูง 0.90 ม.', sys: 'power', unit: 'จุด' },
  tvbox: { name: 'กล่อง TV BOX 4"×4"×2" (3S)', sys: 'power', unit: 'กล่อง' },
  wh: { name: 'กล่องต่อสายเครื่องทำน้ำอุ่น', sys: 'power', unit: 'จุด' },
};
// วงจรย่อย EE-02
export const CIRCUITS = [
  ['F1', 'แสงสว่าง', '16AT-1P IC ≥ 6kA', '2-2.5/G2.5 IEC 01 in Ø15 มม. PVC'],
  ['F2', 'เต้ารับ', 'RCBO 16AT-1P IC ≥ 6kA 30mA', '2-2.5/G2.5 IEC 01 in Ø15 มม. PVC'],
  ['F3', 'เต้ารับ', 'RCBO 16AT-1P IC ≥ 6kA 30mA', '2-2.5/G2.5 IEC 01 in Ø15 มม. PVC'],
  ['F4', 'เครื่องทำน้ำอุ่น', 'RCBO 20AT-1P IC ≥ 6kA 30mA', '2-2.5/G2.5 IEC 01 in Ø15 มม. PVC'],
  ['F5', 'แอร์ ห้องพักผ่อน 36,000 BTU', '40AT-1P (M-01)', '2-10/G6 IEC 01 in Ø3/4" (M-01)'],
  ['F6', 'แอร์ ห้องนอน 1 15,000 BTU', '20AT-1P (M-01)', '2-2.5/G2.5 IEC 01 in Ø1/2" (M-01)'],
  ['F7', 'แอร์ ห้องนอน 2 18,000 BTU', '20AT-1P (M-01)', '2-2.5/G2.5 IEC 01 in Ø1/2" (M-01)'],
  ['F8', 'SPACE', '-', '-'],
];
export const PIPES = {
  CW: { name: 'ท่อน้ำดี (CW)', color: '#1769c2', dash: '8 3 2 3', h: 0.55 },
  S: { name: 'ท่อส้วม (S)', color: '#7a3b12', dash: '', h: -0.2 },
  W: { name: 'ท่อน้ำทิ้ง (W)', color: '#1f8a4c', dash: '', h: -0.25 },
  K: { name: 'ท่อน้ำทิ้งครัว (K)', color: '#b8860b', dash: '', h: -0.15 },
  V: { name: 'ท่ออากาศ (V)', color: '#8a4fbf', dash: '4 3', h: 2.9 },
  R: { name: 'ท่อน้ำฝน (R)', color: '#0b8f9c', dash: '', h: -0.3 },
  D: { name: 'ท่อระบายน้ำ คสล. Ø0.20 ม. ลาด 1:400', color: '#444', dash: '10 5', h: -0.6 },
};

// พิกัดสัมบูรณ์จากแบบ -> ผูกกับกริดที่ใกล้ที่สุดของแบบต้นฉบับ
const GX = [['1', 0], ['2', 5], ['3', 9]], GY = [['A', 0], ['B', 2.5], ['C', 6.5], ['D', 9], ['E', 13]];
const near = (G, v) => { const g = G.reduce((a, b) => (Math.abs(b[1] - v) < Math.abs(a[1] - v) ? b : a)); return { g: g[0], o: Math.round((v - g[1]) * 1000) / 1000 }; };
const Q = (x, y) => [near(GX, x), near(GY, y)];

export function defaultSystems() {
  const F = (id, type, gx, gy) => ({ id, type, at: [{ g: gx, o: 0 }, { g: gy, o: 0 }] });
  const footings = [
    F('f1', 'F8', '1', 'E'), F('f2', 'F15', '2', 'E'), F('f3', 'F6', '3', 'E'),
    F('f4', 'F7', '1', 'D'), F('f5', 'F15', '2', 'D'), F('f6', 'F10', '3', 'D'),
    F('f7', 'F7', '1', 'C'), F('f8', 'F15', '2', 'C'), F('f9', 'F10', '3', 'C'),
    F('f10', 'F8', '1', 'B'), F('f11', 'F15', '2', 'B'), F('f12', 'F7', '3', 'B'),
    F('f13', 'F5', '1', 'A'), F('f14', 'F5', '2', 'A'),
  ];
  // ระดับหัวเสา: หลังอะเส +3.90 / +3.65 ลบความสูงอะเส 0.15 ม.
  const posts = footings.map((f, i) => {
    const x = f.at[0].g, y = f.at[1].g;
    const top = y === 'A' ? 3.65 : x === '1' ? 3.75 : x === '3' ? 3.5 : 3.65;
    return { id: 'p' + (i + 1), type: 'C1', at: [{ ...f.at[0] }, { ...f.at[1] }], top };
  });
  let n = 0;
  const B = (type, x0, y0, x1, y1, top = 0.4, level = 'floor', top2) => ({ id: 'b' + ++n, type, a: Q(x0, y0), b: Q(x1, y1), top, level, ...(top2 === undefined ? {} : { top2 }) });
  const beams = [
    ...[13, 9].flatMap((y) => [B('B7', 0, y, 5, y), B('B7', 5, y, 9, y), B('B7X', 9, y, 10.1, y)]),
    ...[6.5, 2.5].flatMap((y) => [B('B6', 0, y, 5, y), B('B6', 5, y, 9, y), B('B6X', 9, y, 10.1, y)]),
    B('B3', 0, 9, 0, 13), B('B3A', 0, 6.5, 0, 9), B('B3', 0, 2.5, 0, 6.5),
    B('B3', 1.95, 9, 1.95, 13), B('B4', 3.9, 9, 3.9, 13), B('B4', 6.45, 9, 6.45, 13),
    B('B5', 9, 9, 9, 13), B('B1', 9, 6.5, 9, 9), B('B5', 9, 2.5, 9, 6.5),
    B('B4', 5, 6.5, 5, 9), B('B1', 6.5, 6.5, 6.5, 9),
    B('B4', 2.5, 2.5, 2.5, 6.5), B('B4', 5, 2.5, 5, 6.5), B('B3', 7, 2.5, 7, 6.5),
    B('B2', 10, 2.5, 10, 6.5, 0.3), B('B2', 10, 6.5, 10, 9, 0.38), B('B2', 10, 9, 10, 13, 0.3),
    B('B3X', 0, 13, 0, 14.5, 0.38), B('B4X', 3.9, 13, 3.9, 14.5, 0.38), B('B2', 0, 14.4, 3.9, 14.4, 0.38),
    B('B1', 0.8, 0, 0.8, 2.5, 0.38), B('B2', 4.2, 0, 4.2, 2.5, 0.38), B('B8', 0, 0, 5, 0, 0.38),
    B('BZ', 5, 2.5, 5, 1.2, 0), B('BZ', 9, 2.5, 9, 1.2, 0), B('B2', 4.2, 1.3, 9, 1.3, 0.38, 'floor', 0),
    B('B9', 0, 0, 5, 0, 3.65, 'roof'), B('B9', 0, 2.5, 5, 2.5, 3.65, 'roof'), B('B1', 0, 0, 0, 2.5, 3.65, 'roof'), B('B1', 5, 0, 5, 2.5, 3.65, 'roof'),
  ];
  const ST = (x0, y0, x1, y1, top) => ({ id: 'a' + ++n, type: 'BS1', a: Q(x0, y0), b: Q(x1, y1), top });
  const ties = [
    ...[13, 9, 6.5].flatMap((y) => [ST(0, y, 5, y, 3.9), ST(5, y, 9, y, 3.65)]), ST(5, 2.5, 9, 2.5, 3.65),
    ...[[2.5, 6.5], [6.5, 9], [9, 13]].flatMap(([a, b]) => [ST(0, a, 0, b, 3.9), ST(9, a, 9, b, 3.65)]),
    ST(5, 2.5, 5, 6.5, 3.8), ST(5, 6.5, 5, 9, 3.8), ST(3.95, 9, 3.95, 13, 3.9), ST(6.55, 6.5, 6.55, 9, 3.65),
  ];
  let k = 0;
  const S = (type, x0, y0, x1, y1, span, top = 0.4, top2) => { const a = Q(x0, y0), b = Q(x1, y1); return { id: 'sl' + ++k, type, x0: a[0], y0: a[1], x1: b[0], y1: b[1], span, top, ...(top2 === undefined ? {} : { top2 }) }; };
  const panels = [
    S('SP', 0, 9, 1.95, 13, 'x'), S('SP', 1.95, 9, 3.9, 13, 'x'), S('SP', 3.9, 9, 6.45, 13, 'x'), S('SP', 6.45, 9, 9, 13, 'x'),
    S('SP', 0, 6.5, 5, 9, 'y'), S('SP', 5, 6.5, 6.5, 9, 'y'), S('S1', 6.5, 6.5, 9, 9, 'xy', 0.38),
    S('SP', 0, 2.5, 2.5, 6.5, 'x'), S('SP', 2.5, 2.5, 5, 6.5, 'x'), S('SP', 5, 2.5, 7, 6.5, 'x'), S('SP', 7, 2.5, 9, 6.5, 'x'),
    S('S2', 9, 9, 10, 13, 'x', 0.3), S('S2', 9, 6.5, 10, 9, 'x', 0.38), S('S2', 9, 2.5, 10, 6.5, 'x', 0.3),
    S('S2', 0, 13, 3.9, 14.4, 'y', 0.38), S('S1', 0.8, 0, 4.2, 2.5, 'xy', 0.38),
    S('S2', 4.2, 1.3, 5, 2.5, 'y', 0.38, 0.33), S('S2', 5, 1.3, 9, 2.5, 'y', 0.33, 0),
    S('S3', 0, 0, 5, 2.5, 'xy', 3.55),
  ];
  const rafters = [
    { roof: 'rf1', ys: ['B', 'C', 'D', 'E'].map((g) => ({ g, o: 0 })), purlins: [0, 1, 2, 3.1, 4.3, 5.4, 6.4, 7.4], type: 'RAF' },
    { roof: 'rf2', ys: ['B', 'C', 'D', 'E'].map((g) => ({ g, o: 0 })), purlins: [0, 1, 2, 3.1, 4.1, 5.1], type: 'RAF' },
  ];

  // ---------- ไฟฟ้า EE-03, EE-04 ----------
  const dv = (id, t, x, y, extra = {}) => ({ id, t, at: Q(x, y), ...extra });
  const devices = [
    dv('c1', 'down', 1.25, 3.5, { sw: 'c' }), dv('c2', 'down', 3.75, 3.5, { sw: 'c' }), dv('d1', 'down', 1.25, 5.5, { sw: 'd' }), dv('d2', 'down', 3.75, 5.5, { sw: 'd' }),
    dv('e1', 'down', 1.25, 7.75, { sw: 'e' }), dv('e2', 'down', 3.75, 7.75, { sw: 'e' }), dv('f1', 'down', 5.37, 7.75, { sw: 'f' }),
    dv('g1', 'down', 7.5, 7.65, { sw: 'g' }), dv('g2', 'down', 9.2, 7.65, { sw: 'g' }),
    dv('h1', 'down', 6.1, 5.5, { sw: 'h' }), dv('h2', 'down', 6.1, 3.5, { sw: 'h' }), dv('i1', 'down', 8.1, 5.5, { sw: 'i' }), dv('i2', 'down', 8.1, 3.5, { sw: 'i' }),
    dv('j1', 'down', 5.25, 12, { sw: 'j' }), dv('j2', 'down', 5.25, 10, { sw: 'j' }), dv('k1', 'down', 7.75, 12, { sw: 'k' }), dv('k2', 'down', 7.75, 10, { sw: 'k' }),
    dv('l1', 'batten', 1, 11, { sw: 'l', rot: 90 }), dv('l2', 'batten', 3, 11, { sw: 'l', rot: 90 }), dv('m1', 'batten', 1.35, 13.18, { sw: 'm', rot: 0, h: 2.3 }), dv('b1', 'batten', 2.6, 0.95, { sw: 'b', rot: 0, h: 2.75 }),
    dv('a1', 'wall', -0.1, 2.9, { sw: 'a', dir: [-1, 0] }), dv('a2', 'wall', 0.2, -0.1, { sw: 'a', dir: [0, -1] }), dv('a3', 'wall', 4.8, -0.1, { sw: 'a', dir: [0, -1] }),
    dv('a4', 'wall', 8.6, 2.4, { sw: 'a', dir: [0, -1] }), dv('a5', 'wall', 10.1, 6.7, { sw: 'a', dir: [1, 0] }),
    dv('n1', 'wall', -0.1, 12.4, { sw: 'n', dir: [-1, 0] }), dv('n2', 'wall', -0.1, 8.8, { sw: 'n', dir: [-1, 0] }), dv('n3', 'wall', 4.6, 13.1, { sw: 'n', dir: [0, 1] }), dv('n4', 'wall', 9.1, 12.6, { sw: 'n', dir: [1, 0] }),
    dv('s1', 'sw', 4.3, 2.6, { sw: 'a,b,c,d', n: 4 }), dv('s2', 'sw', 4.95, 6.2, { sw: 'e', n: 1 }), dv('s3', 'sw', 6.25, 6.65, { sw: 'f,g', n: 2 }), dv('s4', 'sw', 6.25, 6.45, { sw: 'h,i', n: 2 }),
    dv('s5', 'sw', 6.55, 9.15, { sw: 'j,k', n: 2 }), dv('s6', 'sw', 3.85, 9.45, { sw: 'l', n: 1 }), dv('s7', 'sw', 2.45, 12.95, { sw: 'm,n', n: 2 }),
    dv('q1', 'photo', 4.4, 2.35, { sw: 'a' }), dv('q2', 'photo', 4.1, 13.15, { sw: 'n' }),
    dv('cu', 'cu', 0.06, 2.85), dv('rb', 'rb', 0.06, 3.33),
    dv('r1', 'wp', 0.55, 13.15, { ckt: 'F3' }), dv('r2', 'outlet', 2.42, 12.95, { ckt: 'F3' }), dv('r3', 'outlet', 1.12, 9.05, { ckt: 'F3' }), dv('r4', 'outlet', 2.42, 9.05, { ckt: 'F3' }),
    dv('r5', 'outlet', 7.75, 9.15, { ckt: 'F3' }), dv('r6', 'outlet', 8.95, 12.6, { ckt: 'F3' }),
    dv('r7', 'outlet', 0.05, 6.25, { ckt: 'F2' }), dv('r8', 'outlet', 0.87, 2.55, { ckt: 'F2' }), dv('r9', 'wp', 0.45, 2.35, { ckt: 'F2' }), dv('r10', 'outlet', 4.95, 5.1, { ckt: 'F2' }),
    dv('r11', 'outlet', 4.95, 4.8, { ckt: 'F2' }), dv('r12', 'outlet', 5.15, 5.1, { ckt: 'F2' }), dv('r13', 'outlet', 8.75, 6.45, { ckt: 'F2' }), dv('r14', 'outlet', 8.75, 2.55, { ckt: 'F2' }),
    dv('t1', 'rj', 4.95, 5.4), dv('t2', 'rj', 8.45, 2.55), dv('t3', 'rj', 8.95, 12.3), dv('v1', 'tv', 4.95, 4.48), dv('v2', 'tv', 5.15, 4.8), dv('v3', 'tv', 7.5, 9.15),
    dv('tb', 'tvbox', 4.95, 4.0), dv('wh', 'wh', 9.33, 8.85, { ckt: 'F4', h: 2.2 }),
  ];
  const lk = (str, ckt) => str.split(' ').map((p) => [...p.split('-'), ckt]);
  const links = [
    ...lk('c1-c2 s1-c2 c2-d2 d1-d2 d2-e2 e1-e2 e2-f1 e2-s2 f1-s3 s3-g1 g1-g2 s3-s4 s4-h1 h1-i1 h1-h2 i1-i2 f1-j2 j2-s5 j2-j1 j2-k2 k2-k1 j2-l2 l2-l1 l2-s6 l2-s7 s7-m1 s7-q2 q2-n3 n3-n1 n3-n4 n1-n2 s1-b1 s1-q1 q1-a3 a3-a2 a2-a1 a3-a4 a4-a5 f1-cu', 'F1'),
    ...lk('cu-r8 r8-r7 r8-r9 r8-r11 r11-r10 r10-r12 r10-r13 r13-r14', 'F2'),
    ...lk('cu-r4 r4-r3 r4-r2 r2-r1 r4-r5 r5-r6', 'F3'),
    ['cu', 'wh', 'F4'],
    ...lk('tb-v1 tb-v2 tb-v3', 'TV'), ...lk('rb-t1 rb-t2 rb-t3', 'LAN'),
  ];

  // ---------- สุขาภิบาล SN-04 ถึง SN-06 (แนวเขตที่ดินและท่อระบายน้ำรอบที่ดินใช้พิกัดคงที่ ไม่เลื่อนตามกริดบ้าน) ----------
  const abs = (x, y) => [x, y];
  const pipe = (id, t, size, pts, extra = {}) => ({ id, t, size, pts, ...extra });
  const equip = (id, t, name, at, extra = {}) => ({ id, t, name, at, ...extra });
  const sanitary = {
    equipment: [
      equip('tank', 'tank', 'ถังเก็บน้ำสแตนเลส 1 ลบ.ม. (มอก.989)', Q(-0.95, 12.37), { d: 1.0, h: 1.6 }),
      equip('pump', 'pump', 'เครื่องสูบน้ำอัตโนมัติ ≥ 200 วัตต์ 28 ลิตร/นาที ที่ 12 ม.', Q(-0.95, 13.81), { w: 0.4, l: 0.6, h: 0.45 }),
      equip('grease', 'box', 'ถังดักไขมันสำเร็จรูป 30 ลิตร', Q(-0.56, 9.93), { w: 0.4, l: 0.6 }),
      equip('septic', 'septic', 'ถังบำบัดน้ำเสียสำเร็จรูป ชนิดเกรอะ-กรองไร้อากาศ ≥ 1 ลบ.ม./วัน', Q(11.0, 7.25), { d: 1.28, h: 1.6 }),
      equip('meter', 'meter', 'มาตรวัดน้ำ Ø1/2"', abs(-0.95, -2.29)),
      equip('wc', 'wc', 'โถส้วม (WC)', Q(7.1, 8.55), { dir: -1 }), equip('lav', 'lav', 'อ่างล้างหน้า (LAV)', Q(8.29, 8.68)), equip('sh', 'sh', 'ฝักบัว (SH)', Q(9.2, 8.85)),
      equip('fd1', 'fd', 'ช่องระบายน้ำพื้น (FD) 2"', Q(7.76, 8.7)), equip('fd2', 'fd', 'ช่องระบายน้ำพื้น (FD) 2"', Q(9.64, 8.7)),
      equip('fco1', 'fco', 'ช่องล้างท่อ (FCO) 4"', Q(6.79, 8.5)), equip('fco2', 'fco', 'ช่องล้างท่อ (FCO) 2"', Q(7.54, 8.3)),
      equip('sink', 'sink', 'อ่างล้างจาน (SINK)', Q(0.33, 10.8)),
      equip('t1', 'tap', 'ก๊อกน้ำ 1/2"', Q(0.42, 13.15)), equip('t2', 'tap', 'ก๊อกน้ำ 1/2"', Q(-0.15, 2.5)), equip('t3', 'tap', 'ก๊อกน้ำ 1/2"', Q(9.17, 2.5)), equip('t4', 'tap', 'ก๊อกน้ำ 1/2"', Q(8.85, 8.85)),
      equip('rd', 'fd', 'RD+RL 3" หลังคา ค.ส.ล.', Q(0.2, 0.2)),
      ...[[-1.85, 15.24], [-1.85, 9.22], [-1.85, 3.18], [-1.85, -2.85], [5, -2.85], [11.85, -2.85], [11.85, 6.21], [11.85, 15.24]].map((p, i) => equip('mh' + (i + 1), 'mh', 'บ่อพักสำเร็จรูป 0.40×0.40 ม. พร้อมฝา ค.ส.ล.', abs(...p), { w: 0.4, l: 0.4 })),
    ],
    gutters: [{ id: 'gt1', pts: [Q(4.56, 14.7), Q(-0.3, 14.7), Q(-0.3, 13.05)], w: 0.3 }],
    pipes: [
      pipe('cw1', 'CW', '3/4"', [abs(-0.95, -3.6), abs(-0.95, -2.29), Q(-0.95, 11.87)]),
      pipe('cw2', 'CW', '3/4"', [Q(-0.95, 12.87), Q(-0.95, 13.81), Q(-0.95, 14.99), Q(10.25, 14.99), Q(10.25, 8.7)]),
      pipe('cw3', 'CW', '1/2"', [Q(10.25, 8.7), Q(10.25, 2.5), Q(9.17, 2.5)]),
      pipe('cw4', 'CW', '3/4" BY-PASS', [Q(-0.95, 14.5), Q(-1.65, 14.5), Q(-1.65, 11.3), Q(-0.95, 11.3)]),
      pipe('cw5', 'CW', '1/2"', [Q(0.42, 14.99), Q(0.42, 13.15)]),
      pipe('cw6', 'CW', '1/2"', [Q(-0.95, 2.5), Q(-0.15, 2.5)]),
      pipe('cw7', 'CW', '3/4"', [Q(10.25, 8.7), Q(9.81, 8.7), Q(9.81, 8.98), Q(6.91, 8.98)]),
      pipe('s1', 'S', '4"', [Q(6.79, 8.5), Q(10.91, 8.5), Q(11, 8.4), Q(11, 7.85)]),
      pipe('w1', 'W', '2"', [Q(7.54, 8.3), Q(10.9, 8.3), Q(11, 8.2)]),
      pipe('w2', 'W', '2"', [Q(7.76, 8.7), Q(7.76, 8.4), Q(7.85, 8.3)]), pipe('w3', 'W', '2"', [Q(9.64, 8.7), Q(9.64, 8.4), Q(9.73, 8.3)]),
      pipe('w4', 'W', '2"', [Q(8.29, 8.92), Q(8.29, 8.38), Q(8.38, 8.3)]),
      pipe('w5', 'W', '4"', [Q(11, 6.61), Q(11, 6.3), [near(GX, 11.1), 6.21], abs(11.65, 6.21)]),
      pipe('w6', 'W', '4"', [Q(-0.3, 14.85), Q(-0.3, 15.14), [near(GX, -0.4), 15.24], abs(-1.65, 15.24)]),
      pipe('k1', 'K', '2"', [Q(0.5, 10.63), Q(-0.38, 10.63), Q(-0.56, 10.45), Q(-0.56, 9.34), [near(GX, -0.68), 9.22], abs(-1.65, 9.22)]),
      pipe('v1', 'V', '2"', [Q(7.54, 8.5), Q(7.54, 8.95)]), pipe('v2', 'V', '1 1/2"', [Q(8.29, 8.95), Q(8.29, 8.4)]), pipe('v3', 'V', '2"', [Q(7.6, 8.4), Q(9.4, 8.4), Q(9.4, 8.95)]),
      pipe('v4', 'V', '2"', [Q(10.8, 7.45), Q(10.8, 8.83), Q(9.4, 8.83)], { h: -0.1 }),
      pipe('r1', 'R', '3"', [Q(0.2, 0.2), Q(-0.3, 0.2), abs(-1.7, -0.95), abs(-1.7, -2.65)]),
      pipe('d1', 'D', 'Ø0.20', [abs(-1.85, 15.24), abs(-1.85, 9.22), abs(-1.85, 3.18), abs(-1.85, -2.85), abs(5, -2.85)]),
      pipe('d2', 'D', 'Ø0.20', [abs(11.85, 15.24), abs(11.85, 6.21), abs(11.85, -2.85), abs(5, -2.85)]),
      pipe('d3', 'D', 'Ø0.20', [abs(5, -2.85), abs(5, -4.0)]),
    ],
  };

  // ---------- ปรับอากาศและระบายอากาศ M-01, M-02 ----------
  const hvac = {
    units: [
      { id: 'fc1', t: 'cassette', name: 'FCS-1/01', text: '36,000 BTU/ชม.', at: Q(2.5, 5.06), h: 3.0 },
      { id: 'fc2', t: 'wall', name: 'FCW-1/02', text: '15,000 BTU/ชม.', at: Q(7.2, 6.4), h: 2.6, rot: 0 },
      { id: 'fc3', t: 'wall', name: 'FCW-1/03', text: '18,000 BTU/ชม.', at: Q(8.9, 11), h: 2.6, rot: 90 },
      { id: 'cu1', t: 'cdu', name: 'CU-1/01', text: '', at: Q(9.5, 5.86), h: 0.3 }, { id: 'cu2', t: 'cdu', name: 'CU-1/02', text: '', at: Q(9.5, 4.93), h: 0.3 }, { id: 'cu3', t: 'cdu', name: 'CU-1/03', text: '', at: Q(9.5, 9.75), h: 0.3 },
      { id: 'ef1', t: 'fan', name: 'EF-1', text: '520 CFM', at: Q(-0.05, 12.7), h: 2.5 }, { id: 'ce2', t: 'fan', name: 'CEF-2', text: '80 CFM', at: Q(0.4, 8.6), h: 3.1 },
      { id: 'ce3', t: 'fan', name: 'CEF-3', text: '230 CFM', at: Q(7.7, 8.6), h: 3.1 }, { id: 'ce1a', t: 'fan', name: 'CEF-1', text: '50 CFM', at: Q(8.64, 9.33), h: 3.1 }, { id: 'ce1b', t: 'fan', name: 'CEF-1', text: '50 CFM', at: Q(8.42, 6.26), h: 3.1 },
    ],
    lines: [
      { id: 'rl1', t: 'ref', pts: [Q(2.83, 5.4), Q(2.83, 6.48), Q(9.15, 6.48), Q(9.25, 5.86)] }, { id: 'rl2', t: 'ref', pts: [Q(7.6, 6.4), Q(9.2, 6.4), Q(9.2, 4.93)] }, { id: 'rl3', t: 'ref', pts: [Q(8.95, 10.6), Q(9.2, 10.6), Q(9.2, 9.75)] },
      { id: 'du2', t: 'duct', size: 'Ø6"', pts: [Q(0.3, 8.6), Q(-0.1, 8.6)] }, { id: 'du3', t: 'duct', size: 'Ø10"', pts: [Q(7.8, 8.6), Q(10.1, 8.6)] },
      { id: 'du1', t: 'duct', size: 'Ø6"', pts: [Q(8.74, 9.33), Q(9.1, 9.33)] }, { id: 'du4', t: 'duct', size: 'Ø6"', pts: [Q(8.52, 6.26), Q(9.1, 6.26)] },
    ],
  };

  return {
    structure: { foundation: 'pile', footings, posts, beams, ties, panels, rafters },
    elec: { devices, links },
    sanitary, hvac,
    // ขนาดที่ดินน้อยที่สุดตามแบบ 14.20 × 18.60 ม. · ทิศเหนือและพิกัดภูมิศาสตร์เป็นค่าตั้งต้น ต้องกรอกของที่ดินจริง
    site: { x0: -2.1, x1: 12.1, y0: -3.1, y1: 15.5, north: 0, lat: 13.75, lon: 100.5 },
    project: { owner: '', location: '', deed: '', architect: '', architectNo: '', engineer: '', engineerNo: '', electrical: '', electricalNo: '', sanitaryEng: '', sanitaryNo: '', drawn: '', soil: '' },
  };
}

// พิกัดของโครงสร้างและงานระบบที่ต้องเลื่อนตามกริด
export function systemRefs(m) {
  const out = [];
  const p = (q) => q && out.push(['x', q[0]], ['y', q[1]]);
  const s = m.structure, e = m.elec, w = m.sanitary, h = m.hvac;
  if (s) {
    [...s.footings, ...s.posts].forEach((o) => p(o.at));
    [...s.beams, ...s.ties].forEach((o) => { p(o.a); p(o.b); });
    s.panels.forEach((o) => out.push(['x', o.x0], ['x', o.x1], ['y', o.y0], ['y', o.y1]));
    s.rafters.forEach((r) => r.ys.forEach((y) => out.push(['y', y])));
  }
  if (e) e.devices.forEach((d) => p(d.at));
  if (w) { w.equipment.forEach((d) => p(d.at)); [...w.pipes, ...w.gutters].forEach((d) => d.pts.forEach(p)); }
  if (h) { h.units.forEach((d) => p(d.at)); h.lines.forEach((d) => d.pts.forEach(p)); }
  return out;
}

const ceilingAt = (m, x, y) => {
  const r = m.rooms.find((r) => inPoly(x, y, r.poly.map((p) => pt(m, p))));
  return m.floorLevel + (r?.ceiling ?? 2.7);
};
export function deviceHeight(m, d) {
  if (d.h !== undefined) return m.floorLevel + d.h;
  const [x, y] = pt(m, d.at);
  if (d.t === 'down' || d.t === 'batten') return ceilingAt(m, x, y);
  return m.floorLevel + ({ wall: 2.3, sw: 0.9, photo: 2.5, cu: 1.65, rb: 1.7, outlet: 0.45, wp: 1.3, rj: 0.45, tv: 0.9, tvbox: 2.2, wh: 2.2 }[d.t] ?? 0.45);
}

// โครงเหล็กหลังคาแต่ละท่อน: {type, a:[x,y,h], b:[x,y,h]} (h = ระดับกึ่งกลางหน้าตัด)
export function roofSteel(m) {
  const out = [], s = m.structure;
  for (const t of s.ties) {
    const a = pt(m, t.a), b = pt(m, t.b), h = t.top - STEEL.BS1.h / 2;
    out.push({ id: t.id, type: 'BS1', a: [...a, h], b: [...b, h] });
  }
  for (const g of s.rafters) {
    const r = m.roofs.find((x) => x.id === g.roof);
    if (!r || !r.rise.endsWith('x')) continue;
    const bx = rectOf(m, r), c = Math.cos((r.pitch * Math.PI) / 180);
    const at = (x, y, up) => [x, y, roofUnderside(m, r, x, y) + up / c];
    for (const yr of g.ys) { const y = ry(m, yr); out.push({ type: 'RAF', roof: r.id, a: at(bx.x0, y, 0.075), b: at(bx.x1, y, 0.075) }); }
    const W = g.purlins[g.purlins.length - 1], w = bx.x1 - bx.x0;
    for (const u of g.purlins) {
      const d = (u / W) * w, x = r.rise === '+x' ? bx.x0 + d : bx.x1 - d;
      out.push({ type: 'PUR', roof: r.id, a: at(x, bx.y0, 0.2125), b: at(x, bx.y1, 0.2125) });
    }
  }
  // ดั้งเหล็กแนวกริดกลาง: จากหัวเสาถึงใต้จันทันหลังคา 1
  const r1 = m.roofs.find((r) => r.id === 'rf1');
  if (r1) {
    const b1 = rectOf(m, r1);
    for (const p of s.posts) {
      const [x, y] = pt(m, p.at);
      if (p.at[0].g !== '2' || y < b1.y0 || y > b1.y1) continue;
      const top = roofUnderside(m, r1, x, y);
      if (top - p.top > 0.2) out.push({ type: 'CX', a: [x, y, p.top], b: [x, y, top] });
    }
  }
  // โครงหลังคาคลุมซักล้าง S-17
  const r3 = m.roofs.find((r) => r.id === 'rf3');
  if (r3) {
    const b = rectOf(m, r3), yE = b.y0, yO = b.y1 - 0.1;
    for (const x of [b.x0 + 0.1, b.x1 - 0.1]) {
      const hT = roofUnderside(m, r3, x, yE), hO = roofUnderside(m, r3, x, yO);
      out.push({ type: 'PUR', a: [x, yE, hT - 0.06], b: [x, yO, hO - 0.06] }, { type: 'PUR', a: [x, yE, hT - 0.76], b: [x, yO, hO - 0.1] });
    }
    for (const y of [yE + 0.1, yO]) out.push({ type: 'PUR', a: [b.x0, y, roofUnderside(m, r3, 0, y) + 0.06], b: [b.x1, y, roofUnderside(m, r3, 0, y) + 0.06] });
  }
  return out;
}

const dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const beamLen = (m, b) => { const p = pt(m, b.a), q = pt(m, b.b); return Math.hypot(p[0] - q[0], p[1] - q[1]); };
const kgm = (d) => (d * d) / 162;

// ---------- ถอดปริมาณ ----------
export function quantities(m) {
  const s = m.structure, steel = { RB6: 0, RB9: 0, DB12: 0, DB16: 0, DB20: 0 };
  const bar = (d, L) => { steel[(d >= 12 ? 'DB' : 'RB') + d] += kgm(d) * L; };
  const V = { footing: 0, column: 0, beam: 0, slab: 0, lean: 0 };
  let piles = 0, plank = 0, form = 0;
  for (const f of s.footings) {
    const F = FOOTINGS[f.type]; if (!F) continue;
    const A = polyArea(F.shape), per = F.shape.reduce((a, p, i) => { const q = F.shape[(i + 1) % F.shape.length]; return a + Math.hypot(p[0] - q[0], p[1] - q[1]); }, 0);
    V.footing += A * F.t; V.lean += A * 0.05; form += per * F.t;
    if (s.foundation === 'pile') piles += F.piles.length;
    bar(12, F.bars * (F.w - 0.1 + 2 * (F.t - 0.1) + 0.1) + F.bars * (F.d - 0.1 + 2 * (F.t - 0.1) + 0.1));
    bar(F.tie, per);
  }
  for (const p of s.posts) {
    const C = COLUMNS[p.type]; if (!C) continue;
    const L = p.top - FOOTING_BOTTOM - 0.25;
    V.column += C.b * C.h * L; form += 2 * (C.b + C.h) * L;
    bar(C.bars[1], C.bars[0] * (L + 0.7)); bar(C.stir[0], Math.ceil(L / C.stir[1]) * (2 * (C.b + C.h) - 0.05));
  }
  for (const b of s.beams) {
    const B = BEAMS[b.type]; if (!B) continue;
    const L = beamLen(m, b), vis = Math.max(0, L - 0.2);
    V.beam += B.b * B.h * vis; form += (2 * B.h + B.b) * vis;
    for (const [n, d] of [...B.top, ...B.bot]) bar(d, n * (L + 0.3));
    if (B.mid) bar(B.mid[1], B.mid[0] * Math.min(B.mid[2], L));
    const n = B.stir[2] ? Math.ceil(Math.min(2, L) / B.stir[2]) + Math.ceil(Math.max(0, L - 2) / B.stir[1]) : Math.ceil(L / B.stir[1]);
    bar(B.stir[0], n * (2 * (B.b + B.h) - 0.05));
  }
  for (const p of s.panels) {
    const r = rectOf(m, p), A = (r.x1 - r.x0) * (r.y1 - r.y0), T = SLABS[p.type];
    if (p.type === 'SP') { plank += A; V.slab += A * 0.05; continue; } // เหล็กทับหน้า: ปร.4 ใช้ WIRE MESH แยกรายการ จึงไม่รวมใน RB6
    V.slab += A * T.t; form += A;
    for (const [d, sp] of T.bars) bar(d, (A / sp) * 1.1);
  }
  const st = { RAF: 0, BS1: 0, PUR: 0, CX: 0 };
  for (const t of roofSteel(m)) st[t.type] += dist3(t.a, t.b) * STEEL[t.type].kg;
  const roofArea = m.roofs.reduce((a, r) => { const b = rectOf(m, r); return a + ((b.x1 - b.x0) * (b.y1 - b.y0)) / Math.cos((r.pitch * Math.PI) / 180); }, 0);
  const pipes = {};
  for (const p of m.sanitary.pipes) {
    const q = p.pts.map((x) => pt(m, x)), key = `${p.t} ${p.size.replace(' BY-PASS', '')}`;
    let L = 0; for (let i = 1; i < q.length; i++) L += Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]);
    pipes[key] = (pipes[key] || 0) + L;
  }
  const dev = {};
  for (const d of m.elec.devices) dev[d.t] = (dev[d.t] || 0) + (d.n || 1);
  const ops = {};
  for (const o of m.openings) { const k = `${o.tag}|${fmt(o.w)}×${fmt(o.h)}`; (ops[k] ||= { tag: o.tag, o, n: 0 }).n++; }
  let wallArea = 0;
  for (const w of m.walls) { const I = wallInfo(m, w); wallArea += I.L * (w.base ? 1.4 : 3.0) - m.openings.filter((o) => o.wall === w.id).reduce((a, o) => a + o.w * o.h, 0); }
  return { piles, concrete: V.footing + V.column + V.beam + V.slab, V, form, rebar: steel, plank, steel: st, roofArea, pipes, dev, ops: Object.values(ops), wallArea };
}

// ---------- ตรวจแบบ: โครงสร้างที่เปลี่ยนจากต้นฉบับ + เกณฑ์เบื้องต้น ----------
const spanName = (m, b) => {
  const g = (r) => (typeof r === 'object' ? r.g + (r.o ? (r.o > 0 ? '+' : '−') + fmt(Math.abs(r.o)) : '') : fmt(r));
  return `${g(b.a[0])}/${g(b.a[1])} ถึง ${g(b.b[0])}/${g(b.b[1])}`;
};
export function structuralReview(m) {
  const base = defaultHouse(), out = [], bs = base.structure, s = m.structure;
  const push = (text, kind, id) => out.push({ level: 'bad', text, kind, id });
  for (const b of s.beams) {
    const o = bs.beams.find((x) => x.id === b.id); if (!o) { push(`คานเพิ่มใหม่ ${b.type}`, 'beam', b.id); continue; }
    const L = beamLen(m, b), L0 = beamLen(base, o);
    if (b.type !== o.type) push(`คาน ${spanName(m, b)} เปลี่ยนชนิด ${o.type} → ${b.type}`, 'beam', b.id);
    if (Math.abs(L - L0) > 0.011) push(`คาน ${b.type} ${spanName(m, b)} ช่วงยาว ${fmt(L0)} → ${fmt(L)} ม.`, 'beam', b.id);
  }
  for (const f of s.footings) {
    const o = bs.footings.find((x) => x.id === f.id);
    if (o && o.type !== f.type) push(`ฐานราก ${f.at[0].g}/${f.at[1].g} เปลี่ยน ${o.type} → ${f.type}`, 'footing', f.id);
  }
  const trib = (mm, id) => { // พื้นที่รับน้ำหนักโดยประมาณจากระยะเสาข้างเคียง
    const f = mm.structure.footings.find((x) => x.id === id); if (!f) return 0;
    const [x, y] = pt(mm, f.at), all = mm.structure.footings.map((q) => pt(mm, q.at));
    const half = (v, list) => { const a = list.filter((t) => t < v - 0.01), b = list.filter((t) => t > v + 0.01); return (a.length ? (v - Math.max(...a)) / 2 : 0) + (b.length ? (Math.min(...b) - v) / 2 : 0); };
    return half(x, all.map((p) => p[0])) * half(y, all.map((p) => p[1]));
  };
  for (const f of s.footings) {
    const a = trib(m, f.id), a0 = trib(base, f.id);
    if (a0 && a > a0 * 1.02) push(`ฐานราก ${f.type} ที่ ${f.at[0].g}/${f.at[1].g} รับพื้นที่เพิ่ม ${(100 * (a / a0 - 1)).toFixed(0)}%`, 'footing', f.id);
  }
  for (const p of s.panels) {
    if (p.type !== 'SP') continue;
    const o = bs.panels.find((x) => x.id === p.id); if (!o) continue;
    const sp = (mm, q) => { const r = rectOf(mm, q); return q.span === 'x' ? r.x1 - r.x0 : r.y1 - r.y0; };
    if (sp(m, p) > sp(base, o) + 0.011) push(`พื้นสำเร็จรูป SP ช่วงพาด ${fmt(sp(base, o))} → ${fmt(sp(m, p))} ม.`);
  }
  for (const g of s.rafters) {
    const r = m.roofs.find((x) => x.id === g.roof), r0 = base.roofs.find((x) => x.id === g.roof); if (!r || !r0) continue;
    const b = rectOf(m, r), b0 = rectOf(base, r0);
    if (b.x1 - b.x0 > b0.x1 - b0.x0 + 0.011) push(`${r.name}: จันทันและระยะแปยาวขึ้น ${fmt(b0.x1 - b0.x0)} → ${fmt(b.x1 - b.x0)} ม.`);
    if (r.pitch !== r0.pitch || r.eaveH !== r0.eaveH) push(`${r.name}: ความลาดหรือระดับหลังอะเสเปลี่ยนจากเดิม`);
  }
  for (const w of m.walls) {
    if (w.base) continue; // ตั้งบนอะเสเหล็ก ไม่ใช่คานชั้นล่าง
    const I = wallInfo(m, w), need = [0.25, 0.5, 0.75].map((t) => [I.ax + I.ux * I.L * t, I.ay + I.uy * I.L * t]);
    const ok = need.every(([x, y]) => s.beams.some((b) => {
      if (b.level !== 'floor') return false;
      const p = pt(m, b.a), q = pt(m, b.b), dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy) || 1e-9;
      const t = ((x - p[0]) * dx + (y - p[1]) * dy) / L, d = Math.abs((x - p[0]) * dy - (y - p[1]) * dx) / L;
      return t > -0.15 && t < L + 0.15 && d < 0.16;
    }));
    if (!ok) push(`${w.name || w.id} ไม่มีคานรองรับตลอดแนว`, 'wall', w.id);
  }
  return out;
}

export function permitChecks(m) {
  const S = m.site, out = [];
  const add = (name, rule, value, ok, src) => out.push({ name, rule, value, ok, src });
  // ระยะร่นของผนังที่มีช่องเปิด
  const sides = { ซ้าย: ['x', S.x0], ขวา: ['x', S.x1], หน้า: ['y', S.y0], หลัง: ['y', S.y1] };
  for (const [nm, [ax, v]] of Object.entries(sides)) {
    let d = Infinity;
    for (const w of m.walls) {
      if (w.kind !== 'ext' || !m.openings.some((o) => o.wall === w.id)) continue;
      const I = wallInfo(m, w); const par = ax === 'x' ? Math.abs(I.ux) < 0.01 : Math.abs(I.uy) < 0.01;
      if (!par) continue;
      const c = (ax === 'x' ? I.ax : I.ay), lo = nm === 'ซ้าย' || nm === 'หน้า';
      const dd = (lo ? c - v : v - c) - w.t / 2, mid = ax === 'x' ? (m.grids.x[0].pos + m.grids.x.at(-1).pos) / 2 : (m.grids.y[0].pos + m.grids.y.at(-1).pos) / 2;
      if (lo ? c < mid : c > mid) d = Math.min(d, dd);
    }
    if (d < Infinity) add(`ผนังมีช่องเปิดด้าน${nm} ห่างเขตที่ดิน`, '≥ 2.00 ม.', `${fmt(d)} ม.`, d >= 1.995, 'หลักเกณฑ์ผังบริเวณ ข้อ 7.1');
  }
  const land = (S.x1 - S.x0) * (S.y1 - S.y0);
  // คิดพื้นที่ปกคลุมจากขอบหลังคารวม (ไม่นับส่วนซ้อนกัน) ด้วยตารางละเอียด 0.1 ม.
  let cov = 0;
  const rs = [...m.roofs, ...m.porchFrames].map((r) => rectOf(m, r));
  for (let x = S.x0 + 0.05; x < S.x1; x += 0.1) for (let y = S.y0 + 0.05; y < S.y1; y += 0.1) if (rs.some((r) => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1)) cov += 0.01;
  const area = m.rooms.reduce((a, r) => a + polyArea(r.poly.map((p) => pt(m, p))), 0);
  add('ที่ว่างปราศจากสิ่งปกคลุม', '≥ 30% ของพื้นที่ชั้นที่มากที่สุด', `${(land - cov).toFixed(1)} ตร.ม. (${((100 * (land - cov)) / area).toFixed(0)}%)`, land - cov >= 0.3 * area, 'หลักเกณฑ์ผังบริเวณ ข้อ 4');
  const mh = m.sanitary.pipes.filter((p) => p.t === 'D').flatMap((p) => { const q = p.pts.map((x) => pt(m, x)); return q.slice(1).map((b, i) => Math.hypot(b[0] - q[i][0], b[1] - q[i][1])); });
  if (mh.length) add('ระยะบ่อพักท่อระบายน้ำ', '≤ 12 ม.', `มากสุด ${fmt(Math.max(...mh))} ม.`, Math.max(...mh) <= 12.005, 'หลักเกณฑ์ผังบริเวณ ข้อ 3');
  add('ความลาดท่อระบายน้ำรอบบ้าน', '≥ 1:200', '1:400 (ตามแบบ SN-04)', false, 'หลักเกณฑ์ผังบริเวณ ข้อ 3');
  for (const r of m.rooms.filter((r) => r.name.includes('นอน'))) {
    const p = r.poly.map((q) => pt(m, q)), xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
    const A = polyArea(p), W = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    add(`${r.name}: พื้นที่และด้านแคบสุด`, '≥ 8 ตร.ม. และ ≥ 2.50 ม.', `${A.toFixed(2)} ตร.ม. / ${fmt(W)} ม. (แนวศูนย์กลางผนัง)`, A >= 8 && W >= 2.5, 'กฎกระทรวง ฉบับที่ 55 ข้อ 20');
  }
  for (const r of m.rooms.filter((r) => /นอน|พัก|ทาน/.test(r.name))) add(`${r.name}: ความสูงถึงฝ้า`, '≥ 2.60 ม.', `${fmt(r.ceiling ?? 2.7)} ม.`, (r.ceiling ?? 2.7) >= 2.6, 'กฎกระทรวง ฉบับที่ 55 ข้อ 22');
  for (const r of m.rooms) {
    if (!/นอน|พัก|ทาน|ครัว|น้ำ/.test(r.name)) continue;
    const p = r.poly.map((q) => pt(m, q)), A = polyArea(p); let a = 0;
    for (const o of m.openings) {
      const w = m.walls.find((x) => x.id === o.wall); if (!w || w.kind !== 'ext') continue;
      const I = wallInfo(m, w), u = o.at + o.w / 2;
      const hit = [0.3, -0.3].some((n) => inPoly(I.ax + I.ux * u + I.nx * n, I.ay + I.uy * u + I.ny * n, p, 0));
      if (hit && (o.kind === 'window' || o.glass || o.sill === 0)) a += o.w * o.h;
    }
    add(`${r.name}: ช่องแสง/ช่องเปิดสู่ภายนอก`, '≥ 10% ของพื้นที่ห้อง', `${a.toFixed(2)} ตร.ม. (${((100 * a) / A).toFixed(0)}%)`, a >= 0.1 * A, 'กฎกระทรวง ฉบับที่ 39 (แสงและอากาศธรรมชาติ)');
  }
  return out;
}

export const rectCorners = (m, o) => rectPts(rectOf(m, o));
