// Mini BIM: แบบจำลองอย่างง่ายสไตล์ Revit · พิกัดแปลนเป็นเมตร x ขวา y ขึ้น · z = ระดับฐานจาก ±0.00
// ผนัง เสา ช่องเปิด พื้น เก็บเป็นตัวเลขจริง ไม่ผูกกริด แก้ขนาดแล้ว BOQ คำนวณใหม่ทันที
import { storeys, storeyView, wallInfo, wallTop, wallBase, levelOf, pt, polyArea } from '../model.js';
import { cat } from '../catalog.js';

export const FORMAT = 'easyhome-bim/1';
export const r3 = (v) => Math.round(v * 1000) / 1000;
export const PATTERNS = { plain: 'เรียบ (ทาสี)', tile: 'กระเบื้องสี่เหลี่ยม', diamond: 'กระเบื้องข้าวหลามตัด', brick: 'อิฐโชว์แนว', stone: 'หินกาบ', wood: 'ไม้ระแนง / ไม้พื้น', stripe: 'วอลเปเปอร์ลายทาง' };
export const SIZES = [0.1, 0.15, 0.2, 0.3, 0.4, 0.6, 0.8];
export const fin = (color, pattern = 'plain', size = 0.3, grout = '#cfc9bf') => ({ color, pattern, size, grout });
export const WALL_FIN = () => fin('#f3f0ea');
export const COL_FIN = () => fin('#e9e6e0');
export const FLOOR_FIN = () => fin('#e8e2d6', 'tile', 0.6);
export const DEF = { wall: { t: 0.15, h: 3, len: 0 }, column: { w: 0.2, d: 0.2, h: 3 }, door: { w: 0.9, h: 2, sill: 0 }, window: { w: 1.2, h: 1.1, sill: 0.9 } };
export const KIND = { wall: 'ผนัง', column: 'เสา', opening: 'ช่องเปิด', floor: 'พื้น' };

export const blank = (name = 'โครงการใหม่') => ({ format: FORMAT, name, source: '', levels: [{ name: 'ชั้น 1', z: 0 }], walls: [], columns: [], openings: [], floors: [], trimColor: '#ffffff' });
export const ALL = (m) => [...m.walls, ...m.columns, ...m.openings, ...m.floors];
export const byId = (m, id) => ALL(m).find((e) => e.id === id);
export function kindOf(m, id) {
  if (m.walls.some((e) => e.id === id)) return 'wall';
  if (m.columns.some((e) => e.id === id)) return 'column';
  if (m.openings.some((e) => e.id === id)) return 'opening';
  if (m.floors.some((e) => e.id === id)) return 'floor';
  return null;
}
export function newId(m, p) {
  const ids = new Set(ALL(m).map((e) => e.id));
  let n = 1;
  while (ids.has(p + n)) n++;
  return p + n;
}
export const wallLen = (w) => Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
export function wallFrame(w) {
  const L = wallLen(w) || 1e-9, ux = (w.x2 - w.x1) / L, uy = (w.y2 - w.y1) / L;
  return { L, ux, uy, nx: -uy, ny: ux };
}
// ระยะจากจุดถึงแนวผนัง และตำแหน่งตามแนวผนัง (u)
export function onWallAt(w, x, y) {
  const F = wallFrame(w), u = (x - w.x1) * F.ux + (y - w.y1) * F.uy, d = (x - w.x1) * F.nx + (y - w.y1) * F.ny;
  return { u, d, F };
}

export function addWall(m, a, b, p, z) {
  const w = { id: newId(m, 'w'), x1: r3(a.x), y1: r3(a.y), x2: r3(b.x), y2: r3(b.y), t: p.t, h: p.h, z, a: WALL_FIN(), b: WALL_FIN(), trim: {} };
  m.walls.push(w);
  return w;
}
export function addOpening(m, w, kind, u, p) {
  const L = wallLen(w), W = Math.min(p.w, L - 0.05);
  const at = r3(Math.max(0.025, Math.min(L - W - 0.025, u - W / 2)));
  const o = { id: newId(m, kind === 'door' ? 'd' : 'n'), wall: w.id, kind, at, w: W, h: Math.min(p.h, w.h - p.sill - 0.05), sill: p.sill, color: kind === 'door' ? '#8a5a35' : '#ffffff', trim: false };
  m.openings.push(o);
  return o;
}
export function removeEl(m, id) {
  for (const k of ['walls', 'columns', 'openings', 'floors']) m[k] = m[k].filter((e) => e.id !== id);
  m.openings = m.openings.filter((o) => o.wall !== id);
}
// ช่องเปิดต้องอยู่ในผนังเสมอ (เรียกหลังแก้ความยาวหรือความสูงผนัง)
export function fitOpenings(m) {
  for (const o of m.openings) {
    const w = m.walls.find((q) => q.id === o.wall); if (!w) continue;
    const L = wallLen(w);
    o.w = r3(Math.max(0.3, Math.min(o.w, L - 0.05)));
    o.at = r3(Math.max(0, Math.min(o.at, L - o.w)));
    o.sill = r3(Math.max(0, Math.min(o.sill, w.h - 0.3)));
    o.h = r3(Math.max(0.2, Math.min(o.h, w.h - o.sill)));
  }
}

export function sample() {
  const m = blank('ห้องตัวอย่าง 4x5 ม.'), p = { t: 0.15, h: 2.8 };
  const c = [[0, 0], [4, 0], [4, 5], [0, 5]];
  c.forEach((q, i) => { const r = c[(i + 1) % 4]; addWall(m, { x: q[0], y: q[1] }, { x: r[0], y: r[1] }, p, 0); });
  addOpening(m, m.walls[0], 'door', 1.2, DEF.door);
  addOpening(m, m.walls[1], 'window', 2.5, DEF.window);
  addOpening(m, m.walls[2], 'window', 2, DEF.window);
  for (const [x, y] of c) m.columns.push({ id: newId(m, 'c'), x, y, w: 0.2, d: 0.2, h: 2.8, z: 0, fin: COL_FIN() });
  m.floors.push({ id: newId(m, 'f'), name: 'ห้องนั่งเล่น', z: 0, pts: c.map(([x, y]) => [x, y]), fin: FLOOR_FIN() });
  m.walls.forEach((w) => { w.trim = { base: true, top: true }; });
  return m;
}

// ---------- ถอดปริมาณ (BOQ) ----------
const finLabel = (f) => (f.pattern === 'plain' ? `สีทา ${f.color}` : `${PATTERNS[f.pattern] || f.pattern} ${Math.round(f.size * 100)} ซม. ${f.color}`);
const TILED = new Set(['tile', 'diamond']);
export function boq(m) {
  const fins = new Map(), addFin = (where, f, area) => { const k = where + '|' + finLabel(f); const e = fins.get(k) || { where, label: finLabel(f), f, area: 0 }; e.area += area; fins.set(k, e); };
  const trims = { base: 0, top: 0, rail: 0, frame: 0 };
  const walls = m.walls.map((w) => {
    const L = wallLen(w), ops = m.openings.filter((o) => o.wall === w.id);
    const open = ops.reduce((s, o) => s + o.w * Math.max(0, Math.min(o.h, w.h - o.sill)), 0), gross = L * w.h, net = Math.max(0, gross - open);
    addFin('ผนัง', w.a, net); addFin('ผนัง', w.b, net);
    const doors = ops.filter((o) => o.sill < 0.05).reduce((s, o) => s + o.w, 0), cross = ops.filter((o) => o.sill < 0.95 && o.sill + o.h > 0.9).reduce((s, o) => s + o.w, 0);
    if (w.trim?.base) trims.base += 2 * Math.max(0, L - doors);
    if (w.trim?.top) trims.top += 2 * L;
    if (w.trim?.rail) trims.rail += 2 * Math.max(0, L - cross);
    return { id: w.id, L, h: w.h, t: w.t, gross, open, net, vol: net * w.t };
  });
  for (const o of m.openings) if (o.trim) trims.frame += 2 * (2 * o.h + o.w + (o.sill > 0.05 ? o.w : 0));
  const columns = m.columns.map((c) => { addFin('เสา', c.fin, 2 * (c.w + c.d) * c.h); return { id: c.id, w: c.w, d: c.d, h: c.h, vol: c.w * c.d * c.h, form: 2 * (c.w + c.d) * c.h }; });
  const floors = m.floors.map((f) => {
    const area = polyArea(f.pts);
    addFin('พื้น', f.fin, area);
    return { id: f.id, name: f.name, area, tiles: TILED.has(f.fin.pattern) ? Math.ceil((area / (f.fin.size * f.fin.size)) * 1.05) : null };
  });
  const sum = (a, k) => a.reduce((s, r) => s + r[k], 0);
  const doors = m.openings.filter((o) => o.kind === 'door'), wins = m.openings.filter((o) => o.kind !== 'door');
  return {
    walls, wallL: sum(walls, 'L'), gross: sum(walls, 'gross'), open: sum(walls, 'open'), net: sum(walls, 'net'), wallVol: sum(walls, 'vol'),
    blocks: Math.ceil(sum(walls, 'net') * 8.33 * 1.05), // อิฐมวลเบา 20x60 ซม. ประมาณ 8.33 ก้อน/ตร.ม. เผื่อ 5%
    columns, colVol: sum(columns, 'vol'), colForm: sum(columns, 'form'),
    doors: doors.length, windows: wins.length, openArea: m.openings.reduce((s, o) => s + o.w * o.h, 0),
    floors, floorArea: sum(floors, 'area'),
    fins: [...fins.values()].filter((e) => e.area > 0.001).sort((a, b) => a.where.localeCompare(b.where) || b.area - a.area),
    trims,
  };
}

// ---------- แปลงบ้านสำเร็จรูปในคลังมาเป็นงานของตนเอง ----------
const ROOM_FIN = { wet: () => fin('#cfdde3', 'tile', 0.3, '#ffffff'), plank: () => fin('#b07a45', 'wood', 0.15), wood: () => fin('#b07a45', 'wood', 0.15), porch: () => fin('#c79b74', 'tile', 0.4), concrete: () => fin('#b9b9b4'), vinyl: () => fin('#a8825a', 'wood', 0.18) };
export function fromHouse(h, name) {
  const m = blank(name); m.source = name; m.levels = [];
  const C = cat(h)?.COLUMNS || {}, used = new Set();
  const uid = (id, p) => { let s = id || p + '1', n = 1; while (used.has(s)) s = (id || p) + '_' + ++n; used.add(s); return s; };
  for (const f of storeys(h)) {
    const v = storeyView(h, f), lv = levelOf(h, f);
    m.levels.push({ name: 'ชั้น ' + f, z: r3(f === 1 && !h.raised ? 0 : lv) });
    const ids = {};
    for (const w of v.walls.filter((q) => (q.f || 1) === f)) {
      const I = wallInfo(v, w), z = wallBase(v, w);
      let top = Math.min(wallTop(v, w, I.ax, I.ay), wallTop(v, w, I.bx, I.by));
      if (!Number.isFinite(top)) top = z + 3;
      const id = uid(w.id, 'w'); ids[w.id] = { id, z, h: Math.max(0.3, top - z) };
      m.walls.push({ id, x1: r3(I.ax), y1: r3(I.ay), x2: r3(I.bx), y2: r3(I.by), t: w.t || 0.15, h: r3(Math.max(0.3, top - z)), z: r3(z), a: WALL_FIN(), b: WALL_FIN(), trim: {} });
    }
    for (const o of v.openings) {
      const W = ids[o.wall]; if (!W) continue;
      const sill = Math.max(0, (o.sill || 0) + lv - W.z), kind = o.kind === 'window' || o.kind === 'vent' ? 'window' : 'door';
      m.openings.push({ id: uid(o.id, 'o'), wall: W.id, kind, at: r3(o.at), w: o.w, h: r3(Math.max(0.2, Math.min(o.h, W.h - sill))), sill: r3(sill), color: kind === 'door' ? '#8a5a35' : '#ffffff', trim: false });
    }
    for (const r of v.rooms.filter((q) => (q.f || 1) === f)) {
      const pts = r.poly.map((p) => pt(v, p).map(r3));
      if (pts.length >= 3 && polyArea(pts) > 0.05) m.floors.push({ id: uid('f' + (m.floors.length + 1), 'f'), name: r.name || 'พื้น', z: r3(r.level ?? lv), pts, fin: (ROOM_FIN[r.fin] || FLOOR_FIN)() });
    }
  }
  for (const p of h.structure?.posts || []) {
    const T = C[p.type] || {}, [x, y] = pt(h, p.at), z = p.base ?? 0;
    if (p.top - z > 0.3) m.columns.push({ id: uid(p.id, 'c'), x: r3(x), y: r3(y), w: T.b || 0.2, d: T.h || 0.2, h: r3(p.top - z), z: r3(z), fin: COL_FIN() });
  }
  return m;
}

// ตรวจไฟล์โครงการที่เปิดเข้ามา
export function clean(d) {
  if (!d || d.format !== FORMAT) throw new Error('ไม่ใช่ไฟล์โครงการ Mini BIM');
  const m = { ...blank(), ...d };
  for (const k of ['walls', 'columns', 'openings', 'floors']) m[k] = Array.isArray(d[k]) ? d[k] : [];
  if (!m.levels?.length) m.levels = [{ name: 'ชั้น 1', z: 0 }];
  m.walls.forEach((w) => { w.a ||= WALL_FIN(); w.b ||= WALL_FIN(); w.trim ||= {}; w.z ??= 0; });
  m.columns.forEach((c) => { c.fin ||= COL_FIN(); c.z ??= 0; });
  m.floors.forEach((f) => { f.fin ||= FLOOR_FIN(); f.z ??= 0; });
  return m;
}
