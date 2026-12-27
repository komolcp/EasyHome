// วิเคราะห์ความแข็งแรงของโครงสร้างโดยประมาณ ด้วยวิธีกำลัง (1.4 น้ำหนักบรรทุกคงที่ + 1.7 น้ำหนักบรรทุกจร)
// คอนกรีต fc' 210 กก./ตร.ซม. เหล็กยืน SD40 (4,000) เหล็กปลอก SR24 (2,400)
// คาน: คิดเป็นช่วงเดียวปลายหมุน (ปลอดภัยกว่าคานต่อเนื่อง) รับพื้น ผนัง น้ำหนักตัวเอง และคานที่มาวางบน
// เสา: แบ่งเป็นช่วงตามหน้าที่ (colrole.js) ช่วงเหนือพื้นรับเฉพาะแรงจากคานและหลังคาที่อยู่เหนือช่วงนั้น ลดกำลังตามความชะลูดของช่วงระหว่างคานยึด
// ตอม่อ: ช่วงใต้คานคอดิน รับแรงทั้งหมดรวมคานคอดิน ผนังและพื้นชั้นล่าง
// ฐานราก: แรงใช้งาน (หารตัวคูณเฉลี่ย 1.55) เทียบกำลังรับของดินหรือเสาเข็ม · พื้น: ความหนาขั้นต่ำตามช่วง
// ผลนี้ใช้ตรวจเบื้องต้นและเปรียบเทียบทางเลือก ไม่ใช่รายการคำนวณที่ใช้ยื่นขออนุญาต
import { pt, rectOf, wallInfo, levelOf, storeys } from './model.js';
import { cat } from './catalog.js';
import { WALL_W, SOIL, LOAD } from './autogen.js';
import { parseHouse } from './importer.js';
import { segments, ROLE } from './colrole.js';

const FC = 210, FY = 4000, FYS = 2400, DL = 1.4, LLF = 1.7, AVG = 1.55;
const bar = (d) => (Math.PI * (d / 10) ** 2) / 4; // ตร.ซม.
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const segD = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1e-9, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)); return { d: Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy), t }; };
const f2 = (v) => (Math.round(v * 100) / 100).toFixed(2), t1 = (kg) => (kg / 1000).toFixed(1);
export const LEVEL = (r) => (r > 1.0 ? 'bad' : r > 0.9 ? 'warn' : 'ok');

// กำลังดัดและกำลังเฉือนของหน้าตัดคาน (กก.-ม., กก.)
export function beamCapacity(B) {
  const b = B.b * 100, d = B.h * 100 - 5, mn = (l) => { const As = (l || []).reduce((a, [n, db]) => a + n * bar(db), 0), a = (As * FY) / (0.85 * FC * b); return (0.9 * As * FY * (d - a / 2)) / 100; };
  const Av = 2 * bar(B.stir?.[0] || 6), s = (B.stir?.[1] || 0.2) * 100;
  return { M: mn(B.bot), Mt: mn(B.top), V: 0.85 * (0.53 * Math.sqrt(FC) * b * d + (Av * FYS * d) / s) };
}
export function columnCapacity(C, Lu) {
  const Ag = C.b * C.h * 1e4, As = (C.bars?.[0] || 4) * bar(C.bars?.[1] || 12), P = 0.8 * 0.65 * (0.85 * FC * (Ag - As) + FY * As), kr = (0.8 * Lu) / (0.3 * Math.min(C.b, C.h)); // k = 0.8 โครงข้อแข็งที่มีผนังค้ำ
  const R = kr > 22 ? Math.max(0.5, 1.07 - 0.008 * kr) : 1; // ลดกำลังเสายาว (เสาค้ำยัน)
  return { P: P * R, R, kr };
}

export function analyse(m, C = cat(m)) {
  const S = m.structure, rows = [], notes = [];
  if (!S || !S.beams.length && !S.posts.length) return { rows, notes: ['บ้านนี้ยังไม่มีข้อมูลโครงสร้าง'], util: new Map() };
  const brief = m.brief || {}, wallKg = WALL_W[brief.brick] || 180, soil = SOIL[brief.soil] || null;
  const fls = storeys(m).map((f) => ({ f, lv: levelOf(m, f) })), top = m.defaultWallTop || fls.at(-1).lv + 3;
  const posts = S.posts.map((p) => { const T = C.COLUMNS[p.type], at = pt(m, p.at), base = p.base ?? (S.foundation === 'pile' ? -1 : -1.2); return { p, T, at, base, top: p.top, N: 0, roof: 0, self: T ? T.b * T.h * (p.top - base) * 2400 * DL : 0 }; });
  const node = (x, lv) => posts.find((q) => dist(q.at, x) < 0.3 && lv > q.base + 0.3 && lv <= q.top + 0.35);
  // คานแต่ละเส้นแยกเป็นช่วงย่อยที่เสาซึ่งอยู่กลางคาน
  const B = S.beams.flatMap((b) => {
    const T = C.BEAMS[b.type], a = pt(m, b.a), q = pt(m, b.b), cut = [0, ...posts.filter((o) => node(o.at, b.top)).map((o) => segD(o.at, a, q)).filter((r) => r.d < 0.2 && r.t > 0.03 && r.t < 0.97).map((r) => r.t), 1].sort((x, y) => x - y);
    const at = (t) => [a[0] + (q[0] - a[0]) * t, a[1] + (q[1] - a[1]) * t];
    return cut.slice(1).map((t, i) => { const A = at(cut[i]), Q = at(t); return { b, T, a: A, q: Q, L: dist(A, Q), w: T ? T.b * T.h * 2400 * DL : 0, P: [], src: { slab: 0, wall: 0 } }; }).filter((k) => k.L > 0.2);
  });
  // ปลายต่อเนื่อง: มีคานแนวเดียวกันระดับเดียวกันต่อไปอีกฝั่ง
  for (const k of B) { const u = [(k.q[0] - k.a[0]) / k.L, (k.q[1] - k.a[1]) / k.L]; k.cont = [k.a, k.q].filter((x, e) => B.some((o) => o !== k && Math.abs(o.b.top - k.b.top) < 0.3 && Math.abs(((o.q[0] - o.a[0]) * u[1] - (o.q[1] - o.a[1]) * u[0]) / o.L) < 0.05 && (dist(o.a, x) < 0.2 || dist(o.q, x) < 0.2) && dist(o.a, x) + dist(o.q, x) > o.L * 0.99 && ((dist(o.a, x) < 0.2 ? o.q : o.a)[0] - x[0]) * u[0] * (e ? 1 : -1) + ((dist(o.a, x) < 0.2 ? o.q : o.a)[1] - x[1]) * u[1] * (e ? 1 : -1) > 0)).length; }
  const along = (x, a, q, tol = 0.2) => { const r = segD(x, a, q); return r.d < tol ? r.t : null; };
  // ---- พื้น: ส่งแรงเป็นแรงแผ่ตามแนวขอบไปยังคานที่ระดับเดียวกัน ----
  const slabNeed = [];
  for (const p of S.panels) {
    const T = C.SLABS[p.type]; if (!T || T.ground || p.type === 'SG') continue;
    const r = rectOf(m, p), Lx = r.x1 - r.x0, Ly = r.y1 - r.y0, roof = !!p.roof, wu = DL * (T.t * 2400 + (roof ? 50 : 150)) + LLF * (roof ? LOAD.deck : LOAD.floor);
    const edges = []; // [ขอบ, แรงต่อเมตร]
    if (p.span === 'x') edges.push([[[r.x0, r.y0], [r.x0, r.y1]], (wu * Lx) / 2], [[[r.x1, r.y0], [r.x1, r.y1]], (wu * Lx) / 2]);
    else if (p.span === 'y') edges.push([[[r.x0, r.y0], [r.x1, r.y0]], (wu * Ly) / 2], [[[r.x0, r.y1], [r.x1, r.y1]], (wu * Ly) / 2]);
    else { const s = Math.min(Lx, Ly), l = Math.max(Lx, Ly), sh = (wu * s) / 3, lo = ((wu * s) / 6) * (3 - (s / l) ** 2), xs = Lx <= Ly; edges.push([[[r.x0, r.y0], [r.x0, r.y1]], xs ? lo : sh], [[[r.x1, r.y0], [r.x1, r.y1]], xs ? lo : sh], [[[r.x0, r.y0], [r.x1, r.y0]], xs ? sh : lo], [[[r.x0, r.y1], [r.x1, r.y1]], xs ? sh : lo]); }
    for (const [[e0, e1], q] of edges) for (const k of B) {
      if (Math.abs(k.b.top - p.top) > 0.35) continue;
      const t0 = along(e0, k.a, k.q, 0.2), t1v = along(e1, k.a, k.q, 0.2), a0 = along(k.a, e0, e1, 0.2), a1 = along(k.q, e0, e1, 0.2);
      const pts = [t0 !== null && t0, t1v !== null && t1v, a0 !== null && 0, a1 !== null && 1].filter((v) => v !== false); if (pts.length < 2) continue;
      const ov = (Math.max(...pts) - Math.min(...pts)) * k.L; if (ov > 0.05) { const add = (q * ov) / k.L; k.w += add; k.src.slab += add; }
    }
    // ความหนาขั้นต่ำ: ทางเดียว L/20 · สองทาง เส้นรอบรูป/180 · พื้นสำเร็จรูปช่วงไม่เกิน 4.5 ม.
    const need = p.span === 'xy' ? (2 * (Lx + Ly)) / 180 : (p.span === 'x' ? Lx : Ly) / 20, L = p.span === 'x' ? Lx : p.span === 'y' ? Ly : Math.min(Lx, Ly);
    const ratio = p.type === 'SP' ? L / 4.5 : need / T.t;
    slabNeed.push({ kind: 'slab', id: p.id, name: `พื้น ${p.type} ${f2(Lx)}x${f2(Ly)} ม.`, ratio, text: p.type === 'SP' ? `พื้นสำเร็จรูปช่วงพาด ${f2(L)} ม. (แนะนำไม่เกิน 4.50)` : `หนา ${f2(T.t)} ม. ต้องการอย่างน้อย ${f2(need)} ม.` });
  }
  // ---- ผนังบนคาน ----
  for (const w of m.walls) {
    if (w.base) continue;
    const I = wallInfo(m, w), f = w.f || 1, lv = levelOf(m, f), next = fls.find((q) => q.f === f + 1)?.lv ?? top, h = Math.max(0, next - lv - 0.4), q = wallKg * h * DL, a = [I.ax, I.ay], b = [I.ax + I.ux * I.L, I.ay + I.uy * I.L];
    for (const k of B) {
      if (k.b.level !== 'floor' || Math.abs(k.b.top - lv) > 0.45) continue;
      const pts = [along(a, k.a, k.q, 0.16), along(b, k.a, k.q, 0.16), along(k.a, a, b, 0.16) !== null ? 0 : null, along(k.q, a, b, 0.16) !== null ? 1 : null].filter((v) => v !== null);
      if (pts.length < 2) continue; const ov = (Math.max(...pts) - Math.min(...pts)) * k.L; if (ov > 0.05) { const add = (q * ov) / k.L; k.w += add; k.src.wall += add; }
    }
  }
  // ---- หลังคา: แบ่งตามเสาที่ใกล้ที่สุดซึ่งขึ้นไปถึงระดับหลังคา ----
  const tall = posts.filter((q) => q.top >= top - 1.2), roofKg = (r) => (r.fin === 'tile' ? 130 : 80), seen = new Set(); // ผืนหลังคาปั้นหยาใช้กรอบเดียวกันทุกด้าน: นับครั้งเดียว
  if (tall.length) for (const r of m.roofs) {
    const g = rectOf(m, r), key = [g.x0, g.x1, g.y0, g.y1].map((v) => v.toFixed(2)).join(), wu = DL * roofKg(r) + LLF * LOAD.roof, st = 0.5; if (seen.has(key)) continue; seen.add(key);
    for (let x = g.x0 + st / 2; x < g.x1; x += st) for (let y = g.y0 + st / 2; y < g.y1; y += st) { let best = null, bd = 1e9; for (const q of tall) { const d = dist(q.at, [x, y]); if (d < bd) { bd = d; best = q; } } best.roof += wu * st * st; }
  }
  // ---- วนหาแรง: ปลายคาน → เสา หรือคานที่รับ · เสาที่ตั้งบนคาน → คาน ----
  const carrier = (x, lv, self) => B.find((k) => k !== self && Math.abs(k.b.top - lv) < 0.5 && (() => { const r = segD(x, k.a, k.q); return r.d < 0.2 && r.t > 0.02 && r.t < 0.98; })());
  const loose = new Set();
  for (let it = 0; it < 8; it++) {
    for (const k of B) k.P = []; for (const q of posts) { q.N = q.roof + q.self; q.in = []; }
    for (const k of B) k.R = [k.w * k.L / 2, k.w * k.L / 2];
    // แรงจากคานที่ไปวางบนคานอื่น และเสาที่ตั้งบนคาน (ใช้ผลรอบก่อน)
    for (const k of B) for (const [e, x] of [[0, k.a], [1, k.q]]) { if (node(x, k.b.top)) continue; const c = carrier(x, k.b.top, k); if (c) c.P.push({ t: segD(x, c.a, c.q).t, P: k.Rp?.[e] ?? k.R[e] }); else if (!B.some((o) => o !== k && Math.abs(o.b.top - k.b.top) < 0.5 && (dist(o.a, x) < 0.2 || dist(o.q, x) < 0.2))) loose.add(k.b.id); }
    for (const q of posts) { if (q.p.base === undefined) continue; const below = posts.find((o) => o !== q && dist(o.at, q.at) < 0.3 && Math.abs(o.top - q.base) < 0.4); if (below) continue; const c = carrier(q.at, q.base, null); if (c) c.P.push({ t: segD(q.at, c.a, c.q).t, P: q.Np ?? q.self }); }
    for (const k of B) { let r0 = k.w * k.L / 2, r1 = r0; for (const { t, P } of k.P) { r0 += P * (1 - t); r1 += P * t; } k.Rp = [r0, r1]; }
    for (const k of B) for (const [e, x] of [[0, k.a], [1, k.q]]) { const n = node(x, k.b.top); if (n) { n.N += k.Rp[e]; n.in.push([k.b.top, k.Rp[e]]); } }
    // เสาบนรับแรงจากเสาที่ซ้อนอยู่ด้านบน (เรียงจากบนลงล่าง)
    for (const q of [...posts].sort((a, b) => b.base - a.base)) { const up = posts.filter((o) => o !== q && dist(o.at, q.at) < 0.3 && Math.abs(o.base - q.top) < 0.4); for (const o of up) { const v = o.Np ?? o.N; q.N += v; q.in.push([q.top, v]); } q.Np = q.N; }
  }
  // ---- ผลคาน ----
  const out = [], beamRow = new Map();
  for (const k of B) {
    if (!k.T) continue;
    // สัมประสิทธิ์โมเมนต์ (ACI): ช่วงเดียว 1/8 · ต่อเนื่องปลายเดียว 1/11 · ต่อเนื่องสองปลาย 1/14 · โมเมนต์ลบที่หัวเสา 1/10 เทียบเหล็กบน
    const cap = beamCapacity(k.T), L = k.L, c = k.cont, pl = k.P.reduce((a, { t, P }) => a + P * t * (1 - t) * L, 0), wl = k.w * L * L;
    const M = wl / [8, 11, 14][c] + pl * (c ? 0.8 : 1), Mn = c ? wl / 10 + pl * 0.5 : 0, V = Math.max(...k.Rp) * (c ? 1.15 : 1);
    const rM = Math.max(M / cap.M, c && cap.Mt ? Mn / cap.Mt : 0), rV = V / cap.V, defl = L / (k.T.h * [16, 18.5, 21][c]), at = [(k.a[0] + k.q[0]) / 2, (k.a[1] + k.q[1]) / 2];
    let ratio = Math.max(rM, rV); const force = ratio; if (loose.has(k.b.id)) ratio = Math.max(ratio, 1.01);
    const row = { kind: 'beam', id: k.b.id, at, force, need: { M, Mn, V }, name: `คาน ${k.b.type} ช่วง ${f2(L)} ม. ที่ (${f2(at[0])}, ${f2(at[1])}) ระดับ +${f2(k.b.top)}`, ratio, extra: defl > 1 ? 'warn' : '',
      text: `โมเมนต์ ${t1(M)} / ${t1(cap.M)} ตัน-ม.${c ? ` · ที่หัวเสา ${t1(Mn)} / ${t1(cap.Mt)}` : ''} · แรงเฉือน ${t1(V)} / ${t1(cap.V)} ตัน${defl > 1 ? ` · ลึก ${f2(k.T.h)} ม. ตื้นไปสำหรับช่วงนี้ อาจแอ่นมาก` : ''}${loose.has(k.b.id) ? ' · ปลายคานไม่มีเสาหรือคานรับ' : ''}`,
      load: `แรงแผ่ ${t1(k.w)} ตัน/ม. (พื้น ${t1(k.src.slab)} ผนัง ${t1(k.src.wall)})${k.P.length ? ` + แรงจุด ${k.P.length} จุด` : ''}` };
    const old = beamRow.get(k.b.id); if (old) for (const q of ['M', 'Mn', 'V']) row.need[q] = Math.max(row.need[q], old.need[q]); if (!old || old.ratio < row.ratio) beamRow.set(k.b.id, row); else old.need = row.need;
  }
  out.push(...beamRow.values());
  // ---- ผลเสา ----
  for (const q of posts) {
    if (!q.T) continue;
    const segs = segments(m, q.p, q.base).map((s) => { const Lu = Math.max(0.1, s.hi - s.lo - (s.role === 'stub' ? 0 : 0.4)), own = q.self * Math.min(1, (q.top - s.lo) / (q.top - q.base || 1)), N = q.roof + own + q.in.reduce((a, [lv, v]) => a + (lv > s.lo + 0.3 || s.lo === q.base ? v : 0), 0); return { ...s, Lu, N, cap: columnCapacity(q.T, Lu) }; });
    const fit = COLS.find(([sz, br]) => { const [b, h] = sz.split('x').map(Number); return b * h >= q.T.b * q.T.h - 1e-6 && segs.every((s) => s.N <= 0.95 * columnCapacity({ b, h, bars: br }, s.Lu).P); }), need = { col: fit ? `${fit[0]} ${bs(fit[1])} RB6@0.15` : null };
    segs.forEach((s, i) => {
      const ratio = s.N / s.cap.P, add = s.role === 'stub' ? s.N - (segs[i + 1]?.N ?? posts.filter((o) => o !== q && dist(o.at, q.at) < 0.3 && Math.abs(o.base - q.top) < 0.4).reduce((a, o) => a + (o.Np ?? 0), 0)) : 0, where = `ที่ (${f2(q.at[0])}, ${f2(q.at[1])})`;
      out.push({ kind: 'post', role: s.role, id: q.p.id, type: q.p.type, T: q.T, at: q.at, seg: s, N: s.N, add, need, ratio, name: s.role === 'stub' ? `ตอม่อ ${q.p.type} ${where} ใต้ระดับ +${f2(Math.max(0, s.hi))}` : `${ROLE[s.role]} ${q.p.type} ${where} +${f2(Math.max(s.lo, 0))} ถึง +${f2(s.hi)}`,
        text: `แรงอัด ${t1(s.N)} / ${t1(s.cap.P)} ตัน (${(ratio * 100).toFixed(0)}%)${s.cap.R < 1 ? ` · ช่วงยาว ลดกำลังเหลือ ${(s.cap.R * 100).toFixed(0)}%` : ''}${s.skip.length ? ' · ไม่มีคานยึดที่ชั้นบน' : ''}`, load: s.role === 'stub' ? `จากคานคอดิน ผนังและพื้นชั้นล่าง ${t1(add)} ตัน` : q.roof ? `หลังคา ${t1(q.roof)} ตัน` : '' });
    });
  }
  if (!tall.length && m.roofs.length && posts.length) notes.push('เสาเหนือตอม่อเป็นไม้หรือเหล็ก น้ำหนักหลังคาและโครงส่วนนั้นยังไม่รวมในแรงของตอม่อและฐานราก');
  // ---- ผลฐานราก ----
  const PILE = C.PILE || {};
  // ขนาดฐานรากปัจจุบัน (รวมที่ขยายแล้วในรอบนี้) ใช้กันฐานที่ขยายไปซ้อนฐานข้างเคียง
  const FS = S.footings.map((f) => ({ f, at: pt(m, f.at), w: C.FOOTINGS[f.type]?.w || 0, d: C.FOOTINGS[f.type]?.d || 0 }));
  const clash = (me, w, d) => FS.some((o) => o !== me && o.w && Math.abs(o.at[0] - me.at[0]) < (o.w + w) / 2 + 0.05 && Math.abs(o.at[1] - me.at[1]) < (o.d + d) / 2 + 0.05);
  const up1 = (v) => Math.ceil(v * 10 - 1e-6) / 10, dn1 = (v) => Math.floor(v * 20 + 1e-6) / 20;
  const sizeFor = (me, A) => { // จัตุรัสก่อน ถ้าซ้อนฐานข้างเคียง ใช้สี่เหลี่ยมผืนผ้าที่พื้นที่เท่ากัน
    const s = up1(Math.sqrt(A)), c = [[s, s]];
    for (const o of FS) if (o !== me && o.w) {
      const wx = dn1(2 * Math.abs(o.at[0] - me.at[0]) - o.w - 0.1), dy = dn1(2 * Math.abs(o.at[1] - me.at[1]) - o.d - 0.1);
      if (wx >= 0.6) c.push([wx, up1(A / wx)]); if (dy >= 0.6) c.push([up1(A / dy), dy]);
    }
    return c.filter(([w, d]) => w <= 3.5 && d <= 3.5 && w >= Math.min(me.w, s) - 1e-6 && d >= Math.min(me.d, s) - 1e-6).sort((a, b) => a[0] * a[1] - b[0] * b[1] || Math.max(...a) - Math.max(...b)).find(([w, d]) => !clash(me, w, d));
  };
  for (const me of FS) {
    const f = me.f, F = C.FOOTINGS[f.type], at = me.at; if (!F) continue;
    const col = posts.filter((q) => q.p.base === undefined && dist(q.at, at) < 0.35).reduce((a, q) => a + q.Np, 0), pile = S.foundation === 'pile' || F.piles?.length, Ps = col / AVG + F.w * F.d * F.t * 2400 + (pile ? 0 : F.w * F.d * 1.0 * 1800);
    let ratio, text, need = null;
    if (S.foundation === 'pile' || F.piles?.length) {
      const n = F.piles?.length || 1, cap = (PILE.cap || (soil?.cap)) * 1000;
      if (!cap) { notes.push(`ฐานราก ${f.type}: ไม่ทราบกำลังรับของเสาเข็ม จึงไม่ได้ตรวจ`); continue; }
      ratio = Ps / (n * cap); text = `แรง ${t1(Ps)} ตัน / เข็ม ${n} ต้น × ${t1(cap)} ตัน (${(ratio * 100).toFixed(0)}%)`; const k = Object.keys(PILES).map(Number).find((c) => c > n && Ps <= 0.95 * c * cap); need = k ? PILES[k] : null;
    } else {
      const qa = (soil?.q || 10) * 1000, q = Ps / (F.w * F.d); ratio = q / qa; text = `แรงกดดิน ${t1(q)} / ${t1(qa)} ตัน/ตร.ม. (${(ratio * 100).toFixed(0)}%) ฐาน ${f2(F.w)}x${f2(F.d)} ม.`;
      if (ratio > 1) { const A = (Ps * 1.08) / (0.95 * qa), z = sizeFor(me, A); if (z) { const [w, d] = z, t = Math.max(w, d) <= 1.2 ? 0.25 : Math.max(w, d) <= 1.8 ? 0.3 : 0.4; me.w = w; me.d = d; need = `${w.toFixed(2)}x${d.toFixed(2)}x${t.toFixed(2)} bars=${Math.ceil((w - 0.1) / 0.2) + 1}/${Math.ceil((d - 0.1) / 0.2) + 1} tie=9`; } else text += ' · ขยายไม่ได้เพราะชิดฐานข้างเคียง ควรใช้ฐานรากร่วม'; }
    }
    out.push({ kind: 'footing', id: f.id, at, need: { footing: need }, name: `ฐานราก ${f.type} ที่ (${f2(at[0])}, ${f2(at[1])})`, ratio, text });
  }
  out.push(...slabNeed);
  for (const r of out) r.level = r.extra === 'warn' && r.ratio <= 0.9 ? 'warn' : LEVEL(r.ratio);
  if (!soil && S.foundation !== 'pile') notes.push('ไม่ทราบสภาพดิน ใช้กำลังรับน้ำหนักดิน 10 ตัน/ตร.ม.');
  notes.push(`น้ำหนักผนัง ${wallKg} กก./ตร.ม. · พื้นจร ${LOAD.floor} กก./ตร.ม. หลังคาจร ${LOAD.roof} กก./ตร.ม. ตามกฎกระทรวง 2566 (แบบที่ออกก่อนหน้านั้นมักใช้ 150 จึงอาจไม่ผ่านบางจุด) · คานต่อเนื่องคิดด้วยสัมประสิทธิ์โมเมนต์ เสาคิดแรงอัดและความชะลูด ยังไม่คิดแรงลมและแผ่นดินไหว`);
  return { rows: out.sort((a, b) => b.ratio - a.ratio), notes, util: new Map(out.filter((r) => r.kind !== 'slab').reverse().map((r) => [`${r.kind}:${r.id}`, r.ratio])) };
}

// ---------- ปรับขนาดอัตโนมัติ: โครงสร้างที่โปรแกรมเติม เพิ่มขนาดคาน เสา ฐานรากที่ไม่ผ่าน ----------
const BARS = [[2, 12], [3, 12], [2, 16], [3, 16], [4, 16], [3, 20], [4, 20], [5, 20], [6, 20], [5, 25], [6, 25]], STIRS = [[6, 0.2], [6, 0.15], [6, 0.1], [9, 0.15], [9, 0.1], [9, 0.075]];
const COLS = [['0.20x0.20', [4, 12]], ['0.20x0.20', [4, 16]], ['0.25x0.25', [8, 12]], ['0.25x0.25', [8, 16]], ['0.30x0.30', [8, 16]], ['0.30x0.30', [8, 20]], ['0.35x0.35', [12, 20]], ['0.40x0.40', [12, 20]]];
const PILES = { 1: '0.60x0.60x0.50 bars=4 tie=9 piles=1', 2: '1.30x0.60x0.60 bars=4/7 tie=9 piles=-0.35,0;0.35,0', 3: '1.30x1.20x0.60 bars=7 tie=9 piles=-0.35,-0.3;0.35,-0.3;0,0.3', 4: '1.30x1.30x0.60 bars=8 tie=9 piles=2x2@0.70,0.70', 6: '1.30x2.00x0.70 bars=8/11 tie=9 piles=2x3@0.70,0.70', 9: '2.00x2.00x0.80 bars=11 tie=9 piles=3x3@0.70,0.70' };
const bs = ([n, d]) => `${n}DB${d}`, n2 = (v) => String(Math.round(v * 100) / 100);
function beamNeed(r, B) { // ขนาดคานเล็กที่สุดที่รับ M+ M- V ได้ ไม่เล็กกว่าเดิม
  for (let h = Math.max(0.3, B.h); h <= 0.91; h = Math.round((h + 0.05) * 100) / 100) {
    for (const b of [...new Set([h > 0.55 ? Math.max(0.25, B.b) : Math.max(0.2, B.b), 0.3, 0.4])].filter((v) => v >= B.b)) for (const bot of BARS) for (const top of BARS) for (const st of STIRS) {
      if (bot[0] * (bot[1] + 25) > b * 1000 - 60 || top[0] * (top[1] + 25) > b * 1000 - 60 || st[1] > (h - 0.05) / 2) continue;
      const T = { b, h, bot: [bot], top: [top], stir: st }, c = beamCapacity(T);
      if (r.M <= 0.95 * c.M && r.Mn <= 0.95 * c.Mt && r.V <= 0.95 * c.V) return `${b.toFixed(2)}x${h.toFixed(2)} RB${st[0]}@${st[1]} top=${bs(top)} bot=${bs(bot)}`;
    }
  }
  return null;
}
export function fitStruct(text, id, brief = {}) {
  const changed = [];
  for (let round = 0; round < 4; round++) {
    const r = parseHouse(text, id); if (!r.def) break;
    const m = r.def.create(); m.brief = brief; const C = r.def, res = analyse(m, C), bad = res.rows.filter((x) => x.ratio > 1 && x.need && (x.kind !== 'beam' || x.force > 1));
    if (!bad.length) break;
    const S = m.structure, L = text.split('\n'), a = L.findIndex((l) => /^\s*=\s*STRUCT/i.test(l)); if (a < 0 || !L.slice(a, a + 3).some((l) => l.includes('# AUTO'))) break;
    let b = L.findIndex((l, i) => i > a && /^\s*=/.test(l)); if (b < 0) b = L.length;
    const blk = L.slice(a, b).filter((l) => !/^\s*(B|C|F)\s/.test(l)), types = [], kind = new Map(bad.map((x) => [`${x.kind}:${x.id}`, x])), pp = (q) => { const [x, y] = pt(m, q); return `${n2(x)},${n2(y)}`; }, nx = (p) => { let i = 1; while (C[p === 'BX' ? 'BEAMS' : p === 'CX' ? 'COLUMNS' : 'FOOTINGS'][`${p}${i}`] || types.some((t) => t.startsWith(`${p === 'BX' ? 'BT' : p === 'CX' ? 'CT' : 'FT'} ${p}${i} `))) i++; return `${p}${i}`; };
    const newType = (pre, line, cache) => { if (cache.has(line)) return cache.get(line); const k = nx(pre); types.push(`${pre === 'BX' ? 'BT' : pre === 'CX' ? 'CT' : 'FT'} ${k} ${line} ref=ปรับจากการวิเคราะห์`); cache.set(line, k); return k; };
    const cb = new Map(), cc = new Map(), cf = new Map(), out = [];
    for (const f of S.footings) { const x = kind.get(`footing:${f.id}`); let t = f.type; if (x) { const ln = x.need.footing; if (ln) { t = newType('FX', ln, cf); changed.push(`ฐานราก ${f.type} → ${ln.split(' ')[0]}`); } } out.push(`F ${t} ${pp(f.at)}`); }
    for (const p of S.posts) { const x = kind.get(`post:${p.id}`); let t = p.type; if (x?.need.col) { t = newType('CX', x.need.col, cc); changed.push(`เสา ${p.type} → ${x.need.col.split(' ').slice(0, 2).join(' ')}`); } out.push(`C ${t} ${n2(p.top)} ${pp(p.at)}${p.base !== undefined ? ` from=${n2(p.base)}` : ''}`); }
    for (const bm of S.beams) { const x = kind.get(`beam:${bm.id}`); let t = bm.type; if (x) { const ln = beamNeed(x.need, C.BEAMS[bm.type]); if (ln) { t = newType('BX', ln, cb); changed.push(`คาน ${bm.type} → ${ln.split(' ')[0]}`); } } out.push(`B ${t} ${n2(bm.top)} ${pp(bm.a)} ${pp(bm.b)}${bm.level === 'roof' ? ' roof' : ''}`); }
    if (!types.length) break;
    const head = blk.findIndex((l) => /^\s*(FT|CT|BT)\s/.test(l)); blk.splice(head < 0 ? blk.length : head, 0, ...types);
    text = [...L.slice(0, a), ...blk, ...out, ...L.slice(b)].join('\n');
  }
  return { text, changed: [...new Set(changed)] };
}
