// ข้อมูล คำแนะนำ และการแก้ไขเสาทีละต้น
// ขนาดที่แก้เก็บเป็นหน้าตัดใหม่ในแบบที่เปิดอยู่ (structure.colTypes) ตารางของแบบในคลังไม่เปลี่ยน
// เสาไม้และเหล็กรูปพรรณมาจากโครงหลังคา จึงเก็บค่าที่แก้แยกตามตำแหน่ง (structure.cpOwn)
import { pt, wallInfo, levelOf, storeys, storeyView, allPosts, refAt, fmt, inPoly, roofUnderside, roofCovers } from './model.js';
import { cat } from './catalog.js';
import { roofSteel } from './engineering.js';
import { segments, stubTop, barGap, ROLE } from './colrole.js';
import { analyse, columnCapacity } from './strength.js';

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), r3 = (v) => Math.round(v * 1000) / 1000, E = 0.005;
const segD = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1e-9))); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
const lv = (v) => `${v < 0 ? '−' : '+'}${fmt(Math.abs(v))}`;
export const LIMIT = { size: [0.1, 1.2], height: [0.3, 12] };
export const DIRS = [['x', -1, 'ซ้าย'], ['x', 1, 'ขวา'], ['y', 1, 'ด้านหลัง'], ['y', -1, 'ด้านหน้า']];

// เสาทุกต้นที่เลือกได้ พร้อมหน้าตัดและระดับ
function every(m, C) {
  const bottom = C.FOOTING_BOTTOM ?? -1;
  return allPosts(m, C, roofSteel(m)).map((q) => { const p = q.mat === 'conc' ? m.structure.posts.find((x) => x.id === q.id) : null; return { ...q, p, at: [q.x, q.y], base: p ? p.base ?? bottom : q.base }; });
}
// จุดบนผิวเสาที่คลิกใน 3 มิติ -> id ของเสาต้นนั้น
export function postAt(m, x, y, z, tol = 0.035) {
  return every(m, cat(m)).filter((q) => Math.abs(x - q.x) < q.b / 2 + tol && Math.abs(y - q.y) < q.h / 2 + tol && z > q.base - tol && z < q.top + tol).sort((a, b) => (a.b * a.h) - (b.b * b.h) || a.top - b.top)[0]?.id || null;
}
export const storeyOf = (m, q) => storeys(m).filter((f) => levelOf(m, f) < Math.max(q.top - 0.5, 0)).at(-1) || 1;

// ระยะจากเสาไปยังเสา ผนัง และคาน ในสี่ทิศ
function around(m, me, all, C) {
  const f = Math.max(...storeys(m).filter((k) => levelOf(m, k) <= Math.max(me.base, me.lo) + 1.2), 1), v = storeyView(m, f), B = m.structure.beams.map((b) => ({ b, a: pt(m, b.a), q: pt(m, b.b), T: C.BEAMS[b.type] })), out = [];
  for (const t of m.structure.ties || []) B.push({ b: { ...t, tie: true }, a: pt(m, t.a), q: pt(m, t.b), T: C.STEEL[t.type] }); // อะเสและขื่อเหล็กหรือไม้ก็ยึดหัวเสา
  for (const [ax, s, label] of DIRS) {
    const i = ax === 'x' ? 0 : 1, j = 1 - i, half = (i ? me.h : me.b) / 2, c = me.at, o = { ax, s, label };
    const n = all.filter((q) => q !== me && (q.at[i] - c[i]) * s > 0.3 && Math.abs(q.at[j] - c[j]) < 0.3 && q.top > me.lo + 0.3 && q.base < me.top - 0.3).sort((a, b) => (a.at[i] - b.at[i]) * s || b.top - a.top)[0];
    if (n) {
      const cc = Math.abs(n.at[i] - c[i]), on = B.filter((x) => x.T && segD(c, x.a, x.q) < 0.3 && segD(n.at, x.a, x.q) < 0.3).sort((x, y) => Math.abs(x.b.top - me.top) - Math.abs(y.b.top - me.top))[0];
      o.col = { id: n.id, type: n.p?.type || (n.mat === 'wood' ? 'เสาไม้' : 'เสาเหล็ก'), at: n.at, cc: r3(cc), clear: r3(cc - half - (i ? n.h : n.b) / 2), beam: on && { id: on.b.id, type: on.b.type, h: on.T.h, tie: !!on.b.tie } };
    }
    for (const w of v.walls) { // ผนังที่ขวางทิศนี้
      const I = wallInfo(m, w), u = i ? I.uy : I.ux, k = i ? I.ux : I.uy; if (Math.abs(k) < 0.7) continue;
      const t = (c[j] - (j ? I.ay : I.ax)) / k; if (t < -w.t / 2 || t > I.L + w.t / 2) continue;
      const d = ((i ? I.ay : I.ax) + u * t - c[i]) * s - half - w.t / 2; if (d > 0.02 && (!o.wall || d < o.wall.clear)) o.wall = { id: w.id, name: w.name || w.id, clear: r3(d), t: w.t };
    }
    out.push(o);
  }
  return { f, v, dirs: out };
}

// ระดับพื้นจริงข้างเสา: พื้นห้องที่สูงที่สุดซึ่งติดเสา (โรงจอดรถและเฉลียงต่ำกว่าในบ้าน)
function floorAt(m, me, f) {
  const dx = me.b / 2 + 0.25, dy = me.h / 2 + 0.25, l = m.rooms.filter((r) => (r.f || 1) === f).filter((r) => { const P = r.poly.map((q) => pt(m, q)); return [[0, 0], [dx, dy], [-dx, dy], [dx, -dy], [-dx, -dy]].some(([a, b]) => inPoly(me.x + a, me.y + b, P)); }).map((r) => r.level ?? levelOf(m, f));
  return l.length ? Math.max(...l) : levelOf(m, f);
}
// ทุกอย่างที่แผงข้อมูลต้องใช้ · คืน null ถ้าไม่พบเสา
export function columnInfo(m, id) {
  const C = cat(m); if (!m.structure) return null;
  const all = every(m, C), me = all.find((q) => q.id === id); if (!me) return null;
  const p = me.p, T = p ? C.COLUMNS[p.type] : null, own = p ? p.own : (m.structure.cpOwn || []).find((o) => dist(pt(m, o.at), me.at) < 0.05 && Math.abs(o.lo - me.base) < 0.1);
  me.lo = p && p.base === undefined ? Math.min(stubTop(m, me.at).lv, me.top - 0.1) : me.base; // โคนที่วัดความสูง: หัวตอม่อหรือคานคอดิน
  const segs = p ? segments(m, p, me.base) : [], onlyStub = segs.length === 1 && segs[0].role === 'stub'; if (onlyStub) me.lo = me.base;
  const stack = all.filter((q) => dist(q.at, me.at) < 0.3).sort((a, b) => b.top - a.top).map((q) => ({ id: q.id, name: q.p ? `${ROLE[segments(m, q.p, q.base).at(-1).role]} ${q.p.type}` : q.mat === 'wood' ? 'เสาไม้' : 'เสาเหล็ก', b: q.b, h: q.h, base: q.base, top: q.top }));
  const beams = m.structure.beams.filter((b) => C.BEAMS[b.type] && segD(me.at, pt(m, b.a), pt(m, b.b)) < 0.25).map((b) => ({ id: b.id, type: b.type, top: b.top, b: C.BEAMS[b.type].b, h: C.BEAMS[b.type].h, x: Math.abs(pt(m, b.a)[1] - pt(m, b.b)[1]) < 0.05 }));
  const foot = p && p.base === undefined ? m.structure.footings.map((f) => ({ f, F: C.FOOTINGS[f.type], at: pt(m, f.at) })).filter((o) => o.F && dist(o.at, me.at) < 0.35).sort((a, b) => dist(a.at, me.at) - dist(b.at, me.at))[0] : null;
  const A = around(m, me, all, C), role = p ? (onlyStub ? 'stub' : segs.at(-1).role) : 'col', floor = floorAt(m, me, A.f), nx = (m.upper || []).map((u) => u.level).filter((v) => v > floor + 1).sort((a, b) => a - b)[0], ceil = nx !== undefined && nx < me.top + 0.6 ? nx : me.top, over = beams.filter((b) => b.top > floor + 1.5 && Math.abs(b.top - ceil) < 0.6).sort((a, b) => a.top - a.h - b.top + b.h)[0]; // คานชานพักบันไดไม่นับ
  const same = all.filter((q) => (p ? q.p?.type === p.type : !q.p && q.mat === me.mat && Math.abs(q.b - me.b) < E && Math.abs(q.h - me.h) < E));
  const near = (axis, i) => m.grids[axis].reduce((a, g) => (!a || Math.abs(me.at[i] - g.pos) < Math.abs(a.d) ? { id: g.id, d: r3(me.at[i] - g.pos) } : a), null);
  // ช่องเปิดบนผนังที่เสาอยู่ในแนว
  let host = null; for (const w of A.v.walls) { const I = wallInfo(m, w), u = (me.x - I.ax) * I.ux + (me.y - I.ay) * I.uy, n = (me.x - I.ax) * I.nx + (me.y - I.ay) * I.ny; if (u < -0.15 || u > I.L + 0.15 || Math.abs(n) > w.t / 2 + 0.05) continue; const cross = (Math.abs(I.nx) * me.b + Math.abs(I.ny) * me.h) / 2, along = (Math.abs(I.ux) * me.b + Math.abs(I.uy) * me.h) / 2, ops = m.openings.filter((o) => o.wall === w.id).map((o) => ({ id: o.id, tag: o.tag, d: r3(Math.max(o.at - u, u - o.at - o.w) - along) })).sort((a, b) => a.d - b.d); const out = Math.max(cross + n, cross - n) - w.t / 2; if (!host || out > host.out) host = { id: w.id, name: w.name || w.id, t: w.t, out: r3(out), op: ops[0] && (!host?.op || ops[0].d < host.op.d) ? ops[0] : host?.op }; }
  return { ...me, p, T, C, own, role, segs, stack, beams, foot, dirs: A.dirs, f: A.f, floor, clear: over ? r3(over.top - over.h - floor) : null, same, grid: [near('x', 0), near('y', 1)], host, height: r3(me.top - me.lo), kind: me.mat, site: m.site };
}

const BARS = [[4, 12], [4, 16], [6, 16], [8, 16], [6, 20], [8, 20], [12, 20]], SIDE = [0.2, 0.25, 0.3, 0.35, 0.4, 0.5, 0.6];
const rho = (T) => (T.bars[0] * Math.PI * (T.bars[1] / 1000) ** 2) / 4 / (T.b * T.h), stirMax = (T) => Math.min(0.016 * T.bars[1], 0.048 * T.stir[0], T.b, T.h);
export const sizeText = (T) => `${fmt(T.b)}×${fmt(T.h)} เหล็ก ${T.bars[0]}DB${T.bars[1]} ปลอก RB${T.stir[0]}@${fmt(T.stir[1])}`;
// หน้าตัดเล็กที่สุดที่ผ่านทุกเงื่อนไข: รับแรงไม่เกิน 90% เหล็กไม่น้อยกว่า 1% มีช่องเทคอนกรีต ไม่แคบกว่าคานและไม่เล็กกว่าเสาด้านบน
function smallest(I, rows, up) {
  const wx = Math.max(0.2, up?.b || 0, ...I.beams.filter((b) => !b.x).map((b) => b.b)), wy = Math.max(0.2, up?.h || 0, ...I.beams.filter((b) => b.x).map((b) => b.b)), role = I.role === 'stub' ? 'stub' : 'col', L = [];
  for (const b of SIDE) for (const h of SIDE) if (b >= wx - E && h >= wy - E && Math.max(b, h) / Math.min(b, h) <= 2) for (const bars of BARS) {
    const T = { b, h, bars, stir: [bars[1] >= 20 ? 9 : 6, 0.15] }; T.stir[1] = Math.floor(Math.min(0.2, stirMax(T)) * 20 + 1e-6) / 20;
    if (rho(T) >= 0.0099 && rho(T) < 0.045 && barGap(T, role) >= 0.0295 && rows.every((r) => r.N <= 0.9 * columnCapacity(T, r.seg.Lu).P)) L.push([b * h + rho(T) * 0.5 * b * h + Math.abs(b - h) * 0.02, T]);
  }
  return L.sort((a, b) => a[0] - b[0])[0]?.[1] || null;
}

// คำแนะนำของเสาต้นนี้: { load, list: [{ level, text, fix: { label, patch } }] }
export function columnAdvice(m, I) {
  const list = [], say = (level, text, fix) => list.push({ level, text, fix }), { T, C } = I; let load = null;
  if (T) {
    let rows = []; try { rows = analyse(m, C).rows.filter((x) => x.kind === 'post' && x.id === I.id); } catch (e) { console.warn('วิเคราะห์เสาไม่ได้', e); }
    load = rows.reduce((a, x) => (!a || x.ratio > a.ratio ? x : a), null);
    const up = I.stack.find((q) => q.id !== I.id && Math.abs(q.base - I.top) < 0.4), down = I.stack.find((q) => q.id !== I.id && Math.abs(q.top - I.base) < 0.4), best = smallest(I, rows, I.role === 'stub' ? up : null), fix = best && { label: `ใช้ ${sizeText(best)}`, patch: best }, n0 = list.length;
    if (load?.ratio > 1) say('bad', `รับแรงไม่พอ ${(load.N / 1000).toFixed(1)} ตัน จากกำลัง ${(load.seg.cap.P / 1000).toFixed(1)} ตัน (${(load.ratio * 100).toFixed(0)}%)`);
    else if (load?.ratio > 0.9) say('warn', `ใกล้เต็มกำลัง ${(load.ratio * 100).toFixed(0)}% ควรเผื่ออีกเล็กน้อย`);
    if (Math.min(T.b, T.h) < 0.2 - E) say('warn', `ด้านแคบ ${fmt(Math.min(T.b, T.h))} ม. เสาหล่อในที่ทั่วไปใช้ไม่เล็กกว่า 0.20 ม.`);
    if (rho(T) < 0.0099) say('warn', `เหล็กยืน ${(rho(T) * 100).toFixed(2)}% ของหน้าตัด ควรไม่น้อยกว่า 1%`);
    if (rho(T) > 0.08) say('bad', `เหล็กยืน ${(rho(T) * 100).toFixed(1)}% มากเกิน 8%`);
    if (barGap(T, I.role === 'stub' ? 'stub' : 'col') < 0.0295) say('warn', 'เหล็กยืนชิดกันเหลือช่องเทคอนกรีตไม่ถึง 3 ซม. ใช้หน้าตัดใหญ่ขึ้นหรือเหล็กเส้นใหญ่จำนวนน้อยลง');
    for (const [k, on] of [['b', false], ['h', true]]) { const w = Math.max(0, ...I.beams.filter((b) => b.x === on).map((b) => b.b)); if (w > T[k] + E) say('warn', `คานกว้าง ${fmt(w)} ม. กว้างกว่าเสา (${fmt(T[k])} ม.) เหล็กคานจะวางในเสาได้ไม่ครบ`); }
    if (I.role === 'stub' && up && (up.b > T.b + E || up.h > T.h + E)) say('warn', `ตอม่อเล็กกว่าเสาด้านบน ${fmt(up.b)}×${fmt(up.h)} ม.`);
    if (I.role !== 'stub' && down && (T.b > down.b + E || T.h > down.h + E)) say('warn', `เสาใหญ่กว่าช่วงล่าง (${down.name} ${fmt(down.b)}×${fmt(down.h)} ม.) ควรขยายช่วงล่างให้ไม่เล็กกว่าเสานี้`);
    if (best && list.length > n0 && (Math.abs(best.b - T.b) > E || Math.abs(best.h - T.h) > E || best.bars.join() !== T.bars.join())) list.at(-1).fix = fix;
    if (T.stir[1] > stirMax(T) + 0.001) { const s = Math.floor(stirMax(T) * 40 + 1e-6) / 40; say('warn', `ปลอก @${fmt(T.stir[1])} ห่างเกินเกณฑ์ ไม่ควรเกิน ${s.toFixed(3).replace(/0$/, '')} ม.`, { label: `ใช้ปลอก @${s.toFixed(3).replace(/0$/, '')}`, patch: { stir: [T.stir[0], s] } }); }
    if (I.foot) { const F = I.foot.F, e = Math.min((F.w - T.b) / 2 - Math.abs(I.foot.at[0] - I.x), (F.d - T.h) / 2 - Math.abs(I.foot.at[1] - I.y)); if (e < 0.1) say('warn', `ฐานราก ${I.foot.f.type} กว้างพ้นขอบเสาเพียง ${fmt(e)} ม. ควรขยายฐานรากด้วย`); }
  } else say('info', `${I.kind === 'wood' ? 'เสาไม้' : 'เสาเหล็กรูปพรรณ'}: โปรแกรมยังไม่คำนวณกำลังของเสาชนิดนี้ ให้วิศวกรตรวจขนาด`);
  // หัวเสากับสิ่งที่รับอยู่
  const at = I.beams.filter((b) => b.top > I.lo + 0.5), hit = at.filter((b) => Math.abs(b.top - I.top) < 0.12).length, want = [...at].sort((a, b) => Math.abs(a.top - I.top) - Math.abs(b.top - I.top))[0], upper = I.stack.some((q) => q.id !== I.id && Math.abs(q.base - I.top) < 0.05);
  if (want && !hit && !upper && (want.top > I.top || at.every((b) => b.top < I.top - 0.12))) { const low = want.top > I.top; say(low ? 'bad' : 'info', `หัวเสา ${lv(I.top)} ${low ? 'ต่ำ' : 'สูง'}กว่าหลังคาน ${want.type} (${lv(want.top)}) อยู่ ${fmt(Math.abs(want.top - I.top))} ม.${low ? ' เสาจึงไม่ถึงคานที่ต้องรับ' : ''}`, { label: `ให้หัวเสาเสมอหลังคาน ${lv(want.top)}`, patch: { top: want.top } }); }
  const roof = m.roofs.filter((r) => roofCovers(m, r, I.x, I.y, 0.05)).map((r) => roofUnderside(m, r, I.x, I.y)).filter((h) => h > I.lo + 1); if (roof.length && !at.length && I.role !== 'stub' && !upper) { const h = Math.min(...roof); if (I.top > h + 0.15) say('warn', `หัวเสาสูงเกินใต้หลังคา (${lv(h)}) ${fmt(I.top - h)} ม.`, { label: `ลดหัวเสาเหลือ ${lv(h)}`, patch: { top: r3(h) } }); else if (h - I.top > 0.6) say('warn', `หัวเสาต่ำกว่าใต้หลังคา (${lv(h)}) ${fmt(h - I.top)} ม. ตรวจว่ามีอะเสหรือคานรับอยู่`); }
  if (I.clear !== null && I.clear < 2.195) say('warn', `ใต้คานถึงพื้นเหลือ ${fmt(I.clear)} ม. ต่ำ ประตูทั่วไปสูง 2.00 ม. รวมวงกบและคานทับหลังอาจไม่พอ`);
  // ระยะรอบต้น
  for (const d of I.dirs) {
    if (!d.col) continue; const c = d.col;
    if (c.clear < 0.6) say('info', `${d.label}: ห่างเสา ${c.type} เพียง ${fmt(c.clear)} ม. ตรวจว่าฐานรากไม่ซ้อนกัน`);
    if (c.beam && !c.beam.tie && c.cc / c.beam.h > 16) say('warn', `${d.label}: ช่วงเสา ${fmt(c.cc)} ม. คาน ${c.beam.type} ลึก ${fmt(c.beam.h)} ม. ตื้นสำหรับช่วงนี้ โดยทั่วไปลึกราว ${fmt(Math.ceil((c.cc / 12) * 20) / 20)} ม.`);
    else if (!c.beam && c.cc > 5 && I.kind === 'conc' && I.role !== 'stub') say('info', `${d.label}: ห่างเสาถัดไป ${fmt(c.cc)} ม. และไม่มีคานเชื่อมโดยตรง`);
  }
  if (I.host?.out > 0.015 && I.role !== 'stub') say('info', `เสาโผล่พ้นผิวผนัง "${I.host.name}" ${(I.host.out * 100).toFixed(1).replace(/\.0$/, '')} ซม. (ผนังหนา ${fmt(I.host.t)} ม.)`);
  if (I.host?.op && I.host.op.d < 0 && I.role !== 'stub') say('warn', `เสาล้ำช่องเปิด ${I.host.op.tag} ${fmt(-I.host.op.d)} ม. ต้องเลื่อนช่องเปิดหรือลดหน้าตัดด้านนั้น`);
  const S = I.site; if (S) { const e = Math.min(I.x - I.b / 2 - S.x0, S.x1 - I.x - I.b / 2, I.y - I.h / 2 - S.y0, S.y1 - I.y - I.h / 2); if (e < 0.5) say('warn', `ขอบเสาห่างแนวเขตที่ดิน ${fmt(e)} ม. ผนังทึบต้องห่างไม่น้อยกว่า 0.50 ม.`); }
  const rank = { bad: 0, warn: 1, info: 2 }; return { load, list: list.sort((a, b) => rank[a.level] - rank[b.level]) };
}

// ---------------- แก้ไข ----------------
const sameT = (a, b) => a && Math.abs(a.b - b.b) < 1e-4 && Math.abs(a.h - b.h) < 1e-4 && a.bars.join() === b.bars.join() && a.stir.join() === b.stir.join();
function typeFor(m, root, T) { // ใช้รหัสเดิมถ้าหน้าตัดเท่ากัน ไม่เช่นนั้นตั้งรหัสใหม่ต่อท้าย
  const C = cat(m).COLUMNS, mine = Object.keys(m.structure.colTypes || {}).filter((k) => k.startsWith(`${root}-`)); for (const k of [root, ...mine]) if (sameT(C[k], T)) return k;
  let n = 1; while (C[`${root}-${n}`]) n++; const k = `${root}-${n}`; m.structure.colTypes = { ...(m.structure.colTypes || {}), [k]: { ...T, ref: `แก้จาก ${root}` } }; return k;
}
function tidyTypes(m) { const S = m.structure, used = new Set(S.posts.map((p) => p.type)), l = Object.entries(S.colTypes || {}).filter(([k]) => used.has(k)); if (l.length) S.colTypes = Object.fromEntries(l); else delete S.colTypes; }
const settle = (p) => { const o = p.own; if (o && o.type === p.type && Math.abs(o.top - p.top) < 1e-4 && Math.abs((o.base ?? -99) - (p.base ?? -99)) < 1e-4) delete p.own; };

// แก้โมเดล m โดยตรง (ผู้เรียกเก็บสถานะก่อนแก้ไว้แล้ว) · patch: b h bars stir top base height · scope: one | type · คืน { error } หรือ { n, beams, text }
export function editColumn(m, id, patch, scope = 'one') {
  const I = columnInfo(m, id); if (!I) return { error: 'ไม่พบเสาต้นนี้' };
  const q = { ...patch }; if (q.height !== undefined) { q.top = r3(I.lo + q.height); delete q.height; }
  for (const k of ['b', 'h']) if (q[k] !== undefined && !(q[k] >= LIMIT.size[0] - 1e-9 && q[k] <= LIMIT.size[1])) return { error: `ขนาดเสาต้องอยู่ระหว่าง ${fmt(LIMIT.size[0])}–${fmt(LIMIT.size[1])} ม.` };
  if (q.bars && !(q.bars[0] >= 4)) return { error: 'เหล็กยืนต้องมีอย่างน้อย 4 เส้น' };
  if (q.stir && !(q.stir[1] >= 0.05 && q.stir[1] <= 0.4)) return { error: 'ระยะปลอกต้องอยู่ระหว่าง 0.05–0.40 ม.' };
  const L = scope === 'type' ? I.same : [I], S = m.structure, moveTop = q.top !== undefined && Math.abs(q.top - I.top) > 1e-4, moveBase = q.base !== undefined && I.p?.base !== undefined && Math.abs(q.base - I.base) > 1e-4;
  const lvl = (a, b) => Math.abs(a - b) < 0.011, T = L.filter((x) => x.id === id || ((!moveTop || lvl(x.top, I.top)) && (!moveBase || lvl(x.base, I.base)))), done = [];
  for (const x of T) { const lo = moveBase ? q.base : x.p && x.p.base === undefined ? x.base + 0.2 : x.base, h = (moveTop ? q.top : x.top) - lo; if ((moveTop || moveBase) && !(h > LIMIT.height[0] - 1e-6 && h < LIMIT.height[1] + 1e-6)) return { error: `ความสูงเสาต้องอยู่ระหว่าง ${fmt(LIMIT.height[0])}–${fmt(LIMIT.height[1])} ม.` }; }
  // เสาที่ต่ออยู่ด้านบนหรือล่างต้องยาวพอเมื่อขยับรอยต่อตาม
  const joint = (x, from, to, key) => S.posts.filter((o) => o !== x.p && dist(pt(m, o.at), x.at) < 0.3 && o[key] !== undefined && lvl(o[key], from)).map((o) => ({ o, key, to: r3(o[key] + to - from) })); // เลื่อนเท่ากัน คงระยะเหลื่อมเดิมของแบบ
  const links = T.flatMap((x) => (x.p ? [...(moveTop ? joint(x, x.top, q.top, 'base') : []), ...(moveBase ? joint(x, x.base, q.base, 'top') : [])] : []));
  for (const { o, key, to } of links) { const h = key === 'base' ? o.top - to : to - (o.base ?? (I.C.FOOTING_BOTTOM ?? -1)); if (h < LIMIT.height[0] - 1e-6) return { error: `เสา ${o.type} ที่ต่อกันจะเหลือสั้นเกินไป (${fmt(h)} ม.)` }; }
  const keep = (p) => { p.own ||= { type: p.type, top: p.top, ...(p.base !== undefined ? { base: p.base } : {}) }; };
  const wood = T.filter((x) => !x.p); if (wood.length) { const l = [...(S.cpOwn || [])]; for (const x of wood) { const i = l.findIndex((o) => dist(pt(m, o.at), x.at) < 0.05 && Math.abs(o.lo - x.base) < 0.1), o = i < 0 ? { at: [refAt(m, 'x', x.x), refAt(m, 'y', x.y)], lo: r3(x.base) } : { ...l[i] }; for (const k of ['b', 'h', 'top']) if (q[k] !== undefined) o[k] = q[k]; if (i < 0) l.push(o); else l[i] = o; done.push(x); } S.cpOwn = l; }
  for (const { p } of T) if (p) {
    keep(p); const t0 = cat(m).COLUMNS[p.type], t = { b: q.b ?? t0.b, h: q.h ?? t0.h, bars: [...(q.bars || t0.bars)], stir: [...(q.stir || t0.stir)] };
    if (!sameT(t0, t)) p.type = typeFor(m, p.own.type, t); if (moveTop) p.top = q.top; if (moveBase) p.base = q.base; settle(p); done.push(p);
  }
  for (const { o, key, to } of links) { keep(o); o[key] = to; settle(o); }
  // คานที่ปลายทั้งสองวางบนหัวเสาซึ่งเลื่อนไปด้วยกันทั้งคู่ เลื่อนตาม
  let beams = 0; if (moveTop) for (const b of S.beams) { if (Math.abs(b.top - I.top) > 0.12 || b.top2 !== undefined) continue; const on = (e) => T.some((x) => dist(x.at, pt(m, e)) < 0.3); if (dist(pt(m, b.a), pt(m, b.b)) > 0.6 && on(b.a) && on(b.b)) { b.top = r3(b.top + q.top - I.top); beams++; } }
  tidyTypes(m); return { n: done.length, beams };
}
// คืนค่าตามแบบก่อนแก้
export function resetColumn(m, id) {
  const p = m.structure.posts.find((x) => x.id === id), I = columnInfo(m, id);
  if (p?.own) { const o = p.own, r = editColumn(m, id, { top: o.top, ...(o.base !== undefined ? { base: o.base } : {}) }); if (r.error) return r; p.type = o.type; p.own = o; settle(p); tidyTypes(m); return { n: 1 }; }
  if (I?.own && !I.p) { m.structure.cpOwn = m.structure.cpOwn.filter((o) => o !== I.own); if (!m.structure.cpOwn.length) delete m.structure.cpOwn; return { n: 1 }; }
  return { error: 'เสาต้นนี้ยังไม่ได้แก้' };
}
// โครงสร้างถูกสร้างใหม่ (เพิ่มคาน ปรับหลังคา): ใส่ค่าที่ผู้ใช้แก้รายต้นกลับ · grow = กำลังปรับขนาดให้ผ่าน ไม่คืนหน้าตัดที่เล็กกว่า
export function carryEdits(m, old, grow) {
  const S = m.structure, types = old?.colTypes || {}, area = (T) => T.b * T.h, As = (T) => T.bars[0] * T.bars[1] ** 2; let n = 0;
  for (const q of old?.posts || []) {
    if (!q.own) continue; const at = pt(m, q.at), o = q.own;
    const p = S.posts.filter((x) => !x.own && dist(pt(m, x.at), at) < 0.25 && (x.base === undefined) === (o.base === undefined)).sort((a, b) => Math.abs((a.base ?? 0) - (o.base ?? 0)) - Math.abs((b.base ?? 0) - (o.base ?? 0)) || Math.abs(a.top - o.top) - Math.abs(b.top - o.top))[0]; if (!p) continue;
    p.own = { type: p.type, top: p.top, ...(p.base !== undefined ? { base: p.base } : {}) };
    const T = types[q.type], now = cat(m).COLUMNS[p.type]; if (q.type !== o.type && T && now && !(grow && (area(T) < area(now) - 1e-6 || As(T) < As(now)))) p.type = typeFor(m, p.own.type, { b: T.b, h: T.h, bars: T.bars, stir: T.stir });
    if (Math.abs(p.top - o.top) < 0.011) p.top = q.top; if (p.base !== undefined && Math.abs(p.base - o.base) < 0.011) p.base = q.base; // ระดับเดิมยังเหมือนเดิมเท่านั้น
    settle(p); if (p.own) n++;
  }
  if (old?.cpOwn) S.cpOwn = old.cpOwn; tidyTypes(m); return n;
}
