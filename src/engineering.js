// โครงสร้าง งานระบบ และการตรวจสอบ
// ค่าทั้งหมดอ่านจากแบบต้นฉบับ (ระบุเลขแผ่นไว้) จุดที่ต้นฉบับไม่ระบุค่าจะมีคำว่า "อ่านจากรูป" หรือ "สมมติ"
import { rx, ry, pt, rectOf, rectPts, wallInfo, polyArea, inPoly, fmt, roofCovers, roofArea as planeArea, wallTop, levelOf, storeys, OUTDOOR, opArea } from './model.js';
import { cat, defaultHouse } from './catalog.js';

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

const ceilingAt = (m, x, y, f = 1) => {
  const r = m.rooms.find((r) => (m.storey || (r.f || 1) === f) && inPoly(x, y, r.poly.map((p) => pt(m, p)))), l = m.storey ? m.floorLevel : levelOf(m, f);
  return (m.raised || f > 1 ? r?.level ?? l : l) + (r?.ceiling ?? 2.7);
};
export function deviceHeight(m, d) {
  const L = m.storey ? m.floorLevel : levelOf(m, d.f);
  if (d.h !== undefined) return L + d.h;
  const [x, y] = pt(m, d.at);
  if (d.t === 'down' || d.t === 'batten') return ceilingAt(m, x, y, d.f);
  const H = cat(m).DEVICES[d.t]?.h; if (H !== undefined) return L + H;
  return L + ({ wall: 2.3, sw: 0.9, photo: 2.5, cu: 1.65, rb: 1.7, outlet: 0.45, wp: 1.3, rj: 0.45, tv: 0.9, tvbox: 2.2, wh: 2.2 }[d.t] ?? 0.45);
}

// โครงเหล็กหลังคาแต่ละท่อน: {type, a:[x,y,h], b:[x,y,h]} (h = ระดับกึ่งกลางหน้าตัด) คำนวณตามแบบของบ้านแต่ละหลัง
export const roofSteel = (m) => cat(m).roofSteel(m);

const dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const beamLen = (m, b) => { const p = pt(m, b.a), q = pt(m, b.b); return Math.hypot(p[0] - q[0], p[1] - q[1]); };
const kgm = (d) => (d * d) / 162;

// ---------- ถอดปริมาณ ----------
export function quantities(m) {
  const { FOOTINGS, COLUMNS, BEAMS, SLABS, STEEL, FOOTING_BOTTOM, lean } = cat(m);
  const s = m.structure, steel = { RB6: 0, RB9: 0, DB12: 0, DB16: 0, DB20: 0 };
  const by = { footing: { form: 0, steel: {} }, column: { form: 0, steel: {} }, beam: { form: 0, steel: {} }, slab: { form: 0, steel: {} } }; let el = 'footing';
  const bar = (d, L) => { const k = (d >= 12 ? 'DB' : 'RB') + d; steel[k] = (steel[k] || 0) + kgm(d) * L; by[el].steel[k] = (by[el].steel[k] || 0) + kgm(d) * L; };
  const V = { footing: 0, column: 0, beam: 0, slab: 0, lean: 0 };
  let piles = 0, plank = 0, form = 0;
  for (const f of s.footings) {
    const F = FOOTINGS[f.type]; if (!F) continue;
    const A = polyArea(F.shape), per = F.shape.reduce((a, p, i) => { const q = F.shape[(i + 1) % F.shape.length]; return a + Math.hypot(p[0] - q[0], p[1] - q[1]); }, 0);
    V.footing += A * F.t; V.lean += A * lean; form += per * F.t;
    if (s.foundation === 'pile') piles += F.piles.length;
    if (F.mesh) bar(F.mesh[0], ((F.w * F.d) / F.mesh[1]) * 2 * F.mesh[2]); // ตะแกรงสองชั้น
    else bar(12, F.bars * (F.w - 0.1 + 2 * (F.t - 0.1) + 0.1) + (F.barsY ?? F.bars) * (F.d - 0.1 + 2 * (F.t - 0.1) + 0.1));
    if (F.extra) bar(F.extra[1], F.extra[0] * (F.w + F.d));
    if (F.tie) bar(F.tie, per);
  }
  by.footing.form = form; el = 'column';
  for (const p of s.posts) {
    const C = COLUMNS[p.type]; if (!C) continue;
    const L = p.base !== undefined ? p.top - p.base : p.top - FOOTING_BOTTOM - 0.25;
    V.column += C.b * C.h * L; form += 2 * (C.b + C.h) * L;
    bar(C.bars[1], C.bars[0] * (L + 0.7)); bar(C.stir[0], Math.ceil(L / C.stir[1]) * (2 * (C.b + C.h) - 0.05));
  }
  by.column.form = form - by.footing.form; el = 'beam'; const f1 = form;
  for (const b of s.beams) {
    const B = BEAMS[b.type]; if (!B) continue;
    const L = beamLen(m, b), vis = Math.max(0, L - 0.2);
    V.beam += B.b * B.h * vis; form += (2 * B.h + B.b) * vis;
    for (const [n, d] of [...B.top, ...B.bot]) bar(d, n * (L + 0.3));
    if (B.supBars) for (const [n, d, l] of B.supBars) bar(d, n * l);
    if (B.mid) bar(B.mid[1], B.mid[0] * Math.min(B.mid[2], L));
    const n = B.stir[2] ? Math.ceil(Math.min(2, L) / B.stir[2]) + Math.ceil(Math.max(0, L - 2) / B.stir[1]) : Math.ceil(L / B.stir[1]);
    bar(B.stir[0], n * (2 * (B.b + B.h) - 0.05));
  }
  by.beam.form = form - f1; el = 'slab'; const f2 = form;
  for (const p of s.panels) {
    const r = rectOf(m, p), A = (r.x1 - r.x0) * (r.y1 - r.y0), T = SLABS[p.type];
    if (p.type === 'SP') { plank += A; V.slab += A * 0.05; continue; } // เหล็กทับหน้า: ปร.4 ใช้ WIRE MESH แยกรายการ จึงไม่รวมใน RB6
    V.slab += A * T.t; if (p.type !== 'SG' && !T.ground) form += A; // พื้นวางบนดินไม่ใช้ไม้แบบท้องพื้น
    for (const [d, sp] of T.bars) bar(d, (A / sp) * 1.1);
  }
  by.slab.form = form - f2;
  const st = Object.fromEntries(Object.keys(STEEL).map((k) => [k, 0]));
  for (const t of roofSteel(m)) st[t.type] += dist3(t.a, t.b) * STEEL[t.type].kg;
  const roofArea = m.roofs.reduce((a, r) => a + planeArea(m, r), 0);
  const pipes = {};
  for (const p of m.sanitary.pipes) {
    const q = p.pts.map((x) => pt(m, x)), key = `${p.t} ${p.size.replace(' BY-PASS', '')}`;
    let L = p.riser ? p.riser[1] - p.riser[0] : 0; for (let i = 1; i < q.length; i++) L += Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]);
    pipes[key] = (pipes[key] || 0) + L;
  }
  const dev = {};
  for (const d of m.elec.devices) dev[d.t] = (dev[d.t] || 0) + (d.n || 1);
  const ops = {};
  for (const o of m.openings) { const k = `${o.tag}|${fmt(o.w)}×${fmt(o.h)}`; (ops[k] ||= { tag: o.tag, o, n: 0 }).n++; }
  let wallArea = 0; const wallFin = {};
  for (const w of m.walls) { const I = wallInfo(m, w), a = I.L * (w.base ? 1.4 : w.top > (m.upper?.[0]?.level ?? Infinity) ? w.top - m.floorLevel : 3.0) - m.openings.filter((o) => o.wall === w.id).reduce((s0, o) => s0 + o.w * o.h, 0); wallArea += a; wallFin[w.fin || 'brick'] = (wallFin[w.fin || 'brick'] || 0) + a; }
  return { piles, concrete: V.footing + V.column + V.beam + V.slab, V, by, form, rebar: steel, plank, steel: st, roofArea, pipes, dev, ops: Object.values(ops), wallArea, wallFin };
}

// ---------- ตรวจแบบ: โครงสร้างที่เปลี่ยนจากต้นฉบับ + เกณฑ์เบื้องต้น ----------
const spanName = (m, b) => {
  const g = (r) => (typeof r === 'object' ? r.g + (r.o ? (r.o > 0 ? '+' : '−') + fmt(Math.abs(r.o)) : '') : fmt(r));
  return `${g(b.a[0])}/${g(b.a[1])} ถึง ${g(b.b[0])}/${g(b.b[1])}`;
};
export function structuralReview(m) {
  const C = cat(m); if (C.custom && !C.parts.struct) return []; // ไม่มีข้อมูลโครงสร้างให้เทียบ
  const base = defaultHouse(m.houseId), out = [], bs = base.structure, s = m.structure;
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
  { // เสาที่ผู้ใช้แก้ขนาดหรือระดับรายต้น รวมต้นที่แก้เหมือนกัน
    const g = {}, B = C.COLUMNS, z = (T) => (T ? `${fmt(T.b)}×${fmt(T.h)} ${T.bars[0]}DB${T.bars[1]}` : '');
    for (const p of s.posts) if (p.own) { const l = []; if (p.type !== p.own.type) l.push(`${p.own.type} ${z(B[p.own.type])} → ${p.type} ${z(B[p.type])}`); if (Math.abs(p.top - p.own.top) > 0.001) l.push(`หัวเสา +${fmt(p.own.top)} → +${fmt(p.top)}`); if (Math.abs((p.base ?? 0) - (p.own.base ?? 0)) > 0.001) l.push(`โคนเสา ${fmt(p.own.base)} → ${fmt(p.base)}`); if (l.length) (g[`${p.own.type} ${l.join(' · ')}`] ||= [l.join(' · '), p.own.type, []])[2].push(p.id); }
    for (const [t, k, ids] of Object.values(g)) push(`เสา ${k} ${ids.length} ต้น แก้ ${t}`, 'post', ids[0]);
    if (s.cpOwn?.length) push(`เสาไม้/เหล็กแก้ขนาดหรือความสูง ${s.cpOwn.length} ต้น`);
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
  for (const r of m.roofs) { // หลังคาที่ไม่มีรายการจันทันแยก (จั่ว/ปั้นหยา)
    const r0 = base.roofs.find((x) => x.id === r.id); if (!r0 || s.rafters.some((g) => g.roof === r.id)) continue;
    if (r.pitch !== r0.pitch || r.eaveH !== r0.eaveH) push(`${r.name}: ความลาดหรือระดับหลังอะเสเปลี่ยนจากเดิม`);
    else if (r.pieces && planeArea(m, r) > planeArea(base, r0) * 1.01) push(`${r.name}: พื้นที่หลังคาเพิ่ม ${planeArea(base, r0).toFixed(1)} → ${planeArea(m, r).toFixed(1)} ตร.ม.`);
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
  const rs = m.porchFrames.map((r) => rectOf(m, r)), open = m.rooms.filter((r) => m.raised && OUTDOOR.test(r.name)).map((r) => r.poly.map((p) => pt(m, p)));
  for (let x = S.x0 + 0.05; x < S.x1; x += 0.1) for (let y = S.y0 + 0.05; y < S.y1; y += 0.1) if (m.roofs.some((r) => roofCovers(m, r, x, y)) || rs.some((r) => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1) || open.some((p) => inPoly(x, y, p, 0))) cov += 0.01;
  const area = Math.max(...storeys(m).map((f) => m.rooms.filter((r) => (r.f || 1) === f).reduce((a, r) => a + polyArea(r.poly.map((p) => pt(m, p))), 0)));
  add('ที่ว่างปราศจากสิ่งปกคลุม', '≥ 30% ของพื้นที่ชั้นที่มากที่สุด', `${(land - cov).toFixed(1)} ตร.ม. (${((100 * (land - cov)) / area).toFixed(0)}%)`, land - cov >= 0.3 * area, 'หลักเกณฑ์ผังบริเวณ ข้อ 4');
  const mh = m.sanitary.pipes.filter((p) => p.t === 'D').flatMap((p) => { const q = p.pts.map((x) => pt(m, x)); return q.slice(1).map((b, i) => Math.hypot(b[0] - q[i][0], b[1] - q[i][1])); });
  if (mh.length) add('ระยะบ่อพักท่อระบายน้ำ', '≤ 12 ม.', `มากสุด ${fmt(Math.max(...mh))} ม.`, Math.max(...mh) <= 12.005, 'หลักเกณฑ์ผังบริเวณ ข้อ 3');
  if (cat(m).drain) add('ความลาดท่อระบายน้ำรอบบ้าน', '≥ 1:200', cat(m).drain.value, cat(m).drain.ok, 'หลักเกณฑ์ผังบริเวณ ข้อ 3');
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
      const w = m.walls.find((x) => x.id === o.wall); if (!w || w.kind !== 'ext' || (w.f || 1) !== (r.f || 1)) continue;
      const I = wallInfo(m, w), u = o.at + o.w / 2;
      const hit = [0.3, -0.3].some((n) => inPoly(I.ax + I.ux * u + I.nx * n, I.ay + I.uy * u + I.ny * n, p, 0));
      // ช่องบล็อก/เกล็ดระบายอากาศนับครึ่งหนึ่งของพื้นที่ และไม่นับช่องที่อยู่เหนือฝ้า
      if (o.kind === 'vent') { if (hit && o.sill < (r.ceiling ?? 2.7)) a += (o.w * o.h) / 2; continue; }
      if (hit && o.sill < (r.ceiling ?? 2.7) && (o.kind === 'window' || o.glass || o.sill === 0)) a += opArea(o); // ไม่นับช่องเหนือฝ้า เช่น หน้าต่างกลมในจั่ว
    }
    add(`${r.name}: ช่องแสง/ช่องเปิดสู่ภายนอก`, '≥ 10% ของพื้นที่ห้อง', `${a.toFixed(2)} ตร.ม. (${((100 * a) / A).toFixed(0)}%)`, a >= 0.1 * A, 'กฎกระทรวง ฉบับที่ 39 (แสงและอากาศธรรมชาติ)');
  }
  return out;
}

export const rectCorners = (m, o) => rectPts(rectOf(m, o));
