// จัดสวนรอบบ้านด้วยพรรณไม้ที่ปลูกทั่วไปในไทย
// พื้นที่ (ทางเดิน ลานจอดรถ สนามหญ้า แปลงริมรั้ว) คำนวณใหม่จากตัวบ้านทุกครั้ง · ต้นไม้เก็บใน m.garden จึงย้ายและเปลี่ยนพันธุ์ได้
import { inPoly, storeyView } from './model.js';
import { context, roomIs } from './autogen.js';

// ราคาวัสดุ/ค่าแรงต่อต้น เป็นราคาประเมินจากร้านต้นไม้ทั่วไป ต้องสืบราคาจริง
// form = ทรงต้น · leafShape/leafSize = รูปใบและขนาดใบจริง (ยาว×กว้าง ม.) · flowerShape = รูปดอก · bloom = ช่วงออกดอก · flex = ความอ่อนไหวตามลม 0–1
export const PLANTS = {
  cassia: { name: 'ราชพฤกษ์', sci: 'Cassia fistula', kind: 'tree', form: 'open', h: 7, d: 5.5, gap: 5.5, size: 'สูง 2.5–3 ม.', price: [1800, 350], leaf: 0x4f8a3c, flower: 0xf2c400, trunk: 0x7d6b58, leafShape: 'pinnate', leafSize: [0.35, 0.16], flowerShape: 'raceme', bloom: 'มี.ค.–พ.ค.', flex: 0.5, leafNote: 'ใบประกอบแบบขนนก ใบย่อยรูปไข่ 3–8 คู่', flowerNote: 'ช่อดอกห้อยระย้ายาว 30–50 ซม. สีเหลืองทอง', note: 'ไม้ประจำชาติ ดอกเหลืองช่วง มี.ค.–พ.ค. ให้ร่มเงา ปลูกห่างตัวบ้าน' },
  tabebuia: { name: 'ชมพูพันธุ์ทิพย์', sci: 'Tabebuia rosea', kind: 'tree', form: 'oval', h: 8, d: 6, gap: 6, size: 'สูง 2.5–3 ม.', price: [1500, 350], leaf: 0x5d8f41, flower: 0xf29ac0, trunk: 0x6f6458, leafShape: 'palmate', leafSize: [0.3, 0.3], flowerShape: 'trumpet', bloom: 'ธ.ค.–ก.พ.', flex: 0.5, leafNote: 'ใบประกอบแบบนิ้วมือ 5 ใบย่อย', flowerNote: 'ดอกรูปแตรสีชมพูออกเป็นช่อที่ปลายกิ่ง', note: 'ดอกชมพูหน้าหนาว ทนแล้ง โตเร็ว' },
  mango: { name: 'มะม่วง', sci: 'Mangifera indica', kind: 'tree', form: 'dome', h: 6, d: 6, gap: 6, size: 'กิ่งตอน สูง 1.5 ม.', price: [450, 250], leaf: 0x2f6b2a, fruit: 0xc9b33a, flower: 0xefe3b0, trunk: 0x5a4636, leafShape: 'lance', leafSize: [0.25, 0.06], flowerShape: 'panicle', bloom: 'ม.ค.–ก.พ. ผลแก่ เม.ย.–พ.ค.', flex: 0.3, leafNote: 'ใบเดี่ยวรูปหอก เขียวเข้มเป็นมัน ใบอ่อนสีแดงอมน้ำตาล', flowerNote: 'ช่อดอกเล็กสีครีมตั้งขึ้นที่ปลายกิ่ง', note: 'ไม้ผล ร่มทึบ ให้ร่มฝั่งตะวันตก' },
  plumeria: { name: 'ลีลาวดี', sci: 'Plumeria', kind: 'tree', form: 'candelabra', h: 4, d: 4, gap: 3.5, size: 'สูง 1.5–2 ม.', price: [1200, 250], leaf: 0x6aa84f, flower: 0xfff2d6, trunk: 0x8c8172, leafShape: 'oblong', leafSize: [0.3, 0.09], flowerShape: 'star5', bloom: 'เกือบทั้งปี มากช่วง มี.ค.–มิ.ย.', flex: 0.2, leafNote: 'ใบใหญ่รูปขอบขนาน รวมเป็นกระจุกที่ปลายกิ่งอวบ', flowerNote: 'ดอก 5 กลีบบิดเวียน สีขาวใจเหลือง หอม', note: 'ดอกหอม ทนแล้ง ดูแลง่าย ปลูกใกล้ทางเข้าได้' },
  terminalia: { name: 'หูกระจง', sci: 'Terminalia ivorensis', kind: 'tree', form: 'tiered', h: 8, d: 5, gap: 5, size: 'สูง 2.5–3 ม.', price: [1200, 350], leaf: 0x5f9a45, trunk: 0x6e665c, leafShape: 'obovate', leafSize: [0.07, 0.035], bloom: 'ดอกเล็กไม่เด่น', flex: 0.6, leafNote: 'ใบเล็กรูปไข่กลับ ออกเป็นกระจุกที่ปลายกิ่ง กิ่งแผ่เป็นชั้นตามแนวนอน', note: 'ทรงชั้นสวย ให้ร่มโปร่ง ใบร่วงน้อย' },
  coconut: { name: 'มะพร้าวน้ำหอม', sci: 'Cocos nucifera', kind: 'palm', form: 'palm', h: 6, d: 5, gap: 5, size: 'สูง 1.5 ม.', price: [350, 250], leaf: 0x5f8f3a, fruit: 0x6f8f2a, trunk: 0x8a7a62, leafShape: 'frond', leafSize: [3.5, 1.2], bloom: 'ออกจั่นตลอดปี', flex: 0.8, leafNote: 'ทางใบแบบขนนกยาว 3–4 ม. ใบย่อยเรียวยาว', flowerNote: 'จั่นดอกสีครีมใต้ทางใบ ติดผลเป็นทะลาย', note: 'ให้ผล ปลูกห่างหลังคาเพราะทางใบและลูกร่วง' },
  areca: { name: 'หมากเหลือง', sci: 'Dypsis lutescens', kind: 'clump', form: 'clump', h: 3, d: 2.2, gap: 2, size: 'กอ สูง 1.5 ม.', price: [450, 120], leaf: 0x6f9a35, trunk: 0xa9a23c, leafShape: 'frond', leafSize: [1.4, 0.6], bloom: '-', flex: 0.9, leafNote: 'ทางใบโค้งสีเขียวอมเหลือง ก้านทางเหลือง ลำต้นเป็นข้อปล้อง', note: 'ปาล์มกอ ใช้บังสายตา แดดรำไร' },
  ixora: { name: 'เข็มเศรษฐี', sci: 'Ixora', kind: 'shrub', form: 'mound', h: 0.8, d: 0.8, gap: 0.6, size: 'ถุง 8 นิ้ว', price: [60, 20], leaf: 0x3f7a35, flower: 0xd8382a, leafShape: 'elliptic', leafSize: [0.09, 0.035], flowerShape: 'umbel', bloom: 'ทั้งปี', flex: 0.3, leafNote: 'ใบเดี่ยวรูปรี ออกตรงข้าม เป็นมัน', flowerNote: 'ช่อดอกกลมแน่น ดอกย่อย 4 กลีบสีแดงสด', note: 'ดอกแดงทั้งปี ตัดแต่งเป็นพุ่มได้' },
  bougainvillea: { name: 'เฟื่องฟ้า', sci: 'Bougainvillea', kind: 'shrub', form: 'arching', h: 1.5, d: 1.5, gap: 1.3, size: 'กระถาง 10 นิ้ว', price: [180, 30], leaf: 0x4b7f34, flower: 0xc2287c, leafShape: 'ovate', leafSize: [0.07, 0.045], flowerShape: 'bract', bloom: 'ทั้งปี มากหน้าแล้ง', flex: 0.6, leafNote: 'ใบรูปไข่ปลายแหลม กิ่งโค้งมีหนาม', flowerNote: 'ใบประดับบางคล้ายกระดาษ 3 ใบล้อมดอกจริงสีขาว', note: 'ชอบแดดจัด ทนแล้งมาก' },
  wrightia: { name: 'โมก', sci: 'Wrightia religiosa', kind: 'shrub', form: 'upright', h: 1.6, d: 1, gap: 0.9, size: 'สูง 0.8 ม.', price: [120, 25], leaf: 0x4a8a3a, flower: 0xffffff, leafShape: 'lance', leafSize: [0.06, 0.02], flowerShape: 'star5', bloom: 'ทั้งปี', flex: 0.4, leafNote: 'ใบเล็กรูปหอก ออกตรงข้าม', flowerNote: 'ดอกเล็กสีขาว 5 กลีบ ห้อยลง หอมเย็น', note: 'ดอกขาวหอม ไม้มงคล' },
  murraya: { name: 'แก้ว', sci: 'Murraya paniculata', kind: 'shrub', form: 'mound', h: 2, d: 1.4, gap: 1.2, size: 'สูง 1 ม.', price: [250, 40], leaf: 0x2f7a32, flower: 0xfbfbf2, leafShape: 'pinnate', leafSize: [0.12, 0.07], flowerShape: 'star5', bloom: 'ออกดอกเป็นรุ่นหลังฝนตก', flex: 0.35, leafNote: 'ใบประกอบขนนกเล็ก ใบย่อยรูปไข่เป็นมัน', flowerNote: 'ดอกขาว 5 กลีบเป็นช่อ หอมแรงช่วงเย็น', note: 'พุ่มแน่น ตัดแต่งได้ ดอกหอม' },
  cordyline: { name: 'หมากผู้หมากเมีย', sci: 'Cordyline fruticosa', kind: 'shrub', form: 'cane', h: 1.2, d: 0.6, gap: 0.5, size: 'ถุง 8 นิ้ว', price: [50, 15], leaf: 0x8b1e3f, leafShape: 'strap', leafSize: [0.4, 0.08], bloom: '-', flex: 0.6, leafNote: 'ใบยาวรูปใบหอกสีแดงม่วง เรียงเวียนเป็นกระจุกปลายลำ', note: 'ใบแดงม่วง ทนร่ม' },
  carmona: { name: 'ชาฮกเกี้ยน', sci: 'Carmona retusa', kind: 'hedge', form: 'hedge', h: 0.9, d: 0.5, gap: 0.4, size: 'ถุง 6 นิ้ว', price: [35, 10], leaf: 0x2e6b2e, flower: 0xffffff, leafShape: 'obovate', leafSize: [0.03, 0.015], flowerShape: 'star5', bloom: 'ดอกเล็กประปรายทั้งปี', flex: 0.15, leafNote: 'ใบเล็กมากรูปไข่กลับ เขียวเข้ม หนาแน่น', note: 'รั้วต้นไม้เตี้ย ตัดแต่งรูปทรงได้' },
  ficus: { name: 'ไทรเกาหลี', sci: 'Ficus annulata', kind: 'hedge', form: 'hedge', h: 2, d: 0.6, gap: 0.5, size: 'สูง 1.2 ม.', price: [90, 15], leaf: 0x3d7d32, leafShape: 'elliptic', leafSize: [0.07, 0.03], bloom: '-', flex: 0.2, leafNote: 'ใบรูปรีปลายแหลม เป็นมัน', note: 'รั้วต้นไม้สูง บังสายตาข้างบ้าน' },
};
export const ZONES = { walk: ['ทางเดินคอนกรีตรอบบ้าน กว้าง 0.80 ม.', 0xc7c2b8], drive: ['ลานคอนกรีตทางรถเข้าและทางเดินหน้าบ้าน', 0xb9b4aa], lawn: ['สนามหญ้านวลน้อย', 0x7fae55], gravel: ['โรยกรวดแม่น้ำ', 0xd8d2c4], bed: ['แปลงปลูกริมรั้ว ดินผสมและวัสดุคลุมดิน', 0x6b5a45] };
const STYLE = { lawn: ['cassia', 'mango', 'tabebuia', 'plumeria', 'coconut', 'terminalia'], easy: ['plumeria', 'coconut', 'areca', 'plumeria'] };
const G = 0.25; // ขนาดช่องตาราง
// ขนาดที่แสดงในภาพ: ต้นไม้หลังปลูกราว 3 ปี ไม่ใช่ขนาดโตเต็มที่ จึงได้สัดส่วนกับตัวบ้าน (ระยะปลูกยังคิดจากขนาดโตเต็มที่)
const YOUNG = { tree: [0.52, 0.46], palm: [0.6, 0.62], clump: [0.62, 0.6], hedge: [0.66, 0.8], shrub: [0.75, 0.8] };
export const youngSize = (P) => { const [a, b] = YOUNG[P.kind] || [1, 1]; return { h: P.h * a, d: P.d * b, k: b }; };
export const GATE = { car: 3.5, walk: 1.5 }; // ช่องทางเข้าแคบสุด (ม.)

const ground = (m) => storeyView(m.full || m, 1);
// แบ่งที่ดินเป็นช่องและบอกชนิดพื้นที่ของแต่ละช่อง
export function zones(m0, style = 'lawn') {
  const m = ground(m0), c = context(m), S = m.site, nx = Math.max(1, Math.round((S.x1 - S.x0) / G)), ny = Math.max(1, Math.round((S.y1 - S.y0) / G)), cell = new Array(nx * ny).fill('');
  const at = (i, j) => [S.x0 + (i + 0.5) * G, S.y0 + (j + 0.5) * G], slabs = [...m.slabs, ...m.porchFrames];
  const built = (x, y, t = 0) => c.at(x, y, t) || slabs.some((s) => { const r = rect(m, s); return x > r.x0 - t && x < r.x1 + t && y > r.y0 - t && y < r.y1 + t; });
  // ทางรถเข้า: หน้าโรงจอดรถถึงเขตที่ดินด้านหน้า · ทางเดิน: หน้าประตูหรือเฉลียงหน้าบ้านถึงถนน
  const lanes = c.rooms.filter((k) => roomIs(k.r, 'garage')).map((k) => ({ ...wide(k.x0, k.x1, GATE.car, S), y0: S.y0, y1: k.y0 + 0.1, car: true }));
  const front = c.rooms.filter((k) => k.out && !roomIs(k.r, 'garage') && k.y0 - S.y0 < (c.box.y0 - S.y0) + 0.5).sort((a, b) => a.y0 - b.y0)[0];
  if (front) { const mx = (front.x0 + front.x1) / 2; lanes.push({ ...wide(mx - 0.6, mx + 0.6, GATE.walk, S), y0: S.y0, y1: front.y0 + 0.1 }); }
  const inLane = (x, y) => lanes.some((r) => x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const [x, y] = at(i, j), edge = Math.min(x - S.x0, S.x1 - x, y - S.y0, S.y1 - y);
    cell[j * nx + i] = built(x, y) ? 'house' : inLane(x, y) ? 'drive' : built(x, y, 0.8) ? 'walk' : edge < 0.6 ? 'bed' : style === 'easy' ? 'gravel' : 'lawn';
  }
  const area = {}; for (const k of cell) area[k] = (area[k] || 0) + G * G;
  return { S, nx, ny, cell, at, lanes, area, c, kind: (x, y) => { const i = Math.floor((x - S.x0) / G), j = Math.floor((y - S.y0) / G); return i < 0 || j < 0 || i >= nx || j >= ny ? 'out' : cell[j * nx + i]; } };
}
// ขยายช่องให้กว้างอย่างน้อย w โดยไม่เลยเขตที่ดิน
const wide = (a, b, w, S) => { const half = Math.max(w, b - a) / 2, lo = S.x0 + 0.3, hi = S.x1 - 0.3; let c = (a + b) / 2; c = Math.min(Math.max(c, Math.min(lo + half, (lo + hi) / 2)), Math.max(hi - half, (lo + hi) / 2)); return { x0: Math.max(lo, c - half), x1: Math.min(hi, c + half) }; };
// รั้วรอบที่ดิน: ช่องประตูรั้วจากทางเข้าจริง (ช่องที่ห่างกันไม่ถึง 1 ม. รวมเป็นช่องเดียว) และตำแหน่งเสาทุกต้น มีเสาที่มุมและสองข้างประตูเสมอ
export function fenceOf(Z) {
  const S = Z.S, gates = [], open = S.fence === 'open'; // open = หน้าบ้านโล่งแบบหมู่บ้านสมัยใหม่ มีรั้วเฉพาะด้านข้างและหลัง
  if (!open) for (const l of [...Z.lanes].sort((a, b) => a.x0 - b.x0)) { const p = gates.at(-1); if (p && l.x0 < p.x1 + 1) { p.x1 = Math.max(p.x1, l.x1); p.car ||= !!l.car; } else gates.push({ x0: l.x0, x1: l.x1, car: !!l.car }); }
  const runs = [], posts = [], run = (a, b) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.25) return; const n = Math.max(1, Math.ceil(L / 2.5 - 1e-6)), P = Array.from({ length: n + 1 }, (_, k) => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
    for (const p of P) if (!posts.some((q) => Math.hypot(q.at[0] - p[0], q.at[1] - p[1]) < 0.1)) posts.push({ at: p });
    for (let k = 0; k < n; k++) runs.push([P[k], P[k + 1]]);
  };
  let x = S.x0; if (!open) for (const g of gates) { run([x, S.y0], [g.x0, S.y0]); x = g.x1; } if (!open) run([x, S.y0], [S.x1, S.y0]);
  run([S.x1, S.y0], [S.x1, S.y1]); run([S.x1, S.y1], [S.x0, S.y1]); run([S.x0, S.y1], [S.x0, S.y0]);
  for (const g of gates) for (const gx of [g.x0, g.x1]) { const p = posts.find((q) => Math.hypot(q.at[0] - gx, q.at[1] - S.y0) < 0.1); if (p) p.gate = true; else posts.push({ at: [gx, S.y0], gate: true }); }
  return { gates, runs, posts, length: runs.reduce((a, [p, q]) => a + Math.hypot(p[0] - q[0], p[1] - q[1]), 0) };
}
const rect = (m, s) => { const p = (r, ax) => (typeof r === 'number' ? r : (m.grids[ax].find((g) => g.id === r.g)?.pos ?? 0) + (r.o || 0)); const x0 = p(s.x0, 'x'), x1 = p(s.x1, 'x'), y0 = p(s.y0, 'y'), y1 = p(s.y1, 'y'); return { x0: Math.min(x0, x1), x1: Math.max(x0, x1), y0: Math.min(y0, y1), y1: Math.max(y0, y1) }; };

// ระยะถึงช่องที่ไม่ใช่พื้นปลูก (บ้าน ทางเดิน ทางรถ) · edge = นับเขตที่ดินด้วย
function clearance(Z, x, y, lim = 4, edge = true) {
  let d = edge ? Math.min(x - Z.S.x0, Z.S.x1 - x, y - Z.S.y0, Z.S.y1 - y) : lim;
  const r = Math.ceil(lim / G), i0 = Math.floor((x - Z.S.x0) / G), j0 = Math.floor((y - Z.S.y0) / G);
  for (let j = Math.max(0, j0 - r); j <= Math.min(Z.ny - 1, j0 + r); j++) for (let i = Math.max(0, i0 - r); i <= Math.min(Z.nx - 1, i0 + r); i++) {
    const k = Z.cell[j * Z.nx + i]; if (k === 'lawn' || k === 'gravel' || k === 'bed') continue; const [a, b] = Z.at(i, j); d = Math.min(d, Math.hypot(a - x, b - y) - G / 2);
  }
  return d;
}
// สร้างผังต้นไม้ใหม่ทั้งหมด
export function makeGarden(m, style = m.brief?.garden || 'lawn') {
  const Z = zones(m, style), S = Z.S, plants = [], add = (t, x, y) => plants.push({ id: `p${plants.length + 1}`, t, at: [Math.round(x * 100) / 100, Math.round(y * 100) / 100] }), far = (x, y, d) => plants.every((p) => Math.hypot(p.at[0] - x, p.at[1] - y) >= d);
  const free = (Z.area.lawn || 0) + (Z.area.gravel || 0);
  // ไม้ยืนต้น: เลือกจุดที่ห่างตัวบ้านมากที่สุดก่อน ห่างกันตามขนาดทรงพุ่ม
  const cand = []; for (let j = 0; j < Z.ny; j += 2) for (let i = 0; i < Z.nx; i += 2) { const k = Z.cell[j * Z.nx + i]; if (k === 'lawn' || k === 'gravel') { const [x, y] = Z.at(i, j), e = Math.min(x - S.x0, S.x1 - x, y - S.y0, S.y1 - y); if (e >= 0.7) cand.push([x, y, clearance(Z, x, y, 5, false)]); } }
  cand.sort((a, b) => b[2] - a[2] || a[1] - b[1] || a[0] - b[0]);
  const list = STYLE[style] || STYLE.lawn, maxTrees = Math.max(1, Math.min(6, Math.round(free / 28)));
  const front = ([x, y]) => y < Z.c.box.y0; let nf = 0; // หน้าบ้านปลูกไม้ยืนต้นได้ต้นเดียวริมที่ดิน ไม่ให้บังตัวบ้าน
  for (let n = 0, miss = 0; n < maxTrees && miss < list.length; ) {
    const t = list[(n + miss) % list.length], P = PLANTS[t], need = Math.max(1.2, P.d * 0.3);
    const q = cand.find(([x, y, cl]) => cl >= need && far(x, y, P.gap) && (!front([x, y]) || (!nf && Math.min(x - S.x0, S.x1 - x) < 2)));
    if (q) { if (front(q)) nf++; add(t, q[0], q[1]); n++; miss = 0; } else miss++;
  }
  // รั้วต้นไม้: ด้านหน้าเตี้ย ด้านข้างและหลังสูง เว้นช่องทางเข้า
  const line = (t, a, b) => { const P = PLANTS[t], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.floor(L / P.gap); for (let k = 0; k <= n; k++) { const x = a[0] + ((b[0] - a[0]) * k) / Math.max(1, n), y = a[1] + ((b[1] - a[1]) * k) / Math.max(1, n); if (Z.kind(x, y) === 'bed' && clearance(Z, x, y, 1) > 0.3 && far(x, y, P.gap * 0.9)) add(t, x, y); } };
  const e = 0.35;
  line('carmona', [S.x0 + e, S.y0 + e], [S.x1 - e, S.y0 + e]);
  line('ficus', [S.x0 + e, S.y0 + 1.2], [S.x0 + e, S.y1 - e]); line('ficus', [S.x1 - e, S.y0 + 1.2], [S.x1 - e, S.y1 - e]); line('ficus', [S.x0 + 1, S.y1 - e], [S.x1 - 1, S.y1 - e]);
  // ไม้พุ่มดอกริมทางเดินด้านหน้าบ้าน
  const B = Z.c.box, accents = style === 'easy' ? ['bougainvillea', 'cordyline'] : ['ixora', 'bougainvillea', 'wrightia', 'murraya'];
  let k = 0;
  for (let x = B.x0; x <= B.x1; x += 1.2) { const y = B.y0 - 1.25; if (Z.kind(x, y) === 'lawn' || Z.kind(x, y) === 'gravel') { const t = accents[k++ % accents.length]; if (far(x, y, 1.1)) add(t, x, y); } }
  return { style, plants };
}

// สวนของบ้าน: ที่เก็บไว้ หรือสร้างจากแบบถ้ายังไม่เคยจัด (จำผลไว้จนกว่าแบบจะเปลี่ยน)
let memo = { key: '', g: null };
export function gardenOf(m0) {
  const m = m0.full || m0; if (m.garden) return m.garden;
  const key = JSON.stringify([m.houseId, m.site, m.rooms, m.walls, m.slabs, m.grids, m.brief?.garden]);
  if (memo.key !== key) memo = { key, g: makeGarden(m) };
  return memo.g;
}
// สรุปปริมาณสำหรับราคาและตารางพรรณไม้
export function gardenQty(m) {
  const g = gardenOf(m), Z = zones(m, g.style), count = {};
  for (const p of g.plants) count[p.t] = (count[p.t] || 0) + 1;
  return { g, Z, count, area: Z.area };
}
// ต้นไม้ที่ทับตัวบ้านหรือทางเดินหลังแก้แบบ
export function gardenIssues(m) {
  const g = gardenOf(m), Z = zones(m, g.style), out = [];
  for (const p of g.plants) { const P = PLANTS[p.t], k = Z.kind(...p.at); if (!P) continue; if (k === 'house' || k === 'out') out.push([p, `${P.name} ที่ (${p.at.map((v) => v.toFixed(2)).join(', ')}) อยู่${k === 'out' ? 'นอกที่ดิน' : 'ในตัวบ้าน'}`]); else if ((P.kind === 'tree' || P.kind === 'palm') && clearance({ ...Z, cell: Z.cell.map((c) => (c === 'house' ? 'house' : 'lawn')) }, ...p.at, 3, false) < 1.5) out.push([p, `${P.name} ห่างตัวบ้านไม่ถึง 1.50 ม. รากและกิ่งอาจรบกวนบ้าน`]); }
  return out;
}
