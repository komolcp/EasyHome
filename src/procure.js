// แผนจัดซื้อตามช่วงก่อสร้าง: แบ่งรายการจากหน้าประมาณราคาเป็นช่วงงาน บอกวันสั่ง วันส่ง จำนวนเที่ยว และที่กอง เพื่อไม่ให้ของขวางงาน
import { pt, rectOf, levelOf } from './model.js';
import { cat } from './catalog.js';
import { quantities } from './engineering.js';
import { zones, gardenOf } from './garden.js';
import { estimate } from './cost.js';
import { PRICE_DATE } from './costdata.js';
import { makeXLS } from './xls.js';
import { userCost } from './costui.js';
import { download, fileBase } from './export.js';

// ช่วงงาน: [รหัส, ชื่อ, วันบ่มหรือรอที่บวกเพิ่ม, สัดส่วนคนงานที่ทำพร้อมกันได้, ข้อควรระวังเรื่องพื้นที่]
export const PHASES = [
  ['P', 'เตรียมพื้นที่ ตีผัง', 1, 0.5, 'กำหนดจุดกองวัสดุและทางรถเข้าให้เสร็จก่อนของชุดแรกมา'],
  ['F', 'เสาเข็ม ฐานราก ตอม่อ', 3, 1, 'กองดินขุดห่างปากหลุมอย่างน้อย 1 ม. และอย่ากองเหล็กทับแนวฐานราก'],
  ['G', 'คานและพื้นชั้นล่าง ท่อใต้พื้น', 4, 1, 'วางท่อใต้พื้นให้ครบก่อนเทพื้น คอนกรีตสั่งวันเทเท่านั้น'],
  ['U', 'เสา คาน และพื้นชั้นบน', 14, 1, 'ไม้แบบและค้ำยันกินที่ทั้งชั้นล่าง อย่าเพิ่งส่งอิฐหรือกระเบื้อง'],
  ['W', 'ก่อผนัง ฉาบปูน ฝังท่อร้อยสาย', 5, 1, 'ส่งอิฐเป็นเที่ยวตามที่ก่อได้ กระจายกองในตัวบ้านใกล้แนวผนัง ไม่วางซ้อนกลางพื้น'],
  ['R', 'อเส ดั้ง โครงหลังคา แป', 1, 0.8, 'เหล็กยาว 6 ม. วางขนานรั้วบนหมอนไม้ ทาสีกันสนิมก่อนยกขึ้น'],
  ['T', 'มุงหลังคา ครอบสัน', 1, 0.8, 'ยกกระเบื้องขึ้นโครงทันทีที่ของถึง กระจายน้ำหนักทั่วหลังคา'],
  ['D', 'ประตู หน้าต่าง', 1, 0.7, 'วัดช่องจริงหลังฉาบก่อนสั่งผลิต เก็บในบ้านที่มุงหลังคาแล้ว'],
  ['E', 'ไฟฟ้าและประปาภายใน', 1, 0.7, 'ของชิ้นเล็กราคาสูง เก็บห้องที่ล็อกได้'],
  ['C', 'ฝ้าเพดาน', 1, 0.7, 'แผ่นยิปซัมวางราบในร่ม ห้ามโดนฝน ส่งเข้าแต่ละชั้นโดยตรง'],
  ['L', 'ปูกระเบื้อง บันได ราว', 3, 0.8, 'วางกล่องกระเบื้องชิดผนังห้องที่จะปูทีหลัง เว้นทางเดิน'],
  ['Z', 'ทาสี', 2, 0.8, 'เก็บสีในร่ม อากาศถ่ายเท ห่างประกายไฟ'],
  ['K', 'สุขภัณฑ์ แอร์ เฟอร์นิเจอร์', 1, 0.6, 'ส่งหลังทาสีเสร็จ ติดตั้งทันที ไม่ต้องกอง'],
  ['Y', 'รั้ว งานนอกบ้าน จัดสวน', 1, 0.8, 'ย้ายกองวัสดุและเศษก่อสร้างออกให้หมดก่อนปูหญ้า'],
];
const MAP = [
  ['P', /^setout$/], ['F', /^(dig|sand|lean|pile)$/], ['G', /^(fill|septic|fco|pipe_[SWK] .*)$/], ['W', /^(brick|brick2|siding|plastIn|plastOut|stiff|conduit)$|^fc_(screen|planter|frame)$/], ['R', /^(steel_|rust)/], ['T', /^(tileRoof|fibreRoof|metalRoof|tileCap|metalCap|fascia|gutter|foil)$/],
  ['D', /^op_/], ['E', /^(dev_|cable|ground|fan|heater|ih|ev|pipe_|tank|pump|meter)/], ['C', /^ceil$/], ['L', /^(fl_|wallTile|fd$|curb|tread|rail)/], ['Z', /^paint|^fc_/], ['K', /^(wc|lav|sink|sh|tap|glass)$|^acp?_|^furn_/], ['Y', /./],
];
// วิธีสั่งและเก็บ: [รหัสรายการ, สั่งล่วงหน้า (วัน), ส่งก่อนใช้ (วัน), ที่กอง y=ลาน i=ในบ้าน d=ใช้ทันที, ตร.ม. ที่กองต่อหน่วย, วิธีเก็บ, หน่วยซื้อจริง]
const KEEP = [
  [/^conc$|^lean$/, 3, 0, 'd', 0, 'รถโม่เทจากถนนหรือทางรถ ไม่ต้องกอง จองคิวล่วงหน้า', (q) => `รถโม่ 5 ลบ.ม. ราว ${Math.ceil(q / 5)} เที่ยว`],
  [/^sand$/, 2, 1, 'y', 1.2, 'กองบนพลาสติก กั้นขอบไม่ให้ไหลลงทางระบายน้ำ'],
  [/^pile$/, 10, 1, 'y', 0.2, 'วางบนหมอนไม้ใกล้ปั้นจั่น ตามลำดับที่จะตอก'],
  [/^(RB|DB)\d/, 5, 2, 'y', 0.002, 'ยกพ้นดินบนหมอนไม้ คลุมผ้าใบ แยกมัดตามขนาด', (q, i) => { const d = +i.id.slice(2), w = (d * d) / 162; return `เส้นยาว 10 ม. ราว ${Math.ceil(q / (w * 10))} เส้น`; }],
  [/^(form|nail|wire)$/, 3, 2, 'y', 0.03, 'ไม้แบบวางซ้อนเป็นตั้ง ตะปูและลวดเก็บในโรงเก็บ'],
  [/^(plank|mesh)$/, 10, 0, 'd', 0, 'ให้รถเครนยกวางบนคานทันที ไม่กองพื้น'],
  [/^brick2?$/, 5, 1, 'y', 0.25, 'ตั้งบนพื้นเรียบ สูงไม่เกิน 1.5 ม.', (q, i) => (/มวลเบา/.test(i.name) ? `ก้อน 20×60 ซม. ราว ${Math.ceil(q * 8.34).toLocaleString('en-US')} ก้อน` : `อิฐราว ${Math.ceil(q * (i.id === 'brick2' ? 276 : 138)).toLocaleString('en-US')} ก้อน`)],
  [/^(plastIn|plastOut|stiff|siding)$/, 4, 1, 'i', 0, 'ปูนวางบนพาเลตในร่ม ซื้อพอใช้ไม่เกิน 2 สัปดาห์'],
  [/^steel_/, 7, 3, 'y', 0.002, 'วางบนหมอนไม้ขนานรั้ว ทากันสนิมก่อนยก'], [/^rust$/, 3, 3, 'i', 0, 'เก็บในร่ม'],
  [/^(tileRoof|fibreRoof)$/, 14, 1, 'y', 0.045, 'ตั้งบนพาเลตใกล้จุดยก สูงไม่เกิน 2 ชั้นพาเลต', (q, i) => (i.id === 'tileRoof' ? `ราว ${Math.ceil(q * 11).toLocaleString('en-US')} แผ่น` : '')],
  [/^metalRoof$/, 10, 0, 'd', 0, 'สั่งรีดตามความยาวจริง ยกขึ้นมุงวันเดียวกัน'], [/^(tileCap|metalCap|fascia|gutter|foil)$/, 14, 1, 'y', 0.02, 'สั่งพร้อมกระเบื้องเพื่อให้สีล็อตเดียวกัน'],
  [/^op_/, 30, 1, 'i', 0, 'ตั้งพิงผนังในบ้าน รองพื้นและกันกระแทก'],
  [/^conduit$/, 4, 1, 'i', 0, 'ฝังก่อนฉาบ เก็บในร่ม'], [/^(dev_|cable|ground|fan|heater|ih|ev)/, 7, 1, 'i', 0, 'เก็บห้องล็อก', (q, i) => (i.id === 'cable' ? `ม้วน 100 ม. ราว ${Math.ceil(q / 100)} ม้วน` : '')],
  [/^pipe_/, 4, 1, 'y', 0.02, 'วางราบในที่ร่ม ไม่ให้แดดเผา', (q) => `ท่อนละ 4 ม. ราว ${Math.ceil(q / 4)} ท่อน`], [/^septic$/, 7, 0, 'd', 0, 'ยกลงหลุมทันทีที่รถมาถึง'], [/^(tank|pump)$/, 7, 0, 'd', 0, 'ติดตั้งบนฐานทันที'],
  [/^ceil$/, 5, 1, 'i', 0, 'วางราบในห้อง ห้ามพิงผนัง', (q) => `แผ่น 1.20×2.40 ม. ราว ${Math.ceil((q * 1.05) / 2.88)} แผ่น`],
  [/^(fl_|wallTile)/, 10, 2, 'i', 0, 'สั่งครั้งเดียวให้ครบล็อตสีเดียวกัน เผื่อเสีย 5-10%'], [/^(tread|rail)/, 14, 1, 'i', 0, 'วัดหน้างานก่อนสั่งทำ'],
  [/^paint/, 4, 1, 'i', 0, 'เก็บในร่ม ปิดฝาให้สนิท', (q) => `สีทับหน้า 2 เที่ยว ถัง 5 แกลลอน ราว ${Math.ceil((q * 2) / 150)} ถัง`],
  [/^(wc|lav|sink|sh|tap|glass)$/, 10, 1, 'i', 0, 'เก็บในกล่องจนถึงวันติดตั้ง'], [/^acp?_/, 7, 0, 'd', 0, 'นัดช่างติดตั้งพร้อมส่ง'], [/^furn_/, 30, 0, 'd', 0, 'ส่งหลังทำความสะอาดบ้าน'],
  [/^(plant_|lawn)/, 5, 0, 'd', 0, 'ปลูกภายในวันที่ส่ง รดน้ำทันที'], [/./, 5, 1, 'y', 0.02, 'กองใกล้จุดใช้งาน ไม่ขวางทางรถ'],
];
const keepOf = (id) => KEEP.find(([r]) => r.test(id));
const r2 = (v) => Math.round(v * 100) / 100;

// สัดส่วนงานโครงสร้างที่ทำพร้อมชั้นล่าง (ตอม่อ คานคอดิน พื้นวางดิน) เทียบทั้งหลัง
function shares(m) {
  const C = cat(m), s = m.structure, lv = m.floorLevel + 0.3, cut = Math.min(m.floorLevel, 0.6), t = { column: [0, 0], beam: [0, 0], slab: [0, 0] };
  for (const p of s.posts || []) { const K = C.COLUMNS[p.type]; if (!K) continue; const b = p.base ?? C.FOOTING_BOTTOM + 0.25, A = K.b * K.h, lo = Math.max(0, Math.min(p.top, cut) - b); t.column[0] += A * lo; t.column[1] += A * Math.max(0, p.top - b); }
  for (const b of s.beams || []) { const K = C.BEAMS[b.type]; if (!K) continue; const p = pt(m, b.a), q = pt(m, b.b), v = K.b * K.h * Math.hypot(p[0] - q[0], p[1] - q[1]); t.beam[1] += v; if (b.top <= lv) t.beam[0] += v; }
  for (const p of s.panels || []) { const r = rectOf(m, p), A = (r.x1 - r.x0) * (r.y1 - r.y0) * (C.SLABS[p.type]?.t || 0.1); t.slab[1] += A; if (p.top <= lv) t.slab[0] += A; }
  return Object.fromEntries(Object.entries(t).map(([k, [a, b]]) => [k, b ? a / b : 1]));
}
// ลานกองวัสดุ: สี่เหลี่ยมใหญ่ที่สุดในที่ดินที่ไม่ใช่ตัวบ้าน ทางเดินรอบบ้าน หรือทางรถ
export function yardOf(m) {
  if (!m.site) return null;
  const Z = zones(m, gardenOf(m).style), G = (m.site.x1 - m.site.x0) / Z.nx, H = new Array(Z.nx).fill(0), top = Math.round(4.5 / G), wide = Math.round(7 / G); let best = null;
  for (let j = 0; j < Z.ny; j++) {
    for (let i = 0; i < Z.nx; i++) H[i] = ['lawn', 'gravel', 'bed'].includes(Z.cell[j * Z.nx + i]) ? H[i] + 1 : 0;
    for (let i = 0; i < Z.nx; i++) { let h = Infinity; for (let k = i; k < Math.min(Z.nx, i + wide); k++) { h = Math.min(h, H[k], top); if (h * G < 1) break; const w = k - i + 1, A = w * h * G * G - (j / Z.ny) * 1.5; if (w * G >= 1 && (!best || A > best.v + 0.01)) best = { v: A, i, w, j, h }; } } // ลานเท่ากันเลือกด้านใกล้ถนน
  }
  if (!best) return null; const [x0, y1] = [m.site.x0 + best.i * G, m.site.y0 + (best.j + 1) * G], w = best.w * G, h = best.h * G;
  const x = x0 + w / 2 - (Z.c.box.x0 + Z.c.box.x1) / 2, side = y1 <= Z.c.box.y0 + 0.5 ? 'ด้านหน้าบ้าน' : y1 - h >= Z.c.box.y1 - 0.5 ? 'ด้านหลังบ้าน' : x > 0 ? 'ด้านขวาของบ้าน' : 'ด้านซ้ายของบ้าน';
  return { x0, x1: x0 + w, y0: y1 - h, y1, area: r2(w * h), text: `${side} ขนาด ${w.toFixed(1)}×${h.toFixed(1)} ม.` };
}
// วันทำงานจันทร์ถึงเสาร์
const work = (d, n) => { const x = new Date(d), s = Math.sign(n); for (let k = Math.abs(n); k > 0; ) { x.setDate(x.getDate() + s); if (x.getDay()) k--; } if (!x.getDay()) x.setDate(x.getDate() + (s < 0 ? -1 : 1)); return x; };

// opt = { start: 'YYYY-MM-DD', crew: จำนวนคนงาน }
export function procurement(m, user = {}, opt = {}) {
  const E = estimate(m, user), q = quantities(m), sh = shares(m), crew = Math.max(2, +opt.crew || 6), box = Object.fromEntries(PHASES.map(([id]) => [id, []]));
  const put = (ph, i, qty) => { if (qty > 0.004) box[ph].push({ ...i, qty: r2(qty), money: r2(qty * i.mat), labour: r2(qty * i.lab) }); };
  const divide = (i, parts) => { const L = Object.entries(parts).filter(([, v]) => v > 1e-6), sum = L.reduce((a, [, v]) => a + v, 0); if (!sum) return put('U', i, i.qty); let left = i.qty; L.forEach(([p, v], n) => { const x = n === L.length - 1 ? left : r2((i.qty * v) / sum); left = r2(left - x); put(p, i, x); }); };
  const byEl = (w) => ({ F: w('footing') + w('column') * sh.column, G: w('beam') * sh.beam + w('slab') * sh.slab, U: w('column') * (1 - sh.column) + w('beam') * (1 - sh.beam) + w('slab') * (1 - sh.slab) });
  for (const i of E.groups.flatMap((g) => g.items)) {
    if (i.id === 'conc') divide(i, byEl((k) => q.V[k])); else if (i.id === 'form' || i.id === 'nail') divide(i, byEl((k) => q.by[k].form)); else if (i.id === 'wire') divide(i, byEl((k) => Object.values(q.by[k].steel).reduce((a, b) => a + b, 0)));
    else if (/^(RB|DB)\d/.test(i.id)) divide(i, byEl((k) => q.by[k].steel[i.id] || 0)); else if (i.id === 'plank' || i.id === 'mesh') divide(i, { G: sh.slab, U: 1 - sh.slab }); else if (i.id === 'step') put(m.upper?.length ? 'U' : 'G', i, i.qty);
    else put(MAP.find(([, r]) => r.test(i.id))[0], i, i.qty);
  }
  const yard = yardOf(m), cap = yard ? yard.area * 0.75 : 0, start = opt.start ? new Date(`${opt.start}T00:00:00`) : work(new Date(), 14); let day = start.getDay() ? start : work(start, 1), sum = 0, no = 0;
  const phases = [];
  for (const [id, name, wait, part, care] of PHASES) {
    const items = box[id]; if (!items.length && id !== 'P') continue;
    const labour = items.reduce((a, i) => a + i.labour, 0), money = items.reduce((a, i) => a + i.money, 0), days = Math.max(2, Math.ceil(labour / (crew * part * 500))) + wait, end = work(day, days - 1);
    for (const i of items) { const [, lead, before, where, a, how, buy] = keepOf(i.id); Object.assign(i, { lead, before, where, how, buy: buy?.(i.qty, i) || '', space: a * i.qty, lots: 1 }); }
    // ของเกินลาน: แบ่งส่งรายการที่กินที่มากที่สุดก่อน
    const need = () => items.reduce((x, i) => x + (i.where === 'y' ? i.space / i.lots : 0), 0), max = Math.max(1, Math.floor(days / 2));
    while (need() > cap) { const big = items.filter((i) => i.where === 'y' && i.lots < max && i.space / i.lots > 0.8).sort((a, b) => b.space / b.lots - a.space / a.lots)[0]; if (!big) break; big.lots++; }
    for (const i of items) { i.in = work(day, -i.before); if (i.before === 0) i.in = day; i.order = work(i.in, -i.lead); i.every = i.lots > 1 ? Math.max(1, Math.floor((days - wait) / i.lots)) : 0; }
    items.sort((a, b) => a.order - b.order || b.money - a.money); sum += money + labour;
    phases.push({ no: ++no, id, name, care, start: day, end, days, items, buy: items.filter((i) => i.money > 0), money, labour, total: money + labour, sum, space: need(), tight: need() > (yard ? yard.area : 0) + 0.01 });
    day = work(end, 1);
  }
  return { E, phases, yard, crew, start: phases[0]?.start || start, end: phases.at(-1)?.end || start, money: phases.reduce((a, p) => a + p.money, 0), labour: phases.reduce((a, p) => a + p.labour, 0), total: sum };
}

// ---------- เอกสาร ----------
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const B = (v, d = 0) => v.toLocaleString('th-TH', { minimumFractionDigits: d, maximumFractionDigits: d });
const day1 = (d) => d.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' });
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const PLACE = { y: 'ลานกอง', i: 'ในบ้าน', d: 'ใช้ทันที' };
const lotText = (i) => (i.lots > 1 ? `${i.lots} เที่ยว ทุก ${i.every} วัน` : 'ครั้งเดียว');
const phaseTable = (p) => `<section class="pq"><h3>${p.no}. ${esc(p.name)} <small>${day1(p.start)} ถึง ${day1(p.end)} (${p.days} วันทำงาน)</small></h3>
<p>${esc(p.care)}${p.space > 0.05 ? ` · ใช้ลานกองพร้อมกันสูงสุดราว ${B(p.space, 1)} ตร.ม.${p.tight ? ' <b class="bad">เกินลานที่มี ให้เช่าที่กองเพิ่มหรือสั่งถี่ขึ้น</b>' : ''}` : ''}</p>
${p.buy.length ? `<table><thead><tr><th>รายการซื้อ</th><th>จำนวน</th><th>ราคา/หน่วย</th><th>รวม (บาท)</th><th>สั่งซื้อ</th><th>ของเข้า</th><th>การส่ง</th><th>ที่เก็บและวิธีเก็บ</th></tr></thead><tbody>${p.buy.map((i) => `<tr><td>${esc(i.name)}${i.buy ? `<small>${esc(i.buy)}</small>` : ''}</td><td class="n">${B(i.qty, i.qty % 1 ? 2 : 0)} ${esc(i.unit)}</td><td class="n">${B(i.mat, 2)}</td><td class="n">${B(i.money)}</td><td class="d">${day1(i.order)}</td><td class="d">${day1(i.in)}</td><td>${lotText(i)}</td><td><b>${PLACE[i.where]}</b> ${esc(i.how)}</td></tr>`).join('')}</tbody>
<tfoot><tr><td colspan="3">ค่าวัสดุช่วงนี้</td><td class="n">${B(p.money)}</td><td colspan="4">ค่าแรง ${B(p.labour)} · รวม ${B(p.total)} · สะสม ${B(p.sum)} บาท</td></tr></tfoot></table>` : `<p>ช่วงนี้ไม่มีวัสดุต้องซื้อ${p.labour ? ` ค่าแรง ${B(p.labour)} บาท` : ' และไม่มีรายการค่าแรงในหน้าประมาณราคา'}</p>`}</section>`;
const summary = (P) => `<table class="ps"><thead><tr><th>ช่วง</th><th>งาน</th><th>เริ่ม</th><th>เสร็จ</th><th>ค่าวัสดุ</th><th>ค่าแรง</th><th>สะสม</th><th>ลานกอง</th></tr></thead><tbody>${P.phases.map((p) => `<tr><td class="c">${p.no}</td><td>${esc(p.name)}</td><td class="d">${day1(p.start)}</td><td class="d">${day1(p.end)}</td><td class="n">${B(p.money)}</td><td class="n">${B(p.labour)}</td><td class="n">${B(p.sum)}</td><td class="n${p.tight ? ' bad' : ''}">${p.space > 0.05 ? B(p.space, 1) : '-'}</td></tr>`).join('')}</tbody><tfoot><tr><td></td><td colspan="3">รวม</td><td class="n">${B(P.money)}</td><td class="n">${B(P.labour)}</td><td class="n">${B(P.total)}</td><td class="n">${P.yard ? `มี ${B(P.yard.area, 1)}` : '-'}</td></tr></tfoot></table>`;
const NOTE = (P) => `ราคาตั้งต้น ${PRICE_DATE} จากหน้าประมาณราคา (แก้ราคาที่นั่นแล้วเอกสารนี้เปลี่ยนตาม) ยังไม่รวมค่าดำเนินการ กำไร และภาษี · ระยะเวลาคิดจากค่าแรงหารคนงาน ${P.crew} คน วันละ 500 บาท บวกเวลาบ่มคอนกรีต ทำงานจันทร์ถึงเสาร์ ไม่หักวันหยุดนักขัตฤกษ์และวันฝนตก · วันสั่งซื้อเป็นค่าประมาณ ให้ถามระยะส่งของจากร้านอีกครั้ง`;

export function procureHTML(m, P) {
  return `<!doctype html><html lang="th"><meta charset="utf-8"><title>แผนจัดซื้อ ${esc(m.name)}</title><style>@page{size:A4 landscape;margin:10mm}body{font:13px/1.45 Sarabun,"Leelawadee UI",Tahoma,sans-serif;color:#1c262c;margin:0 auto;max-width:277mm;padding:8px}h1{font-size:21px;margin:0}h2{font-size:16px;margin:14px 0 4px}h3{font-size:15px;margin:14px 0 2px}h3 small{font-weight:400;color:#51626c}p{margin:2px 0 5px}table{border-collapse:collapse;width:100%}th,td{border:1px solid #9aa7ae;padding:3px 6px;text-align:left;vertical-align:top}th{background:#e6edf0}td small{display:block;color:#51626c}.n{text-align:right;white-space:nowrap}.c{text-align:center}.d{white-space:nowrap}tfoot td{font-weight:600;background:#f3f6f7}tr{break-inside:avoid}thead{display:table-header-group}h3,h3+p{break-after:avoid}.bad{color:#b3261e}.bar{position:sticky;top:0;background:#fff;padding:6px 0}@media print{.bar{display:none}}</style>
<div class="bar"><button onclick="print()">พิมพ์ หรือบันทึกเป็น PDF</button></div><h1>แผนจัดซื้อตามช่วงก่อสร้าง: ${esc(m.name)}</h1><p>เริ่มงาน ${day1(P.start)} · คาดว่าเสร็จ ${day1(P.end)} · คนงาน ${P.crew} คน · ลานกองวัสดุ: ${P.yard ? esc(P.yard.text) : 'แบบนี้ไม่มีข้อมูลที่ดิน ต้องกำหนดเอง'}</p><h2>สรุปเงินและพื้นที่กองแต่ละช่วง</h2>${summary(P)}${P.phases.map(phaseTable).join('')}<p>${esc(NOTE(P))}</p></html>`;
}
export function procureXLS(m, P) {
  const t = (v, s = 'cell') => ({ v, s }), n = (v) => ({ v: r2(v), s: 'num' }), top = [[t(`แผนจัดซื้อตามช่วงก่อสร้าง: ${m.name}`, 'title')], [`เริ่มงาน ${day1(P.start)} · คาดว่าเสร็จ ${day1(P.end)} · คนงาน ${P.crew} คน · ลานกอง ${P.yard?.text || '-'}`]], rows = [...top, ['ช่วง', 'รายการ', 'จำนวน', 'หน่วย', 'ราคา/หน่วย', 'รวม (บาท)', 'สั่งซื้อ', 'ของเข้า', 'การส่ง', 'ที่เก็บและวิธีเก็บ'].map((h) => t(h, 'head'))], at = [];
  for (const p of P.phases) {
    rows.push([t(String(p.no), 'group'), t(`${p.name} (${day1(p.start)} ถึง ${day1(p.end)})`, 'group'), ...Array.from({ length: 8 }, () => t('', 'group'))]); const a = rows.length + 1;
    for (const i of p.buy) { const r = rows.length + 1; rows.push([t(String(p.no), 'center'), t(i.buy ? `${i.name} (${i.buy})` : i.name), { v: i.qty, s: 'input' }, t(i.unit, 'center'), { v: i.mat, s: i.srcM === 'ป' ? 'est' : 'input' }, { f: `ROUND(C${r}*E${r},2)`, s: 'num' }, t(day1(i.order), 'center'), t(day1(i.in), 'center'), t(lotText(i)), t(`${PLACE[i.where]}: ${i.how}`)]); }
    const b = rows.length; rows.push([t('', 'group'), t('รวมค่าวัสดุช่วงนี้', 'group'), ...[0, 1, 2].map(() => t('', 'group')), b >= a ? { f: `SUM(F${a}:F${b})`, s: 'groupnum' } : { v: 0, s: 'groupnum' }, ...[0, 1, 2, 3].map(() => t('', 'group'))]); at.push([p, rows.length]);
  }
  const s = [...top, ['ช่วง', 'งาน', 'เริ่ม', 'เสร็จ', 'วันทำงาน', 'ค่าวัสดุ', 'ค่าแรง', 'รวม', 'ลานกอง (ตร.ม.)', 'ข้อควรระวัง'].map((h) => t(h, 'head'))], a = s.length + 1;
  for (const [p, r] of at) { const k = s.length + 1; s.push([t(String(p.no), 'center'), t(p.name), t(day1(p.start), 'center'), t(day1(p.end), 'center'), t(String(p.days), 'center'), { f: `'จัดซื้อ'!F${r}`, s: 'num' }, n(p.labour), { f: `F${k}+G${k}`, s: 'num' }, n(p.space), t(p.care)]); }
  const b = s.length; s.push([t('', 'total'), t('รวม', 'total'), t('', 'total'), t('', 'total'), t('', 'total'), ...['F', 'G', 'H'].map((c) => ({ f: `SUM(${c}${a}:${c}${b})`, s: 'totalnum' })), t('', 'total'), t('', 'total')], [], [null, t(NOTE(P), 'note')]);
  return makeXLS([{ name: 'สรุปช่วงงาน', cols: [6, 34, 13, 13, 10, 15, 15, 15, 14, 60], rows: s, freeze: 3, landscape: true }, { name: 'จัดซื้อ', cols: [6, 50, 12, 10, 12, 15, 13, 13, 20, 50], rows, freeze: 3, landscape: true }]);
}

export function setupProcure({ dialog, model, toast }) {
  const key = (m) => `home_project.procure.${m.houseId}`, load = (m) => { try { return JSON.parse(localStorage.getItem(key(m))) || {}; } catch { return {}; } };
  return () => {
    const m = model(), opt = load(m); let P;
    dialog.className = 'dlg-cost dlg-proc';
    const render = () => {
      P = procurement(m, userCost(m.houseId), opt);
      dialog.innerHTML = `<div class="imp-head"><b>แผนจัดซื้อตามช่วงก่อสร้าง: ${esc(m.name)}</b><button data-x="close" title="ปิด">✕</button></div>
      <div class="proc-set"><label>วันเริ่มงาน <input type="date" data-k="start" value="${iso(P.start)}"></label><label>คนงาน <input type="number" min="2" max="40" data-k="crew" value="${P.crew}"> คน</label><span>คาดว่าเสร็จ <b>${day1(P.end)}</b></span><span>ค่าวัสดุ <b>${B(P.money)}</b> + ค่าแรง <b>${B(P.labour)}</b> = <b>${B(P.total)}</b> บาท</span></div>
      <div class="cost-scroll">${P.E.missing.length ? `<p class="cost-warn">แบบนี้ยังไม่มีข้อมูลงาน: ${P.E.missing.join(', ')} แผนจึงยังไม่ครบ</p>` : ''}<p>ลานกองวัสดุที่แนะนำ: ${P.yard ? `<b>${esc(P.yard.text)}</b> ไม่ทับตัวบ้าน ทางเดินรอบบ้าน และทางรถ` : 'แบบนี้ไม่มีข้อมูลที่ดิน'}</p>${summary(P)}${P.phases.map(phaseTable).join('')}<p class="note">${esc(NOTE(P))}</p></div>
      <div class="imp-foot"><span class="grow"></span><button data-x="print">พิมพ์ / PDF</button><button data-x="xls" class="primary">ส่งออก .xls</button></div>`;
    };
    dialog.onchange = (e) => { const k = e.target.dataset.k; if (!k) return; if (e.target.value) opt[k] = e.target.value; else delete opt[k]; localStorage.setItem(key(m), JSON.stringify(opt)); render(); };
    dialog.onclick = (e) => {
      const x = e.target.closest('[data-x]')?.dataset.x; if (x === 'close') dialog.close();
      if (x === 'xls') { download(procureXLS(m, P), `${fileBase(m)}_แผนจัดซื้อ.xls`); toast('ส่งออกแผนจัดซื้อแล้ว'); }
      if (x === 'print') { const w = window.open('', '_blank'); if (!w) { toast('เบราว์เซอร์กันหน้าต่างใหม่ไว้ ให้อนุญาตแล้วกดอีกครั้ง'); return; } w.document.write(procureHTML(m, P)); w.document.close(); }
    };
    render(); dialog.showModal();
  };
}
