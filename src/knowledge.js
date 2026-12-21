// คลังความรู้จากแบบ: เก็บตัวเลขสำคัญของบ้านทุกหลังที่เปิดหรือนำเข้า แล้วสรุปเป็นช่วงค่าที่ใช้จริง
// เก็บเฉพาะส่วนที่อ่านจากแบบ ไม่เก็บส่วนที่โปรแกรมเติมให้ เพื่อไม่ให้ความรู้วนกลับมาจากค่ามาตรฐานของตัวเอง
import { pt, wallInfo, levelOf, opArea } from './model.js';
import { cat } from './catalog.js';
import { context, roomIs, autoParts } from './autogen.js';

const KEY = 'home_project.knowledge', r2 = (v) => Math.round(v * 100) / 100;
const ROOMS = [['bed', 'ห้องนอน'], ['bath', 'ห้องน้ำ'], ['kitchen', 'ครัว'], ['living', 'รับแขก/พักผ่อน'], ['dining', 'ทานอาหาร'], ['garage', 'โรงจอดรถ'], ['porch', 'ระเบียง/เฉลียง']];
// ตัวชี้วัด: [ชื่อ, หน่วย, หมวดตามกรอบ 13 หมวด]
export const METRICS = {
  span: ['ระยะห่างกริด', 'ม.', 1], setback: ['ระยะร่นน้อยสุด', 'ม.', 1], col: ['หน้าตัดเสา ด้านกว้าง', 'ม.', 3], beamRatio: ['ช่วงคานต่อความลึก', 'เท่า', 4], beamH: ['ความลึกคาน', 'ม.', 4], footA: ['พื้นที่ฐานราก', 'ตร.ม.', 2],
  ...Object.fromEntries(ROOMS.map(([k, n]) => [`room_${k}`, [`พื้นที่${n}`, 'ตร.ม.', 11]])), ceiling: ['ความสูงฝ้า', 'ม.', 11], bathDrop: ['ระดับพื้นห้องน้ำต่ำกว่าในบ้าน', 'ม.', 5],
  doorW: ['ความกว้างประตูบานเปิด', 'ม.', 11], doorH: ['ความสูงประตู', 'ม.', 11], winSill: ['ขอบล่างหน้าต่าง', 'ม.', 11], winRatio: ['พื้นที่ช่องแสงต่อพื้นที่ใช้สอย', '%', 11], wallPer: ['ความยาวผนังต่อพื้นที่', 'ม./ตร.ม.', 6],
  storeyH: ['ความสูงพื้นถึงพื้นชั้น 2', 'ม.', 1], riser: ['ลูกตั้งบันไดในบ้าน', 'ซม.', 5], pitch: ['ความลาดหลังคา', 'องศา', 7], over: ['ระยะชายคา', 'ม.', 7], lightPer: ['ดวงโคมต่อ 10 ตร.ม.', 'ดวง', 8], outletPer: ['เต้ารับต่อ 10 ตร.ม.', 'จุด', 8], btu: ['แอร์ต่อพื้นที่ห้อง', 'BTU/ตร.ม.', 10],
};

export function learn(m, id = m.houseId) {
  const C = cat(m), auto = new Set(C.custom ? autoParts(C.text || '') : []), has = (p) => !auto.has(p) && (!C.custom || C.parts[p]), c = context(m), v = {}, add = (k, l) => { const q = [].concat(l).filter((x) => Number.isFinite(x) && x > 0).map(r2); if (q.length) v[k] = q.slice(0, 60); }, S = m.site, B = c.box;
  const guess = (C.ask || []).join(' '), std = /standard values/i.test(guess), scaled = /scale taken from door/i.test(guess); // ค่าที่ AI เติมหรือเทียบสเกลเอง ไม่นับเป็นความรู้
  const inR = c.rooms.filter((k) => !k.out), A = inR.reduce((s, k) => s + k.A, 0); if (!A) return null;
  for (const ax of ['x', 'y']) { const g = m.grids[ax].map((q) => q.pos); v.span = [...(v.span || []), ...g.slice(1).map((q, i) => r2(q - g[i])).filter((q) => q > 0.8)]; }
  add('setback', Math.min(B.x0 - S.x0, S.x1 - B.x1, B.y0 - S.y0, S.y1 - B.y1));
  for (const [k] of ROOMS) add(`room_${k}`, c.rooms.filter((q) => (k === 'porch' ? q.out : !q.out && roomIs(q.r, k))).map((q) => q.A));
  if (!std) add('ceiling', inR.map((k) => k.r.ceiling)); if (!std) add('bathDrop', inR.filter((k) => roomIs(k.r, 'bath')).map((k) => levelOf(m, k.r.f) - k.r.level)); if (m.upper?.length) { add('storeyH', m.upper[0].level - m.floorLevel); add('riser', (m.stairs || []).filter((s) => s.h1 > m.floorLevel + 0.5).map((s) => ((s.h1 - s.h0) / s.n) * 100)); }
  const T = new Map(m.openings.map((o) => [o.tag, o])); // ชนิดละครั้ง ไม่ให้บ้านที่มีหน้าต่างมากมีน้ำหนักเกิน
  if (!scaled) add('doorW', [...T.values()].filter((o) => o.kind === 'door').map((o) => o.w)); if (!std) add('doorH', [...T.values()].filter((o) => o.kind === 'door').map((o) => o.h)); if (!std) add('winSill', [...T.values()].filter((o) => o.kind === 'window').map((o) => o.sill));
  add('winRatio', (100 * m.openings.filter((o) => o.kind === 'window' || o.glass).reduce((s, o) => s + opArea(o), 0)) / A); add('wallPer', m.walls.reduce((s, w) => s + wallInfo(m, w).L, 0) / A);
  if (has('roof') && m.roofs.length) { add('pitch', [...new Set(m.roofs.map((r) => r.pitch))]); }
  if (has('struct') && m.structure.posts.length) {
    const s = m.structure; add('col', [...new Set(s.posts.map((p) => p.type))].map((k) => C.COLUMNS[k]?.b)); add('footA', [...new Set(s.footings.map((p) => p.type))].map((k) => C.FOOTINGS[k] && C.FOOTINGS[k].w * C.FOOTINGS[k].d));
    const R = {}; for (const b of s.beams) { const F = C.BEAMS[b.type], p = pt(m, b.a), q = pt(m, b.b), L = Math.hypot(p[0] - q[0], p[1] - q[1]); if (F && b.level === 'floor') R[b.type] = Math.max(R[b.type] || 0, L / F.h); } add('beamRatio', Object.values(R)); add('beamH', Object.keys(R).map((k) => C.BEAMS[k].h));
  }
  if (has('elec') && m.elec.devices.length) { const n = (t) => m.elec.devices.filter((d) => t.includes(d.t)).reduce((s, d) => s + (d.n || 1), 0); add('lightPer', (10 * n(['down', 'batten', 'wall'])) / A); add('outletPer', (10 * n(['outlet', 'wp'])) / A); }
  if (has('elec')) for (const u of m.hvac?.units || []) { const b = +((u.text || '').match(/([\d,]+)\s*BTU/)?.[1] || '0').replace(/,/g, ''), k = c.rooms.find((q) => (q.r.f || 1) === (u.f || 1) && q.x0 - 0.2 < pt(m, u.at)[0] && q.x1 + 0.2 > pt(m, u.at)[0] && q.y0 - 0.2 < pt(m, u.at)[1] && q.y1 + 0.2 > pt(m, u.at)[1]); if (b && k) v.btu = [...(v.btu || []), Math.round(b / k.A)]; }
  return { id, name: m.name, at: new Date().toISOString().slice(0, 10), area: r2(A), rooms: m.rooms.map((r) => r.name).slice(0, 40), parts: ['arch', 'roof', 'struct', 'elec', 'san'].filter((p) => p === 'arch' || has(p)), v };
}

// ---------- เก็บ ----------
const okRec = (r) => r && typeof r === 'object' && typeof r.id === 'string' && /^[\w-]{1,40}$/.test(r.id) && r.v && typeof r.v === 'object';
function cleanRec(r) { // ข้อมูลอาจมาจากไฟล์ของคนอื่น รับเฉพาะตัวเลขของตัวชี้วัดที่รู้จัก
  const v = {}; for (const k of Object.keys(METRICS)) if (Array.isArray(r.v[k])) { const l = r.v[k].filter((x) => Number.isFinite(x) && x > 0 && x < 1e5).slice(0, 60); if (l.length) v[k] = l; }
  const s = (x, n) => String(x ?? '').replace(/[<>&"]/g, ' ').slice(0, n); return { id: r.id, name: s(r.name, 80), at: s(r.at, 10), area: Number.isFinite(r.area) ? r.area : 0, rooms: (Array.isArray(r.rooms) ? r.rooms : []).slice(0, 40).map((x) => s(x, 40)), parts: (Array.isArray(r.parts) ? r.parts : []).filter((p) => /^[a-z]{3,6}$/.test(p)), v };
}
export const library = () => { try { const l = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(l) ? l.filter(okRec).map(cleanRec) : []; } catch { return []; } };
const store = (l) => { try { localStorage.setItem(KEY, JSON.stringify(l.slice(-200))); } catch { /* พื้นที่เต็ม: ใช้ได้ต่อโดยไม่เก็บ */ } };
export function remember(m, id) { if (/ตัวอย่าง/.test(m.name)) return; const r = learn(m, id); if (r) store([...library().filter((x) => x.id !== r.id), r]); }
export const forget = (id) => store(library().filter((x) => x.id !== id));
export function importLibrary(text) { const l = JSON.parse(text), a = (Array.isArray(l) ? l : l?.houses || []).filter(okRec).map(cleanRec).filter((r) => Object.keys(r.v).length); if (!a.length) throw new Error('ไม่พบข้อมูลความรู้ในไฟล์นี้'); const ids = new Set(a.map((x) => x.id)); store([...library().filter((x) => !ids.has(x.id)), ...a]); return a.length; }

// ---------- สรุปและเทียบ ----------
export function summary(lib = library()) {
  return Object.fromEntries(Object.entries(METRICS).flatMap(([k, [name, unit, no]]) => {
    const H = lib.filter((r) => r.v[k]?.length); if (!H.length) return []; const all = H.flatMap((r) => r.v[k]).sort((a, b) => a - b), q = (p) => all[Math.min(all.length - 1, Math.floor(p * all.length))];
    return [[k, { name, unit, no, houses: H.length, n: all.length, min: all[0], max: all.at(-1), mid: q(0.5) }]];
  }));
}
// ค่าของบ้านหลังนี้ที่อยู่นอกช่วงที่เคยเห็นจากบ้านอื่น (ต้องมีบ้านอื่นอย่างน้อย 2 หลัง)
export function compare(m) {
  const me = learn(m), S = summary(library().filter((r) => r.id !== m.houseId)), out = []; if (!me) return out;
  for (const [k, l] of Object.entries(me.v)) { const s = S[k]; if (!s || s.houses < 2) continue; const lo = s.min * 0.9, hi = s.max * 1.1, a = Math.min(...l), b = Math.max(...l); if (a < lo) out.push({ ...s, value: a, text: `${s.name} ${a} ${s.unit} ต่ำกว่าแบบอื่นที่เคยเห็น (${s.min}–${s.max})` }); if (b > hi) out.push({ ...s, value: b, text: `${s.name} ${b} ${s.unit} สูงกว่าแบบอื่นที่เคยเห็น (${s.min}–${s.max})` }); }
  return out;
}
