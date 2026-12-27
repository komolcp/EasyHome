// กรอบออกแบบ 13 หมวด: คำถามเฉพาะจุดที่ไม่แน่นอน (ไม่เกิน 7 ข้อ) ค่ามาตรฐาน สเปก และการจัดหมวดราคา
// หลัก: ใช้ข้อมูลจากแบบก่อนเสมอ ส่วนที่แบบไม่มีจึงใช้ค่ามาตรฐาน และบอกที่มาทุกหมวด
import { rectOf, wallInfo, roofUnderside, roofPolys, levelOf, storeyView, eachStorey, fmt } from './model.js';
import { cat } from './catalog.js';
import { quantities } from './engineering.js';
import { PLANTS as PL, gardenQty } from './garden.js';
import { context, frames, shafts, airPlan, zoneOpen, roomIs, autoParts } from './autogen.js';

export const CAT13 = ['การตีผัง', 'ฟุตติ้ง/ฐานราก', 'เสา', 'คานคอดิน', 'พื้น', 'ผนัง งานก่อ-ฉาบ', 'หลังคา', 'ระบบไฟฟ้า', 'ระบบสุขาภิบาล', 'ระบบปรับอากาศ', 'งานตกแต่ง', 'สุขภัณฑ์', 'งานแต่งสวน'];
export const DEFAULTS = { soil: 'hard', span: 'col', cars: '1', overhang: 'post', brick: 'aac', roofShape: 'hip', roofMat: 'cpac', power: ['wh'], zone: 'one', grade: 'std', wet: 'curb', garden: 'lawn', offset: 'plant', shaft: 'box', hall: 'room' };
export const GRADE = { k: { std: 1, mid: 1.35, lux: 2.2 }, items: /^(fl_(?!plank|porch|concrete)|wallTile|ceil|door|slide|window|wc|lav|sh|sink|tap|down|batten|wall|paintIn|paintOut|fan|glass)/ };

// ---------- สิ่งที่ตรวจพบในแบบ ----------
export function facts(m) {
  const C = cat(m), auto = new Set(C.custom ? autoParts(C.text || '') : []), drawn = (p) => !auto.has(p) && (!C.custom || !!C.parts[p]), c = context(m), F = frames(m, { span: 'long' }), S = m.site, land = (S.x1 - S.x0) * (S.y1 - S.y0);
  let cover = 0; for (let x = S.x0 + 0.1; x < S.x1; x += 0.2) for (let y = S.y0 + 0.1; y < S.y1; y += 0.2) if (c.at(x, y, 0.05)) cover += 0.04;
  const over = m.roofs.flatMap((r) => { const b = rectOf(m, r); return r.pieces && m.roofs.length > 4 ? [] : [c.box.x0 - b.x0, b.x1 - c.box.x1, c.box.y0 - b.y0, b.y1 - c.box.y1]; });
  return { C, c, auto, drawn, wide: F.list.flatMap((x) => x.wide), planted: F.planted, shafts: shafts(m).filter((h) => !h.ok), tall: c.rooms.filter((k) => !k.out && k.r.ceiling > 3.6), multi: !!m.upper?.length, garage: c.rooms.filter((k) => roomIs(k.r, 'garage')), kitchen: c.rooms.filter((k) => roomIs(k.r, 'kitchen')), baths: c.rooms.filter((k) => roomIs(k.r, 'bath')), open: zoneOpen(c), over: Math.max(0, ...over), land, free: land - cover };
}

// ---------- คำถาม ----------
// when = เงื่อนไขที่ต้องถาม (คืนข้อความบอกเหตุผล) · เรียงตามผลต่อโครงสร้างและราคา
const Q = [
  { id: 'soil', cat: 2, text: 'สภาพดินในพื้นที่ก่อสร้าง', opts: [['hard', 'ดินแข็ง ต่างจังหวัด: ฐานรากแผ่'], ['soft', 'ดินอ่อน: ต้องตอกเข็ม'], ['water', 'ใกล้แหล่งน้ำ: ตอกเข็ม']], when: (f) => !f.drawn('struct') && 'ต้องรู้เพื่อเลือกชนิดฐานราก' },
  { id: 'span', cat: 1, text: 'พื้นที่โล่งช่วงกว้าง', opts: [['col', 'เพิ่มเสากลาง'], ['long', 'ไม่มีเสากลาง ใช้คานลึก']], when: (f) => !f.drawn('struct') && f.wide.length > 0 && `พบช่วงคานยาว ${fmt(Math.max(...f.wide.map((s) => s.L)))} ม. เกิน 6 ม.` },
  { id: 'offset', cat: 3, text: 'ผนังและเสาชั้น 2 ไม่ตรงเสาชั้น 1', opts: [['plant', 'ตั้งเสาฝากบนคานชั้น 2'], ['down', 'เพิ่มเสาชั้นล่างให้ตรงกัน']], when: (f) => !f.drawn('struct') && f.planted.length > 0 && `พบเสาชั้นบน ${f.planted.length} ต้นที่อยู่กลางห้องชั้นล่าง` },
  { id: 'shaft', cat: 9, text: 'ท่อจากห้องน้ำชั้น 2', opts: [['box', 'สร้างกล่องปิดท่อมุมห้องชั้นล่าง'], ['out', 'เดินท่อนอกผนัง']], when: (f) => !f.drawn('san') && f.shafts.length > 0 && `${f.shafts.map((h) => h.k.r.name).join(', ')} ไม่ตรงห้องน้ำชั้นล่าง` },
  { id: 'roofShape', cat: 7, text: 'ทรงหลังคา', opts: [['hip', 'ปั้นหยา'], ['gable', 'จั่ว'], ['modern', 'โมเดิร์น เพิงลาดต่ำ']], when: (f) => !f.drawn('roof') && 'แบบไม่มีแปลนหลังคา' },
  { id: 'roofMat', cat: 7, text: 'วัสดุมุงหลังคา', opts: [['cpac', 'กระเบื้องซีแพค'], ['metal', 'เมทัลชีท PU'], ['lon', 'ลอนคู่']], when: (f) => !f.drawn('roof') && 'แบบไม่มีแปลนหลังคา' },
  { id: 'brick', cat: 6, text: 'วัสดุผนังหลัก', opts: [['aac', 'อิฐมวลเบา'], ['mon', 'อิฐมอญ'], ['block', 'อิฐบล็อก']], when: () => 'มีผลกับราคาและน้ำหนักลงฐานราก' },
  { id: 'grade', cat: 11, text: 'ระดับวัสดุตกแต่ง', opts: [['std', 'Standard ประหยัด'], ['mid', 'Mid-Range มาตรฐาน'], ['lux', 'Luxury']], when: () => 'มีผลกับราคาตกแต่งและสุขภัณฑ์' },
  { id: 'cars', cat: 5, text: 'จำนวนรถในโรงจอด', opts: [['1', '1 คัน: พื้นหนา 12 ซม.'], ['2', '2 คันขึ้นไป: พื้นหนา 15 ซม.']], when: (f) => !f.drawn('struct') && f.garage.length > 0 && 'พบโรงจอดรถ' },
  { id: 'zone', cat: 10, text: 'แอร์ห้องรับแขกที่เปิดโล่งต่อครัว', opts: [['one', 'คิดแอร์คลุมทั้งพื้นที่'], ['split', 'กั้นแยกโซน คิดเฉพาะห้องรับแขก']], when: (f) => !!f.open && !hasAir(f) && `${f.open.r.name} ไม่มีผนังกั้นกับครัวหรือส่วนทานอาหาร` },
  { id: 'hall', cat: 10, text: 'แอร์โถงสูง', opts: [['room', 'คิดตามพื้นที่ห้อง'], ['high', 'เผื่อเพิ่ม 30% สำหรับปริมาตรโถงสูง']], when: (f) => f.tall.length > 0 && !hasAir(f) && `${f.tall.map((k) => k.r.name).join(', ')} ฝ้าสูงเกิน 3.60 ม.` },
  { id: 'power', cat: 8, multi: true, text: 'จุดเตรียมไฟพิเศษ', opts: [['wh', 'เครื่องทำน้ำอุ่น'], ['ih', 'เตาไฟฟ้า'], ['ev', 'EV Charger']], when: (f) => !f.drawn('elec') && (f.kitchen.length || f.garage.length) && `พบ${f.kitchen.length ? 'ครัว' : 'โรงจอดรถ'}` },
  { id: 'overhang', cat: 4, text: 'ส่วนยื่นยาว', opts: [['post', 'เพิ่มเสาค้ำ'], ['cant', 'เสริมเหล็กคานยื่นพิเศษ']], when: (f) => f.over > 1.55 && !f.drawn('struct') && `หลังคายื่น ${fmt(f.over)} ม. เกิน 1.50 ม.` },
  { id: 'garden', cat: 13, text: 'แนวสวนรอบบ้าน', opts: [['easy', 'ดูแลง่าย: กรวดและแผ่นทางเดิน'], ['lawn', 'สนามหญ้าและไม้ยืนต้น']], when: (f) => f.free > 80 && `ที่ว่างรอบบ้านราว ${Math.round(f.free)} ตร.ม.` },
  { id: 'wet', cat: 12, text: 'กั้นโซนอาบน้ำ', opts: [['curb', 'ก่อธรณีกั้น'], ['glass', 'ฉากกระจกนิรภัย'], ['none', 'ไม่กั้น']], when: (f) => f.baths.length > 0 && `แปลนไม่แสดงเส้นแบ่งโซนเปียกใน${f.baths.length > 1 ? `ห้องน้ำ ${f.baths.length} ห้อง` : 'ห้องน้ำ'}` },
];
const hasAir = (f) => !f.auto.has('elec') && (f.c.m.hvac?.units || []).some((u) => /BTU/.test(u.text || ''));
export const MAX_ASK = 7;
// ask = ข้อที่ต้องถาม · rest = ข้อที่เข้าเงื่อนไขแต่เกิน 7 ข้อ ใช้ค่ามาตรฐานไปก่อน (ยังเปลี่ยนได้)
export function questions(m, f = facts(m)) {
  const l = Q.map((q) => ({ ...q, why: q.when(f) })).filter((q) => q.why);
  return { ask: l.slice(0, MAX_ASK), rest: l.slice(MAX_ASK), answers: { ...DEFAULTS, ...m.brief } };
}
export function cleanBrief(b) {
  if (!b || typeof b !== 'object') return undefined; const r = { ...DEFAULTS };
  for (const q of Q) { const ok = new Set(q.opts.map((o) => o[0])), v = b[q.id]; if (q.multi) { if (Array.isArray(v)) r[q.id] = v.filter((x) => ok.has(x)); } else if (ok.has(v)) r[q.id] = v; }
  // เสาและคานที่ผู้ใช้เพิ่มหรือเอาออก และประเด็นโครงสร้างที่ยืนยันแล้ว
  for (const [k, n] of [['cols', 2], ['noCols', 2], ['beams', 4], ['noBeams', 2]]) if (Array.isArray(b[k])) r[k] = b[k].filter((q) => Array.isArray(q) && q.length >= n && q.length <= n + 1 && q.every(Number.isFinite)).slice(0, 400);
  for (const k of ['roofOver', 'roofGable', 'roofPitch']) if (Number.isFinite(b[k])) r[k] = b[k];
  if (b.redraw === true) r.redraw = true;
  if (b.ok && typeof b.ok === 'object') r.ok = Object.fromEntries(Object.entries(b.ok).filter(([, v]) => Array.isArray(v) && v.length === 2 && v.every((x) => typeof x === 'string')).slice(0, 30));
  return r;
}
export const answerText = (id, v) => { const q = Q.find((x) => x.id === id); return [].concat(v).map((x) => q.opts.find((o) => o[0] === x)?.[1] || x).join(', ') || 'ไม่มี'; };
export const questionText = (id) => Q.find((x) => x.id === id).text;

// ---------- พื้นที่สวน ----------
export function landscape(m) {
  const { count, area } = gardenQty(m), n = (k) => Object.entries(count).filter(([t]) => k.includes(PL[t].kind)).reduce((a, [, v]) => a + v, 0);
  return { walk: (area.walk || 0) + (area.drive || 0), free: (area.lawn || 0) + (area.gravel || 0), shrub: n(['shrub', 'hedge']), tree: n(['tree', 'palm', 'clump']), count };
}
// งานที่อยู่ในกรอบแต่ตารางราคาเดิมไม่มี
export function extras(m, q) {
  const A = { ...DEFAULTS, ...m.brief }, f = facts(m), G = landscape(m), floor = f.c.rooms.reduce((s, k) => s + k.A, 0), L = m.walls.filter((w) => w.fin !== 'siding').reduce((s, w) => s + wallInfo(m, w).L, 0), fans = (m.hvac?.units || []).filter((u) => u.t === 'fan').length, out = [['setout', floor * 1.3, 'พื้นที่อาคารเผื่อ 30%']];
  out.push(['stiff', (L / 3) * 2.8 + m.openings.reduce((s, o) => s + 2 * (o.w + 0.4), 0), 'เสาเอ็นทุก 3 ม. และทับหลังรอบช่องเปิด']);
  if (m.roofs.some((r) => r.fin === 'tile')) out.push(['foil', q.roofArea]);
  out.push(['fan', fans || f.baths.length]); if (A.wet !== 'none') out.push([A.wet === 'glass' ? 'glass' : 'curb', f.baths.length]);
  const wh = m.elec.devices.filter((d) => d.t === 'wh').length; if (A.power.includes('wh')) out.push(['heater', wh || f.baths.length]); if (A.power.includes('ih')) out.push(['ih', 1]); if (A.power.includes('ev')) out.push(['ev', 1]);
  if (!(m.hvac?.units || []).some((u) => /BTU/.test(u.text || ''))) airPlan(m, A).forEach((u, i) => out.push([`acp_${i + 1}`, 1, 'ขนาดแนะนำ ไม่มีในแบบ', { key: 'ac', name: `เครื่องปรับอากาศ ${u.k.r.name} ${u.btu.toLocaleString('en-US')} BTU/ชม.`, k: Math.max(0.6, u.btu / 18000) }]));
  return out;
}

// ---------- จัดราคาเป็น 13 หมวด ----------
const MAP = [[1, /^setout$/], [2, /^(dig|fill|sand|lean|pile)$/], [5, /^(plank|mesh|step)$/], [7, /^(steel_|rust|tileRoof|fibreRoof|metalRoof|tileCap|metalCap|fascia|gutter|foil)/], [6, /^(brick|brick2|siding|plastIn|plastOut|stiff)$|^fc_/], [12, /^(wc|lav|sink|sh|tap|fd|fan|glass|curb)$/], [10, /^acp?_/], [13, /^(walk|lawn|gravel|shrub|tree|drive|bed|fence)$|^plant_/], [8, /^(dev_|conduit|cable|ground|heater|ih|ev)/], [9, /^(septic|fco|tank|pump|box|mh|meter|drain|pipe_)/], [11, /^(ceil|wallTile|fl_|op_|tread|rail|paintIn|paintOut)/]];
export function boq13(m, E) {
  const q = quantities(m), f = facts(m), out = CAT13.map((name, i) => ({ no: i + 1, name, items: [], source: sourceOf(f, i + 1) })), r2 = (v) => Math.round(v * 100) / 100;
  const el = [[2, 'footing'], [3, 'column'], [4, 'beam'], [5, 'slab']], part = { conc: (k) => q.V[k], form: (k) => q.by[k].form, nail: (k) => q.by[k].form, wire: (k) => Object.values(q.by[k].steel).reduce((a, b) => a + b, 0) };
  for (const i of E.groups.flatMap((g) => g.items)) {
    const w = part[i.id] || (/^(RB|DB)\d/.test(i.id) ? (k) => q.by[k].steel[i.id] || 0 : null);
    if (!w) { const c = MAP.find(([, r]) => r.test(i.id))?.[0] || 11; out[c - 1].items.push(i); continue; }
    const sum = el.reduce((a, [, k]) => a + w(k), 0) || 1; let left = i.qty; const L = el.filter(([, k]) => w(k) > 0);
    L.forEach(([c, k], n) => { const v = n === L.length - 1 ? r2(left) : r2((i.qty * w(k)) / sum); left -= v; if (v > 0) out[c - 1].items.push({ ...i, qty: v, total: r2(v * i.mat) + r2(v * i.lab) }); }); // แบ่งตามสัดส่วนชิ้นส่วน
  }
  for (const c of out) c.total = c.items.reduce((a, i) => a + i.total, 0);
  return out;
}
function sourceOf(f, no) {
  const part = { 2: 'struct', 3: 'struct', 4: 'struct', 5: 'struct', 7: 'roof', 8: 'elec', 9: 'san', 10: 'elec', 12: 'san' }[no]; if (no === 1 || no === 6 || no === 11) return 'จากแบบ';
  if (no === 13) return 'ค่ามาตรฐาน'; if (f.auto.has(part)) return 'โปรแกรมเติมให้'; if (no === 10 && !(f.c.m.hvac?.units || []).length) return 'แบบไม่มี'; return f.drawn(part) ? 'จากแบบ' : 'แบบไม่มี';
}

// ---------- สเปก 13 หมวด ----------
const uniqText = (l) => [...new Set(l)].join(', ');
export function specs(m, f = facts(m)) {
  const { C, c } = f, A = { ...DEFAULTS, ...m.brief }, s = m.structure, G = landscape(m), S = m.site, B = c.box, q = quantities(m), n = (l, k) => Object.entries(l.reduce((o, x) => ({ ...o, [x[k]]: (o[x[k]] || 0) + 1 }), {})), gap = (ax) => { const g = m.grids[ax].map((x) => x.pos); return g.slice(1).map((v, i) => fmt(v - g[i])).join(' / '); };
  const bars = (l) => l.map(([a, d]) => `${a}DB${d}`).join('+'), none = 'ยังไม่มีในแบบ กด "ใช้คำตอบและเติมส่วนที่ขาด"', eq = (t) => m.sanitary.equipment.filter((e) => e.t === t).length, dev = (t) => m.elec.devices.filter((d) => d.t === t).length;
  const air = (m.hvac?.units || []).filter((u) => /BTU/.test(u.text || '')), plan = air.length ? [] : airPlan(m, A), setback = { หน้า: B.y0 - S.y0, หลัง: S.y1 - B.y1, ซ้าย: B.x0 - S.x0, ขวา: S.x1 - B.x1 }, wallL = m.walls.reduce((a, w) => a + wallInfo(m, w).L, 0);
  const cover = (o) => `${fmt(o.b)}×${fmt(o.h)} ม.`, short = Object.entries(setback).filter(([, v]) => v < 1.995);
  const L = [
    [`กริดแกน x ห่าง ${gap('x')} ม.`, `กริดแกน y ห่าง ${gap('y')} ม.`, `ระยะร่น ${Object.entries(setback).map(([k, v]) => `${k} ${fmt(v)}`).join(' · ')} ม.${short.length ? ` (ด้าน${short.map((x) => x[0]).join(' ')} น้อยกว่า 2.00 ม. วัดจากขอบพื้นอาคาร)` : ''}`, ...(f.wide.length ? [`ช่วงคานยาวสุด ${fmt(Math.max(...f.wide.map((x) => x.L)))} ม.`] : [])],
    s.footings.length ? [s.foundation === 'pile' ? `ฐานรากเสาเข็ม Ø/กว้าง ${fmt(C.PILE.d)} ม. ยาว ${fmt(C.PILE.L)} ม. รวม ${q.piles} ต้น` : `ฐานรากแผ่ ระดับก้น ${fmt(C.FOOTING_BOTTOM)} ม.`, ...n(s.footings, 'type').map(([k, v]) => { const F = C.FOOTINGS[k]; return F ? `${k} ${fmt(F.w)}×${fmt(F.d)}×${fmt(F.t)} ม. จำนวน ${v} ฐาน` : k; })] : [none],
    s.posts.length ? n(s.posts, 'type').map(([k, v]) => { const T = C.COLUMNS[k]; return `${k} ${cover(T)} เหล็ก ${bars([T.bars])} ปลอก RB${T.stir[0]}@${T.stir[1]} จำนวน ${v} ต้น`; }) : [none],
    s.beams.length ? n(s.beams, 'type').map(([k, v]) => { const T = C.BEAMS[k]; return `${k} ${cover(T)} บน ${bars(T.top)} ล่าง ${bars(T.bot)} ปลอก RB${T.stir[0]}@${T.stir[1]} จำนวน ${v} ช่วง`; }) : [none],
    [...(s.panels.length ? n(s.panels, 'type').map(([k, v]) => `${k} ${C.SLABS[k]?.text || ''} จำนวน ${v} แผง`) : [none]), `ระดับพื้น ${eachStorey(m).map(([v, n]) => `${f.multi ? `ชั้น ${n} ` : ''}${uniqText(v.rooms.map((r) => `+${fmt(r.level)}`))}`).join(' · ')}`, ...(f.multi ? [`บันได ${(m.stairs || []).filter((x) => x.h1 > levelOf(m, 1) + 0.5).map((x) => `${x.n} ขั้น ลูกตั้ง ${(((x.h1 - x.h0) / x.n) * 100).toFixed(1)} ลูกนอน ${(x.going * 100).toFixed(0)} ซม.`).join(' + ') || 'ยังไม่มีในแบบ'}`] : [])],
    [`ผนังรวมยาว ${fmt(wallL)} ม. ภายนอก ${m.walls.filter((w) => w.kind === 'ext').length} แนว ภายใน ${m.walls.filter((w) => w.kind !== 'ext').length} แนว`, `พื้นที่สุทธิราว ${q.wallArea.toFixed(0)} ตร.ม. หักช่องเปิดแล้ว`, ...(m.brief ? [`วัสดุ ${answerText('brick', A.brick)} ฉาบเรียบ 2 ด้าน พร้อมเสาเอ็น-ทับหลัง`] : [])],
    m.roofs.length ? [`ความลาด ${uniqText(m.roofs.map((r) => `${r.pitch}°`))} หลังอะเส ${uniqText(m.roofs.map((r) => `+${fmt(r.eaveH)}`))}`, `พื้นที่ ${q.roofArea.toFixed(0)} ตร.ม. ชายคายื่นราว ${fmt(Math.max(0, f.over))} ม.`, m.roofs.some((r) => r.fin === 'tile') ? 'มุงกระเบื้อง' : 'มุงเมทัลชีท'] : [none],
    m.elec.devices.length ? [`ดวงโคม ${dev('down') + dev('batten') + dev('wall')} · สวิตช์ ${dev('sw')} · เต้ารับ ${dev('outlet') + dev('wp')} จุด`, ...C.CIRCUITS.map((k) => `วงจร ${k[0]} ${k[1]}: ${k[2]} สาย ${k[3]}`)] : [none],
    m.sanitary.equipment.length ? [`ถังบำบัด ${eq('septic')} · ถังดักไขมัน ${eq('box')} · บ่อพัก ${eq('mh')}`, ...Object.entries(q.pipes).map(([k, v]) => `ท่อ ${k} ยาว ${v.toFixed(1)} ม.`)] : [none],
    air.length ? air.map((u) => `${u.name} ${u.text}`) : plan.length ? [...plan.map((u) => `${u.k.r.name}${u.n > 1 ? ` เครื่องที่ ${u.i + 1}` : ''}: ${u.btu.toLocaleString()} BTU (ต้องการ ${Math.round(u.need).toLocaleString()} จาก ${u.a.toFixed(1)} ตร.ม.)`), m.brief ? 'เป็นขนาดแนะนำ คิดราคาแล้ว แต่ยังไม่มีตำแหน่งในแบบ' : 'เป็นขนาดแนะนำ ยังไม่อยู่ในแบบและราคา'] : ['ไม่มีห้องนอนหรือห้องรับแขกในแบบ'],
    [...m.rooms.map((r) => `${f.multi ? `ชั้น ${r.f || 1} ` : ''}${r.name}: พื้น ${String(C.FINISHES[r.finish] || r.finish).split(' · ')[0]}${r.ceiling ? ` ฝ้า +${fmt(r.ceiling)} ม.` : ''}`), ...(m.brief ? [`ระดับวัสดุ ${answerText('grade', A.grade)}`] : [])],
    f.baths.length ? [`โถส้วม ${eq('wc')} · อ่างล้างหน้า ${eq('lav')} · ฝักบัว ${eq('sh')} · Floor drain ${eq('fd')}`, ...(m.brief ? [`โซนอาบน้ำ: ${answerText('wet', A.wet)}`] : [])] : ['ไม่มีห้องน้ำในแบบ'],
    [`ทางเดินรอบบ้าน ${G.walk.toFixed(0)} ตร.ม. · พื้นที่สวน ${G.free.toFixed(0)} ตร.ม.`, `ไม้ยืนต้น ${G.tree} ต้น ไม้พุ่มและรั้วต้นไม้ ${G.shrub} ต้น: ${Object.entries(G.count).map(([t, k]) => `${PL[t].name} ${k}`).join(', ')}${m.brief ? ` · ${answerText('garden', A.garden)}` : ''}`],
  ];
  return CAT13.map((name, i) => ({ no: i + 1, name, source: sourceOf(f, i + 1), lines: L[i] }));
}

// ---------- คำอธิบายรูปด้าน ----------
export function elevations(m) {
  if (m.upper?.length) { // รวมคำอธิบายรายชั้น
    const V = eachStorey(m).map(([v]) => elevations({ ...v, roofs: m.roofs })); return V[0].map((e, i) => ({ name: e.name, text: V.map((l, n) => `ชั้น ${n + 1}: ${l[i].text}`).join(' — ') }));
  }
  const c = context(m), B = c.box, sides = { ด้านหน้า: ['h', B.y0, 1], ด้านหลัง: ['h', B.y1, -1], ด้านซ้าย: ['v', B.x0, 1], ด้านขวา: ['v', B.x1, -1] }, top = Math.max(m.defaultWallTop, ...m.roofs.flatMap((r) => roofPolys(m, r).flat().map((p) => roofUnderside(m, r, ...p))));
  return Object.entries(sides).map(([name, [ax, , dir]]) => {
    const W = c.walls.filter((k) => k.w.kind === 'ext' && k.v === (ax === 'v')).filter((k) => { const x = (k.I.ax + k.I.bx) / 2, y = (k.I.ay + k.I.by) / 2, d = 0.5 * dir; const r = ax === 'v' ? c.at(x - d, y) : c.at(x, y - d); return !r || r.out; }), T = {};
    for (const o of m.openings) if (W.some((k) => k.w.id === o.wall)) T[o.tag] = (T[o.tag] || 0) + 1;
    const len = ax === 'h' ? B.x1 - B.x0 : B.y1 - B.y0, porch = c.rooms.filter((k) => k.out && Math.abs((ax === 'h' ? (dir > 0 ? k.y0 : k.y1) : dir > 0 ? k.x0 : k.x1) - sides[name][1]) < 0.4);
    return { name, text: `กว้าง ${fmt(len)} ม. ระดับพื้น +${fmt(m.floorLevel)} หลังคาสูงสุด +${fmt(top)} ม. · ${Object.keys(T).length ? `ช่องเปิด ${Object.entries(T).map(([k, v]) => `${k} ${v} ชุด`).join(', ')}` : 'ผนังทึบ'}${porch.length ? ` · มี${porch.map((k) => k.r.name).join(' ')}` : ''}` };
  });
}
