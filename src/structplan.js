// เสนอโครงสร้างจากแบบสถาปัตย์ แล้วตรวจเทียบกับสถาปัตย์และเกณฑ์: คืนประเด็นที่ผู้ใช้ต้องยืนยัน ตารางเทียบเกณฑ์ และรายการชิ้นส่วน
// ไม่แตะแบบที่เปิดอยู่ ผลเป็นโมเดลตัวอย่างแยกต่างหาก จนกว่าผู้ใช้กดใช้
import { pt, rectOf, wallInfo, stairTreads, eachStorey, storeys, levelOf, inPoly, fmt } from './model.js';
import { HOUSES } from './catalog.js';
import { parseHouse } from './importer.js';
import { genStruct, genRoof, frames, context, roomIs, dropAuto, autoParts, LOAD, SOIL } from './autogen.js';
import { analyse, fitStruct } from './strength.js';
import { DEFAULTS } from './design.js';
import { roleCount, roleChecks, ROLE } from './colrole.js';

const PREVIEW = '~struct'; // รหัสบ้านตัวอย่าง ไม่แสดงในรายการบ้าน
const r2 = (v) => Math.round(v * 100) / 100, dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), P = (p) => `(${fmt(p[0])}, ${fmt(p[1])})`;
const LAW = 'กฎกระทรวง 2566', GEN = 'เกณฑ์ออกแบบทั่วไป';
// ช่วงค่าที่พบใน 148 แบบจริงของคลัง (ร้อยละ 10, กลาง, ร้อยละ 90)
const REAL = { 1: { n: 42, col: [0.15, 0.2, 0.25], bh: [0.3, 0.4, 0.5], fw: [0.6, 1, 1.65] }, 2: { n: 106, col: [0.15, 0.2, 0.2], bh: [0.3, 0.4, 0.5], fw: [0.9, 1.5, 2.4] } };

// สถานะโครงสร้างของแบบ: none ไม่มี · part แบบมีไม่ครบ · auto โปรแกรมเติม · drawn มาจากแบบ
export function structState(m, C) {
  const s = m.structure || {}, n = (k) => s[k]?.length || 0;
  if (C.text && autoParts(C.text).includes('struct')) return 'auto';
  if (!n('posts') && !n('footings') && !n('beams')) return 'none';
  if (!n('posts') || (C.custom && C.parts?.struct && /^u/.test(m.houseId) && ['footings', 'beams', 'panels'].some((k) => !n(k)))) return 'part';
  return 'drawn';
}
// เอางานโครงสร้างที่อ่านไม่ครบออก เก็บข้อความเดิมไว้เป็นหมายเหตุในแบบ
const retire = (text) => text.split(/\n(?=\s*=)/).map((b) => (/^\s*=\s*STRUCT/i.test(b) ? b.split('\n').map((l) => `# แบบเดิม: ${l.trim()}`).join('\n') : b)).join('\n');

export const addCol = (b, p, f) => { const q = p.map(r2); b.cols = [...(b.cols || []), [...q, f]]; b.noCols = (b.noCols || []).filter((x) => !(dist(x, q) < 0.3 && (x[2] || 1) === f)); };
export const dropCol = (b, p, f) => { b.cols = (b.cols || []).filter((x) => !(dist(x, p) < 0.3 && (x[2] || 1) === f)); b.noCols = [...(b.noCols || []), [...p.map(r2), f]]; };

// text = ข้อความแบบบ้าน · model = แบบที่เปิดอยู่ (รวมที่แก้แล้ว) · brief = คำตอบออกแบบ
export function propose(text, model, brief) {
  const A = { ...DEFAULTS, ...brief }, id = PREVIEW; let t = dropAuto(text, 'struct'); if (A.redraw) t = retire(t);
  const parts = ['struct'], have = parseHouse(t, id).parts; if (!have.roof) { parts.push('roof'); t += `\n\n${genRoof(parseHouse(t, id).model, A)}`; }
  const base = parseHouse(t, id).model; t += `\n\n${genStruct(base, A)}`; t = fitStruct(t, id, A).text;
  const r = parseHouse(t, id); if (!r.def) throw new Error(r.fatal || 'จัดโครงสร้างจากผังนี้ไม่ได้');
  const old = HOUSES[model.houseId] || {}; Object.defineProperty(HOUSES, id, { value: { ...r.def, look: old.look, generated: old.generated }, enumerable: false, configurable: true });
  const n = r.def.create(), m = { ...structuredClone(model), houseId: id, structure: n.structure, brief: A }; if (parts.includes('roof')) { m.roofs = n.roofs; m.slabs = n.slabs; }
  const res = analyse(m, r.def); return { text: t, parts, m, C: r.def, base, brief: A, res, issues: findIssues(m, r.def, base, A, res, parts), std: standards(m, r.def, res), list: schedule(m, r.def) };
}

// ---------- ประเด็นที่ต้องยืนยัน ----------
// at = จุดบนแปลน [[x, y, ชั้น]] · opts: [ค่า, ข้อความ, ผลต่อคำตอบ (ไม่มี = รับตามนี้)] ตัวแรกคือที่แนะนำ
const ALL = { soil: 'soil', span: 'span', offset: 'offset', roof: 'roofShape' }; // ข้อที่ตอบครั้งเดียวใช้ทั้งหลัง ไม่ถามซ้ำเมื่อเสาเปลี่ยนที่
function findIssues(m, C, base, A, res, parts) {
  const out = [], add = (key, title, why, at, opts) => { // แก้ข้อเดิมด้วยการย้ายหรือเพิ่มเสาครบ 2 รอบแล้วยังมีจุดใหม่: แนะนำให้หยุดแก้วน
    opts = opts.map(([v, l, g]) => (g ? [v, l, (b) => { g(b); b.turns = { ...b.turns, [key]: (b.turns?.[key] || 0) + 1 }; }] : [v, l])); if (!ALL[key] && (A.turns?.[key] || 0) >= 2) opts = [...opts.filter((o) => !o[2]), ...opts.filter((o) => o[2])];
    out.push({ key, title, why, at, opts, sig: ALL[key] ? `${key}|${A[ALL[key]]}` : `${key}|${A.soil}|${at.map((p) => p.map((v) => (+v).toFixed(1)).join()).join(';')}` }); };
  const S = m.structure, V = eachStorey(m), multi = V.length > 1, F = (f) => (multi ? `ชั้น ${f} ` : ''), posts = S.posts.map((p) => ({ p, at: pt(m, p.at), base: p.base ?? -1, top: p.top })), soil = SOIL[A.soil] || SOIL.hard;
  if (A.redraw) add('redraw', 'แบบมีโครงสร้างไม่ครบ โปรแกรมจัดใหม่ทั้งชุด', 'ใช้ตำแหน่งเสาที่อ่านได้จากแบบเป็นหลัก ขนาดคาน เสา และฐานรากคำนวณใหม่ ข้อมูลเดิมเก็บเป็นหมายเหตุในแบบ', [], [['ok', 'ใช้ชุดที่จัดใหม่']]);
  const SO = { hard: ['hard', 'ดินแข็ง: ฐานรากแผ่ สมมติรับได้ 10 ตัน/ตร.ม.'], soft: ['soft', 'ดินอ่อน: ตอกเข็มยาว 21 ม. สมมติรับได้ 15 ตัน/ต้น'], water: ['water', 'ใกล้แหล่งน้ำ: ตอกเข็ม สมมติรับได้ 12 ตัน/ต้น'] };
  add('soil', 'สภาพดินในที่ก่อสร้าง', `แบบสถาปัตย์ไม่บอกสภาพดิน ตอนนี้ใช้${soil.q ? `ฐานรากแผ่ลึก ${-soil.bottom} ม.` : 'เสาเข็ม'} ค่ารับน้ำหนักเป็นค่าสมมติ ต้องทดสอบดินก่อนก่อสร้าง`, [], [SO[A.soil] || SO.hard, ...Object.values(SO).filter((o) => o[0] !== A.soil).map(([v, l]) => [v, l, (b) => { b.soil = v; }])]);
  if (parts.includes('roof')) { const R = { hip: 'ปั้นหยา', gable: 'จั่ว', modern: 'โมเดิร์น เพิงลาดต่ำ' }; add('roof', 'แบบไม่มีหลังคา โปรแกรมเติมให้', 'ทรงหลังคามีผลกับน้ำหนักลงเสาและขั้นมุงหลังคาในคลิป', [], [[A.roofShape, `ใช้ทรง${R[A.roofShape]}`], ...Object.keys(R).filter((k) => k !== A.roofShape).map((k) => [k, `เปลี่ยนเป็นทรง${R[k]}`, (b) => { b.roofShape = k; }])]); }
  const all = frames(base, { ...A, span: 'long' }), wide = all.list.flatMap((q) => q.wide.map((s) => ({ s, f: q.f })));
  if (wide.length) { const L = Math.max(...wide.map((w) => w.s.L)), o = [['col', 'เพิ่มเสากลางช่วง คานเล็กลง'], ['long', 'เปิดโล่ง ไม่มีเสากลาง ใช้คานลึก']], now = A.span === 'long' ? 1 : 0; add('span', `ช่วงคานยาวถึง ${fmt(L)} ม.`, 'บ้านพักอาศัยควรมีช่วงเสาไม่เกิน 6.00 ม.', wide.map(({ s, f }) => (s.ax === 'v' ? [s.v, (s.a + s.b) / 2, f] : [(s.a + s.b) / 2, s.v, f])), [o[now], [...o[1 - now], (b) => { b.span = o[1 - now][0]; }]]); }
  const planted = multi ? frames(base, A).planted : []; if (planted.length) add('offset', `เสาชั้นบน ${planted.length} ต้นไม่ตรงเสาชั้นล่าง`, 'ถ้าลงเสาตรงกัน เสาจะอยู่กลางห้องชั้นล่าง จึงตั้งบนคานชั้น 2 คานที่รับต้องให้วิศวกรคำนวณเฉพาะ', planted.map((p) => [...p, 2]), [['plant', 'ตั้งเสาบนคานชั้น 2'], ['down', 'เพิ่มเสาชั้นล่างให้ตรงกัน แข็งแรงกว่าแต่มีเสาในห้อง', (b) => { b.offset = 'down'; }]]);

  const block = [], free = [], low = [], head = [], stair = [], bare = [];
  for (const [v, f] of V) {
    const c = context(v), lv = levelOf(m, f), next = storeys(m).includes(f + 1) ? levelOf(m, f + 1) : null, here = posts.filter((q) => q.base < lv + 0.3 && q.top > lv + 0.6), over = next === null ? [] : S.beams.filter((b) => b.level !== 'roof' && Math.abs(b.top - next) < 0.45 && C.BEAMS[b.type]).map((b) => ({ b, a: pt(m, b.a), q: pt(m, b.b), under: b.top - C.BEAMS[b.type].h }));
    for (const q of here) {
      const hit = v.openings.map((o) => { const w = v.walls.find((x) => x.id === o.wall); if (!w) return null; const I = wallInfo(m, w), dx = q.at[0] - I.ax, dy = q.at[1] - I.ay, u = dx * I.ux + dy * I.uy, d = Math.abs(dx * I.uy - dy * I.ux); return d < (w.t || 0.1) / 2 + 0.1 && u > o.at + 0.06 && u < o.at + o.w - 0.06 ? { o, w, I, u } : null; }).find(Boolean);
      if (hit) { const { o, w, I, u } = hit, to = [o.at - 0.1, o.at + o.w + 0.1].filter((e) => e > 0 && e < I.L && !v.openings.some((x) => x.wall === w.id && x !== o && e > x.at - 0.05 && e < x.at + x.w + 0.05)).sort((x, y) => Math.abs(x - u) - Math.abs(y - u))[0]; block.push({ at: q.at, f, tag: o.tag, to: to === undefined ? null : [I.ax + I.ux * to, I.ay + I.uy * to] }); continue; }
      const k = c.at(...q.at, 0); if (!k || k.out && !roomIs(k.r, 'garage') || c.onWall(...q.at, 0.3)) continue; const car = roomIs(k.r, 'garage'), [x, y] = q.at;
      const rim = k.p.some((a, i) => { const b = k.p[(i + 1) % k.p.length], L = dist(a, b) || 1, u = ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / L; return u > -0.3 && u < L + 0.3 && Math.abs((x - a[0]) * (b[1] - a[1]) - (y - a[1]) * (b[0] - a[0])) / L < 0.3; });
      if (k.p.some((a) => dist(a, q.at) < 0.5) || (rim && !car)) continue; free.push({ at: q.at, f, name: k.r.name, car }); // มุมห้องและขอบเฉลียงเป็นที่ตั้งเสาปกติ ขอบที่จอดรถอาจขวางทางเข้า
    }
    for (const b of over) for (const s of [0.25, 0.5, 0.75]) { const x = b.a[0] + (b.q[0] - b.a[0]) * s, y = b.a[1] + (b.q[1] - b.a[1]) * s, k = [[0.25, 0.25], [-0.25, -0.25]].map(([i, j]) => c.at(x + i, y + j)).find((z) => z && !z.out && z.r.ceiling && z.r.level + z.r.ceiling > b.under + 0.03); if (k) { low.push({ at: [x, y], f, d: k.r.level + k.r.ceiling - b.under, name: k.r.name }); break; } }
    for (const o of c.ops) { const top = lv + (o.o.sill || 0) + o.o.h, b = over.find((z) => { const L = dist(z.a, z.q) || 1, u = ((o.c[0] - z.a[0]) * (z.q[0] - z.a[0]) + (o.c[1] - z.a[1]) * (z.q[1] - z.a[1])) / L, d = Math.abs((o.c[0] - z.a[0]) * (z.q[1] - z.a[1]) - (o.c[1] - z.a[1]) * (z.q[0] - z.a[0])) / L; return d < 0.15 && u > 0 && u < L && z.under < top - 0.02; }); if (b) head.push({ at: o.c, f, tag: o.o.tag, d: top - b.under }); }
    // คานที่พาดเหนือขั้นบันไดจนศีรษะชน
    for (const t of m.stairs || []) { const T = stairTreads(m, t); if (!T.length || next === null) continue; for (const b of over) { const mid = [0.3, 0.5, 0.7].map((s) => [b.a[0] + (b.q[0] - b.a[0]) * s, b.a[1] + (b.q[1] - b.a[1]) * s]).find(([x, y]) => T.some((k) => x > k.x0 + 0.05 && x < k.x1 - 0.05 && y > k.y0 + 0.05 && y < k.y1 - 0.05 && b.under - k.top < 1.9 && b.under > k.top)); if (mid && !stair.some((z) => dist(z.at, mid) < 0.3)) stair.push({ at: mid, f: f + 1 }); } }
    // ผนังที่ไม่มีคานรับ
    const bs = S.beams.filter((b) => b.level !== 'roof' && Math.abs(b.top - lv) < 0.45).map((b) => [pt(m, b.a), pt(m, b.b)]), near = (x, y) => bs.some(([a, q]) => { const L2 = (q[0] - a[0]) ** 2 + (q[1] - a[1]) ** 2 || 1, u = Math.max(0, Math.min(1, ((x - a[0]) * (q[0] - a[0]) + (y - a[1]) * (q[1] - a[1])) / L2)); return Math.hypot(a[0] + (q[0] - a[0]) * u - x, a[1] + (q[1] - a[1]) * u - y) < 0.22; });
    for (const w of v.walls) { if (w.base || (w.f || 1) !== f) continue; const I = wallInfo(m, w); let n = 0, k = 0; for (let u = 0.1; u < I.L; u += 0.2) { n++; if (!near(I.ax + I.ux * u, I.ay + I.uy * u)) k++; } if (k * 0.2 > 0.8) bare.push({ at: [I.ax + (I.ux * I.L) / 2, I.ay + (I.uy * I.L) / 2], f, L: k * 0.2, seg: [I.ax, I.ay, I.ax + I.ux * I.L, I.ay + I.uy * I.L], ob: Math.abs(I.ux) > 0.02 && Math.abs(I.uy) > 0.02 }); }
  }
  const pos = (l) => l.map((q) => [...q.at, q.f]), names = (l, k = 'name') => [...new Set(l.map((q) => q[k]))].slice(0, 4).join(', ');
  if (block.length) { const mv = block.filter((q) => q.to), o = [['keep', 'คงเสาไว้ แล้วผมจะย้ายประตูหน้าต่างเอง'], ['drop', 'เอาเสาออก คานช่วงยาวขึ้น', (b) => { for (const q of block) dropCol(b, q.at, q.f); }]]; if (mv.length) o.unshift(['shift', `เลื่อนเสา ${mv.length} ต้นไปชิดขอบวงกบ`, (b) => { for (const q of mv) { dropCol(b, q.at, q.f); addCol(b, q.to, q.f); } }]); add('block', `เสา ${block.length} ต้นอยู่ในช่องประตูหน้าต่าง`, `ชนกับ ${names(block, 'tag')} ในแบบสถาปัตย์`, pos(block), o); }
  if (free.length) add('free', `เสา ${free.length} ต้นอยู่กลางห้อง`, `อยู่ใน${names(free)}${free.some((q) => q.car) ? ' อาจขวางรถ' : ''} แบบสถาปัตย์ไม่มีผนังตรงนั้น`, pos(free), [['keep', 'คงเสาไว้'], ['drop', 'เอาเสาออก คานใหญ่ขึ้น', (b) => { for (const q of free) dropCol(b, q.at, q.f); }]]);
  const bad = res.rows.filter((q) => q.ratio > 1), beams = bad.filter((q) => q.kind === 'beam'), rest = bad.filter((q) => q.kind !== 'beam');
  if (beams.length) { // เสาที่ช่วยได้: ปลายคานที่ลอย หรือกลางช่วงคานที่เกินกำลัง
    const cols = beams.map((q) => { const b = S.beams.find((x) => x.id === q.id), a = pt(m, b.a), z = pt(m, b.b), f = storeys(m).filter((k) => levelOf(m, k) <= b.top + 0.45).at(-1) || 1, under = Math.max(1, b.level === 'roof' ? f : f - 1), held = (p) => posts.some((o) => dist(o.at, p) < 0.3 && b.top > o.base && b.top < o.top + 0.4), loose = q.text.includes('ไม่มีเสาหรือคานรับ') && [a, z].find((p) => !held(p)); return { at: loose || [(a[0] + z[0]) / 2, (a[1] + z[1]) / 2], f: f === 1 ? 1 : under, show: f, L: dist(a, z), loose: !!loose, a, z }; }), can = [];
    const inDoor = (p, f) => { const v = V.find((x) => x[1] === f)?.[0]; return !!v?.openings.some((o) => { const w = v.walls.find((x) => x.id === o.wall); if (!w) return false; const I = wallInfo(m, w), dx = p[0] - I.ax, dy = p[1] - I.ay, u = dx * I.ux + dy * I.uy; return Math.abs(dx * I.uy - dy * I.ux) < (w.t || 0.1) / 2 + 0.1 && u > o.at - 0.04 && u < o.at + o.w + 0.04; }); };
    const okAt = (p, f) => !inDoor(p, f) && !posts.some((o) => dist(o.at, p) < 0.6 && o.base < levelOf(m, f) + 0.3 && o.top > levelOf(m, f) + 0.6) && !(A.noCols || []).some((x) => (x[2] || 1) === f && dist(x, p) < 0.4) && !can.some((c) => c.f === f && dist(c.at, p) < 0.6);
    for (const q of cols) { if (!q.loose && q.L <= 2.4) continue; const n = q.loose ? [0] : [0, 0.2, -0.2, 0.4, -0.4, 0.6, -0.6, 0.8, -0.8].filter((d) => Math.abs(d) < q.L / 2 - 1), at = n.map((d) => [q.at[0] + ((q.z[0] - q.a[0]) / q.L) * d, q.at[1] + ((q.z[1] - q.a[1]) / q.L) * d]).find((p) => okAt(p, q.f)); if (at) can.push({ at, f: q.f }); } // เสาใหม่ต้องไม่ลงในช่องเปิดหรือชิดเสาเดิม
    add('beam', `คาน ${beams.length} ช่วงยังไม่ผ่านการตรวจเบื้องต้น`, `${beams[0].force > 1 ? `มากสุด ${Math.round(beams[0].force * 100)}% ของกำลัง: ` : ''}${beams[0].text}`, cols.map((q) => [...q.at, q.show]), [...(can.length ? [['col', `เพิ่มเสารับ ${can.length} ต้น`, (b) => { for (const q of can) addCol(b, q.at, q.f); }]] : []), ['eng', 'รับไว้ก่อน ให้วิศวกรออกแบบจุดนี้']]);
  }
  if (rest.length) add('member', `เสา ฐานราก หรือพื้น ${rest.length} จุดยังไม่ผ่าน`, rest.slice(0, 2).map((q) => `${q.name}: ${q.text}`).join(' · '), rest.filter((q) => q.at).map((q) => [...q.at, 1]), [['eng', 'รับไว้ก่อน ให้วิศวกรออกแบบจุดนี้'], ...(rest.some((q) => q.kind === 'footing') && soil.q ? [['pile', 'เปลี่ยนเป็นฐานรากเสาเข็ม', (b) => { b.soil = 'soft'; }]] : [])]);
  if (stair.length) add('stair', `คานพาดเหนือบันได ${stair.length} จุด`, 'ระยะลอดศีรษะน้อยกว่า 1.90 ม.', pos(stair), [['drop', 'เอาคานช่วงนี้ออก', (b) => { b.noBeams = [...(b.noBeams || []), ...stair.map((q) => [...q.at.map(r2), q.f])]; }], ['keep', 'คงไว้ ผมจะปรับบันไดเอง']]);
  const cut = head.filter((q) => q.d > 0.4); if (cut.length) { head.splice(0, head.length, ...head.filter((q) => q.d <= 0.4)); add('cut', `คานพาดผ่านช่องเปิด ${cut.length} ช่อง`, `ช่อง ${names(cut, 'tag')} สูงเลยระดับคานชั้นบน`, pos(cut), [['split', 'แบ่งช่องเป็นบนและล่าง คั่นด้วยคาน'], ['drop', 'เอาคานช่วงนี้ออก', (b) => { b.noBeams = [...(b.noBeams || []), ...cut.map((q) => [...q.at.map(r2), q.f + 1])]; }]]); }
  if (head.length || low.length) { const say = [head.length && `ต่ำกว่าวงกบ ${names(head, 'tag')} มากสุด ${Math.round(Math.max(...head.map((q) => q.d)) * 100)} ซม.`, low.length && `ต่ำกว่าฝ้าใน${names(low)} มากสุด ${Math.round(Math.max(...low.map((q) => q.d)) * 100)} ซม.`].filter(Boolean).join(' · '); add('clash', `ท้องคานชนสถาปัตย์ ${head.length + low.length} จุด`, say, pos([...head, ...low]), [['fit', [head.length && 'ลดความสูงวงกบ', low.length && 'ตีกล่องฝ้าหุ้มคาน'].filter(Boolean).join(' และ')], ['eng', 'ให้วิศวกรปรับความลึกคานจุดนี้']]); }
  if (bare.length) { const ok = bare.filter((q) => !q.ob); add('bare', `ผนัง ${bare.length} แนวไม่มีคานรับ`, `ยาวรวม ${fmt(bare.reduce((a, q) => a + q.L, 0))} ม. น้ำหนักผนังลงพื้นโดยตรง`, pos(bare), [...(ok.length ? [['beam', `เพิ่มคานใต้ผนัง ${ok.length} แนว`, (b) => { b.beams = [...(b.beams || []), ...ok.map((q) => [...q.seg.map(r2), q.f])]; b.noBeams = (b.noBeams || []).filter((x) => !ok.some((q) => (x[2] || 1) === q.f && Math.hypot(x[0] - q.at[0], x[1] - q.at[1]) < 3)); }]] : []), ['eng', 'ใช้พื้นรับผนัง ให้วิศวกรเสริมเหล็ก']]); }
  const Z = m.site, edge = Z ? S.footings.map((f) => ({ at: pt(m, f.at), F: C.FOOTINGS[f.type] })).filter(({ at: [x, y], F: q }) => q && (x - q.w / 2 < Z.x0 - 0.01 || x + q.w / 2 > Z.x1 + 0.01 || y - q.d / 2 < Z.y0 - 0.01 || y + q.d / 2 > Z.y1 + 0.01)) : [];
  if (edge.length) add('edge', `ฐานราก ${edge.length} ฐานล้ำเขตที่ดิน`, 'ต้องใช้ฐานรากชิดเขตหรือขยับบ้าน', edge.map((q) => [...q.at, 1]), [['eng', 'ให้วิศวกรออกแบบฐานรากชิดเขต'], ...(soil.q ? [['pile', 'เปลี่ยนเป็นเสาเข็ม ฐานเล็กลง', (b) => { b.soil = 'soft'; }]] : [])]);
  return out;
}

// ---------- ตารางเทียบเกณฑ์ ----------
// st: ok ผ่าน · bad ไม่ผ่าน · see ต่างจากแบบจริงส่วนใหญ่ · no ยังไม่ได้คำนวณ
function standards(m, C, res) {
  const S = m.structure, out = [], add = (name, got, need, src, st) => out.push({ name, got, need, src, st: st === true ? 'ok' : st === false ? 'bad' : st }), used = (l, T) => [...new Set(l.map((q) => q.type))].map((t) => T[t]).filter(Boolean), cols = used(S.posts, C.COLUMNS), beams = used(S.beams, C.BEAMS), feet = used(S.footings, C.FOOTINGS), max = (k) => Math.max(0, ...res.rows.filter((q) => q.kind === k).map((q) => q.ratio)), R = REAL[m.upper?.length ? 2 : 1], pc = (v) => `${Math.round(v * 100)}%`;
  add('น้ำหนักจรพื้นบ้าน', `${LOAD.floor} กก./ตร.ม.`, 'ไม่น้อยกว่า 200', `${LAW} ข้อ 11`, LOAD.floor >= 200); add('น้ำหนักจรหลังคา', `${LOAD.roof} กก./ตร.ม.`, 'ไม่น้อยกว่า 50', `${LAW} ข้อ 11`, LOAD.roof >= 50); add('ตัวคูณน้ำหนัก คงที่ / จร', '1.4 / 1.7', '1.4 / 1.7', `${LAW} ข้อ 7`, true);
  if (beams.length) { const top = Math.max(0, ...res.rows.filter((q) => q.kind === 'beam').map((q) => q.force)), loose = res.rows.filter((q) => q.kind === 'beam' && q.text.includes('ไม่มีเสาหรือคานรับ')).length; add('กำลังคานที่ใช้มากสุด', pc(top), 'ไม่เกิน 100%', 'คำนวณเบื้องต้น', top <= 1); add('ปลายคานที่ไม่มีเสาหรือคานรับ', `${loose} ช่วง`, 'ไม่มี', GEN, !loose); const st = Math.max(...beams.map((b) => (b.stir?.[1] || 0.2) / ((b.h - 0.05) / 2))); add('ระยะเหล็กปลอกคาน', `${pc(st)} ของครึ่งความลึก`, 'ไม่เกิน 100%', GEN, st <= 1.001); const shy = res.rows.filter((q) => q.kind === 'beam' && q.text.includes('ตื้นไป')).length; add('ความลึกคานกันแอ่นตัว', shy ? `ตื้นไป ${shy} ช่วง` : 'ผ่านทุกช่วง', 'ช่วง/16 ถึง ช่วง/21', GEN, shy ? 'see' : true); }
  if (cols.length) { const rho = Math.min(...cols.map((c) => (c.bars[0] * Math.PI * (c.bars[1] / 20) ** 2) / (c.b * c.h * 1e4))), tie = Math.max(...cols.map((c) => c.stir[1] / Math.min(0.016 * c.bars[1], 0.048 * c.stir[0], c.b, c.h))); for (const [n, t] of [['ตอม่อ', true], ['เสา', false]]) { const l = res.rows.filter((q) => q.kind === 'post' && (q.role === 'stub') === t).map((q) => q.ratio); if (l.length) add(`กำลัง${n}ที่ใช้มากสุด`, pc(Math.max(...l)), 'ไม่เกิน 100%', 'คำนวณเบื้องต้น', Math.max(...l) <= 1); }
    const all = roleChecks(m, C), rc = all.filter((q) => q.key !== 'tall'), tall = all.find((q) => q.key === 'tall'); if (m.upper?.length) add('คานยึดเสาที่ทุกชั้น', tall ? `ขาด ${tall.ids.length} ต้น คิดเป็นเสายาวแล้ว` : 'ครบ', 'ยึดทุกชั้น', GEN, !tall); add('หน้าตัดและเหล็กตอม่อเทียบเสา', rc.length ? rc.map((q) => q.text.split(' ')[0]).join(' · ') : 'ต่อเนื่องถึงฐานราก', 'ไม่เล็กกว่าเสา เหล็กครบ ตรงศูนย์', GEN, !rc.length); add('เหล็กยืนเสาน้อยสุด', `${(rho * 100).toFixed(2)}% ของหน้าตัด`, 'ไม่น้อยกว่า 1%', GEN, rho >= 0.01); add('ระยะเหล็กปลอกเสา', `${pc(tie)} ของค่าสูงสุด`, 'ไม่เกิน 100%', GEN, tie <= 1.001); }
  if (feet.length) { add(S.foundation === 'pile' ? 'น้ำหนักลงเสาเข็มมากสุด' : 'แรงกดดินมากสุด', pc(max('footing')), 'ไม่เกิน 100% ของค่าสมมติ', 'ต้องทดสอบดิน', max('footing') <= 1); const on = S.posts.filter((p) => p.base === undefined), n = on.filter((p) => !S.footings.some((f) => dist(pt(m, f.at), pt(m, p.at)) < 0.35)).length; const AC = archCols(m), hit = AC.filter((p) => S.posts.some((q) => dist(pt(m, q.at), p) < 0.4)).length; if (AC.length) add('เสาในแบบสถาปัตย์ที่มีเสาโครงสร้างรับ', `${hit} จาก ${AC.length} ต้น`, 'ครบทุกต้น', 'แบบสถาปัตย์', hit === AC.length); add('เสาชั้นล่างที่มีฐานราก', `${on.length - n} จาก ${on.length} ต้น`, 'ครบทุกต้น', GEN, !n); }
  if (S.panels.length) add('ช่วงและความหนาพื้น', pc(max('slab')), 'ไม่เกิน 100%', GEN, max('slab') <= 1);
  const like = (name, l, [a, b, c], src) => { if (!l.length) return; const lo = Math.min(...l), hi = Math.max(...l); add(name, lo === hi ? `${fmt(lo)} ม.` : `${fmt(lo)}–${fmt(hi)} ม.`, `ส่วนใหญ่ ${fmt(a)}–${fmt(c)} กลาง ${fmt(b)}`, src, lo >= a - 0.01 && hi <= c + 0.01 ? true : 'see'); }, src = `แบบจริง ${R.n} หลัง`;
  like('ขนาดเสา', cols.map((c) => Math.min(c.b, c.h)), R.col, src); like('ความลึกคาน', beams.map((b) => b.h), R.bh, src); if (S.foundation !== 'pile') like('ความกว้างฐานรากแผ่', feet.map((f) => f.w), R.fw, 'แบบจริงที่ใช้ฐานแผ่');
  add('แรงลม', 'ยังไม่ได้คำนวณ', 'สูงไม่เกิน 10 ม.: 60 (เมือง) หรือ 100 (โล่ง ชายทะเล) กก./ตร.ม.', `${LAW} ข้อ 17`, 'no'); add('แรงแผ่นดินไหว', 'ยังไม่ได้คำนวณ', 'ตามพื้นที่ก่อสร้าง', `${LAW} ข้อ 18`, 'no');
  return out;
}
function schedule(m, C) {
  const S = m.structure, n = (l) => Object.entries(l.reduce((o, q) => ({ ...o, [q.type]: (o[q.type] || 0) + 1 }), {})), bars = (l) => (l || []).map(([a, d]) => `${a}DB${d}`).join('+');
  return [['ฐานราก', n(S.footings).map(([t, k]) => { const F = C.FOOTINGS[t]; return `${t} ${fmt(F.w)}×${fmt(F.d)}×${fmt(F.t)} ม.${F.piles?.length && S.foundation === 'pile' ? ` เข็ม ${F.piles.length} ต้น` : ''} จำนวน ${k}`; })],
    ...Object.entries(roleCount(m)).sort((a, b) => Object.keys(ROLE).indexOf(a[0]) - Object.keys(ROLE).indexOf(b[0])).map(([r, o]) => [ROLE[r], Object.entries(o).map(([t, k]) => { const c = C.COLUMNS[t]; return `${t} ${fmt(c.b)}×${fmt(c.h)} ม. ${bars([c.bars])} ปลอก RB${c.stir[0]}@${fmt(c.stir[1])} จำนวน ${k}`; })]),
    ['คาน', n(S.beams).map(([t, k]) => { const b = C.BEAMS[t]; return `${t} ${fmt(b.b)}×${fmt(b.h)} ม. บน ${bars(b.top)} ล่าง ${bars(b.bot)} ปลอก RB${b.stir[0]}@${b.stir[1]} จำนวน ${k} ช่วง`; })],
    ['พื้น', n(S.panels).map(([t, k]) => { const a = S.panels.filter((q) => q.type === t).reduce((s, q) => { const r = rectOf(m, q); return s + (r.x1 - r.x0) * (r.y1 - r.y0); }, 0); return `${t} หนา ${fmt(C.SLABS[t]?.t || 0)} ม. ${a.toFixed(1)} ตร.ม. จำนวน ${k} แผง`; })]];
}
// เสาที่เห็นในแบบสถาปัตย์ (เสาเฉลียง เสาโรงรถ): ปรับเข้าแนวกริดหรือขอบพื้นที่ห่างไม่เกิน 0.35 ม. คืน [[x, y]]
export function archCols(m) {
  const c = context({ ...m, upper: undefined }), side = (i) => [...m.grids[i ? 'y' : 'x'].map((g) => g.pos), ...c.rooms.flatMap((k) => k.p.map((p) => p[i]))], X = side(0), Y = side(1), near = (l, v) => l.reduce((a, q) => (Math.abs(q - v) < Math.abs(a - v) ? q : a), Infinity), to = (l, v) => { const q = near(l, v); return Math.abs(q - v) <= 0.35 ? q : v; }, out = [];
  for (const o of m.facade || []) if (o.t === 'box' && (o.post || /เสา/.test(o.name || '')) && o.h0 < 0.6 && o.h1 > 1.5) { const a = pt(m, [o.x0, o.y0]), b = pt(m, [o.x1, o.y1]); out.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]); }
  for (const q of m.columns || []) if (q.at) out.push(pt(m, q.at));
  return out.map((p) => [to(X, p[0]), to(Y, p[1])]).filter((p, i, l) => c.rooms.some((k) => inPoly(p[0], p[1], k.p, 0.1)) && !l.slice(0, i).some((q) => dist(p, q) < 0.6));
}
// คำตอบตั้งต้น: ถ้าแบบมีโครงสร้างไม่ครบ ใช้ตำแหน่งเสา (หรือฐานราก) ที่อ่านได้
export function startBrief(m, C) {
  const b = structuredClone({ ...DEFAULTS, ...(m.brief || {}) }); if (['drawn'].includes(structState(m, C)) || b.redraw) return b;
  if (!m.brief?.cols) for (const p of archCols(m)) if (!(b.noCols || []).some((q) => dist(q, p) < 0.3)) addCol(b, p, 1);
  if (structState(m, C) !== 'part') return b;
  b.redraw = true; const s = m.structure, l = s.posts.length ? s.posts : s.footings;
  for (const p of l) { const at = pt(m, p.at), f = p.base === undefined ? 1 : storeys(m).filter((k) => levelOf(m, k) <= p.base + 0.4).at(-1) || 1; if (!(b.cols || []).some((q) => dist(q, at) < 0.3 && (q[2] || 1) === f)) addCol(b, at, f); }
  return b;
}
export const isOpen = (q, brief) => brief.ok?.[q.key]?.[1] !== q.sig;
