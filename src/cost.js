// ประมาณราคาค่าก่อสร้างจากโมเดล: ปริมาณถอดจากแบบ × ราคาต่อหน่วย แล้วส่งออกเป็น .xls แบบ ปร.4 / ปร.5
import { pt, rectOf, polyArea, inPoly, wallInfo, wallTop, wallBase, roofEdges, levelOf, KIND_LABEL, OUTDOOR, opArea, facadeQty } from './model.js';
import { cat } from './catalog.js';
import { quantities, deviceHeight } from './engineering.js';
import { PRICES, pipePrice, factorF, FACTOR_F, SOURCES, LINKS, PRICE_DATE } from './costdata.js';
import { makeXLS } from './xls.js';
import { allChecks } from './review.js';
import { unitCost, buyCount, lacks, sizeGap } from './products.js';
import { extras, boq13, GRADE } from './design.js';
import { PLANTS, gardenQty, fenceOf } from './garden.js';
import { FURN, interiorQty, priceOf, sizeOf } from './interior.js';

const WASTE = { RB6: 1.05, RB9: 1.07, DB10: 1.07, DB12: 1.09, DB16: 1.11, DB20: 1.13, DB25: 1.15 }; // เผื่อทาบ งอปลาย และเศษ
const r2 = (v) => Math.round(v * 100) / 100;
const roomPts = (m, r) => r.poly.map((p) => pt(m, p));
const runLen = (m, pts) => { const p = pts.map((x) => pt(m, x)); return p.slice(1).reduce((s, b, i) => s + Math.hypot(b[0] - p[i][0], b[1] - p[i][1]), 0); };

// user = { prices:{รหัส:[วัสดุ,แรง]}, qty:{รหัส:จำนวน}, f:ค่า Factor F หรือไม่กำหนด }
export function estimate(m, user = {}) {
  const C = cat(m), q = quantities(m), has = (p) => !C.custom || C.parts[p], groups = [], missing = [];
  let g;
  const group = (name) => groups.push(g = { name, items: [] });
  const add = (id, qty, o = {}) => {
    const b = o.price || PRICES[o.key || id]; if (!b || !(qty > 0.004)) return;
    const k = o.k ?? 1, up = user.prices?.[id], uq = user.qty?.[id], slot = o.slot || id, key = o.key || id, pd = m.products?.[slot], grade = m.brief && GRADE.items.test(key) ? GRADE.k[m.brief.grade] || 1 : 1, baseMat = r2(b[2] * k * grade), mat = pd ? unitCost(pd) : baseMat, lab = r2((o.lab ?? b[3]) * k);
    g.items.push({
      id, name: o.name || b[0], unit: o.unit || b[1], qty: uq ?? r2(qty), auto: r2(qty), mat: up?.[0] ?? mat, lab: up?.[1] ?? lab,
      slot, key, product: pd, base: b[2] > 0, baseMat, srcM: up?.[0] != null ? 'ผ' : pd ? 'ร' : grade !== 1 && b[2] ? 'ป' : b[4], srcL: up?.[1] != null ? 'ผ' : b[5], note: [pd && `ใช้ ${pd.name}`, pd && lacks(pd, key) && `ยังไม่รวม${lacks(pd, key)}`, pd && o.o && sizeGap(pd, o.o), o.note, uq != null ? `แก้จำนวนเอง (ถอดได้ ${r2(qty)})` : ''].filter(Boolean).join(' · '),
    });
  };
  const inside = m.rooms.filter((r) => !OUTDOOR.test(r.name)), area = (l) => l.reduce((a, r) => a + polyArea(roomPts(m, r)), 0);
  const rects = (l) => l.reduce((a, s) => { const b = rectOf(m, s); return a + (b.x1 - b.x0) * (b.y1 - b.y0); }, 0);

  // ---------- 1 โครงสร้าง ----------
  group('งานโครงสร้าง');
  if (has('struct')) {
    const s = m.structure, pile = s.foundation === 'pile';
    let dig = 0, pad = 0, iron = 0, kg = 0;
    for (const f of s.footings) {
      const F = C.FOOTINGS[f.type]; if (!F) continue;
      dig += (F.w + 0.5) * (F.d + 0.5) * Math.max(0, -(F.bottom ?? C.FOOTING_BOTTOM) + (C.lean || 0.05) + (C.sand || 0.05)); pad += F.w * F.d;
    }
    const sand = pad * (C.sand || 0.05);
    add('dig', dig, { lab: dig > 100 ? 121 : dig < 25 ? 181 : 153, note: 'เผื่อข้างละ 0.25 ม.' }); add('fill', Math.max(0, dig - q.V.footing - q.V.lean - sand - q.V.column * 0.3));
    add('sand', sand); add('lean', q.V.lean);
    if (pile) { const d = C.PILE?.d || 0.15, L = C.PILE?.L || 6; add('pile', q.piles, { name: `เสาเข็ม คอร. Ø${d.toFixed(2)}×${L.toFixed(2)} ม. พร้อมตอก`, k: (L / 6) * (d / 0.15) ** 2, lab: q.piles >= 200 ? 132 : q.piles >= 100 ? 135 : 183, note: 'ค่าแรงตามช่วงจำนวนต้น' }); }
    add('conc', q.concrete, { note: 'ฐานราก เสา คาน พื้น' }); add('form', q.form); add('nail', q.form * 0.25);
    for (const [k, v] of Object.entries(q.rebar)) if (v > 0) { const w = v * (WASTE[k] || 1.1); iron += w; add(k, w, { note: `รวมเผื่อ ${Math.round(((WASTE[k] || 1.1) - 1) * 100)}%` }); }
    add('wire', iron * 0.03); add('plank', q.plank); add('mesh', q.plank);
    for (const [k, v] of Object.entries(q.steel)) { kg += v; add(`steel_${k}`, v, { key: 'steel', name: `เหล็กรูปพรรณ ${C.STEEL[k].name}` }); }
    add('rust', kg * 0.08, { note: 'คิด 0.08 ตร.ม./กก.' });
  } else missing.push('โครงสร้าง');
  add('step', rects(m.slabs) + rects(m.ramps));

  // ---------- 2 สถาปัตยกรรม ----------
  group('งานสถาปัตยกรรม');
  if (m.roofs.length) {
    const metal = m.roofs.every((r) => r.fin !== 'tile'), fibre = !metal && /ลอนคู่/.test(C.notes?.roof?.(0) || ''), E = roofEdges(m);
    const len = (l) => l.reduce((a, e) => a + Math.hypot(e.a[0] - e.b[0], e.a[1] - e.b[1]), 0);
    add(metal ? 'metalRoof' : fibre ? 'fibreRoof' : 'tileRoof', q.roofArea);
    add(metal ? 'metalCap' : 'tileCap', len(E.filter((e) => e.to && e.r < e.to)), { note: 'ความยาวในแปลน' });
    add('fascia', len(E.filter((e) => !e.to)), { note: 'ความยาวในแปลน' });
  } else missing.push('หลังคา');
  add('gutter', (m.sanitary.gutters || []).reduce((a, t) => a + runLen(m, t.pts), 0));
  const ceil = area(inside); add('ceil', ceil);
  const W = { brick: 0, brick2: 0, siding: 0, plastIn: 0, plastOut: 0, in: 0, out: 0 };
  for (const w of m.walls) {
    const I = wallInfo(m, w), N = 8, sd = w.fin === 'siding', ext = w.kind === 'ext'; let h = 0;
    for (let i = 0; i < N; i++) { const u = (I.L * (i + 0.5)) / N; const top = wallTop(m, w, I.ax + I.ux * u, I.ay + I.uy * u), lv = levelOf(m, w.f); h += m.upper ? Math.max(0, top - lv - (top > lv + 2.4 ? 0.3 : 0)) : Math.max(0, top - wallBase(m, w)); } // บ้านหลายชั้นหักความลึกคาน
    const a = Math.max(0, (I.L * h) / N - m.openings.filter((o) => o.wall === w.id).reduce((s, o) => s + opArea(o), 0));
    W[sd ? 'siding' : w.t > 0.17 ? 'brick2' : 'brick'] += a; W.in += ext ? a : 2 * a; W.out += ext ? a : 0;
    if (!sd) { W.plastIn += ext ? a : 2 * a; W.plastOut += ext ? a : 0; }
  }
  { const F = facadeQty(m); for (const k of Object.keys(F)) add(`fc_${k}`, F[k], { note: 'งานตกแต่งหน้าบ้าน' }); }
  const bk = m.brief?.brick; // วัสดุผนังที่ผู้ใช้เลือก
  for (const k of ['brick', 'brick2', 'siding', 'plastIn', 'plastOut']) add(k, W[k], k === 'brick' && PRICES[`brick_${bk}`] ? { price: PRICES[`brick_${bk}`] } : {});
  const tile = inside.filter((r) => /น้ำ/.test(r.name)).reduce((a, r) => { const p = roomPts(m, r); return a + Math.max(0, p.reduce((s, c, i) => { const d = p[(i + 1) % p.length]; return s + Math.hypot(c[0] - d[0], c[1] - d[1]); }, 0) * 1.8 - 1.4); }, 0);
  add('wallTile', tile, { note: 'หักประตู 1 บานต่อห้อง' });
  const fl = {}; for (const r of m.rooms) fl[r.finish] = (fl[r.finish] || 0) + polyArea(roomPts(m, r));
  for (const [k, a] of Object.entries(fl)) add(`fl_${k}`, a, { key: PRICES[`fl_${k}`] ? `fl_${k}` : 'fl_tile' });
  const ops = {}; for (const o of m.openings) (ops[`${o.tag}|${o.w}|${o.h}`] ||= { o, n: 0 }).n++;
  for (const { o, n } of Object.values(ops).sort((a, b) => a.o.tag.localeCompare(b.o.tag))) add(`op_${o.tag}_${o.w}x${o.h}`, n, { o, slot: `op_${o.tag}`, key: PRICES[o.kind] ? o.kind : 'window', k: o.w * o.h, unit: 'ชุด', name: `${o.tag} ${KIND_LABEL[o.kind]} ${o.w.toFixed(2)}×${o.h.toFixed(2)} ม.`, note: `คิดตามพื้นที่ ${r2(o.w * o.h)} ตร.ม./ชุด` });
  add('tread', (m.stairs || []).reduce((a, s) => a + s.n - 1, 0));
  add('rail', m.railings.reduce((a, t) => a + runLen(m, t.pts), 0));
  add('paintIn', Math.max(0, W.in - tile) + ceil, { note: 'ผนังภายในและฝ้า หักส่วนกรุกระเบื้อง' }); add('paintOut', W.out);

  // ---------- 3 สุขาภิบาล ----------
  group('งานสุขาภิบาล');
  if (has('san')) {
    const n = {}; for (const e of m.sanitary.equipment) n[e.t] = (n[e.t] || 0) + 1;
    for (const [k, v] of Object.entries(n)) add(k, v);
    for (const [k, L] of Object.entries(q.pipes).sort()) { const p = pipePrice(k); p ? add(`pipe_${k}`, L, { price: p, note: 'ความยาวในแปลน ไม่รวมแนวดิ่ง' }) : add('drain', L, { name: C.PIPES.D?.name }); }
  } else missing.push('สุขาภิบาล');

  // ---------- 4 ไฟฟ้า ----------
  group('งานไฟฟ้า');
  if (has('elec')) {
    for (const [k, v] of Object.entries(q.dev)) add(`dev_${k}`, v, { key: k });
    const at = Object.fromEntries(m.elec.devices.map((d) => [d.id, [...pt(m, d.at), deviceHeight(m, d), d.f || 1]]));
    const drop = ([x, y, h, f]) => Math.max(0, levelOf(m, f) + (m.rooms.find((r) => (r.f || 1) === f && inPoly(x, y, roomPts(m, r)))?.ceiling ?? 2.7) - h);
    let run = 0; for (const [a, b] of m.elec.links || []) { const p = at[a], s = at[b]; if (p && s) run += Math.hypot(p[0] - s[0], p[1] - s[1]) + drop(p) + drop(s) + Math.abs(levelOf(m, p[3]) - levelOf(m, s[3])); }
    run *= 1.15; add('conduit', run, { note: 'ตามแนวสายในแบบ เผื่อ 15%' }); add('cable', run * 3, { note: '3 เส้นต่อแนว' }); if (q.dev.cu) add('ground', 1);
  } else missing.push('ไฟฟ้า');

  // ---------- 5 ปรับอากาศ ----------
  group('งานปรับอากาศ');
  for (const u of m.hvac?.units || []) { const btu = +((u.text || '').match(/([\d,]+)\s*BTU/)?.[1] || '0').replace(/,/g, ''); if (btu) add(`ac_${u.id}`, 1, { key: 'ac', name: `เครื่องปรับอากาศ ${u.name} ${u.text}`, k: Math.max(0.6, btu / 18000) }); }

  // ---------- 6 งานเพิ่มตามกรอบ 13 หมวด ----------
  // ---------- งานจัดสวน ----------
  if (m.site) {
    group('งานจัดสวน (ราคาประเมิน)'); const GQ = gardenQty(m), FN = fenceOf(GQ.Z);
    for (const k of ['walk', 'drive', GQ.g.style === 'easy' ? 'gravel' : 'lawn', 'bed']) add(k, GQ.area[k] || 0);
    add('fence', FN.length, { note: `รอบที่ดิน เว้นช่องทางเข้า เสา ${FN.posts.length} ต้น` });
    for (const [k, car] of [['gateCar', true], ['gateWalk', false]]) add(k, FN.gates.filter((x) => x.car === car).reduce((a, x) => a + x.x1 - x.x0, 0), { note: 'ความกว้างช่องเปิด' });
    for (const [t, n] of Object.entries(GQ.count)) { const P = PLANTS[t]; add(`plant_${t}`, n, { key: 'plant', name: `ต้น${P.name} ${P.size}`, unit: 'ต้น', price: [P.name, 'ต้น', P.price[0], P.price[1], 'ป', 'ป'], note: P.sci }); }
  }
  // ---------- งานตกแต่งภายใน ----------
  { const rows = interiorQty(m); if (rows.length) { group('งานเฟอร์นิเจอร์และครุภัณฑ์ (ราคาประเมิน)'); for (const r of rows) { const F = FURN[r.t], p = priceOf(r.it), L = sizeOf(r.it)[0]; add(`furn_${r.t}${F.perM ? `_${L.toFixed(2)}` : ''}`, r.n, { key: 'furn', name: F.perM ? `${F.name} ยาว ${L.toFixed(2)} ม.` : F.name, unit: 'ชุด', price: [F.name, 'ชุด', p[0], p[1], 'ป', 'ป'], note: F.room }); } } }
  if (m.brief) { group('งานเพิ่มตามกรอบ 13 หมวด'); for (const [id, qty, note, o] of extras(m, q)) add(id, qty, { note, ...o }); }

  for (const x of groups) { for (const i of x.items) i.total = r2(i.qty * i.mat) + r2(i.qty * i.lab); x.total = x.items.reduce((a, i) => a + i.total, 0); }
  const list = groups.filter((x) => x.items.length), direct = list.reduce((a, x) => a + x.total, 0), f = user.f || factorF(direct);
  const guess = list.flatMap((x) => x.items).reduce((a, i) => a + (i.srcM === 'ป' ? i.qty * i.mat : 0) + (i.srcL === 'ป' ? i.qty * i.lab : 0), 0);
  return { groups: list, direct, f, autoF: !user.f, total: Math.round(direct * f), floor: area(m.rooms), guess: direct ? guess / direct : 0, missing };
}

export const EXCLUDED = 'ไม่รวม: ถมที่ ค่าขออนุญาต ค่าขอมิเตอร์ ท่อแนวดิ่ง บัวเชิงผนัง ฝ้าชายคา เสาเอ็น/ทับหลัง และส่วนที่ไม่มีในโมเดล';

// ---------- ส่งออก .xls ----------
export function costXLS(m, user) {
  const E = estimate(m, user), C = cat(m), P = m.project || {}, D = 'ปร.4', day = new Date().toLocaleDateString('th-TH', { dateStyle: 'long' });
  const num = (v, s = 'num') => ({ v, s }), tx = (v, s = 'cell') => ({ v, s }), gap = (n, s) => Array.from({ length: n }, () => tx('', s));
  const top = (title) => [[tx(title, 'title')], [`โครงการ: ${m.name}${P.owner ? ` · เจ้าของ ${P.owner}` : ''}`], [`สถานที่: ${P.address || P.place || P.location || '-'} · แบบเลขที่ ${C.structNo || '-'} · วันที่ ${day}`], [tx(`ราคาต่อหน่วยตั้งต้น ${PRICE_DATE} เฉลี่ยทั้งประเทศ ใช้ประมาณการเท่านั้น ไม่ใช่ราคากลางหรือใบเสนอราคา`, 'note')]];
  // ปร.4
  const rows = [...top('แบบแสดงรายการ ปริมาณงาน และราคา (ปร.4)'), ['ลำดับ', 'รายการ', 'จำนวน', 'หน่วย', 'วัสดุ/หน่วย', 'ค่าวัสดุ', 'แรงงาน/หน่วย', 'ค่าแรงงาน', 'รวมเงิน', 'ที่มาราคา / หมายเหตุ'].map((h) => tx(h, 'head'))], sub = [];
  E.groups.forEach((g, gi) => {
    rows.push([tx(String(gi + 1), 'group'), tx(g.name, 'group'), ...gap(8, 'group')]);
    const a = rows.length + 1;
    g.items.forEach((i, k) => {
      const r = rows.length + 1;
      rows.push([tx(`${gi + 1}.${k + 1}`, 'center'), tx(i.name), num(i.qty, 'input'), tx(i.unit, 'center'), num(i.mat, i.srcM === 'ป' ? 'est' : 'input'), { f: `ROUND(C${r}*E${r},2)`, s: 'num' }, num(i.lab, i.srcL === 'ป' ? 'est' : 'input'), { f: `ROUND(C${r}*G${r},2)`, s: 'num' }, { f: `F${r}+H${r}`, s: 'num' }, tx([`วัสดุ ${i.srcM || '-'} แรง ${i.srcL || '-'}`, i.note].filter(Boolean).join(' · '))]);
    });
    const b = rows.length, S = (c) => ({ f: `SUM(${c}${a}:${c}${b})`, s: 'groupnum' });
    rows.push([tx('', 'group'), tx(`รวม${g.name}`, 'group'), ...gap(3, 'group'), S('F'), tx('', 'group'), S('H'), S('I'), tx('', 'group')]); sub.push(rows.length);
  });
  const all = (c) => ({ f: sub.map((r) => `${c}${r}`).join('+'), s: 'totalnum' });
  rows.push([tx('', 'total'), tx('รวมค่างานต้นทุน', 'total'), ...gap(3, 'total'), all('F'), tx('', 'total'), all('H'), all('I'), tx('', 'total')]);
  rows.push([], [null, tx('ช่องสีเหลืองแก้ตัวเลขได้ ยอดรวมคำนวณใหม่เอง · ช่องสีส้มเป็นราคาประเมิน (ป) ต้องสืบราคาก่อนใช้ · อักษรย่อดูแผ่น ที่มาราคา', 'note')]);
  // ปร.5
  const s5 = [...top('สรุปค่าก่อสร้าง (ปร.5)'), ['ลำดับ', 'รายการ', 'ค่างานต้นทุน (บาท)', 'ค่าก่อสร้าง (บาท)', 'หมายเหตุ'].map((h) => tx(h, 'head'))], g0 = s5.length + 1, g1 = s5.length + E.groups.length, fr = g1 + 2, tr = g1 + 3;
  E.groups.forEach((g, i) => s5.push([tx(i + 1, 'center'), tx(g.name), { f: `'${D}'!I${sub[i]}`, s: 'num' }, { f: `C${g0 + i}*$C$${fr}`, s: 'num' }, tx('')]));
  s5.push([tx('', 'group'), tx('รวมค่างานต้นทุน', 'group'), { f: `SUM(C${g0}:C${g1})`, s: 'groupnum' }, ...gap(2, 'group')]);
  s5.push([tx(''), tx('Factor F งานอาคาร'), num(E.f, 'f4'), tx(''), tx(E.autoF ? 'ว 481 (26 มิ.ย. 2569) ล่วงหน้า 0% ประกันผลงาน 0% ดอกเบี้ย 6% รวม VAT 7%' : 'ผู้ใช้กำหนดเอง')]);
  s5.push([tx('', 'total'), tx('รวมค่าก่อสร้างโดยประมาณ', 'total'), tx('', 'total'), { f: `ROUND(C${g1 + 1}*C${fr},0)`, s: 'totalnum' }, tx('', 'total')]);
  s5.push([tx(''), tx('พื้นที่ใช้สอยรวมระเบียง (ตร.ม.)'), num(r2(E.floor), 'input'), tx(''), tx('วัดถึงศูนย์กลางผนัง')], [tx(''), tx('เฉลี่ยต่อตารางเมตร'), tx(''), { f: `D${tr}/C${tr + 1}`, s: 'num' }, tx('')], []);
  const notes = [`มูลค่างานต้นทุนที่ใช้ราคาประเมิน (ป) ${Math.round(E.guess * 100)}% ของทั้งหมด`, EXCLUDED, E.missing.length ? `ยังไม่ได้นำเข้าข้อมูลงาน: ${E.missing.join(', ')} ราคานี้จึงยังไม่ครบ` : 'ต้องให้ผู้ประมาณราคาหรือวิศวกรตรวจปริมาณและราคาก่อนใช้ทำสัญญา'], n0 = s5.length;
  for (const n of notes) s5.push([null, tx(n, 'notewrap')]);
  // สรุปตามกรอบ 13 หมวด
  const c13 = boq13(m, E), s7 = [...top('ประมาณการแยก 13 หมวดงาน'), ['หมวด', 'รายการ', 'ปริมาณ', 'หน่วย', 'วัสดุ/หน่วย', 'แรงงาน/หน่วย', 'รวมเงิน', 'ที่มาของแบบ'].map((h) => tx(h, 'head'))], sub13 = [];
  for (const c of c13) {
    s7.push([tx(String(c.no), 'group'), tx(c.name, 'group'), ...gap(5, 'group'), tx(c.source, 'group')]); const a = s7.length + 1;
    for (const i of c.items) { const r = s7.length + 1; s7.push([tx(''), tx(i.name), num(i.qty, 'input'), tx(i.unit, 'center'), num(i.mat, i.srcM === 'ป' ? 'est' : 'input'), num(i.lab, i.srcL === 'ป' ? 'est' : 'input'), { f: `ROUND(C${r}*E${r},2)+ROUND(C${r}*F${r},2)`, s: 'num' }, tx('')]); }
    if (!c.items.length) s7.push([tx(''), tx('ยังไม่มีรายการ'), ...gap(6, 'cell')]);
    s7.push([tx('', 'group'), tx(`รวมหมวด ${c.no}`, 'group'), ...gap(4, 'group'), { f: `SUM(G${a}:G${s7.length})`, s: 'groupnum' }, tx('', 'group')]); sub13.push(s7.length);
  }
  s7.push([tx('', 'total'), tx('รวมค่างานต้นทุน 13 หมวด', 'total'), ...gap(4, 'total'), { f: sub13.map((r) => `G${r}`).join('+'), s: 'totalnum' }, tx('', 'total')]);
  // ตรวจแบบ
  const K = allChecks(m), LV = { bad: ['ผิด', 'bad'], warn: ['ควรตรวจ', 'warn'], ask: ['AI ไม่แน่ใจ', 'warn'] };
  const s3 = [...top('รายการตรวจความผิดพลาดของแบบ').slice(0, 3), [], ['ลำดับ', 'งาน', 'ผล', 'รายละเอียด'].map((h) => tx(h, 'head'))];
  if (K.length) K.forEach((k, i) => s3.push([tx(i + 1, 'center'), tx(k.cat), tx(...LV[k.level]), tx(k.text)])); else s3.push([tx('-', 'center'), tx('ทุกงาน'), tx('ผ่าน', 'good'), tx('ไม่พบข้อผิดพลาดตามเกณฑ์ที่โปรแกรมตรวจได้')]);
  s3.push([], [null, tx('ตรวจด้วยเกณฑ์เบื้องต้นจากข้อมูลในโมเดล ไม่แทนการคำนวณและการตรวจของวิศวกรหรือสถาปนิก', 'note')]);
  // ที่มาราคา
  const s4 = [...top('ที่มาของราคาและ Factor F'), ['รหัส', 'ที่มา'].map((h) => tx(h, 'head')), ...Object.entries(SOURCES).map(([k, v]) => [tx(k, 'center'), tx(v)]), [], [null, tx('อ่านข้อมูลผ่านเว็บโยธาไทย ควรตรวจกับประกาศต้นฉบับก่อนใช้ในงานราชการ', 'note')], ...LINKS.map((l) => [null, l]), [], [null, tx('ค่างานต้นทุน (ล้านบาท)', 'head'), tx('Factor F', 'head')], ...FACTOR_F.map(([a, b], i) => [null, tx(`${i ? '' : 'ไม่เกิน '}${a}`, 'center'), num(b, 'f4')])];
  // สินค้าที่เลือกจากร้าน
  const R = E.groups.flatMap((g) => g.items.filter((i) => i.product)), s6 = [...top('รายการสินค้าที่เลือกจากร้าน').slice(0, 3), [tx('ราคาหน้าร้านรวม VAT ณ วันที่เก็บข้อมูล ตรวจราคาและสต็อกกับร้านก่อนซื้อ ค่าขนส่งไม่รวม', 'note')], ['ลำดับ', 'ใช้กับงาน', 'สินค้า', 'รหัสสินค้า', 'ร้าน', 'จำนวนซื้อ', 'หน่วย', 'ราคา/หน่วย', 'รวม (บาท)', 'ราคา ณ วันที่', 'ยังไม่รวม / ต้องตรวจ', 'ลิงก์'].map((h) => tx(h, 'head'))];
  R.forEach((i, n) => { const p = i.product, r = s6.length + 1; s6.push([tx(n + 1, 'center'), tx(i.name), tx(p.name), tx(p.sku), tx(p.shop), num(buyCount(p, i.qty), 'input'), tx(p.unit, 'center'), num(p.price, 'input'), { f: `ROUND(F${r}*H${r},2)`, s: 'num' }, tx(p.date, 'center'), tx([lacks(p, i.key), p.est && 'ปริมาณใช้เป็นค่าประมาณ', i.note.match(/ขนาดสินค้า[^·]*/)?.[0].trim()].filter(Boolean).join(' · ')), tx(p.url)]); });
  if (R.length) s6.push([...gap(1, 'total'), tx('รวมราคาสินค้า รวม VAT', 'total'), ...gap(6, 'total'), { f: `SUM(I6:I${s6.length})`, s: 'totalnum' }, ...gap(3, 'total')]);
  const blob = makeXLS([
    { name: 'ปร.5', cols: [8, 44, 22, 22, 62], rows: s5, freeze: 5, landscape: true, heights: { [n0]: 24, [n0 + 1]: 42, [n0 + 2]: 24 }, merges: [[0, 0, 0, 4], ...notes.map((_, i) => [n0 + i, 1, n0 + i, 4])] },
    { name: D, cols: [8, 46, 11, 9, 13, 15, 14, 15, 16, 50], rows, freeze: 5, landscape: true, merges: [[0, 0, 0, 9]] },
    { name: '13 หมวด', cols: [8, 56, 12, 10, 14, 14, 17, 30], rows: s7, freeze: 5, landscape: true, merges: [[0, 0, 0, 7]] },
    ...(R.length ? [{ name: 'สินค้าที่เลือก', cols: [8, 40, 60, 18, 16, 11, 10, 13, 15, 14, 44, 60], rows: s6, freeze: 5, landscape: true, merges: [[0, 0, 0, 11]] }] : []),
    { name: 'ตรวจแบบ', cols: [8, 22, 14, 110], rows: s3, freeze: 5, landscape: true, merges: [[0, 0, 0, 3]] },
    { name: 'ที่มาราคา', cols: [10, 80, 14], rows: s4, landscape: true, merges: [[0, 0, 0, 2]] },
  ]);
  return { blob, E };
}
