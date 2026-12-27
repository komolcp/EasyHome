// แบบ 2 มิติของโครงสร้างและงานระบบ เป็นรายการเส้น/วง/ข้อความกลาง ใช้ร่วมกันทั้งหน้าจอ ชุดแบบ A3 และ DXF
import { pt, rx, ry, rectOf, rectPts, fmt, polyCenter, roofPolys, roofEdges } from './model.js';
import { roofSteel } from './engineering.js';
import { cat } from './catalog.js';
import { PLANTS, youngSize, ZONES, zones, gardenOf } from './garden.js';
import { FURN, interiorOf, corners, sizeOf } from './interior.js';

export const DISCIPLINES = {
  arch: 'สถาปัตย์', found: 'ฐานราก', floor: 'เสา คาน พื้น', roofbeam: 'อะเส/คานหลังคา', rafter: 'โครงหลังคาเหล็ก',
  light: 'ไฟฟ้าแสงสว่าง', power: 'เต้ารับ/ทีวี/LAN', san: 'สุขาภิบาล', hvac: 'ปรับอากาศ', garden: 'จัดสวน', interior: 'ตกแต่งภายใน',
};

const pl = (L, pts, o = {}) => ({ k: 'pl', L, pts, w: 1, c: '#222', ...o });
const ci = (L, at, r, o = {}) => ({ k: 'ci', L, at, r, w: 1, c: '#222', ...o });
const tx = (L, at, s, h = 0.2, o = {}) => ({ k: 'tx', L, at, s: String(s), h, c: '#222', anchor: 'middle', ...o });
const rot = ([x, y], a) => { const t = (a * Math.PI) / 180; return [x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t)]; };
const shift = (pts, [x, y], a = 0) => pts.map((p) => { const q = a ? rot(p, a) : p; return [q[0] + x, q[1] + y]; });
const rc = (w, h) => [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
const tag = (sel, list) => list.map((p) => ({ ...p, sel }));

function columns(m, L, o = {}) {
  if (m.storey) { const seen = new Set(); return m.structure.posts.filter((p) => { const k = pt(m, p.at).map((v) => v.toFixed(2)).join(); return !seen.has(k) && seen.add(k); }).map((p) => { const C = cat(m).COLUMNS[p.type]; return pl(L, shift(rc(C.b, C.h), pt(m, p.at)), { close: true, fill: o.fill || '#222', sel: { kind: 'post', id: p.id } }); }); }
  const { upper, ...st } = o; // upper = เฉพาะเสาที่ขึ้นไปรับหลังคา
  return m.structure.posts.filter((p) => !upper || p.top > m.floorLevel + 1).map((p) => { const C = cat(m).COLUMNS[p.type]; return pl(L, shift(rc(C.b, C.h), pt(m, p.at)), { close: true, fill: '#222', ...st, sel: { kind: 'post', id: p.id } }); });
}

function beamBand(m, b, B, L, o = {}) {
  const p = pt(m, b.a), q = pt(m, b.b), d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1e-9, n = [(-(q[1] - p[1]) / d) * (B.b / 2), ((q[0] - p[0]) / d) * (B.b / 2)];
  return pl(L, [[p[0] + n[0], p[1] + n[1]], [q[0] + n[0], q[1] + n[1]], [q[0] - n[0], q[1] - n[1]], [p[0] - n[0], p[1] - n[1]]], { close: true, ...o });
}
function beamLabel(m, b, L, off = 0.2, o = {}) {
  const p = pt(m, b.a), q = pt(m, b.b), v = Math.abs(q[1] - p[1]) > Math.abs(q[0] - p[0]);
  const c = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  return tx(L, v ? [c[0] - off, c[1]] : [c[0], c[1] + off - 0.07], b.type, 0.2, { rot: v ? 90 : 0, bold: true, ...o });
}

function foundation(m) {
  const out = [], s = m.structure, { FOOTINGS } = cat(m);
  for (const f of s.footings) {
    const F = FOOTINGS[f.type], c = pt(m, f.at);
    const g = [pl('S-FNDN', shift(F.shape, c), { close: true, fill: 'rgba(190,200,210,.25)', w: 1.4 })];
    if (s.foundation === 'pile') for (const p of F.piles) {
      const [x, y] = [c[0] + p[0], c[1] + p[1]];
      g.push(ci('S-PILE', [x, y], 0.075, { w: 0.8, c: '#555' }), pl('S-PILE', [[x - 0.12, y], [x + 0.12, y]], { w: 0.6, c: '#555' }), pl('S-PILE', [[x, y - 0.12], [x, y + 0.12]], { w: 0.6, c: '#555' }));
    }
    g.push(tx('S-TEXT', [c[0], c[1] + F.d / 2 + 0.1], F.noCol ? f.type : `${cat(m).custom ? s.posts.find((p) => Math.hypot(pt(m, p.at)[0] - c[0], pt(m, p.at)[1] - c[1]) < 0.3)?.type ?? '-' : 'C1'},${F.alias || f.type}`, 0.22, { bold: true }));
    out.push(...tag({ kind: 'footing', id: f.id }, g));
  }
  return [...out, ...columns(m, 'S-COLS')];
}

function floorFrame(m) {
  const out = [], s = m.structure, { BEAMS } = cat(m);
  for (const p of s.panels) {
    if (p.roof || p.top > m.floorLevel + 1.6) continue;
    const r = rectOf(m, p), c = [(r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2], w = r.x1 - r.x0, h = r.y1 - r.y0;
    out.push(pl('S-SLAB', rectPts(r), { close: true, fill: p.type === 'SP' ? 'rgba(120,150,190,.10)' : 'rgba(200,170,110,.18)', w: 0.4, c: '#999' }));
    out.push(ci('S-SLAB', c, 0.2, { w: 1, fill: '#fff' }), tx('S-TEXT', [c[0], c[1] - 0.07], p.type, 0.19, { bold: true }));
    if (p.type === 'SP') {
      const a = Math.min(0.45, (p.span === 'x' ? w : h) / 2 - 0.15), d = p.span === 'x' ? [1, 0] : [0, 1], n = [d[1], d[0]];
      for (const k of [-1, 1]) out.push(pl('S-SLAB', [[c[0] + k * d[0] * 0.2, c[1] + k * d[1] * 0.2], [c[0] + k * d[0] * a, c[1] + k * d[1] * a], [c[0] + k * (d[0] * (a - 0.12) + n[0] * 0.1), c[1] + k * (d[1] * (a - 0.12) + n[1] * 0.1)]], { w: 0.9 }));
    }
  }
  for (const b of s.beams.filter((b) => b.level === 'floor')) out.push(...tag({ kind: 'beam', id: b.id }, [beamBand(m, b, BEAMS[b.type], 'S-BEAM', { fill: '#fff', w: 1 })]));
  for (const b of s.beams.filter((b) => b.level === 'floor')) out.push(...tag({ kind: 'beam', id: b.id }, [beamLabel(m, b, 'S-TEXT')]));
  return [...out, ...columns(m, 'S-COLS')];
}

function roofBeams(m) {
  const out = [], s = m.structure, { BEAMS, STEEL } = cat(m);
  for (const p of s.panels.filter((p) => p.roof || p.top > m.floorLevel + 1.6)) {
    const r = rectOf(m, p), c = [(r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2];
    out.push(pl('S-SLAB', rectPts(r), { close: true, fill: 'rgba(200,170,110,.18)', w: 0.4, c: '#999' }), ci('S-SLAB', c, 0.2, { fill: '#fff' }), tx('S-TEXT', [c[0], c[1] - 0.07], p.type, 0.19, { bold: true }));
  }
  for (const b of s.beams.filter((b) => b.level === 'roof')) out.push(...tag({ kind: 'beam', id: b.id }, [beamBand(m, b, BEAMS[b.type], 'S-BEAM', { fill: '#fff' }), beamLabel(m, b, 'S-TEXT')]));
  for (const t of s.ties) out.push(beamBand(m, t, { b: STEEL[t.type].b }, 'S-STEL', { c: '#9a3412', fill: '#fff', w: 1 }), beamLabel(m, t, 'S-TEXT', 0.17, { c: '#9a3412' }));
  for (const t of roofSteel(m)) if (STEEL[t.type].draw === 'post') out.push(tx('S-TEXT', [t.a[0] + 0.35, t.a[1] - 0.32], t.type, 0.19, { c: '#9a3412', bold: true }));
  return [...out, ...columns(m, 'S-COLS', { fill: '#fff', upper: m.raised })];
}

// ลูกศรทิศน้ำไหลและความลาดของหลังคาหนึ่งผืน
export function slopeMark(r, c) {
  const d = { '+x': [-1, 0], '-x': [1, 0], '+y': [0, -1], '-y': [0, 1] }[r.rise], n = [-d[1], d[0]], a = 0.45, t = [c[0] + d[0] * a, c[1] + d[1] * a];
  return [pl('S-TEXT', [[c[0] - d[0] * a, c[1] - d[1] * a], t], { w: 1.6 }),
    pl('S-TEXT', [[t[0] - d[0] * 0.2 + n[0] * 0.1, t[1] - d[1] * 0.2 + n[1] * 0.1], t, [t[0] - d[0] * 0.2 - n[0] * 0.1, t[1] - d[1] * 0.2 - n[1] * 0.1]], { w: 1.6 }),
    tx('S-TEXT', d[0] ? [c[0], c[1] + 0.15] : [c[0] + 0.62, c[1] - 0.07], `ลาด ${r.pitch}°`, 0.22, { bold: true })];
}
function rafterPlan(m) {
  const out = [], { STEEL } = cat(m);
  for (const r of m.roofs) {
    const ps = roofPolys(m, r);
    if (!r.split) for (const q of ps) out.push(pl('S-STEL', q, { close: true, w: 0.6, dash: '8 4', c: '#777' }));
    if (r.pieces) { if (ps[0]) { const c = polyCenter(ps[0]), i = r.rise[1] === 'x' ? 1 : 0; if ([...m.grids.x, ...m.grids.y].some((g) => m.grids[i ? 'y' : 'x'].includes(g) && Math.abs(g.pos - c[i]) < 0.5)) c[i] -= 1.2; out.push(...slopeMark(r, c)); } continue; }
    const b = rectOf(m, r);
    const c = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2 + (r.rise.endsWith('y') ? 0 : 0.9)], d = { '+x': [-1, 0], '-x': [1, 0], '+y': [0, -1], '-y': [0, 1] }[r.rise], n = [-d[1], d[0]], a = r.rise.endsWith('y') ? 0.35 : 0.7;
    const tip = [c[0] + d[0] * a, c[1] + d[1] * a];
    out.push(pl('S-TEXT', [[c[0] - d[0] * a, c[1] - d[1] * a], tip], { w: 1.2 }), pl('S-TEXT', [[tip[0] - d[0] * 0.2 + n[0] * 0.1, tip[1] - d[1] * 0.2 + n[1] * 0.1], tip, [tip[0] - d[0] * 0.2 - n[0] * 0.1, tip[1] - d[1] * 0.2 - n[1] * 0.1]], { w: 1.2 }));
    out.push(tx('S-TEXT', [c[0] + (r.rise.endsWith('y') ? 0.9 : 0), c[1] + (r.rise.endsWith('y') ? -0.07 : 0.15)], `SLOPE ${r.pitch}°`, 0.2));
  }
  if (m.roofs.some((r) => r.split)) for (const e of roofEdges(m)) if (m.roofs.find((r) => r.id === e.r).split) out.push(pl('S-STEL', [e.a, e.b], { w: 0.6, dash: '8 4', c: '#777' }));
  for (const t of roofSteel(m)) {
    const D = STEEL[t.type].draw;
    if (D === 'tie' || D === 'post') continue;
    out.push(pl('S-STEL', [t.a.slice(0, 2), t.b.slice(0, 2)], { w: D === 'main' ? 2.6 : 0.9, c: D === 'main' ? '#7c2d12' : '#b45309' }));
  }
  return [...out, ...columns(m, 'S-COLS', { upper: m.raised })];
}

// ---------- สัญลักษณ์ไฟฟ้าตาม EE-01 ----------
function symbol(d, at, D = {}) {
  const L = DEV_LAYER(d.t), o = { w: 1.2 };
  if (d.t === 'down') return [ci(L, at, 0.11, o), pl(L, shift([[-0.17, 0], [0.17, 0]], at), o), pl(L, shift([[0, -0.17], [0, 0.17]], at), o)];
  if (d.t === 'batten') return [pl(L, shift(rc(1.2, 0.08), at, d.rot || 0), { ...o, close: true, fill: '#fff' }), ci(L, at, 0.1, { ...o, fill: '#fff' })];
  if (d.t === 'wall') {
    const v = d.dir || [0, 1], c = [at[0] + v[0] * 0.38, at[1] + v[1] * 0.38], r = 0.12, k = r * 0.7;
    const n = [v[1], v[0]], s = [at[0] + v[0] * 0.14, at[1] + v[1] * 0.14];
    return [pl(L, [at, [at[0] + v[0] * 0.26, at[1] + v[1] * 0.26]], o), pl(L, [[s[0] - n[0] * 0.12, s[1] - n[1] * 0.12], [s[0] + n[0] * 0.12, s[1] + n[1] * 0.12]], o), ci(L, c, r, o), pl(L, shift([[-k, -k], [k, k]], c), o), pl(L, shift([[-k, k], [k, -k]], c), o)];
  }
  if (d.t === 'sw') return Array.from({ length: d.n || 1 }, (_, i) => ci(L, [at[0] + (i - ((d.n || 1) - 1) / 2) * 0.17, at[1]], 0.065, { ...o, fill: '#222' }));
  if (d.t === 'photo') return [ci(L, at, 0.11, o), tx(L, [at[0], at[1] - 0.06], 'P', 0.16, { bold: true })];
  if (d.t === 'cu') return [pl(L, shift(rc(0.2, 0.4), at), { ...o, close: true, fill: '#fff' }), pl(L, shift([[-0.1, -0.2], [0.1, 0.2], [-0.1, 0.2]], at), { ...o, close: true, fill: '#222' }), tx(L, [at[0] + 0.38, at[1] - 0.1], D[d.t]?.sym || 'CU', 0.24, { bold: true })];
  if (d.t === 'rb') return [pl(L, shift(rc(0.18, 0.36), at), { ...o, close: true, fill: '#fff' }), tx(L, [at[0] + 0.38, at[1] - 0.1], 'RB', 0.24, { bold: true })];
  if (d.t === 'outlet' || d.t === 'wp') return [ci(L, at, 0.12, { ...o, fill: '#fff' }), pl(L, shift([[-0.12, 0.035], [0.12, 0.035]], at), o), pl(L, shift([[-0.12, -0.035], [0.12, -0.035]], at), o), ...(d.t === 'wp' ? [tx(L, [at[0], at[1] + 0.17], 'WP +1.30', 0.16, { bold: true })] : [])];
  if (d.t === 'rj') return [ci(L, at, 0.12, { ...o, fill: '#fff' }), tx(L, [at[0], at[1] - 0.06], 'C', 0.17, { bold: true })];
  if (d.t === 'tv') return [ci(L, at, 0.12, { ...o, fill: '#fff' }), ci(L, at, 0.04, { ...o, fill: '#222' })];
  if (d.t === 'tvbox') return [pl(L, shift(rc(0.2, 0.36), at), { ...o, close: true, fill: '#fff' }), pl(L, shift([[-0.1, -0.18], [0.1, 0.18]], at), o), pl(L, shift([[0.1, -0.18], [-0.1, 0.18]], at), o), tx(L, [at[0] - 0.55, at[1] - 0.06], 'TV BOX', 0.17)];
  if (d.t === 'wh') return [ci(L, at, 0.15, { ...o, fill: '#fff' }), tx(L, [at[0], at[1] - 0.06], 'J', 0.18, { bold: true }), tx(L, [at[0] + 0.35, at[1] - 0.06], 'WH', 0.18, { bold: true })];
  return [ci(L, at, 0.1, o)];
}
const LIGHTS = new Set(['down', 'batten', 'wall', 'sw', 'photo']);
const DEV_LAYER = (t) => (LIGHTS.has(t) ? 'E-LITE' : 'E-POWR');
const symAt = (m, d) => { const p = pt(m, d.at); return d.t === 'wall' && d.dir ? [p[0] + d.dir[0] * 0.38, p[1] + d.dir[1] * 0.38] : p; };

// เส้นโค้งสายไฟแบบแบบไฟฟ้า
function arcWire(a, b, bend = 0.18) {
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, c = [mx - (b[1] - a[1]) * bend, my + (b[0] - a[0]) * bend], out = [];
  for (let i = 0; i <= 12; i++) { const t = i / 12, u = 1 - t; out.push([u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]); }
  return out;
}
const CKT_COLOR = { F1: '#333', F2: '#1769c2', F3: '#b91c1c', F4: '#b45309', 1: '#333', 2: '#1769c2', 3: '#b91c1c', 4: '#b45309', TV: '#8a4fbf', LAN: '#1f8a4c' };

function electrical(m, power) {
  const out = [], lights = new Set(cat(m).lightCkts || [cat(m).lightCkt]), by = Object.fromEntries(m.elec.devices.map((d) => [d.id, d]));
  for (const [a, b, ckt] of m.elec.links) {
    const A = by[a], B = by[b]; if (!A || !B || lights.has(ckt) === power) continue;
    const p = symAt(m, A), q = symAt(m, B), home = A.t === 'cu' || B.t === 'cu';
    if (lights.has(ckt)) out.push(pl('E-LITE', arcWire(p, q), { w: 1.1, c: CKT_COLOR.F1, dash: home ? '6 4' : '' }));
    else out.push(pl('E-POWR', Math.abs(p[0] - q[0]) < 0.15 || Math.abs(p[1] - q[1]) < 0.15 ? [p, q] : [p, [p[0], q[1]], q], { w: 1.2, c: CKT_COLOR[ckt] || '#333', dash: ckt === 'TV' || ckt === 'LAN' ? '5 3' : '' }));
  }
  for (const d of m.elec.devices) {
    const isL = LIGHTS.has(d.t), both = d.t === 'cu' || d.t === 'rb';
    if (!both && isL === power) continue;
    const at = pt(m, d.at), s = symbol(d, at, cat(m).DEVICES), c = symAt(m, d);
    if (d.sw) s.push(tx(DEV_LAYER(d.t), [c[0] + 0.2, c[1] - 0.25], d.sw, 0.17, { c: '#b45309', bold: true }));
    if (d.ckt) s.push(tx(DEV_LAYER(d.t), [c[0] + 0.24, c[1] - 0.22], d.ckt, 0.13, { c: CKT_COLOR[d.ckt] || '#333' }));
    s.push(ci('HIT', c, 0.22, { hit: true }));
    out.push(...tag({ kind: 'device', id: d.id }, s));
  }
  return out;
}

// ---------- สุขาภิบาล ----------
const LP = { CW: 'P-WATR', S: 'P-SANR', W: 'P-SANR', K: 'P-SANR', V: 'P-VENT', R: 'P-STRM', D: 'P-STRM' };
function sanitaryPlan(m, { site = true } = {}) {
  const out = [], s = m.sanitary, { PIPES } = cat(m);
  if (site) out.push(...siteLines(m));
  for (const g of s.gutters) {
    const p = g.pts.map((q) => pt(m, q));
    for (const k of [-1, 1]) out.push(pl('P-STRM', offsetLine(p, (k * g.w) / 2), { w: 1, c: '#0b8f9c' }));
    out.push(tx('P-STRM', [(p[0][0] + p[1][0]) / 2, p[0][1] - 0.06], 'รางระบายน้ำ ค.ส.ล. 0.30 ม. ลาด 1:200', 0.15, { c: '#0b5f68' }));
  }
  for (const p of s.pipes) {
    if (p.riser) { const c = pt(m, p.pts[0]); out.push(ci(LP[p.t], c, 0.06, { c: PIPES[p.t].color, fill: '#fff', w: 1.6 })); continue; } // ท่อดิ่ง
    const P = PIPES[p.t], q = p.pts.map((x) => pt(m, x)), big = /^4|0\.20|^3"/.test(p.size);
    out.push(pl(LP[p.t], q, { c: P.color, dash: P.dash, w: big ? 2.2 : 1.4 }));
    let best = 0, bi = 1;
    for (let i = 1; i < q.length; i++) { const L = Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]); if (L > best) { best = L; bi = i; } }
    if (best > 0.9) {
      const a = q[bi - 1], b = q[bi], v = Math.abs(b[1] - a[1]) > Math.abs(b[0] - a[0]);
      out.push(tx(LP[p.t], v ? [(a[0] + b[0]) / 2 - 0.08, (a[1] + b[1]) / 2] : [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 0.07], `${p.size} ${p.t}`, 0.15, { rot: v ? 90 : 0, c: P.color, bold: true }));
      if (p.t === 'D') out.push(...arrow(LP.D, a, b, P.color));
    }
  }
  for (const e of s.equipment) {
    const c = pt(m, e.at), L = 'P-FIXT', g = [], lab = (s2, dy = -0.35, h = 0.16) => g.push(tx(L, [c[0], c[1] + dy], s2, h, { bold: true }));
    if (e.t === 'tank') { g.push(ci(L, c, e.d / 2, { fill: 'rgba(23,105,194,.15)', w: 1.4 }), ci(L, c, 0.2)); lab('ถังเก็บน้ำ 1 ลบ.ม.', 0.56); }
    else if (e.t === 'septic') { g.push(ci(L, c, e.d / 2, { fill: 'rgba(122,59,18,.15)', w: 1.4 }), ci(L, c, 0.2)); lab('ถังบำบัด', -0.06); }
    else if (e.t === 'pump') { g.push(pl(L, shift(rc(e.w, e.l), c), { close: true, fill: 'rgba(23,105,194,.25)' })); lab('BP.', -0.06); }
    else if (e.t === 'box') { g.push(pl(L, shift(rc(e.w, e.l), c), { close: true, fill: 'rgba(184,134,11,.3)' })); lab('ถังดักไขมัน 30 ล.', -0.5); }
    else if (e.t === 'mh') g.push(pl(L, shift(rc(0.4, 0.4), c), { close: true, fill: '#fff', w: 1.3 }), pl(L, shift([[-0.2, -0.2], [0.2, 0.2]], c), { w: 0.7 }), pl(L, shift([[-0.2, 0.2], [0.2, -0.2]], c), { w: 0.7 }));
    else if (e.t === 'meter') { g.push(ci(L, c, 0.17, { fill: '#fff' })); lab('M', -0.06); }
    else if (e.t === 'fd') { g.push(pl(L, shift(rc(0.16, 0.16), c), { close: true, fill: '#fff' }), ci(L, c, 0.05)); lab(e.id === 'rd' ? 'RD+RL 3"' : 'FD', 0.14, 0.13); }
    else if (e.t === 'fco') { g.push(ci(L, c, 0.08, { fill: '#fff' }), pl(L, shift([[0, -0.12], [0, 0.12]], c))); lab('FCO', -0.25, 0.12); }
    else if (e.t === 'wc') g.push(...turn(e, c, pl(L, shift(rc(0.5, 0.2), [c[0], c[1] + 0.28]), { close: true, fill: '#fff' }), pl(L, shift(Array.from({ length: 20 }, (_, i) => [0.19 * Math.cos((i * Math.PI) / 10), 0.28 * Math.sin((i * Math.PI) / 10)]), [c[0], c[1] - 0.06]), { close: true, fill: '#fff' })));
    else if (e.t === 'lav') g.push(...turn(e, c, pl(L, shift(rc(0.5, 0.42), c), { close: true, fill: '#fff' }), ci(L, c, 0.13)));
    else if (e.t === 'sink') g.push(pl(L, shift(rc(0.45, 0.8), c), { close: true, fill: '#fff' }), pl(L, shift(rc(0.33, 0.35), [c[0], c[1] + 0.17]), { close: true }));
    else if (e.t === 'sh') { g.push(ci(L, c, 0.07, { fill: '#222' })); lab('SH', -0.2, 0.13); }
    else if (e.t === 'tap') { g.push(pl(L, shift([[-0.07, -0.07], [0.07, 0.07]], c), { w: 1.6 }), pl(L, shift([[-0.07, 0.07], [0.07, -0.07]], c), { w: 1.6 })); lab('C.', 0.1, 0.13); }
    out.push(...g);
  }
  return out;
}
// หมุนสัญลักษณ์สุขภัณฑ์รอบจุดติดตั้ง
const turn = (e, c, ...list) => (e.rot ? list.map((p) => (p.pts ? { ...p, pts: p.pts.map((q) => { const v = rot([q[0] - c[0], q[1] - c[1]], e.rot); return [v[0] + c[0], v[1] + c[1]]; }) } : p)) : list);
function offsetLine(p, d) {
  return p.map((q, i) => {
    const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)];
    const seg = (u, v) => { const L = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1; return [-(v[1] - u[1]) / L, (v[0] - u[0]) / L]; };
    if (i === 0 || i === p.length - 1) { const n = seg(a, b); return [q[0] + n[0] * d, q[1] + n[1] * d]; }
    const n1 = seg(a, q), n2 = seg(q, b); return [q[0] + (n1[0] + n2[0]) * d, q[1] + (n1[1] + n2[1]) * d];
  });
}
function arrow(L, a, b, c) {
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / d, (b[1] - a[1]) / d], t = [a[0] + (b[0] - a[0]) * 0.6, a[1] + (b[1] - a[1]) * 0.6];
  return [pl(L, [[t[0] - u[0] * 0.25 - u[1] * 0.1, t[1] - u[1] * 0.25 + u[0] * 0.1], t, [t[0] - u[0] * 0.25 + u[1] * 0.1, t[1] - u[1] * 0.25 - u[0] * 0.1]], { c, w: 1.6 })];
}
function siteLines(m) {
  const S = m.site, c = [[S.x0, S.y0], [S.x1, S.y0], [S.x1, S.y1], [S.x0, S.y1]];
  return [pl('C-PROP', c, { close: true, dash: '18 4 3 4', w: 1.8, c: '#b91c1c' }), ...c.map((p) => ci('C-PROP', p, 0.12, { c: '#b91c1c', fill: '#fff' }))];
}

function hvacPlan(m) {
  const out = [], L = 'M-HVAC';
  for (const l of m.hvac.lines) {
    const p = l.pts.map((q) => pt(m, q));
    if (l.t === 'ref') out.push(pl(L, p, { c: '#1769c2', dash: '6 3', w: 1.4 }));
    else for (const k of [-1, 1]) out.push(pl(L, offsetLine(p, k * 0.08), { c: '#555' }));
    if (l.size) out.push(tx(L, [p.at(-1)[0] + 0.45, p.at(-1)[1] - 0.06], `EAG ${l.size}`, 0.14));
  }
  for (const u of m.hvac.units) {
    const c = pt(m, u.at), g = [];
    if (u.t === 'cassette') g.push(pl(L, shift(rc(0.8, 0.8), c), { close: true, fill: '#fff', w: 1.4 }), pl(L, shift(rc(0.5, 0.5), c), { close: true }));
    else if (u.t === 'wall') g.push(pl(L, shift(rc(1.0, 0.22), c, u.rot || 0), { close: true, fill: '#fff', w: 1.4 }));
    else if (u.t === 'cdu') g.push(pl(L, shift(rc(0.34, 0.82), c), { close: true, fill: '#dbe4ec', w: 1.4 }), ci(L, c, 0.14));
    else g.push(pl(L, shift(rc(0.3, 0.3), c), { close: true, fill: '#fff' }), pl(L, shift([[-0.15, -0.15], [0.15, 0.15]], c)), pl(L, shift([[-0.15, 0.15], [0.15, -0.15]], c)));
    const off = u.t === 'cassette' ? -0.68 : u.t === 'cdu' ? 0 : -0.42; // ชื่อใต้เครื่อง
    g.push(tx(L, u.t === 'cdu' ? [c[0] + 0.65, c[1] - 0.06] : [c[0], c[1] + off], `${u.name}${u.text ? ' · ' + u.text : ''}`, 0.16, { bold: true }));
    out.push(...g);
  }
  return out;
}

// เส้นระยะแนวนอน/แนวตั้ง
export function dim(a, b, text, o = {}) {
  const v = Math.abs(b[1] - a[1]) > Math.abs(b[0] - a[0]), s = o.tick || 0.1, L = 'A-DIMS', h = o.h || 0.2;
  const t = (p) => pl(L, [[p[0] - s, p[1] - s], [p[0] + s, p[1] + s]], { w: 1.4 });
  const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  return [pl(L, [a, b], { w: 0.8, c: '#555' }), t(a), t(b), tx(L, v ? [mid[0] - h * 0.45, mid[1]] : [mid[0], mid[1] + h * 0.45], text ?? fmt(Math.hypot(b[0] - a[0], b[1] - a[1])), h, { rot: v ? 90 : 0 })];
}

export function sitePlan(m) {
  const S = m.site, out = siteLines(m), gx = m.grids.x.map((g) => g.pos), gy = m.grids.y.map((g) => g.pos);
  const ex = [Math.min(...gx) - 0.1, Math.max(...gx) + 1.1], ey = [Math.min(...gy) - 0.7, Math.max(...gy) + 1.5];
  out.push(...dim([S.x0, S.y1 + 0.7], [S.x1, S.y1 + 0.7], `${fmt(S.x1 - S.x0)} (กว้างที่ดิน)`), ...dim([S.x0 - 0.7, S.y0], [S.x0 - 0.7, S.y1], `${fmt(S.y1 - S.y0)} (ลึกที่ดิน)`));
  const ym = (gy[0] + gy.at(-1)) / 2 + 1.9, xm = gx[0] + 2.2;
  out.push(...dim([S.x0, ym], [ex[0], ym]), ...dim([ex[1], ym], [S.x1, ym]), ...dim([xm, S.y0], [xm, ey[0]]), ...dim([xm, ey[1]], [xm, S.y1]));
  // ทิศเหนือ
  const t = (-S.north * Math.PI) / 180, c = [S.x1 + 1.6, S.y1 - 1], u = [Math.sin(t), Math.cos(t)], n = [u[1], -u[0]];
  out.push(ci('C-PROP', c, 0.6), pl('C-PROP', [[c[0] - u[0] * 0.55 + n[0] * 0.22, c[1] - u[1] * 0.55 + n[1] * 0.22], [c[0] + u[0] * 0.55, c[1] + u[1] * 0.55], [c[0] - u[0] * 0.55 - n[0] * 0.22, c[1] - u[1] * 0.55 - n[1] * 0.22], [c[0] - u[0] * 0.3, c[1] - u[1] * 0.3]], { close: true, fill: '#222' }), tx('C-PROP', [c[0] + u[0] * 0.85, c[1] + u[1] * 0.85 - 0.12], 'น.', 0.3, { bold: true }));
  return out;
}

// ---------- จัดสวน ----------
const hex = (c) => `#${c.toString(16).padStart(6, '0')}`;
export function gardenPlan(m, { site = true } = {}) {
  const g = gardenOf(m), Z = zones(m, g.style), out = site ? siteLines(m) : [];
  for (let j = 0; j < Z.ny; j++) for (let i = 0; i < Z.nx; ) { const k = Z.cell[j * Z.nx + i]; let e = i; while (e + 1 < Z.nx && Z.cell[j * Z.nx + e + 1] === k) e++; if (ZONES[k]) { const x0 = Z.S.x0 + i * 0.25, x1 = Z.S.x0 + (e + 1) * 0.25, y0 = Z.S.y0 + j * 0.25, y1 = y0 + 0.25; out.push(pl('L-ZONE', [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], { close: true, w: 0, c: 'none', fill: hex(ZONES[k][1]) + '55' })); } i = e + 1; }
  const n = {};
  for (const p of g.plants) {
    const P = PLANTS[p.t]; if (!P) continue; n[p.t] = (n[p.t] || 0) + 1; const c = p.at, big = P.kind === 'tree' || P.kind === 'palm' || P.kind === 'clump', r = big ? P.d / 2 : P.kind === 'hedge' ? 0.22 : P.d / 2;
    const ry = big ? youngSize(P).d / 2 : r; // ทรงพุ่มราว 3 ปี (ตรงกับภาพ 3 มิติ) · เส้นประ = ทรงพุ่มโตเต็มที่ ใช้เผื่อระยะ
    const s = [ci('L-PLNT', c, ry, { w: big ? 1.2 : 0.8, c: '#2f6b2a', fill: hex(P.leaf) + (big ? '66' : '99') })];
    if (big) s.push(ci('L-PLNT', c, r, { w: 0.6, c: '#7fa37a', dash: '5 4' }), ci('L-PLNT', c, 0.08, { fill: '#6b4f37', c: '#6b4f37' }), tx('L-TEXT', [c[0], c[1] - ry - 0.25], P.name, 0.22, { bold: true, c: '#234d1f' }));
    s.push(ci('HIT', c, Math.max(0.3, Math.min(r, 0.8)), { hit: true }));
    out.push(...tag({ kind: 'plant', id: p.id }, s));
  }
  return out;
}

// ---------- ตกแต่งภายใน ----------
const SHORT = { bed6: 'เตียง 6 ฟุต', bed5: 'เตียง 5 ฟุต', bed35: 'เตียง 3.5 ฟุต', night: '', wardrobe: 'ตู้เสื้อผ้า', dresser: 'โต๊ะแป้ง', desk: 'โต๊ะทำงาน', sofa3: 'โซฟา', sofa2: 'โซฟา', coffee: '', tv: 'ทีวี', dining4: '', dining6: '', counter: 'เคาน์เตอร์ครัว', fridge: 'ตู้เย็น', washer: 'เครื่องซักผ้า', wc: '', lav: '', shower: 'อาบน้ำ', altar: 'หิ้งพระ' };
export function interiorPlan(m) {
  const f = m.storey || 1, out = [], c = '#7a5a3a', o = { w: 1, c };
  for (const it of interiorOf(m).items.filter((q) => (q.f || 1) === f)) {
    if (!FURN[it.t]) continue;
    const [w, d] = sizeOf(it), P = (lx, ly) => corners(it, lx, ly), s = [pl('I-FURN', P([-0.5, 0.5], [-0.5, 0.5]), { ...o, close: true, fill: '#fffaf2' })], t = it.t, at = it.at;
    const line = (a, b) => s.push(pl('I-FURN', [a, b], { ...o, w: 0.7 }));
    const sub = (lx, ly, fill) => s.push(pl('I-FURN', P(lx, ly), { ...o, w: 0.7, close: true, fill }));
    if (/^bed/.test(t)) { const n = w > 1.3 ? 2 : 1; for (let i = 0; i < n; i++) sub(n > 1 ? [-0.45 + i * 0.47, -0.05 + i * 0.47] : [-0.38, 0.38], [0.3, 0.45]); const q = P([-0.5, 0.5], [0.15, 0.15]); line(q[0], q[1]); }
    else if (/^sofa/.test(t)) { const q = P([-0.42, 0.42], [0.25, 0.25]); line(q[0], q[1]); for (const x of [-0.42, 0.42]) { const r = P([x, x], [-0.5, 0.5]); line(r[0], r[3]); } }
    else if (t === 'tv') { sub([-0.38, 0.38], [0.12, 0.25]); }
    else if (/^dining/.test(t)) { sub([-0.43, 0.43], [-0.23, 0.23], '#f3e7d6'); const n = t === 'dining6' ? 3 : 2; for (let i = 0; i < n; i++) { const x = -0.43 + (0.86 / n) * (i + 0.5); sub([x - 0.12, x + 0.12], [0.27, 0.48]); sub([x - 0.12, x + 0.12], [-0.48, -0.27]); } }
    else if (t === 'counter') { const sx = (-w / 2 + Math.min(0.55, w * 0.25)) / w, hx = (w / 2 - 0.45) / w; sub([sx - 0.3 / w, sx + 0.3 / w], [-0.3, 0.3]); const [a2, b2] = [P([hx - 0.16 / w, hx - 0.16 / w], [0, 0])[0], P([hx + 0.16 / w, hx + 0.16 / w], [0, 0])[0]]; s.push(ci('I-FURN', a2, 0.08, { ...o, w: 0.7 }), ci('I-FURN', b2, 0.1, { ...o, w: 0.7 })); }
    else if (t === 'wardrobe') { const q = P([-0.5, 0.5], [-0.5, 0.5]); line(q[0], q[2]); line(q[1], q[3]); }
    else if (t === 'wc') s.push(ci('I-FURN', P([0, 0], [-0.1, -0.1])[0], 0.17, { ...o, w: 0.7 }));
    else if (t === 'lav') s.push(ci('I-FURN', P([0, 0], [-0.05, -0.05])[0], 0.17, { ...o, w: 0.7 }));
    else if (t === 'shower') { const q = P([-0.5, 0.5], [-0.5, 0.5]); line(q[0], q[2]); }
    else if (t === 'coffee') s.push(pl('I-FURN', P([-1, 1], [-1.4, 1.4]).map((q, i, A) => q), { ...o, w: 0.5, close: true, dash: '4 3' }));
    else if (t === 'fridge' || t === 'washer') s.push(ci('I-FURN', at, Math.min(w, d) * 0.3, { ...o, w: 0.7 }));
    const label = SHORT[t]; if (label) s.push(tx('I-TEXT', [at[0], at[1] - 0.07], label, 0.16, { c: '#5a4026' }));
    out.push(...tag({ kind: 'furn', id: it.id }, s));
  }
  return out;
}

export function systemPrims(m, disc, o = {}) {
  return { interior: () => interiorPlan(m), garden: () => gardenPlan(m, o), found: () => foundation(m), floor: () => floorFrame(m), roofbeam: () => roofBeams(m), rafter: () => rafterPlan(m), light: () => electrical(m, false), power: () => electrical(m, true), san: () => sanitaryPlan(m, o), hvac: () => hvacPlan(m), site: () => sitePlan(m) }[disc]?.() || [];
}

// ---------- แปลงเป็น SVG ----------
const n3 = (v) => (+v).toFixed(3);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const NS = 'vector-effect="non-scaling-stroke"';
export function primsToSVG(prims, sel) {
  let s = '', cur = null;
  const key = (p) => (p.sel ? p.sel.kind + ':' + p.sel.id : '');
  for (const p of prims) {
    if (key(p) !== cur) {
      if (cur) s += '</g>';
      cur = key(p);
      if (cur) s += `<g data-kind="${p.sel.kind}" data-id="${esc(p.sel.id)}">`;
    }
    const on = sel && p.sel && sel.kind === p.sel.kind && sel.id === p.sel.id, c = on ? '#2f6fed' : p.c, w = on ? p.w * 1.8 : p.w;
    const st = `stroke="${c}" stroke-width="${w}" ${p.dash ? `stroke-dasharray="${p.dash}"` : ''} ${NS}`;
    if (p.sel?.kind === 'post') s += `<polygon points="${p.pts.map((q) => `${n3(q[0])},${n3(-q[1])}`).join(' ')}" fill="transparent" stroke="transparent" stroke-width="9" ${NS}/>`; // ขอบใสให้คลิกเสาเล็กได้ง่าย
    if (p.k === 'seg') s += `<path d="${p.segs.map((l) => `M${n3(l[0])},${n3(-l[1])}L${n3(l[2])},${n3(-l[3])}`).join('')}" fill="none" stroke-linecap="round" ${st}/>`;
    else if (p.hit) s += `<circle cx="${n3(p.at[0])}" cy="${n3(-p.at[1])}" r="${p.r}" fill="transparent"/>`;
    else if (p.k === 'pl') s += `<poly${p.close ? 'gon' : 'line'} points="${p.pts.map((q) => `${n3(q[0])},${n3(-q[1])}`).join(' ')}" fill="${on && p.sel.kind === 'post' ? c : p.fill || 'none'}" ${st}/>`;
    else if (p.k === 'ci') s += `<circle cx="${n3(p.at[0])}" cy="${n3(-p.at[1])}" r="${n3(p.r)}" fill="${p.fill || 'none'}" ${st}/>`;
    else s += `<text x="${n3(p.at[0])}" y="${n3(-p.at[1])}" ${p.rot ? `transform="rotate(${-p.rot} ${n3(p.at[0])} ${n3(-p.at[1])})"` : ''} text-anchor="${p.anchor}" fill="${c}"${p.halo ? ` stroke="#fff" stroke-width="${n3(p.h * 0.35)}" paint-order="stroke"` : ''} style="font-size:${p.h}px;font-family:Sarabun,Tahoma,sans-serif;font-weight:${p.bold ? 600 : 400}">${esc(p.s)}</text>`;
  }
  return s + (cur ? '</g>' : '');
}
export { columns as columnPrims, pl, ci, tx, rc, shift, polyCenter, rx, ry };
