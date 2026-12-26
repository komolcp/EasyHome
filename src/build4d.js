// ตัวอย่างสร้างบ้านจริงทีละขั้นตอน: จากที่ดินเปล่าถึงบ้านเสร็จ ใช้โมเดลและโครงสร้างชุดเดียวกับแบบ
import * as THREE from 'three';
import { pt } from './model.js';
import { cat } from './catalog.js';
import { V, extrudePlan } from './scene3d.js';
import { buildSystems } from './systems3d.js';
import { roomShot, floorsOf, recordClip } from './tour.js';
import { roomIs } from './autogen.js';
import { yardOf } from './procure.js';

const ease = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
const tex = (w, h, rx, ry, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / rx, 1 / ry); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const brickTex = (aac) => (aac
  ? tex(384, 256, 1.2, 0.8, (g, w, h) => { g.fillStyle = '#a7a59f'; g.fillRect(0, 0, w, h); for (let r = 0; r < 4; r++) for (let k = -1; k < 3; k++) { const v = 214 + rnd() * 22; g.fillStyle = `rgb(${v},${v},${v - 5})`; g.fillRect(k * 192 + (r % 2) * 96 + 1.5, r * 64 + 1.5, 189, 61); } })
  : tex(512, 512, 0.68, 0.64, (g, w, h) => { g.fillStyle = '#a89f92'; g.fillRect(0, 0, w, h); for (let r = 0; r < 8; r++) for (let k = -1; k < 4; k++) { const v = rnd(); g.fillStyle = `rgb(${165 + v * 40},${82 + v * 26},${52 + v * 18})`; g.fillRect(k * 128 + (r % 2) * 64 + 4, r * 64 + 5, 120, 54); } }));
const soilTex = () => tex(512, 512, 5, 5, (g, w, h) => { g.fillStyle = '#9a7a56'; g.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { const x = rnd() * w, y = rnd() * h, R = 20 + rnd() * 70, q = g.createRadialGradient(x, y, 0, x, y, R); q.addColorStop(0, rnd() < 0.5 ? 'rgba(92,66,40,.28)' : 'rgba(196,166,122,.28)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); } for (let i = 0; i < 5000; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(80,58,36,.35)' : 'rgba(214,188,146,.35)'; g.fillRect(rnd() * w, rnd() * h, 2, 2); } });

// ขั้นตอน: รหัส, ช่วงจัดซื้อ, ชื่อ, คำอธิบาย, เวลาแสดง (วินาที), มุมกล้อง
function stageList(m) {
  const T = (m.upper?.length || 0) + 1, rc = m.structure.posts.some((p) => p.top > (m.floorLevel || 0) + 1.2), colD = rc ? 'ตั้งแบบรอบเหล็กเสาที่ยืนไว้ เทคอนกรีตหุ้มเฉพาะช่วงนี้ แล้วบ่ม' : 'ตั้งเสาไม้หรือเหล็กบนตอม่อ ยึดโคนเสา แล้วค้ำให้ได้ดิ่ง', colN = rc ? 'เทเสา' : 'ตั้งเสา', out = [
    ['land', 'P', 'ที่ดินว่างเปล่า', 'ปรับพื้นที่ รังวัดแนวเขต และกำหนดลานกองวัสดุไม่ให้ขวางทาง', 3.5, 'far'],
    ['setout', 'P', 'ตีผัง วางแนวเสา', 'ขึงเชือกตามแนวเสา ตรวจฉากและระยะก่อนขุด', 5, 'high'],
    ['pile', 'F', 'ตอกเสาเข็ม', 'ตอกตามตำแหน่งในแบบฐานราก', 4.5, 'mid'],
    ['dig', 'F', 'ขุดหลุมฐานราก', 'ขุดถึงระดับในแบบ กองดินห่างปากหลุม', 5, 'high'],
    ['foot', 'F', 'ผูกเหล็ก เทฐานราก', 'เทคอนกรีตหยาบ วางตะแกรงเหล็ก ตั้งเหล็กเสาเต็มความยาว แล้วเทฐานราก', 5, 'high'],
    ['stub', 'F', 'เทตอม่อ', 'เหล็กเสายืนเต็มความยาวอยู่แล้ว ตั้งแบบและเทคอนกรีตหุ้มเฉพาะช่วงตอม่อ', 4, 'high'],
  ];
  const floorSet = (f) => {
    const s = f > 1 ? `ชั้น ${f}` : '', low = f === 1;
    if (low && m.raised) out.push(['col1', 'G', colN, colD, 5, 'mid']);
    if (low && !m.raised) out.push(['pipe', 'G', 'วางท่อใต้พื้น', 'วางท่อน้ำทิ้ง ท่อโสโครก และท่อประปาก่อนเทพื้น', 4, 'high']);
    out.push([`beam${f}`, low ? 'G' : 'U', low && !m.raised ? 'เทคานคอดิน ถมดินกลับ' : `เทคาน${s || 'พื้น'}`, low ? 'ผูกเหล็กคาน ตั้งแบบ เทคอนกรีต แล้วถมดินกลับบดอัด' : 'ตั้งนั่งร้าน ผูกเหล็กคาน ตั้งแบบ แล้วเทคอนกรีต', 5, low ? 'high' : 'mid']);
    out.push([`slab${f}`, low ? 'G' : 'U', `เทพื้น${s || 'ชั้นล่าง'}`, 'วางเหล็กเสริมพื้น เทคอนกรีต ปาดระดับ แล้วบ่ม', 4.5, 'high']);
    if (!(low && m.raised)) out.push([`col${f}`, 'U', T > 1 ? `${colN}ชั้น ${f}` : colN, colD, 5, 'mid']);
  };
  for (let f = 1; f <= T; f++) floorSet(f);
  out.push(['beamR', 'U', 'เทคานหลังคา', 'คาน ค.ส.ล. รับโครงหลังคา', 4.5, 'mid']);
  for (let f = 1; f <= T; f++) {
    const W = m.walls.filter((w) => (w.f || 1) === f), wood = W.filter((w) => w.fin === 'siding').length, all = !rc || (wood && wood === W.length), name = all ? 'ตั้งโครงและตีผนังไม้' : wood ? 'ก่อผนังและตีผนังไม้' : 'ก่อผนัง';
    out.push([`wall${f}`, 'W', `${name}${T > 1 ? `ชั้น ${f}` : ''}`, all ? 'ตั้งโครงเคร่า เว้นช่องประตูหน้าต่าง แล้วตีไม้จากล่างขึ้นบน' : 'ก่อขึ้นเป็นชั้น เว้นช่องประตูหน้าต่าง ฝังท่อร้อยสายก่อนฉาบ', 6, 'mid']);
  }
  return [...out,
    ['plaster', 'W', 'ฉาบปูน', 'จับเซี้ยม ฉาบเรียบ แล้วบ่มผนัง', 5, 'mid'],
    ['tie', 'R', 'ติดอเสและขื่อ', 'วางอเสบนหัวเสา เชื่อมกับแผ่นเหล็กที่ฝังไว้', 4, 'top'], ['king', 'R', 'ตั้งดั้ง', 'ตั้งเสาดั้งรับอกไก่และตะเข้สัน', 3.5, 'top'],
    ['truss', 'R', 'โครงหลังคา จันทัน อกไก่ ตะเข้', 'ยกอกไก่และตะเข้ แล้ววางจันทันตามระยะในแบบ', 5, 'top'], ['purlin', 'R', 'ติดแป', 'ยึดแปตามระยะของแผ่นหลังคา', 4.5, 'top'],
    ['tile', 'T', 'มุงกระเบื้องหลังคา ครอบสัน', 'มุงจากชายคาขึ้นหาสัน แล้วติดครอบสันกันน้ำ', 6, 'top'],
    ['door', 'D', 'ติดตั้งประตู', 'ตั้งวงกบให้ได้ดิ่ง แล้วแขวนบาน', 4, 'eye'], ['window', 'D', 'ติดตั้งหน้าต่าง', 'ใส่วงกบ บานกระจก และยาแนวกันน้ำ', 4.5, 'eye'],
    ['elec', 'E', 'เดินไฟฟ้าและประปา', 'ร้อยสายเข้าท่อที่ฝังไว้ ต่อกล่องสวิตช์ เต้ารับ และตู้ไฟ', 5.5, 'in'], ['ceil', 'C', 'ติดฝ้าเพดาน ดวงโคม', 'ขึ้นโครงคร่าว ติดแผ่นฝ้า แล้วใส่ดวงโคม', 5, 'in'],
    ['floor', 'L', 'ปูกระเบื้องพื้นและผนังห้องน้ำ', 'ปรับระดับ ปูพื้น กรุผนังห้องน้ำ ติดบัวและราว', 5.5, 'in'], ['paint', 'Z', 'ทาสี', 'รองพื้น 1 เที่ยว ทับหน้า 2 เที่ยว', 5.5, 'eye'],
    ['fit', 'K', 'สุขภัณฑ์และเฟอร์นิเจอร์', 'ติดสุขภัณฑ์ ชุดครัว แอร์ และจัดเฟอร์นิเจอร์', 4.5, 'in'], ['garden', 'Y', 'รั้วและจัดสวน', 'ทำรั้ว ทางรถ ปูหญ้า ปลูกต้นไม้ แล้วเก็บพื้นที่', 5, 'far'], ['done', 'Y', 'บ้านเสร็จสมบูรณ์', 'ตรวจรับงานและพร้อมเข้าอยู่', 6, 'orbit'],
  ].map(([id, phase, name, desc, d, view]) => ({ id, phase, name, desc, d, view }));
}

function assemble(three, m) {
  const C = cat(m), root = new THREE.Group(), all = [], mats = [], S = m.site, T = (m.upper?.length || 0) + 1;
  const mat = (c, o = {}) => { const x = new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, side: THREE.DoubleSide, ...o }); mats.push(x); return x; };
  const M = { conc: mat(0xb9b6ae), form: mat(0xb98a55), rebar: mat(0x6f4a35, { metalness: 0.4 }), plaster: mat(0xc3beb5), soil: mat(0xffffff, { map: soilTex() }), pit: mat(0xb08a60, { side: THREE.BackSide, map: soilTex(), emissive: 0x7a5a3a, emissiveIntensity: 0.5 }), lean: mat(0xd6d2c8), string: mat(0xe5482d, { emissive: 0xe5482d, emissiveIntensity: 0.5 }), wood: mat(0xc79a62), sand: mat(0xcdb48a), blue: mat(0x2f77b8) };
  M.brick = mat(0xffffff, { map: brickTex(m.brief?.brick === 'aac') }); mats.push({ dispose() { for (const x of [M.brick, M.soil, M.pit]) x.map.dispose(); } });
  const lid = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp }); mats.push(lid);
  // รายการชิ้นงาน: a = ช่วงเวลาในขั้น (0 ถึง 1) · to = ขั้นที่เลิกแสดง
  const loose = (g) => { g.userData.loose = true; return g; };
  const put = (o, stage, how, a = 0, b = 1, to = null, toAt = 0) => { const w = new THREE.Group(); (o.parent && !o.parent.userData.loose ? o.parent : root).add(w); w.add(o); if (!o.isLight) o.traverse((x) => { if (x.isMesh) { x.castShadow = true; x.receiveShadow = true; } }); all.push({ w, stage, how, a, b, to, toAt, y0: null, o }); return w; };
  const box = (mt, w, h, d, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mt); o.position.copy(V(x, y, z)); return o; };
  const order = (list, at) => { const k = list.map((o) => { const [x, y] = at(o); return x * 0.35 + y; }), lo = Math.min(...k), hi = Math.max(...k); return list.map((o, i) => [o, hi - lo > 0.01 ? (k[i] - lo) / (hi - lo) : 0]); };
  const st = m.structure, gx = m.grids.x.map((g) => g.pos), gy = m.grids.y.map((g) => g.pos), bx = [Math.min(...gx), Math.max(...gx)], by = [Math.min(...gy), Math.max(...gy)];

  // ที่ดิน ดินปรับระดับ
  if (S) { const g = new THREE.PlaneGeometry(S.x1 - S.x0, S.y1 - S.y0).rotateX(-Math.PI / 2); g.attributes.uv.array.forEach((v, i, A) => { A[i] = v * (i % 2 ? S.y1 - S.y0 : S.x1 - S.x0); }); const o = new THREE.Mesh(g, M.soil); o.position.copy(V((S.x0 + S.x1) / 2, 0.004, (S.y0 + S.y1) / 2)); put(o, 'land', 'show', 0, 1, 'garden', 0.35).userData.soil = true; for (const [x, y] of [[S.x0, S.y0], [S.x1, S.y0], [S.x1, S.y1], [S.x0, S.y1]]) put(box(M.conc, 0.12, 0.5, 0.12, x, 0.2, y), 'land', 'show', 0, 1, 'garden', 0.3); }
  // ผังไม้และเชือก
  const e = 1.2, near = (x) => Math.min(...x), X0 = near(bx) - e, X1 = bx[1] + e, Y0 = by[0] - e, Y1 = by[1] + e, H = 0.55, setoutEnd = 'foot';
  for (const [x, y] of [[X0, Y0], [X1, Y0], [X1, Y1], [X0, Y1]]) put(box(M.wood, 0.07, 0.75, 0.07, x, 0.36, y), 'setout', 'grow', 0, 0.2, setoutEnd);
  for (const y of [Y0, Y1]) put(box(M.wood, X1 - X0, 0.12, 0.03, (X0 + X1) / 2, H, y), 'setout', 'drop', 0.15, 0.35, setoutEnd); for (const x of [X0, X1]) put(box(M.wood, 0.03, 0.12, Y1 - Y0, x, H, (Y0 + Y1) / 2), 'setout', 'drop', 0.15, 0.35, setoutEnd);
  gx.forEach((x, i) => put(box(M.string, 0.035, 0.035, Y1 - Y0, x, H + 0.07, (Y0 + Y1) / 2), 'setout', 'show', 0.35 + (0.3 * i) / gx.length, 1, setoutEnd)); gy.forEach((y, i) => put(box(M.string, X1 - X0, 0.035, 0.035, (X0 + X1) / 2, H + 0.07, y), 'setout', 'show', 0.65 + (0.3 * i) / gy.length, 1, setoutEnd));

  // ฐานราก หลุม เสาเข็ม (หลุมมองทะลุผิวดินด้วย stencil)
  const lv1 = m.floorLevel, light = !st.posts.some((p) => p.top > lv1 + 1.2), back = m.raised ? 'col1' : st.beams.some((b) => b.level !== 'roof' && b.top < lv1 + 0.4) ? 'beam1' : 'slab1', backAt = m.raised ? 0.05 : 0.9;
  const pit = (w, d, h, x, y, rot, s, a, b, to, toAt) => { const g = new THREE.Group(), i = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), M.pit), l = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), lid); i.position.y = -h / 2 + 0.004; l.position.y = 0.012; l.renderOrder = -10; g.add(i, l); g.position.copy(V(x, 0, y)); g.rotation.y = rot; put(g, s, 'show', a, b, to, toAt); i.castShadow = l.castShadow = false; };
  const sys = loose(buildSystems({ ...m, structure: { ...st, posts: [], beams: [], panels: [] } }, { struct: true })), feet = order(st.footings, (f) => pt(m, f.at));
  for (const [f, k] of feet) {
    const F = C.FOOTINGS[f.type]; if (!F) continue; const [x, y] = pt(m, f.at), xs = F.shape.map((p) => p[0]), ys = F.shape.map((p) => p[1]), w = Math.max(...xs) - Math.min(...xs), d = Math.max(...ys) - Math.min(...ys), cx = x + (Math.max(...xs) + Math.min(...xs)) / 2, cy = y + (Math.max(...ys) + Math.min(...ys)) / 2, bot = F.bottom ?? C.FOOTING_BOTTOM, dep = Math.max(0.3, -bot + 0.06);
    pit(w + 0.5, d + 0.5, dep, cx, cy, 0, 'dig', k * 0.75, k * 0.75 + 0.05, back, backAt);
    put(box(M.lean, w + 0.2, 0.05, d + 0.2, cx, bot - 0.02, cy), 'foot', 'show', k * 0.25, 0.3, back, backAt);
    const net = new THREE.Group(), n = 5; for (let i = 0; i < n; i++) { const u = (i / (n - 1) - 0.5) * 0.86; net.add(box(M.rebar, 0.022, 0.022, d * 0.88, w * u, 0, 0), box(M.rebar, w * 0.88, 0.022, 0.022, 0, 0.02, d * u)); } net.position.copy(V(cx, bot + 0.08, cy)); put(net, 'foot', 'show', 0.25 + k * 0.25, 0.5, 'foot', 0.62 + k * 0.3);
    const o = new THREE.Mesh(extrudePlan(F.shape.map((p) => [p[0] + x, p[1] + y]), bot, bot + F.t), M.conc); put(o, 'foot', 'grow', 0.55 + k * 0.3, 0.7 + k * 0.3);
  }
  for (const o of [...sys.children]) if (o.userData.part === 'pile') { const k = 0.8 * ((o.position.x - bx[0] + e) / (bx[1] - bx[0] + 2 * e)); put(o, 'pile', 'pile', Math.max(0, k), Math.min(1, k + 0.2)); }

  // เสา: เหล็ก แบบหล่อ คอนกรีต ตัดท่อนตามระดับชั้น
  const cuts = m.raised ? [0.1] : [Math.max(0.1, lv1 - 0.05), ...(m.upper || []).map((u) => u.level - 0.02)];
  const cage = (w, h, d) => { const g = new THREE.Group(); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.add(box(M.rebar, 0.024, h + 0.35, 0.024, a * (w / 2 - 0.04), 0.17, b * (d / 2 - 0.04))); for (let y = -h / 2 + 0.1; y < h / 2; y += 0.25) for (const s of [-1, 1]) g.add(box(M.rebar, w - 0.06, 0.012, 0.012, 0, y, s * (d / 2 - 0.04)), box(M.rebar, 0.012, 0.012, d - 0.06, s * (w / 2 - 0.04), y, 0)); return g; };
  const cast = (stage, k, w, h, d, x, y, z, rot = 0, bars = true) => { // y = ระดับกึ่งกลาง · bars = false: เหล็กตั้งไว้ก่อนแล้ว
    const c = bars ? cage(w, h, d) : new THREE.Group(), f = box(M.form, w + 0.05, h, d + 0.05, 0, 0, 0), o = box(M.conc, w, h, d, 0, 0, 0); for (const q of [c, f, o]) { q.position.copy(V(x, y, z)); q.rotation.y = rot; }
    if (bars) put(c, stage, 'show', k * 0.25, 1, stage, 0.6 + k * 0.1); put(f, stage, 'grow', 0.25 + k * 0.25, 0.4 + k * 0.25, stage, 0.75 + k * 0.2); put(o, stage, 'show', 0.6 + k * 0.1, 1);
  };
  const run = {}; // เสาที่ต่อกันในแนวเดียว = เหล็กชุดเดียวเต็มความยาว
  for (const [p, k] of order(st.posts, (q) => pt(m, q.at))) {
    const K = C.COLUMNS[p.type]; if (!K) continue; const [x, y] = pt(m, p.at), b0 = p.base ?? C.FOOTING_BOTTOM + 0.2, L = [b0, ...cuts.filter((h) => h > b0 + 0.15 && h < p.top - 0.15), p.top], ids = [];
    for (let i = 0; i + 1 < L.length; i++) { const a = L[i], b = L[i + 1], j = cuts.filter((h) => h <= a + 0.15).length, id = j ? `col${m.raised ? 1 : j}` : b <= cuts[0] + 0.16 ? 'stub' : `col${m.raised ? 1 : Math.max(1, cuts.filter((h) => h < b - 0.3).length)}`; ids.push(id); cast(id, k, K.b, b - a, K.h, x, (a + b) / 2, y, 0, false); }
    (run[`${x.toFixed(1)},${y.toFixed(1)}`] ||= []).push({ x, y, k, lo: b0, hi: p.top, w: K.b, d: K.h, first: ids[0], last: ids.at(-1) });
  }
  for (const L of Object.values(run)) {
    L.sort((a, b) => a.lo - b.lo); const G2 = []; for (const q of L) { const g = G2.at(-1); if (g && q.lo < g.hi + 0.15) { if (q.hi > g.hi) { g.hi = q.hi; g.last = q.last; } g.w = Math.min(g.w, q.w); g.d = Math.min(g.d, q.d); } else G2.push({ ...q }); }
    for (const g of G2) { const c = cage(g.w, g.hi - g.lo, g.d), foot = g.first === 'stub' && st.footings.length; c.position.copy(V(g.x, (g.lo + g.hi) / 2, g.y)); put(c, foot ? 'foot' : g.first, 'drop', foot ? 0.3 + g.k * 0.2 : g.k * 0.2, foot ? 0.42 + g.k * 0.2 : g.k * 0.2 + 0.12, g.last, 0.62 + g.k * 0.1); }
  }
  // คาน พื้น แยกตามชั้น
  const LV = [lv1, ...(m.upper || []).map((u) => u.level)], storey = (h) => { const i = LV.findIndex((l) => h <= l + 0.35); return i < 0 ? 0 : i + 1; };
  for (const [b, k] of order(st.beams, (q) => { const [p, r] = [pt(m, q.a), pt(m, q.b)]; return [(p[0] + r[0]) / 2, (p[1] + r[1]) / 2]; })) {
    const B = C.BEAMS[b.type]; if (!B) continue; const p = pt(m, b.a), q = pt(m, b.b), L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L < 0.05) continue; const f = b.level === 'roof' ? 0 : storey(b.top), id = f ? `beam${f}` : 'beamR', slope = (b.top2 ?? b.top) - b.top;
    if (Math.abs(slope) > 0.05) { const o = box(M.conc, Math.hypot(L, slope), B.h, B.b, 0, 0, 0); o.position.copy(V((p[0] + q[0]) / 2, b.top + slope / 2 - B.h / 2, (p[1] + q[1]) / 2)); o.rotation.set(0, Math.atan2(q[1] - p[1], q[0] - p[0]), Math.atan2(slope, L), 'YXZ'); put(o, id, 'show', 0.6 + k * 0.3); } else cast(id, k, L, B.h, B.b, (p[0] + q[0]) / 2, b.top - B.h / 2 - 0.012, (p[1] + q[1]) / 2, Math.atan2(q[1] - p[1], q[0] - p[0]));
  }
  for (const [r, k] of order(m.rooms, (q) => pt(m, q.poly[0]))) { const f = r.f || 1, P = r.poly.map((p) => pt(m, p)); if (P.length < 3 || (light && (m.raised || f > 1) && !st.panels?.length)) continue; const top = r.level - 0.03, o = new THREE.Mesh(extrudePlan(P, m.raised || f > 1 ? top - 0.1 : 0.005, top), M.conc); put(o, `slab${f}`, 'grow', k * 0.6, k * 0.6 + 0.4); }
  // ท่อใต้พื้นและร่อง
  const water = loose(buildSystems(m, { san: true })), low = [];
  for (const o of [...water.children]) { const p = o.userData.pipe; if (!p) continue; if ((p.f || 1) === 1 && !m.raised && !p.riser && p.t !== 'R' && p.t !== 'V') low.push(o); else put(o, 'elec', 'show', 0.1, 1, 'ceil', 0.5); }
  low.forEach((o, i) => { const k = (0.7 * i) / low.length, a = o.userData.a, b = o.userData.b; put(o, 'pipe', 'show', 0.2 + k, 1, 'slab1', 0.95); if (a && Math.min(a.y, b.y) < -0.02 && Math.hypot(a.x - b.x, a.z - b.z) > 0.15) pit(Math.hypot(a.x - b.x, a.z - b.z) + 0.2, 0.3, Math.min(0.8, -Math.min(a.y, b.y) + 0.1), (a.x + b.x) / 2, -(a.z + b.z) / 2, Math.atan2(-(b.z - a.z), b.x - a.x), 'pipe', k, 1, 'beam1', 0.9); });

  // โครงหลังคาเหล็ก
  const steel = loose(buildSystems(m, { steel: true })), kind = (n) => { const S0 = C.STEEL[n]; return S0.draw === 'purlin' ? 'purlin' : S0.draw === 'post' ? 'king' : S0.draw === 'tie' || /อะเส|ขื่อ/.test(S0.name) ? 'tie' : 'truss'; };
  for (const [o, k] of order(steel.children.filter((q) => q.userData.type), (q) => [q.position.x, -q.position.z])) { const hy = new THREE.Box3().setFromObject(o), post = C.STEEL[o.userData.type].draw === 'post' && hy.min.y < LV.at(-1) + 1.2, s = post ? (hy.min.y > LV.at(-1) - 0.3 && T > 1 ? `col${T}` : 'col1') : hy.max.y < LV.at(-1) + 0.1 ? `beam${Math.max(1, storey(hy.max.y))}` : kind(o.userData.type); put(o, s, 'drop', k * 0.8, k * 0.8 + 0.2); }

  // งานสถาปัตย์จากภาพ 3 มิติจริง แยกตามชนิดชิ้นงาน
  const clip = (n) => { const p = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0); planes[n] = p; return p; }, planes = {}, copies = {};
  const own = (mt, name, off = 0) => (copies[`${mt.uuid}|${name}`] ||= (() => { const c = mt.clone(); c.clippingPlanes = [planes[name] || clip(name)]; if (off) Object.assign(c, { polygonOffset: true, polygonOffsetFactor: -off, polygonOffsetUnits: -off }); c.side = THREE.DoubleSide; mats.push(c); return c; })());
  const hyp = new THREE.Box3(), arch = [...three.arch.children].flatMap((o) => (['finish', 'fixture', 'cap'].includes(o.userData.part) && o.isGroup && !o.userData.keep ? [...o.children].map((c) => { c.userData.part = o.userData.part; return c; }) : [o]));
  const range = {}, grow = (n, o) => { hyp.setFromObject(o); const r = (range[n] ||= [Infinity, -Infinity]); r[0] = Math.min(r[0], hyp.min.y); r[1] = Math.max(r[1], hyp.max.y); };
  const layer = (o, stage, mt, name, off, a, b, to) => { const c = new THREE.Mesh(o.geometry, own(mt, name, off)); c.applyMatrix4(o.matrixWorld); put(c, stage, 'clip', a, b, to); all.at(-1).plane = name; grow(name, c); };
  three.arch.updateMatrixWorld(true);
  const openings = [], rest = []; let nTile = 0;
  for (const o of arch) {
    const p = o.userData.part, f = o.userData.f || 1; let mt = o.material;
    if (p === 'wall') { const wood = mt === three.mats.siding; if (wood) { put(o, `wall${f}`, 'clip', 0, 1); o.material = own(mt, `W${f}`); all.at(-1).plane = `W${f}`; grow(`W${f}`, o); continue; } layer(o, `wall${f}`, light ? M.wood : M.brick, `W${f}`, 0, 0, 1, light ? 'paint' : 'tie'); if (!light) layer(o, 'plaster', M.plaster, 'PL', 1, 0, 1); o.material = own(mt, 'PT', 2); put(o, 'paint', 'clip', 0, 1); all.at(-1).plane = 'PT'; grow('PT', o); }
    else if ((p === 'post' || p === 'column') && mt !== three.mats.wallExt) put(o, 'paint', 'show', 0.3, 1); // เสาไม้ เสาเหล็ก ไม่ฉาบปูน
    else if (p === 'post' || p === 'column') { layer(o, 'plaster', M.plaster, 'PL', 1, 0, 1); o.material = own(mt, 'PT', 2); put(o, 'paint', 'clip', 0, 1); all.at(-1).plane = 'PT'; }
    else if (p === 'roof') { o.material = Array.isArray(mt) ? mt.map((q) => own(q, 'RF')) : own(mt, 'RF'); put(o, 'tile', 'clip', 0, 0.8); all.at(-1).plane = 'RF'; grow('RF', o); }
    else if (p === 'cap') put(o, 'tile', 'drop', 0.78 + 0.2 * ((nTile++ % 40) / 40), 1);
    else if (p === 'opening') openings.push(o);
    else if (p === 'floor') { put(o, 'floor', 'show', 0.1 + rnd() * 0.5, 1); }
    else if (p === 'slab' || p === 'ramp' || p === 'stair') { const s = o.userData.rc || o.userData.top > LV.at(-1) + 1.6 ? 'beamR' : o.userData.top > LV[0] + 0.3 && T > 1 ? 'slab2' : `slab${Math.min(T, 1)}`, r = new THREE.Mesh(o.geometry, M.conc); r.applyMatrix4(o.matrixWorld); if (o.userData.timber) { put(o, 'floor', 'show', 0.2, 1); continue; } put(r, s, 'grow', 0.4, 0.9, 'floor', 0.4); put(o, 'floor', 'show', 0.4, 1); }
    else if (p === 'finish') { if (o.userData.ceil) { hyp.setFromObject(o); put(o, 'ceil', 'lift', rnd() * 0.5, 0.75); } else put(o, 'floor', 'show', 0.55 + rnd() * 0.3, 1); }
    else if (p === 'fixture') put(o, 'ceil', 'show', 0.78, 1);
    else if (p === 'rail') put(o, 'floor', 'show', 0.8, 1);
    else rest.push(o);
  }
  for (const s of ['door', 'window']) { const list = openings.filter((o) => (/door|slide/.test(o.userData.kind) ? 'door' : 'window') === s); for (const [o, k] of order(list, (q) => { hyp.setFromObject(q); return [hyp.min.x, -hyp.min.z]; })) put(o, s, 'show', k * 0.85, 1); }
  rest.forEach((o) => put(o, 'paint', 'show', 0.4, 1));
  // ไฟฟ้า
  const elec = loose(buildSystems(m, { elec: true })).children.slice(); elec.forEach((o, i) => put(o, 'elec', 'show', (0.85 * i) / elec.length, 1, 'ceil', 0.7));
  // กองวัสดุในลานที่แผนจัดซื้อแนะนำ
  const yd = yardOf(m); if (yd) { const n0 = all.length, w = yd.x1 - yd.x0, d = yd.y1 - yd.y0, at = (u, v) => [yd.x0 + w * u, yd.y0 + d * v], heap = (mt, r, h, u, v) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, h / r, 1), mt), [x, y] = at(u, v); o.position.copy(V(x, 0, y)); return o; }, R = Math.min(w / 4.2, d / 2.1, 1.1);
    const stack = (mt, u, v, a, h, b) => { const [x, y] = at(u, v), g = new THREE.Group(); g.add(box(M.wood, Math.min(a, w * 0.42), 0.1, Math.min(b, d * 0.8), x, 0.05, y), box(mt, Math.min(a, w * 0.4), h, Math.min(b, d * 0.76), x, 0.1 + h / 2, y)); return g; };
    put(heap(M.soil, R, R * 0.62, 0.26, 0.5), 'dig', 'grow', 0.1, 0.9, back, backAt); put(heap(M.sand, R * 0.9, R * 0.5, 0.74, 0.5), 'foot', 'grow', 0, 0.15, 'tie');
    put(stack(M.rebar, 0.27, 0.5, 0.7, 0.12, 5), 'foot', 'show', 0, 1, 'wall1'); put(stack(M.brick, 0.27, 0.5, 1.6, 1, 1.4), 'wall1', 'show', 0, 1, 'plaster', 0.2); put(stack(three.mats.roofTile, 0.3, 0.5, 1.5, 0.7, 1.2), 'purlin', 'show', 0, 1, 'tile', 0.7); all.slice(n0).forEach((x) => { x.prop = true; }); }
  // นั่งร้านด้านหน้าและด้านหลังระหว่างก่อ ฉาบ มุง
  { const top = Math.max(...m.roofs.map((r) => r.eaveH), LV.at(-1) + 2.4) - 0.6, L = bx[1] - bx[0], n = Math.max(2, Math.round(L / 1.8)); for (const y of [by[0] - 1.35, by[1] + 0.95]) { const g = new THREE.Group(), pipe = (x0, h0, y0, x1, h1, y1) => { const a = V(x0, h0, y0), b = V(x1, h1, y1), o = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, a.distanceTo(b), 6), M.blue); o.position.copy(a).lerp(b, 0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); g.add(o); };
    for (let i = 0; i <= n; i++) for (const q of [0, 0.7]) pipe(bx[0] + (L * i) / n, 0, y + q - 0.35, bx[0] + (L * i) / n, top, y + q - 0.35); for (let h = 1.7; h < top; h += 1.7) { for (const q of [0, 0.7]) pipe(bx[0], h, y + q - 0.35, bx[1], h, y + q - 0.35); g.add(box(M.wood, L, 0.04, 0.6, (bx[0] + bx[1]) / 2, h + 0.04, y)); } for (let i = 0; i < n; i += 2) pipe(bx[0] + (L * i) / n, 0, y - 0.35, bx[0] + (L * (i + 1)) / n, Math.min(top, 1.7), y - 0.35); put(g, `wall${T}`, 'grow', 0, 0.15, 'tile', 0.95); } }
  // เฟอร์นิเจอร์ สวน
  const furn = three.group.children.filter((o) => o.userData.interior); for (const g of furn) for (const o of [...g.children]) put(o, 'fit', 'drop', rnd() * 0.7, 0.95);
  const G = three.garden; if (G) for (const o of [...G.children]) put(o, 'garden', o.userData.kind === 'plant' ? 'grow' : 'show', o.userData.kind === 'plant' ? 0.45 + rnd() * 0.4 : 0.3, 1);
  three.group.add(root);
  return { all, planes, range, topWall: `W${T}`, plate: m.roofs.length ? Math.max(...m.roofs.map((r) => r.eaveH)) : Infinity, root, mats, dispose() { three.group.remove(root); mats.forEach((x) => x.dispose()); } };
}

// ---------- ตัวเล่น ----------
export function playBuild(three, m, { onLabel, onProgress, onEnd, onFade, speed = 1, from = 0 } = {}) {
  const cam = three.camera, keep = { pos: cam.position.clone(), fov: cam.fov, near: cam.near, target: three.controls.target.clone(), hour: three.sunTime.hour };
  const bb = new THREE.Box3().setFromObject(three.arch), c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3()), R = Math.hypot(sz.x, sz.z) / 2, H = bb.max.y; three.solids = [];
  three.group.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && o.visible && o.material !== three.mats.glass) three.solids.push(o); });
  const F = floorsOf(m)[0], main = F.c.rooms.filter((k) => !k.out && k.A > 6 && !roomIs(k.r, 'bath') && !roomIs(k.r, 'garage')).sort((a, b) => (roomIs(b.r, 'living') ? 40 : 0) + b.A - (roomIs(a.r, 'living') ? 40 : 0) - a.A)[0], inside = main && roomShot(m, F, main, three, 0);
  const A = assemble(three, m), used = new Set(A.all.filter((x) => !x.prop).map((x) => x.stage)), stages = stageList(m).filter((s) => used.has(s.id) || s.id === 'land' || s.id === 'done'), idx = Object.fromEntries(stages.map((s, i) => [s.id, i]));
  if (!used.has('truss') && !used.has('purlin') && 'tile' in idx) stages[idx.tile] = { ...stages[idx.tile], desc: 'แบบนี้ไม่มีข้อมูลโครงหลังคา จึงข้ามขั้นอเส ดั้ง และแป · มุงจากชายคาขึ้นหาสัน แล้วติดครอบสันกันน้ำ' };
  let t = 0; stages.forEach((s, i) => { s.no = i + 1; s.t = t; t += s.d; }); const total = t;
  for (const x of A.all) { if (!(x.stage in idx)) { x.w.visible = false; x.skip = true; } x.i = idx[x.stage]; if (x.to !== null) { x.j = idx[x.to] ?? (/^wall|^col|^beam|^slab|^tie/.test(x.to) ? idx.plaster ?? idx.tile : undefined); if (x.j === undefined) x.to = null; } }
  const ground = [...three.scenery.root.children, three.ground].flatMap((o) => { const l = []; o.traverse((q) => q.isMesh && l.push(q)); return l; }).filter((o) => o === three.scenery.ground || o === three.ground), soil = A.all.find((x) => x.w.userData.soil)?.o; if (soil) ground.push(soil);
  const old = ground.map((o) => { const q = o.material; const k = { q, w: q.stencilWrite, f: q.stencilFunc }; q.stencilWrite = true; q.stencilRef = 1; q.stencilFunc = THREE.NotEqualStencilFunc; q.needsUpdate = true; return k; });
  const yard = three.scenery.yard, box = new THREE.Box3(), v = new THREE.Vector3(), look = new THREE.Vector3(); cam.near = 0.1;
  const tileAt = idx.tile;
  const apply = (T) => { // สถานะของทุกชิ้น ณ เวลา T (เลื่อนไปมาได้)
    for (const x of A.all) {
      if (x.skip) continue; const s = stages[x.i], u = (T - s.t) / s.d, on = u >= x.a - 1e-6 && u >= 0, gone = x.to !== null && T >= stages[x.j].t + stages[x.j].d * x.toAt; x.w.visible = on && !gone; if (!x.w.visible) continue;
      const k = ease((u - x.a) / Math.max(0.02, x.b - x.a));
      if (x.how === 'drop') x.w.position.y = (1 - k) * 1.6; else if (x.how === 'lift') x.w.position.y = (k - 1) * 0.9; else if (x.how === 'pile') x.w.position.y = (1 - k) * 5.6;
      else if (x.how === 'grow') { if (x.y0 === null) { x.w.scale.y = 1; x.w.position.y = 0; x.w.updateMatrixWorld(true); x.y0 = box.setFromObject(x.w).min.y; } const q = Math.max(0.01, k); x.w.scale.y = q; x.w.position.y = x.y0 * (1 - q); }
    }
    for (const [n, p] of Object.entries(A.planes)) { const x = A.all.find((q) => q.plane === n && !q.skip); if (!x) continue; const s = stages[x.i], u = Math.max(0, Math.min(1, ((T - s.t) / s.d - x.a) / (x.b - x.a) / 0.94)), [lo, hi0] = A.range[n] || [0, 10], cap = n === A.topWall || n === 'PL' ? Math.max(lo + 0.5, Math.min(hi0, A.plate)) : hi0, w = tileAt === undefined ? 1 : Math.max(0, Math.min(1, (T - stages[tileAt].t) / (stages[tileAt].d * 0.6))); // ผนังเหนือหลังอเสก่อพร้อมงานหลังคา
      p.constant = lo + (cap + (hi0 - cap) * w - lo + 0.02) * u; }
    if (yard) yard.visible = 'garden' in idx && T >= stages[idx.garden].t + stages[idx.garden].d * 0.6; if (three.garden) three.garden.visible = true;
  };
  let clock = stages[Math.min(from, stages.length - 1)].t, last = performance.now(), paused = false, free = false, cur = null, done = false; const aspect = () => Math.max(1, 1.45 / cam.aspect), user = () => { free = true; };
  three.controls.addEventListener('start', user);
  const VIEW = { far: [2.5, 0.75, 0.3], high: [1.5, 1.2, 0.04], mid: [1.95, 0.62, 0.32], top: [1.65, 1.05, 0.62], eye: [1.95, 0.26, 0.36], orbit: [2.15, 0.5, 0.4] }; // ระยะ ความสูงกล้อง จุดเล็ง เทียบขนาดบ้าน
  const pose = (s, T, out) => { const u = Math.min(1, Math.max(0, (T - s.t) / s.d)); if (s.view === 'in' && inside) { const q = ease(u) * 0.6, a = inside.from, b = inside.to; out.p.set(a[0] + (b[0] - a[0]) * q, a[2] + (b[2] - a[2]) * q, -(a[1] + (b[1] - a[1]) * q)); out.l.set(inside.at[0], inside.at[2], -inside.at[1]); out.f = inside.fov; return out; }
    const [d, h, l] = VIEW[s.view] || VIEW.mid, a = -0.62 + 0.95 * (T / total) + (s.view === 'orbit' ? u * 0.5 : 0), D = R * d * aspect(); out.p.set(c.x + Math.sin(a) * D, Math.max(1.7, H * 0.25 + R * h), c.z + Math.cos(a) * D); out.l.set(c.x, H * l, c.z); out.f = 40; return out; };
  const P0 = { p: v.clone(), l: look.clone(), f: 40 }, P1 = { p: v.clone(), l: look.clone(), f: 40 };
  three.drive = () => {
    const now = performance.now(), dt = paused ? 0 : Math.min(0.25, ((now - last) / 1000) * speed); last = now; clock = Math.min(total, clock + dt);
    const s = stages.findLast((x) => clock >= x.t) || stages[0], i = stages.indexOf(s); apply(clock); if (s !== cur) { cur = s; onLabel?.(s, stages); }
    if (free) { three.controls.update(); onFade?.(0); } else {
      pose(s, clock, P1); const cutIn = i > 0 && (stages[i - 1].view === 'in') !== (s.view === 'in'), next = stages[i + 1], cutOut = next && (next.view === 'in') !== (s.view === 'in'), q = (clock - s.t) / 1.1; let f = 0;
      if (cutIn) f = Math.max(f, 1 - (clock - s.t) / 0.4); if (cutOut) f = Math.max(f, 1 - (s.t + s.d - clock) / 0.4); onFade?.(paused ? 0 : Math.max(0, f));
      if (i > 0 && !cutIn && q < 1) { pose(stages[i - 1], clock, P0); const k = ease(q); P1.p.lerpVectors(P0.p, P1.p.clone(), k); P1.l.lerpVectors(P0.l, P1.l.clone(), k); P1.f = P0.f + (P1.f - P0.f) * k; }
      cam.position.copy(P1.p); cam.lookAt(P1.l); three.controls.target.copy(P1.l); if (Math.abs(cam.fov - P1.f) > 0.01) { cam.fov = P1.f; cam.updateProjectionMatrix(); }
    }
    onProgress?.(clock / total, clock, total); if (clock >= total && !done && !paused) { if (onEnd) { done = true; finish(); onEnd(); } }
  };
  function finish() { onFade?.(0); three.controls.removeEventListener('start', user); three.drive = null; three.solids = null; ground.forEach((o, i) => { const { q, w, f } = old[i]; q.stencilWrite = w; q.stencilFunc = f; q.needsUpdate = true; }); if (yard) yard.visible = true; A.dispose(); cam.fov = keep.fov; cam.near = keep.near; cam.updateProjectionMatrix(); cam.position.copy(keep.pos); three.controls.target.copy(keep.target); three.controls.update(); }
  apply(clock);
  return { stages, total, seek(x) { clock = Math.max(0, Math.min(total, x)); }, go(i) { const s = stages[Math.max(0, Math.min(stages.length - 1, i))]; clock = s.t + 0.001; }, at: () => stages.indexOf(cur), auto() { free = false; }, get free() { return free; }, pause(x) { paused = x ?? !paused; return paused; }, get paused() { return paused; }, set speed(x) { speed = x; }, stop() { if (!done) { done = true; finish(); } } };
}
export const recordBuild = (three, m, o = {}) => recordClip(three, m, (opt) => playBuild(three, m, opt), o);
