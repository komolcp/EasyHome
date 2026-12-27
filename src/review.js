// ตรวจความผิดพลาดของแบบ: รูปทรงขัดกัน โครงสร้างไม่มีที่รองรับ งานระบบไม่ครบ และปริมาณไม่ตรงกับ ปร.4
// ใช้เกณฑ์เบื้องต้นเท่านั้น · level: bad = ขัดกันเองหรือไม่ผ่านเกณฑ์ชัดเจน, warn = ควรตรวจ, ask = AI อ่านไม่แน่ใจ
import { pt, rectOf, inPoly, wallInfo, wallTop, roofCovers, fmt, stairTreads, levelOf, eachStorey, wallSpot, OUTDOOR } from './model.js';
import { cat } from './catalog.js';
import { roleChecks } from './colrole.js';
import { gardenIssues } from './garden.js';
import { interiorIssues } from './interior.js';
import { quantities, permitChecks, structuralReview } from './engineering.js';

const segD = (x, y, [x1, y1], [x2, y2]) => { const dx = x2 - x1, dy = y2 - y1, l = dx * dx + dy * dy || 1e-12, t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / l)); return Math.hypot(x - x1 - t * dx, y - y1 - t * dy); };
const near = (a, b, d) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= d;
const xy = (p) => `(${fmt(p[0])}, ${fmt(p[1])})`;

function archChecks(m, C, say) {
  const W = m.walls.map((w) => ({ w, I: wallInfo(m, w) })), nm = (w) => w.name || `ผนัง ${w.id}`, posts = (m.structure?.posts || []).map((p) => pt(m, p.at));
  const onAny = (x, y, d, skip) => W.some((o) => o !== skip && segD(x, y, [o.I.ax, o.I.ay], [o.I.bx, o.I.by]) < d), porch = m.porchFrames.map((r) => rectOf(m, r));
  for (const ax of ['x', 'y']) {
    const g = [...m.grids[ax]].sort((a, b) => a.pos - b.pos);
    g.slice(1).forEach((q, i) => { if (q.pos - g[i].pos < 0.3) say('bad', `เส้นกริด ${g[i].id} กับ ${q.id} ห่างกันเพียง ${fmt(q.pos - g[i].pos)} ม.`); });
  }
  // หลังคาแบน ค.ส.ล. คลุมผนังได้เหมือนหลังคา
  const flat = [...(m.full || m).slabs, ...((m.full || m).structure?.panels || [])].filter((s) => s.top > m.floorLevel + 2.2).map((s) => rectOf(m, s)), under = (x, y) => flat.some((b) => x > b.x0 - 0.15 && x < b.x1 + 0.15 && y > b.y0 - 0.15 && y < b.y1 + 0.15);
  const rails = m.railings.map((r) => r.pts.map((p) => pt(m, p))), rail = (x, y) => rails.some((l) => l.slice(1).some((q, i) => segD(x, y, l[i], q) < 0.35));
  const own = (w) => !m.storey || (w.f || 1) === m.storey; // ผนังสูงสองชั้นตรวจที่ชั้นล่างครั้งเดียว
  W.forEach((k, i) => {
    const { w, I } = k; if (w.base || !own(w)) return;
    for (const [x, y, e] of [[I.ax, I.ay, 'ต้น'], [I.bx, I.by, 'ปลาย']]) if (!onAny(x, y, 0.16, k) && !posts.some((p) => near(p, [x, y], 0.3)) && !m.columns.some((c) => near(pt(m, c.at), [x, y], 0.4))) say('warn', `${nm(w)}: ${e}ผนังไม่ชนผนังหรือเสา ที่ ${xy([x, y])}`, 'wall', w.id);
    for (const { w: v, I: J } of W.slice(i + 1)) {
      if (v.base || Math.abs(I.ux * J.uy - I.uy * J.ux) > 0.01 || Math.abs((J.ax - I.ax) * I.uy - (J.ay - I.ay) * I.ux) > 0.03) continue;
      const u = [[J.ax, J.ay], [J.bx, J.by]].map(([x, y]) => (x - I.ax) * I.ux + (y - I.ay) * I.uy), o = Math.min(I.L, Math.max(...u)) - Math.max(0, Math.min(...u));
      if (o > 0.2) say('bad', `${nm(w)} ซ้อนทับ${nm(v)} ยาว ${fmt(o)} ม.`, 'wall', w.id);
    }
    if (w.kind === 'ext' && m.roofs.length && !(m.storey && m.storey < m.full.upper.at(-1).f) && [0.1, 0.3, 0.5, 0.7, 0.9].some((t) => { const x = I.ax + I.ux * I.L * t, y = I.ay + I.uy * I.L * t; return !m.roofs.some((r) => roofCovers(m, r, x, y)) && !under(x, y) && !porch.some((b) => x > b.x0 - 0.1 && x < b.x1 + 0.1 && y > b.y0 - 0.1 && y < b.y1 + 0.1); })) say('bad', `${nm(w)} มีส่วนที่ไม่อยู่ใต้หลังคา`, 'wall', w.id);
  });
  const wells = (m.stairs || []).map((s) => stairTreads(m, s)).map((t) => ({ x0: Math.min(...t.map((q) => q.x0)), x1: Math.max(...t.map((q) => q.x1)), y0: Math.min(...t.map((q) => q.y0)), y1: Math.max(...t.map((q) => q.y1)) }));
  const size = {};
  for (const o of m.openings) {
    const k = W.find((x) => x.w.id === o.wall); if (!k) { say('bad', `${o.tag} ไม่ได้อยู่บนผนังใด`, 'opening', o.id); continue; }
    if (!own(k.w)) continue;
    const { w, I } = k, low = Math.min(...[0.02, o.w - 0.02].map((d) => wallTop(m, w, I.ax + I.ux * (o.at + d), I.ay + I.uy * (o.at + d)))), top = m.floorLevel + o.sill + o.h;
    if (o.at < -0.02 || o.at + o.w > I.L + 0.02) say('bad', `${o.tag} บน${nm(w)} เลยปลายผนัง`, 'opening', o.id);
    const over = o.tops ? o.tops.some(([d, h]) => { const u = o.at + Math.min(o.w - 0.02, Math.max(0.02, d)); return m.floorLevel + o.sill + h > wallTop(m, w, I.ax + I.ux * u, I.ay + I.uy * u) + 0.05; }) : top > low + 0.05; // ช่องขอบบนเอียงเทียบทีละจุด
    if (over && o.kind !== 'vent') say('bad', `${o.tag} บน${nm(w)} ขอบบน +${fmt(top)} สูงเกินยอดผนัง +${fmt(low)}`, 'opening', o.id);
    for (const q of m.openings) if (q.wall === o.wall && m.openings.indexOf(q) > m.openings.indexOf(o) && q.at < o.at + o.w - 0.02 && o.at < q.at + q.w - 0.02 && q.sill < o.sill + o.h - 0.02 && o.sill < q.sill + q.h - 0.02) say('bad', `${o.tag} กับ ${q.tag} ซ้อนกันบน${nm(w)}`, 'opening', o.id);
    (size[o.tag] ||= new Map()).set(`${fmt(o.w)}×${fmt(o.h)}`, o.id);
  }
  for (const [t, s] of Object.entries(size)) {
    const T = C.OPENING_TYPES[t], [k, id] = [...s][0];
    if (s.size > 1) say('bad', `สัญลักษณ์ ${t} มีหลายขนาด: ${[...s.keys()].join(', ')} ม.`, 'opening', id);
    else if (T && `${fmt(T.w)}×${fmt(T.h)}` !== k) say('bad', `${t} ในแปลน ${k} ไม่ตรงกับตาราง ${fmt(T.w)}×${fmt(T.h)} ม.`, 'opening', id);
  }
  const rooms = m.rooms.map((r) => ({ r, p: r.poly.map((q) => pt(m, q)) }));
  rooms.forEach(({ r, p }, i) => {
    const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
    for (const { r: r2, p: p2 } of rooms.slice(i + 1)) {
      let a = 0; for (let x = Math.min(...xs) + 0.05; x < Math.max(...xs); x += 0.1) for (let y = Math.min(...ys) + 0.05; y < Math.max(...ys); y += 0.1) if (inPoly(x, y, p, 0) && inPoly(x, y, p2, 0)) a += 0.01;
      if (a > 0.4) say('bad', `${r.name} กับ ${r2.name} ซ้อนกัน ${a.toFixed(1)} ตร.ม.`, 'room', r.id);
    }
    if (OUTDOOR.test(r.name)) return;
    // เข้าห้องได้ = มีประตู หรือขอบห้องมีช่วงที่ไม่มีผนังพอเดินผ่าน
    let open = 0, bare = 0;
    p.forEach((a, k) => { const b = p[(k + 1) % p.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let d = 0.05; d < L; d += 0.1) {
      const x = a[0] + ((b[0] - a[0]) * d) / L, y = a[1] + ((b[1] - a[1]) * d) / L, nx = ((b[1] - a[1]) / L) * 0.35, ny = ((a[0] - b[0]) / L) * 0.35;
      if (onAny(x, y, 0.25)) continue;
      open += 0.1; if (rail(x, y)) continue; // มีราวกันตกกั้น
       if (wells.some((b) => x > b.x0 - 0.4 && x < b.x1 + 0.4 && y > b.y0 - 0.4 && y < b.y1 + 0.4)) continue; // ขอบช่องบันได
      if (!rooms.some((o) => o.r !== r && (inPoly(x + nx, y + ny, o.p, 0) || inPoly(x - nx, y - ny, o.p, 0)))) bare += 0.1;
    } });
    if (bare > 0.5 && !/จอดรถ|โรงรถ/.test(r.name)) say('bad', `${r.name} ด้านติดภายนอกไม่มีผนังกั้นยาว ${fmt(bare)} ม.`, 'room', r.id);
    const door = m.openings.some((o) => { const I = (o.kind === 'door' || o.kind === 'slide') && W.find((x) => x.w.id === o.wall)?.I; if (!I) return false; const u = o.at + o.w / 2; return [0.3, -0.3].some((n) => inPoly(I.ax + I.ux * u + I.nx * n, I.ay + I.uy * u + I.ny * n, p, 0)); });
    if (!door && open < 0.6) say('bad', `${r.name} ไม่มีประตูหรือช่องทางเข้า`, 'room', r.id);
    if (/ห้องน้ำ/.test(r.name) && r.level >= m.floorLevel - 0.005) say('warn', `${r.name} ระดับพื้น +${fmt(r.level)} ไม่ต่ำกว่าพื้นภายใน น้ำอาจไหลออก`, 'room', r.id);
  });
  for (const s of m.stairs || []) {
    const rise = (s.h1 - s.h0) / s.n, b = s.axis === 'x' ? Math.abs(pt(m, [s.xTop, s.y1])[1] - pt(m, [s.xTop, s.y0])[1]) : Math.abs(pt(m, [s.x1, s.yTop])[0] - pt(m, [s.x0, s.yTop])[0]);
    if (rise > 0.2005) say('bad', `บันได ลูกตั้ง ${(rise * 100).toFixed(1)} ซม. เกิน 20 ซม.`);
    if (s.going < 0.2195) say('bad', `บันได ลูกนอน ${(s.going * 100).toFixed(1)} ซม. น้อยกว่า 22 ซม.`);
    if (b < 0.795) say('bad', `บันไดกว้าง ${fmt(b)} ม. น้อยกว่า 0.80 ม.`);
  }
  for (const t of m.railings) if (t.h < 0.895) say('warn', `${t.name || 'ราวกันตก'} สูง ${fmt(t.h)} ม. น้อยกว่า 0.90 ม.`);
}

function structChecks(m, C, say, boq) {
  const s = m.structure, B = s.beams.map((b) => ({ b, p: pt(m, b.a), q: pt(m, b.b) })), posts = s.posts.map((p) => pt(m, p.at)), foot = s.footings.map((f) => ({ f, c: pt(m, f.at), F: C.FOOTINGS[f.type] }));
  s.posts.forEach((p, i) => { if (p.base !== undefined) { if (!s.posts.some((q) => q !== p && q.top >= p.base - 0.3 && (q.base ?? -9) < p.base && near(pt(m, q.at), posts[i], 0.35)) && !B.some((o) => Math.abs(o.b.top - p.base) < 0.6 && segD(...posts[i], o.p, o.q) < 0.2)) say('bad', `เสา ${p.type} ที่ ${xy(posts[i])} เริ่มที่ +${fmt(p.base)} โดยไม่มีเสาหรือคานรับ`); return; } if (!foot.some((f) => near(f.c, posts[i], 0.3))) say('bad', `เสา ${p.type} ที่ ${xy(posts[i])} ไม่มีฐานราก`); });
  foot.forEach(({ f, c, F }, i) => {
    if (!F) { say('bad', `ฐานราก ${f.type} ไม่มีในตาราง`, 'footing', f.id); return; }
    if (!F.noCol && !posts.some((p) => near(p, c, 0.3))) say('bad', `ฐานราก ${f.type} ที่ ${xy(c)} ไม่มีเสา`, 'footing', f.id);
    for (const g of foot.slice(i + 1)) if (g.F && (F.w + g.F.w) / 2 - Math.abs(c[0] - g.c[0]) > 0.02 && (F.d + g.F.d) / 2 - Math.abs(c[1] - g.c[1]) > 0.02) say('bad', `ฐานราก ${f.type} ${xy(c)} ซ้อนกับ ${g.f.type} ${xy(g.c)}`, 'footing', f.id);
  });
  const seen = new Set(), loose = [];
  for (const { b, p, q } of B) {
    const T = C.BEAMS[b.type], L = Math.hypot(p[0] - q[0], p[1] - q[1]); if (!T) { say('bad', `คาน ${b.type} ไม่มีในตาราง`, 'beam', b.id); continue; }
    const free = [p, q].filter((e) => !posts.some((x) => near(x, e, 0.35)) && !foot.some((x) => x.F?.noCol && near(x.c, e, 0.9)) && !B.some((o) => o.b !== b && Math.abs((o.b.top ?? 0) - (b.top ?? 0)) < 0.6 && segD(...e, o.p, o.q) < 0.2));
    if (free.length === 2) say('bad', `คาน ${b.type} ${xy(p)}–${xy(q)} ไม่มีเสาหรือคานรองรับทั้งสองปลาย`, 'beam', b.id);
    else if (free.length && L > T.h * 8) say('bad', `คาน ${b.type} ปลาย ${xy(free[0])} ไม่มีที่รองรับ ช่วงยื่น ${fmt(L)} ม.`, 'beam', b.id);
    if (L / T.h > 21) say('warn', `คาน ${b.type} ช่วง ${fmt(L)} ม. ลึก ${fmt(T.h)} ม. บางกว่าเกณฑ์ประมาณ ช่วง/21`, 'beam', b.id);
    if (seen.has(b.type)) continue; seen.add(b.type);
    const d = T.h - 0.05, rho = [...T.bot, ...(T.mid ? [T.mid] : [])].reduce((a, [n, D]) => a + (n * Math.PI * (D / 1000) ** 2) / 4, 0) / (T.b * d);
    if (rho < 0.0034) say('warn', `คาน ${b.type} เหล็กล่าง ${(rho * 100).toFixed(2)}% น้อยกว่าเกณฑ์ขั้นต่ำประมาณ 0.35%`, 'beam', b.id);
    if (T.stir?.[1] > d / 2 + 0.005) loose.push([b.type, b.id, `@${T.stir[1]}`]);
  }
  if (loose.length) say('warn', `คาน ${loose.map((x) => x[0]).join(' ')} เหล็กปลอก ${[...new Set(loose.map((x) => x[2]))].join(' ')} ห่างเกิน d/2`, 'beam', loose[0][1]);
  const ties = [];
  for (const k of new Set(s.posts.map((p) => p.type))) {
    const c = C.COLUMNS[k]; if (!c) { say('bad', `เสา ${k} ไม่มีในตาราง`); continue; }
    const g = (c.bars[0] * Math.PI * (c.bars[1] / 1000) ** 2) / 4 / (c.b * c.h), mx = Math.min(0.016 * c.bars[1], 0.048 * c.stir[0], c.b, c.h);
    if (g < 0.0099) say('warn', `เสา ${k} เหล็กยืน ${(g * 100).toFixed(2)}% น้อยกว่า 1%`);
    if (c.stir[1] > mx + 0.001) ties.push(k);
  }
  for (const q of roleChecks(m, C)) say('warn', q.text);
  if (ties.length) say('warn', `เสา ${ties.join(' ')} เหล็กปลอกห่างเกินเกณฑ์ประมาณ (16 เท่าเหล็กยืน หรือด้านแคบของเสา)`);
  for (const p of s.panels) {
    const r = rectOf(m, p), T = C.SLABS[p.type]; if (!T) { say('bad', `พื้น ${p.type} ไม่มีในตาราง`); continue; }
    const w = r.x1 - r.x0, h = r.y1 - r.y0, cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2, on = (x, y) => (B.some((o) => (!m.upper || Math.abs((o.b.top ?? 0) - p.top) < 0.6) && segD(x, y, o.p, o.q) < 0.3) ? 1 : 0), X = on(r.x0, cy) + on(r.x1, cy), Y = on(cx, r.y0) + on(cx, r.y1), where = `${xy([r.x0, r.y0])}–${xy([r.x1, r.y1])}`;
    if (p.type === 'SP') {
      const L = p.span === 'x' ? w : h;
      if ((p.span === 'x' ? X : Y) < 2) say('bad', `พื้นสำเร็จรูป ${where} พาดตามแกน ${p.span} แต่ไม่มีคานรับครบสองปลาย`);
      if (L > 4.5) say('warn', `พื้นสำเร็จรูป ${where} ช่วงพาด ${fmt(L)} ม. ยาวกว่า 4.50 ม. ตรวจกับผู้ผลิต`);
    } else {
      if (p.type === 'SG' || T.ground) continue; // พื้นวางบนดิน
      if (X + Y === 0) say('bad', `พื้น ${p.type} ${where} ไม่มีคานรองรับ`);
      if (T.t < Math.min(w, h) / 33) say('warn', `พื้น ${p.type} หนา ${fmt(T.t)} ม. บางสำหรับช่วงสั้น ${fmt(Math.min(w, h))} ม.`);
    }
  }
  // บ้านในระบบตรวจข้อนี้ใน structuralReview แล้ว
  // ผนังชั้นบนที่ก่อต่อจากผนังชั้นล่างแนวเดียวกัน (เช่น โถงบันได) นับคานชานพักด้านล่างเป็นที่รองรับ
  if (C.custom && B.length) { const W = m.walls.map((w) => ({ w, I: wallInfo(m, w) })); for (const { w, I } of W) {
    if (w.base) continue; const f = w.f || 1, lv = levelOf(m, f), lo = f > 1 ? levelOf(m, f - 1) : lv;
    const held = [0.25, 0.5, 0.75].every((t) => { const x = I.ax + I.ux * I.L * t, y = I.ay + I.uy * I.L * t, on = (a, b) => B.some((o) => (o.b.top ?? 0) > a && (o.b.top ?? 0) < b && segD(x, y, o.p, o.q) < 0.2);
      return (m.upper ? on(lv - 0.6, lv + 0.6) : on(-9, 99)) || (f > 1 && on(lo + 0.6, lv) && W.some((k) => (k.w.f || 1) === f - 1 && segD(x, y, [k.I.ax, k.I.ay], [k.I.bx, k.I.by]) < 0.2)); });
    if (held) continue; const nm = w.name || `ผนัง ${w.id}`;
    if (w.drawn && w.drawn.at === wallSpot(m, w)) say('warn', `${nm} ไม่มีคานรองรับ ตรงตามแบบต้นฉบับ (${w.drawn.note}) ให้วิศวกรตรวจพื้นที่รับผนัง`, 'wall', w.id);
    else say('bad', `${nm} ไม่มีคานรองรับตลอดแนว`, 'wall', w.id);
  } }
  const q = quantities(m), O = C.ORIGINAL_BOQ || {}, cmp = (n, v, o, u, tol) => { if (o > 0 && Math.abs(v - o) / o > tol) boq('warn', `${n}: นับจากแบบได้ ${v < 100 ? +v.toFixed(1) : Math.round(v)} ${u} แต่ ปร.4 ระบุ ${o} ${u}`); };
  if (s.foundation === 'pile') cmp('เสาเข็ม', q.piles, O.piles, 'ต้น', 0.001);
  cmp('คอนกรีต', q.concrete, O.concrete, 'ลบ.ม.', 0.15); cmp('แผ่นหลังคา', q.roofArea, O.roof, 'ตร.ม.', 0.2);
  for (const k of ['RB6', 'RB9', 'DB12', 'DB16', 'DB20']) cmp(`เหล็ก ${k}`, q.rebar[k] || 0, O[k], 'กก.', 0.25);
}

function elecChecks(m, C, say, inside) {
  const D = m.elec.devices.map((d) => ({ d, p: pt(m, d.at) })), linked = new Set((m.elec.links || []).flatMap(([a, b]) => [a, b]));
  for (const { r, p, f } of inside) {
    const t = (...k) => D.some((x) => (x.d.f || 1) === f && k.includes(x.d.t) && inPoly(...x.p, p, 0.15));
    if (!t('down', 'batten', 'wall') && !/บันได/.test(r.name)) say('warn', `${r.name} ไม่มีดวงโคม`, 'room', r.id);
    if (/นอน|พัก|ครัว/.test(r.name) && !t('outlet', 'wp')) say('warn', `${r.name} ไม่มีเต้ารับ`, 'room', r.id);
  }
  if (!D.some((x) => x.d.t === 'cu')) say('bad', 'ไม่มีแผงสวิตช์อัตโนมัติในแปลน');
  const un = linked.size ? D.filter((x) => !linked.has(x.d.id) && ['down', 'batten', 'wall', 'outlet', 'wp'].includes(x.d.t)) : [];
  if (un.length) say('warn', `มีอุปกรณ์ ${un.length} จุดที่ไม่มีแนวสายต่อ: ${[...new Set(un.map((x) => C.DEVICES[x.d.t]?.name || x.d.t))].join(', ')}`);
  if (C.CIRCUITS?.length && !/RCBO|RCD|RCCB|ELCB|30\s?mA/i.test(JSON.stringify([C.CIRCUITS, C.main]))) say('warn', 'ตารางวงจรไม่ระบุเครื่องตัดไฟรั่ว (RCD/RCBO ≤ 30 mA)');
}

function sanChecks(m, C, say, inside) {
  const Q = m.sanitary.equipment.map((e) => ({ e, p: pt(m, e.at) })), L = m.sanitary.pipes.map((p) => ({ t: p.t, q: p.pts.map((x) => pt(m, x)) }));
  const dist = (p, ts) => Math.min(Infinity, ...L.filter((l) => ts.includes(l.t)).flatMap((l) => l.q.slice(1).map((b, i) => segD(...p, l.q[i], b))));
  for (const { r, p, f } of inside) {
    if (!/ห้องน้ำ/.test(r.name)) continue;
    const h = Q.filter((x) => (x.e.f || 1) === f && inPoly(...x.p, p, 0.1)).map((x) => x.e.t);
    if (!h.includes('wc')) say('warn', `${r.name} ไม่มีโถส้วมในแปลนสุขาภิบาล`, 'room', r.id);
    if (!h.includes('fd')) say('warn', `${r.name} ไม่มีช่องระบายน้ำพื้น`, 'room', r.id);
  }
  for (const { e, p } of Q) {
    if (e.t === 'wc' && dist(p, ['S']) > 0.6) say('bad', `${e.name} ที่ ${xy(p)} ไม่มีท่อส้วม (S) มาต่อ`);
    if (['lav', 'fd', 'sink'].includes(e.t) && dist(p, ['W', 'K', 'S', 'R']) > 1) say('warn', `${e.name} ที่ ${xy(p)} ไม่มีท่อระบายมาต่อ`);
  }
  if (!Q.some((x) => x.e.t === 'wc')) return;
  if (!Q.some((x) => x.e.t === 'septic')) say('bad', 'มีโถส้วมแต่ไม่มีถังบำบัดน้ำเสีย');
  if (!L.some((l) => l.t === 'V')) say('warn', 'ไม่มีท่ออากาศ (V)');
}

// ความสัมพันธ์ระหว่างชั้น: พื้นชั้นบนมีที่รองรับ บันไดถึงระดับ และห้องน้ำมีทางลงท่อ
export function storeyChecks(m, V, say) {
  const poly = (r) => r.poly.map((q) => pt(m, q));
  for (let i = 1; i < V.length; i++) {
    const [v, f] = V[i], [b] = V[i - 1], lv = v.floorLevel, st = (m.stairs || []).filter((s) => Math.abs(s.h1 - lv) < 0.06);
    if (!st.length) say('bad', `ไม่มีบันไดที่ขึ้นถึงพื้นชั้น ${f} ระดับ +${fmt(lv)}`);
    const h = lv - b.floorLevel; if (h < 2.6) say('bad', `ระดับพื้นชั้น ${f - 1} ถึงชั้น ${f} สูงเพียง ${fmt(h)} ม.`);
    for (const r of b.rooms) if (r.ceiling && !OUTDOOR.test(r.name) && r.level + r.ceiling > lv - 0.1 && v.rooms.some((u) => inPoly(...poly(r).reduce((a, p, _, l) => [a[0] + p[0] / l.length, a[1] + p[1] / l.length], [0, 0]), poly(u), 0))) say('bad', `ฝ้า ${r.name} +${fmt(r.level + r.ceiling)} สูงกว่าท้องพื้นชั้น ${f}`, 'room', r.id);
    const W = m.sanitary.equipment.filter((e) => e.t === 'wc' && e.f === f), R = m.sanitary.pipes.filter((p) => p.riser && p.t === 'S').map((p) => pt(m, p.pts[0]));
    // วัดตามแนวท่อที่เขียนจริง: จากโถถึงท่อแนวดิ่ง
    const S = m.sanitary.pipes.filter((p) => !p.riser && p.t === 'S' && p.f === f).map((p) => p.pts.map((x) => pt(m, x)));
    for (const e of W) {
      const at = pt(m, e.at), hit = (p) => R.some((r) => near(p, r, 0.3)); if (R.some((p) => near(p, at, 2.5))) continue;
      const run = (from, used) => Math.min(Infinity, ...S.filter((l) => !used.includes(l)).flatMap((l) => l.slice(1).flatMap((b, i) => { if (segD(...from, l[i], b) > 0.3) return []; let d = Math.hypot(b[0] - from[0], b[1] - from[1]), q = b; for (const c of l.slice(i + 2)) { d += Math.hypot(c[0] - q[0], c[1] - q[1]); q = c; } return [hit(q) ? d : d + run(q, [...used, l])]; }))), L = run(at, []);
      if (L < 6) say('warn', `โถส้วมชั้น ${f} ที่ ${xy(at)} เดินท่อแนวราบ ${fmt(L)} ม. ถึงท่อแนวดิ่ง ตรวจความลาดและท่ออากาศ`);
      else say('bad', `โถส้วมชั้น ${f} ที่ ${xy(at)} ไม่มีท่อส้วมแนวดิ่งในระยะ 2.50 ม. และไม่มีท่อแนวราบต่อถึง`);
    }
  }
}

export function designReview(m) {
  const C = cat(m), has = (p) => !C.custom || C.parts[p], out = [], to = (cat) => (level, text, kind, id) => out.push({ cat, level, text, kind, id });
  const V = eachStorey(m), ins = (v) => v.rooms.filter((r) => !OUTDOOR.test(r.name)).map((r) => ({ r, p: r.poly.map((q) => pt(m, q)) }));
  for (const [v] of V) archChecks(v, C, to('สถาปัตย์'));
  if (m.upper) storeyChecks(m, V, to('ระหว่างชั้น'));
  if (has('struct') && m.structure) structChecks(m, C, to('โครงสร้าง'), to('เทียบ ปร.4'));
  if (has('elec') && m.elec?.devices.length) elecChecks(m, C, to('ไฟฟ้า'), V.flatMap(([v, f]) => ins(v).map((x) => ({ ...x, f }))));
  if (has('san') && m.sanitary?.equipment.length) sanChecks(m, C, to('สุขาภิบาล'), V.flatMap(([v, f]) => ins(v).map((x) => ({ ...x, f }))));
  if (m.site) for (const [p, t] of gardenIssues(m)) to('จัดสวน')('warn', t, 'plant', p.id);
  for (const [p, t] of interiorIssues(m)) to('ตกแต่งภายใน')('warn', t, 'furn', p.id);
  return out.sort((a, b) => (a.level === b.level ? 0 : a.level === 'bad' ? -1 : 1));
}

// รวมทุกการตรวจเป็นรายการเดียว เรียงจากผิดชัดเจนก่อน
export function allChecks(m) {
  const C = cat(m), order = { bad: 0, warn: 1, ask: 2 };
  return [
    ...designReview(m),
    ...permitChecks(m).filter((c) => !c.ok).map((c) => ({ cat: 'เกณฑ์ขออนุญาต', level: 'bad', text: `${c.name}: ${c.value} (เกณฑ์ ${c.rule})` })),
    ...structuralReview(m).filter(() => !C.custom).map((c) => ({ ...c, cat: 'เปลี่ยนจากแบบเดิม', level: 'warn' })),
    ...(C.ask || []).map((text) => ({ cat: 'การอ่านแบบ', level: 'ask', text })),
  ].sort((a, b) => order[a.level] - order[b.level]);
}
