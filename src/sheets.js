// ชุดแบบก่อสร้างขนาด A3 แนวนอน (420×297 มม.) มาตราส่วนจริงเมื่อพิมพ์ที่ 100%
import { estimate } from './cost.js';
import { PLANTS, ZONES, gardenQty } from './garden.js';
import { FURN, interiorOf, sizeOf } from './interior.js';
import { pt, rectOf, wallInfo, wallTop, wallBase, roofUnderside, roofPolys, roofEdges, polyArea, polyCenter, fmt, KIND_LABEL, OUTDOOR, stairTreads, levelOf, eachStorey, rx, ry } from './model.js';
import { cat } from './catalog.js';
import { roleCount, ROLE } from './colrole.js';
import { quantities, structuralReview, permitChecks, deviceHeight, roofSteel } from './engineering.js';
import { planMarkup, siteFrame } from './plan2d.js';
import { vectorView, vectorPrims } from './vectorview.js';
import { tidyHTML } from './tidy.js';
import { primsToSVG, columnPrims, systemPrims, slopeMark, pl, ci, tx, rc, shift, dim } from './systems2d.js';
import { sunPosition, hhmm } from './sun.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const table = (head, rows, cls = '') => `<table class="${cls}"><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
// กล่องวาด: f = ขอบเขตเป็นเมตร, scale = ตัวหารมาตราส่วน
const svg = (markup, f, scale) => `<svg xmlns="http://www.w3.org/2000/svg" style="width:${(((f.x1 - f.x0) * 1000) / scale).toFixed(2)}mm;height:${(((f.y1 - f.y0) * 1000) / scale).toFixed(2)}mm" viewBox="${f.x0} ${-f.y1} ${f.x1 - f.x0} ${f.y1 - f.y0}">${markup}</svg>`;
const fig = (title, scale, body, note = '') => `<figure>${body}<figcaption><b>${title}</b><span>${scale ? `มาตราส่วน 1:${scale}` : note}</span></figcaption></figure>`;
const bars = (l) => l.map(([n, d]) => `${n}-${d >= 12 ? 'DB' : 'RB'}${d}`).join(' + ');

// ---------- แปลน ----------
const PLAN = 50; // เริ่มจากมาตราส่วนใหญ่ แล้วให้ fitSheets ลดลงเท่าที่กระดาษรับได้ ตัวอักษรจึงใหญ่ที่สุดเท่าที่ทำได้
function planFig(m, title, opts, scale = PLAN, extra) {
  const { markup, G } = planMarkup(m, { underlay: false, cad: true, ...opts }), f = { ...G.frame, y0: G.frame.y0 - ((G.frame.y1 - G.frame.y0) * 1000) / 100 > 245 ? G.frame.y0 : G.frame.y0 - 0.9 };
  const cols = !opts.disc && m.structure?.posts?.length ? columnPrims(m, 'S-COLS', m.storey ? { fill: '#000' } : { fill: '#000', upper: true }) : [];
  return fig(title, scale, svg(markup + primsToSVG([...cols, ...(extra ? extra(G) : []), ...northMark(m, [f.x1 - 0.75, f.y0 + 0.75]), ...scaleBar([f.x0 + 0.4, f.y0 + 0.35])]), f, scale));
}
// ทิศเหนือ: แกนหลังบ้าน (y+) หันไปมุมทิศ site.north วัดตามเข็มจากเหนือ
function northMark(m, c) {
  if (!m.site) return [];
  const a = ((m.site.north || 0) * Math.PI) / 180, q = (r, t) => [c[0] - r * Math.sin(a + t), c[1] + r * Math.cos(a + t)];
  return [ci('', c, 0.42, { w: 0.7, fill: '#fff' }), pl('', [q(0.55, 0), q(0.3, 2.6), c], { close: true, w: 0.5, fill: '#000' }), pl('', [q(0.55, 0), q(0.3, -2.6), c], { close: true, w: 0.5, fill: '#fff' }), tx('', [q(0.72, 0)[0], q(0.72, 0)[1] - 0.08], 'N', 0.24, { bold: true })];
}
const scaleBar = ([x, y]) => [...[[0, 1], [1, 2], [2, 5]].map(([a, b], i) => pl('', [[x + a, y], [x + b, y], [x + b, y + 0.09], [x + a, y + 0.09]], { close: true, w: 0.5, fill: i % 2 ? '#fff' : '#000' })), ...[0, 1, 2, 5].map((v) => tx('', [x + v, y + 0.16], v === 5 ? '5 ม.' : v, 0.15))];

// ผังแนวผนัง: ระยะผนังและช่องเปิดภายใน + ระยะสุทธิของห้อง (ผิวผนังถึงผิวผนัง) สำหรับวางผังหน้างาน
function wallList(m) { return m.walls.filter((w) => !w.base).map((w, i) => ({ w, n: `ผ${i + 1}`, I: wallInfo(m, w) })).filter((q) => q.I.L > 0.05); }
function setOut(m) {
  const o = [], seen = new Set(), once = (k) => !seen.has(k) && !!seen.add(k), D = { h: 0.13, tick: 0.05 }, L = wallList(m), near = (G, v) => G.reduce((a, g) => (Math.abs(g.pos - v) < Math.abs(a.pos - v) ? g : a));
  const chain = (a, b) => { const l = Math.hypot(a[0] - b[0], a[1] - b[1]); return l < 0.02 ? [] : l < 0.3 ? dim(a, b, fmt(l), { h: 0.1, tick: 0.04 }) : dim(a, b, undefined, D); };
  for (const { w, n, I } of L) {
    const v = Math.abs(I.ux) < 0.01, k = Math.abs(I.uy) < 0.01;
    if (!v && !k) { // ผนังเฉียง: เลขผนังกับความยาวตามแนวผนัง
      const s = 0.3; o.push(tx('', [I.ax + I.ux * I.L / 2 + I.nx * 0.6, I.ay + I.uy * I.L / 2 + I.ny * 0.6 - 0.045], n, 0.12, { bold: true, halo: true }), ...chain([I.ax + I.nx * s, I.ay + I.ny * s], [I.bx + I.nx * s, I.by + I.ny * s])); continue;
    }
    const at = (u, off) => [I.ax + I.ux * u + (v ? off : 0), I.ay + I.uy * u + (k ? off : 0)];
    o.push(tx('', (([x, y]) => [x, y - 0.045])(at(Math.min(0.3, I.L / 3), 0)), n, 0.12, { bold: true, halo: true }));
    if (w.kind !== 'int') continue;
    const ops = m.openings.filter((q) => q.wall === w.id && q.kind !== 'vent').sort((a, b) => a.at - b.at), off = w.t / 2 + 0.2, u = [0, ...ops.flatMap((q) => [q.at, q.at + q.w]), I.L];
    if (ops.length) for (let i = 1; i < u.length; i++) o.push(...chain(...[at(u[i - 1], off), at(u[i], off)].sort((a, b) => a[0] - b[0] || a[1] - b[1])));
    const c = v ? I.ax : I.ay, g = near(v ? m.grids.x : m.grids.y, c), d = Math.abs(c - g.pos), p = at(I.L * 0.72, 0); // ระยะเยื้องจากกริด
    if (d > 0.02) o.push(...chain(...(v ? [[Math.min(c, g.pos), p[1]], [Math.max(c, g.pos), p[1]]] : [[p[0], Math.min(c, g.pos)], [p[0], Math.max(c, g.pos)]])));
  }
  for (const r of m.rooms) {
    if (OUTDOOR.test(r.name) || /จอดรถ|บันได/.test(r.name)) continue;
    const P = r.poly.map((p) => pt(m, p)), c = polyCenter(P), hit = (p, i, s) => { // ผิวผนังแรกที่เจอเมื่อมองจากจุด p ไปตามแกน i
      let b = null; for (const { w, I } of L) { const a = [I.ax, I.ay], z = [I.bx, I.by], j = 1 - i; if (Math.abs(a[i] - z[i]) > 0.01 || p[j] < Math.min(a[j], z[j]) - 0.01 || p[j] > Math.max(a[j], z[j]) + 0.01) continue; const f = a[i] - (s * w.t) / 2; if ((f - p[i]) * s > 0 && (b === null || (f - b) * s < 0)) b = f; } return b; };
    const h = Math.min(0.55, (Math.max(...P.map((q) => q[1])) - Math.min(...P.map((q) => q[1]))) * 0.3), a = [c[0], c[1] - h], x0 = hit(a, 0, -1), x1 = hit(a, 0, 1), b = [c[0] - Math.min(0.9, (Math.max(...P.map((q) => q[0])) - Math.min(...P.map((q) => q[0]))) * 0.3), c[1]], y0 = hit(b, 1, -1), y1 = hit(b, 1, 1);
    const X = GX(m), Y = GY(m), E = { h: 0.15, tick: 0.05 };
    if (x0 !== null && x1 !== null && once(`x${fmt(x0)},${fmt(x1)}`) && x1 - x0 < X.at(-1).pos - X[0].pos + 2) o.push(...dim([x0, a[1]], [x1, a[1]], undefined, E));
    if (y0 !== null && y1 !== null && once(`y${fmt(y0)},${fmt(y1)}`) && y1 - y0 < Y.at(-1).pos - Y[0].pos + 2) o.push(...dim([b[0], y0], [b[0], y1], undefined, E));
  }
  return o;
}
// ตำแหน่งเทียบกริด เช่น 2+0.35 / B
const gridRef = (m, axis, v) => { const g = m.grids[axis].reduce((a, q) => (Math.abs(q.pos - v) < Math.abs(a.pos - v) ? q : a)), d = v - g.pos; return Math.abs(d) < 0.005 ? g.id : `${g.id}${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(3).replace(/0$/, '')}`; };
// รูปคานทั่วไป: ระยะเสริมเหล็กและตำแหน่งต่อทาบ
function beamTypical() {
  const o = [], L = 3.6, h = 0.4, c = 0.2, T = (x, y, s, e = {}) => o.push(tx('', [x, y], s, 0.055, e)), D = { h: 0.055, tick: 0.02 };
  for (const x of [0, L]) o.push(pl('', [[x - c / 2, -0.3], [x - c / 2, 0.75]], { w: 1.8 }), pl('', [[x + c / 2, -0.3], [x + c / 2, 0]], { w: 1.8 }), pl('', [[x + c / 2, h], [x + c / 2, 0.75]], { w: 1.8 }), pl('', [[x - 0.17, 0.75], [x - 0.03, 0.75], [x, 0.79], [x + 0.03, 0.71], [x + 0.06, 0.75], [x + 0.17, 0.75]], { w: 0.6 }));
  o.push(pl('', [[c / 2, 0], [L - c / 2, 0]], { w: 1.8 }), pl('', [[c / 2, h], [L - c / 2, h]], { w: 1.8 }));
  const n = L - c, S = []; for (let x = 0.05; x < n / 4; x += 0.1) S.push(x, n - x); for (let x = n / 4 + 0.05; x < (n * 3) / 4; x += 0.2) S.push(x);
  for (const x of S) o.push(pl('', [[c / 2 + x, 0.035], [c / 2 + x, h - 0.035]], { w: 0.6, c: '#1d4ed8' }));
  o.push(pl('', [[-0.07, h - 0.24], [-0.07, h - 0.045], [L + 0.07, h - 0.045], [L + 0.07, h - 0.24]], { w: 2, c: '#b91c1c' }), pl('', [[-0.07, 0.24], [-0.07, 0.045], [L + 0.07, 0.045], [L + 0.07, 0.24]], { w: 2, c: '#b91c1c' }));
  for (const [a, b] of [[c / 2, c / 2 + n / 4], [L - c / 2 - n / 4, L - c / 2]]) o.push(pl('', [[a, h - 0.075], [b, h - 0.075]], { w: 1.6, c: '#b91c1c' }), ...dim([a, h + 0.08], [b, h + 0.08], 'L/4 (เสริมพิเศษบน)', D));
  o.push(...dim([c / 2 + n / 4, h + 0.08], [L - c / 2 - n / 4, h + 0.08], 'ช่วงต่อทาบเหล็กบน (กลางช่วง)', D), ...dim([c / 2, -0.1], [c / 2 + n / 4, -0.1], 'ต่อทาบเหล็กล่างได้ (ใกล้หัวเสา)', D), ...dim([c / 2 + n / 4, -0.1], [L - c / 2 - n / 4, -0.1], 'ห้ามต่อเหล็กล่างช่วงนี้', D), ...dim([L - c / 2 - n / 4, -0.1], [L - c / 2, -0.1], 'ต่อทาบเหล็กล่างได้', D), ...dim([c / 2, -0.24], [L - c / 2, -0.24], 'ช่วงคานสุทธิ L', D));
  T(L / 2, h / 2 - 0.02, 'เหล็กปลอกตามตารางคาน (หัวคานถี่กว่ากลางช่วงเมื่อแบบระบุ) วงแรกห่างผิวเสา 0.05 ม.', { halo: true });
  return fig('รูปขยายการเสริมเหล็กคานทั่วไป', 20, svg(primsToSVG(o), { x0: -0.3, x1: L + 0.3, y0: -0.36, y1: 0.85 }, 20));
}

const cuts = (m) => cat(m).cuts(m);
function cutMarks(m) {
  const { yA, xB } = cuts(m), gx = m.grids.x.map((g) => g.pos), gy = m.grids.y.map((g) => g.pos), o = [];
  const mark = (p, d, s) => o.push(pl('', [[p[0] + d[1] * 0.3, p[1] + d[0] * 0.3], [p[0] + d[0] * 0.45, p[1] + d[1] * 0.45], [p[0] - d[1] * 0.3, p[1] - d[0] * 0.3]], { close: true, fill: '#222' }), ci('', p, 0.22, { fill: '#fff' }), tx('', [p[0], p[1] - 0.08], s, 0.24, { bold: true }));
  const xa = Math.min(...gx) - 0.75, xb = Math.max(...gx) + 1.75, ya = Math.min(...gy) - 1.3, yb = Math.max(...gy) + 1.95, e = { w: 1.4, dash: '14 4 3 4' };
  o.push(pl('', [[xa, yA], [xa + 0.5, yA]], e), pl('', [[xb - 0.5, yA], [xb, yA]], e), pl('', [[xB, ya], [xB, ya + 0.5]], e), pl('', [[xB, yb - 0.5], [xB, yb]], e));
  mark([xa, yA], [0, 1], 'A'); mark([xb, yA], [0, 1], 'A'); mark([xB, ya], [-1, 0], 'B'); mark([xB, yb], [-1, 0], 'B');
  return o;
}
// ระยะช่องเปิดตามผนังภายนอกทั้งสี่ด้าน (วัดถึงแนวกริด)
function openingDims(m) {
  const o = [], mid = (l) => (l[0].pos + l.at(-1).pos) / 2, X = GX(m), Y = GY(m), xs = { lo: [], hi: [] }, ys = { lo: [], hi: [] };
  for (const w of m.walls) {
    if (w.kind !== 'ext' || w.base) continue;
    const I = wallInfo(m, w), v = Math.abs(I.ux) < 0.01; if (!v && Math.abs(I.uy) > 0.01) continue; // ผนังเฉียงบอกระยะตามแนวผนังในผังกำหนดผนัง
    for (const p of m.openings.filter((q) => q.wall === w.id && !(q.kind === 'vent' && q.sill > 1.8))) { const f = (u) => (v ? I.ay + I.uy * u : I.ax + I.ux * u), c = v ? I.ax : I.ay, t = v ? ys : xs; t[c < mid(v ? X : Y) ? 'lo' : 'hi'].push(f(p.at), f(p.at + p.w)); }
  }
  const run = (list, G, mk) => { if (!list.length) return; const u = [...list, ...G.map((g) => g.pos)].sort((a, b) => a - b).filter((v, i, a) => !i || v - a[i - 1] > 0.02); for (let i = 1; i < u.length; i++) o.push(...mk(u[i - 1], u[i])); };
  const wb = [[], []]; for (const w of m.walls) { const I = wallInfo(m, w); wb[0].push(I.ax, I.bx); wb[1].push(I.ay, I.by); } const lim = (k, f, v) => (wb[k].length ? f(v, f(...wb[k]) + (f === Math.min ? -0.7 : 0.7)) : v); // พ้นป้ายประตูหน้าต่าง
  const D = { h: 0.17, tick: 0.06 }, inX = X, inY = m.raised ? Y : Y.slice(1);
  // ช่วงสั้นกว่า 0.20 ม.: เลื่อนตัวเลขออกนอกเส้นไม่ให้ซ้อนกัน
  const dm = (a, b, n) => { if (Math.hypot(a[0] - b[0], a[1] - b[1]) >= 0.2) return dim(a, b, undefined, D); const [l, r, t] = dim(a, b, '', D), v = a[0] === b[0], q = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; return [l, r, t, tx('A-DIMS', v ? [q[0] + n * 0.22, q[1]] : [q[0], q[1] + n * 0.28 - 0.03], fmt(v ? b[1] - a[1] : b[0] - a[0]), 0.12, { rot: v ? 90 : 0 })]; };
  const xl = lim(0, Math.min, X[0].pos - 0.4), xr = lim(0, Math.max, X.at(-1).pos + 0.75), yt = lim(1, Math.max, Y.at(-1).pos + 0.75), yb = lim(1, Math.min, Y[0].pos - 0.95);
  run(ys.lo, inY, (a, b) => dm([xl, a], [xl, b], -1));
  run(ys.hi, inY, (a, b) => dm([xr, a], [xr, b], 1));
  run(xs.hi, inX, (a, b) => dm([a, yt], [b, yt], 1));
  run(xs.lo, inX, (a, b) => dm([a, yb], [b, yb], -1));
  return o;
}
// หลังคาหลายผืนต่อกัน: แสดงสัน ตะเฆ่สัน ตะเฆ่ราง และระยะชายคา
function roofPlanPoly(m) {
  const o = [], D = { h: 0.2 }, X = GX(m), Y = GY(m);
  for (const r of m.roofs) for (const [n, P] of roofPolys(m, r).entries()) {
    o.push(pl('', P, { close: true, fill: r.rise.endsWith('x') ? '#efe3dc' : '#e7d8cf', w: r.split ? 0 : 1.6 }));
    const i = r.rise.endsWith('x') ? 1 : 0, v = P.map((p) => p[i]), lo = Math.min(...v), hi = Math.max(...v); // ลอนกระเบื้องวิ่งตามทิศลาด
    for (let q = lo + 0.25; q < hi - 0.01; q += 0.25) { const u = []; P.forEach((a, k) => { const b = P[(k + 1) % P.length]; if ((a[i] > q) !== (b[i] > q)) u.push(a[1 - i] + ((b[1 - i] - a[1 - i]) * (q - a[i])) / (b[i] - a[i])); }); if (u.length > 1) o.push(pl('', u.slice(0, 2).map((w) => (i ? [w, q] : [q, w])), { w: 0.35, c: '#c3a799' })); }
    if (!n) o.push(...slopeMark(r, polyCenter(P)));
  }
  if (m.roofs.some((r) => r.split)) for (const e of roofEdges(m)) if (m.roofs.find((r) => r.id === e.r).split) o.push(pl('', [e.a, e.b], { w: 1.6 }));
  const E = m.roofs.map((r) => rectOf(m, r)), x0 = Math.min(...E.map((b) => b.x0)), x1 = Math.max(...E.map((b) => b.x1)), y0 = Math.min(...E.map((b) => b.y0)), y1 = Math.max(...E.map((b) => b.y1));
  o.push(...dim([x0, y0 - 0.35], [X[0].pos, y0 - 0.35], undefined, D), ...dim([X.at(-1).pos, y0 - 0.35], [x1, y0 - 0.35], undefined, D), ...dim([x1 + 0.35, y0], [x1 + 0.35, Y[0].pos], undefined, D), ...dim([x1 + 0.35, Y.at(-1).pos], [x1 + 0.35, y1], undefined, D));
  return o;
}
function roofPlan(m) {
  if (m.roofs.some((r) => r.pieces)) return roofPlanPoly(m);
  const o = [], list = [...m.roofs].sort((a, b) => a.eaveH - b.eaveH);
  const D = { h: 0.2 }, X = GX(m), Y = GY(m);
  for (const p of m.porchFrames) { const R = rectOf(m, p); o.push(pl('', [[R.x0, R.y0], [R.x1, R.y0], [R.x1, R.y1], [R.x0, R.y1]], { close: true, fill: '#e2ddd3', w: 1.3 }), tx('', [(R.x0 + R.x1) / 2, R.y0 + 0.6], `หลังคา ค.ส.ล. +${fmt(p.slabTop ?? 3.55)}`, 0.22, { bold: true })); }
  // เรียงจากผืนต่ำไปสูงให้ผืนบนทับผืนล่าง
  const order = ['rf3', 'rf2', 'rf1'], key = (r) => (order.includes(r.id) ? order.indexOf(r.id) : -1);
  for (const r of list.sort((a, b) => key(a) - key(b))) {
    const R = rectOf(m, r), hx = r.rise.endsWith('x'), c = [(R.x0 + R.x1) / 2, (R.y0 + R.y1) / 2];
    o.push(pl('', [[R.x0, R.y0], [R.x1, R.y0], [R.x1, R.y1], [R.x0, R.y1]], { close: true, fill: r.id === 'rf1' ? '#dfe5ea' : '#eceff2', w: 1.5 }));
    if (hx) for (let y = R.y0 + 0.35; y < R.y1; y += 0.35) o.push(pl('', [[R.x0, y], [R.x1, y]], { w: 0.4, c: '#a9b3bc' }));
    else for (let x = R.x0 + 0.35; x < R.x1; x += 0.35) o.push(pl('', [[x, R.y0], [x, R.y1]], { w: 0.4, c: '#a9b3bc' }));
    const s = r.rise[0] === '+' ? -1 : 1, L = hx ? 1.0 : 0.35, a = hx ? [c[0] - s * L, c[1]] : [c[0], c[1] - s * L], b = hx ? [c[0] + s * L, c[1]] : [c[0], c[1] + s * L], k = 0.15;
    o.push(pl('', [a, b], { w: 2 }), pl('', hx ? [[b[0] - s * k, b[1] + k], b, [b[0] - s * k, b[1] - k]] : [[b[0] + k, b[1] - s * k], b, [b[0] - k, b[1] - s * k]], { w: 2 }), tx('', hx ? [c[0], c[1] + 0.2] : [c[0] + 1, c[1] - 0.05], `ลาด ${r.pitch}°`, 0.24, { bold: true }));
  }
  const r1 = m.roofs[0] && rectOf(m, m.roofs[0]), r2 = m.roofs[1] && rectOf(m, m.roofs[1]);
  if (r1 && r2) { const y = r1.y0 - 0.35; o.push(...dim([r1.x0, y], [X[0].pos, y], undefined, D), ...dim([X.at(-1).pos, y], [r2.x1, y], undefined, D), ...dim([r2.x1 + 0.35, r2.y0], [r2.x1 + 0.35, Y[1].pos], undefined, D), ...dim([r2.x1 + 0.35, Y.at(-1).pos], [r2.x1 + 0.35, r2.y1], undefined, D)); }
  return o;
}

// ---------- รูปด้านและรูปตัด ----------
const GY = (m) => [...m.grids.y].sort((a, b) => a.pos - b.pos), GX = (m) => [...m.grids.x].sort((a, b) => a.pos - b.pos);
function levels(m) {
  return cat(m).levels(m).filter((l) => l[1] !== undefined);
}
function viewOverlay(m, ax, flip, u0, u1) {
  const s = flip ? -1 : 1, g = (ax === 'x' ? GX(m) : GY(m)), o = [], base = -0.9;
  o.push(pl('', [[u0 - 0.3, 0], [u1 + 0.3, 0]], { w: 2 }));
  for (const q of g) o.push(pl('', [[s * q.pos, cat(m).viewTop - 0.5], [s * q.pos, base - 0.55]], { w: 0.6, dash: '10 3 2 3', c: '#888' }), ci('', [s * q.pos, base - 0.85], 0.3, { fill: '#fff' }), tx('', [s * q.pos, base - 0.95], q.id, 0.3, { bold: true }));
  for (let i = 1; i < g.length; i++) o.push(...dim([s * g[i - 1].pos, base], [s * g[i].pos, base], undefined, { h: 0.2 }));
  let last = -9; // ป้ายระดับที่ใกล้กันเลื่อนขึ้นไม่ให้ซ้อน แล้วโยงเส้นกลับมาที่ระดับจริง
  for (const [n, h] of [...levels(m)].sort((a, b) => a[1] - b[1])) {
    const x = u1 + 0.3, y = Math.max(h, last + 0.27); last = y;
    o.push(pl('', y - h > 0.01 ? [[x - 0.1, h], [x + 0.05, h], [x + 0.3, y], [x + 2.6, y]] : [[x - 0.1, h], [x + 2.6, h]], { w: 0.6, dash: '8 3 2 3' }), pl('', [[x + 0.35, y + 0.17], [x + 0.55, y + 0.17], [x + 0.45, y + 0.01]], { close: true }), tx('', [x + 0.64, y + 0.05], `${n} ${h ? '+' : '±'}${Math.abs(h * 100 - Math.round(h * 100)) > 0.01 ? h.toFixed(3) : fmt(h)}`, 0.17, { anchor: 'start' }));
  }
  return o;
}
// รูปด้านเป็นเส้นเวกเตอร์พร้อมกริดและระดับ (ใช้ร่วมกับ DXF)
function elevationPrims(m, three, from) {
  const ax = from[1] === 'y' ? 'x' : 'y', flip = from === '+y' || from === '-x', g = ax === 'x' ? GX(m) : GY(m), a = g[0].pos + (ax === 'x' ? -1.6 : -1.1), b = g.at(-1).pos + 1.7;
  if (three.stub) return [];
  return [...vectorPrims(vectorView(three, from, { u0: a, u1: b, h0: -0.1, h1: cat(m).viewTop })), ...viewOverlay(m, ax, flip, flip ? -b : a, flip ? -a : b)];
}
function sectionDraw(m, three, ax, at) {
  const from = ax === 'y' ? '-y' : '+x', u = ax === 'y' ? 'x' : 'y', g = u === 'x' ? GX(m) : GY(m), a = g[0].pos - 1.6, b = g.at(-1).pos + 1.8;
  if (three.stub) return [];
  return [...vectorPrims(vectorView(three, from, { u0: a, u1: b, h0: -0.6, h1: cat(m).viewTop }, at), true), pl('', [[a, -0.02], [b, -0.02], [b, -0.16], [a, -0.16]], { close: true, fill: 'url(#earth)', w: 0, c: 'none' }), ...viewOverlay(m, u, false, a, b), ...sectionPrims(m, ax, at)];
}
// มุมมองทั้งหมดสำหรับ DXF: รูปด้านสี่ด้านและรูปตัดสองแนว
export function drawViews(m, three) {
  const keep = { ...three.opts }, { yA, xB } = cuts(m), vt = cat(m).viewTop, box = (ax, flip) => { const g = ax === 'x' ? GX(m) : GY(m), a = g[0].pos - 2, b = g.at(-1).pos + 2; return { x0: (flip ? -b : a), x1: (flip ? -a : b) + 3.1, y0: -2.2, y1: vt }; };
  Object.assign(three.opts, { arch: 'solid', showRoof: true, cut: false, struct: false, steel: false, elec: false, san: false, hvac: false, real: false });
  try {
    three.build(m, null);
    return [['-y', 'รูปด้าน 1 (ด้านหน้า)'], ['-x', 'รูปด้าน 2 (ด้านซ้าย)'], ['+y', 'รูปด้าน 3 (ด้านหลัง)'], ['+x', 'รูปด้าน 4 (ด้านขวา)']].map(([f, title]) => ({ title, box: box(f[1] === 'y' ? 'x' : 'y', f === '+y' || f === '-x'), prims: elevationPrims(m, three, f) }))
      .concat([{ title: 'รูปตัด A-A', box: box('x'), prims: sectionDraw(m, three, 'y', yA) }, { title: 'รูปตัด B-B', box: box('y'), prims: sectionDraw(m, three, 'x', xB) }]);
  } finally { three.opts = keep; three.build(m, null); }
}
function elevation(m, three, from, title, scale = 75) {
  const ax = from[1] === 'y' ? 'x' : 'y', flip = from === '+y' || from === '-x';
  const lo = ax === 'x' ? -1.6 : -1.1, g = ax === 'x' ? GX(m) : GY(m), a = g[0].pos + lo, b = g.at(-1).pos + 1.7, vt = cat(m).viewTop;
  const u0 = flip ? -b : a, u1 = flip ? -a : b, f = { x0: u0 - 0.3, x1: u1 + 3.1, y0: -2.15, y1: vt + 0.1 };
  return fig(title, scale, svg(primsToSVG(elevationPrims(m, three, from)), f, scale));
}

export const hatchDefs = '<defs><pattern id="brick" patternUnits="userSpaceOnUse" width=".09" height=".09" patternTransform="rotate(45)"><rect width=".09" height=".09" fill="#fff"/><line x1="0" y1="0" x2="0" y2=".09" stroke="#333" stroke-width=".018"/></pattern><pattern id="conc" patternUnits="userSpaceOnUse" width=".12" height=".12"><rect width=".12" height=".12" fill="#d7d7d7"/><circle cx=".03" cy=".04" r=".011" fill="#333"/><circle cx=".09" cy=".09" r=".008" fill="#333"/></pattern><pattern id="earth" patternUnits="userSpaceOnUse" width=".2" height=".2" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2=".2" stroke="#777" stroke-width=".02"/></pattern></defs>';
export function sectionPrims(m, ax, at) { // ax = แกนที่ตั้งฉากกับแนวตัด
  const o = [], i = ax === 'y' ? 1 : 0, j = 1 - i, f0 = m.floorLevel, { SLABS, BEAMS } = cat(m);
  const solid = (u0, u1, h0, h1, fill) => u1 - u0 > 0.003 && h1 - h0 > 0.003 && o.push(pl('', [[u0, h0], [u1, h0], [u1, h1], [u0, h1]], { close: true, fill, w: 1.5 }));
  const inRect = (r) => (ax === 'y' ? at >= r.y0 && at <= r.y1 && [r.x0, r.x1] : at >= r.x0 && at <= r.x1 && [r.y0, r.y1]);
  for (const p of m.structure.panels) {
    const R = rectOf(m, p), u = inRect(R); if (!u) continue;
    const t = SLABS[p.type].t, top = (v) => (p.top2 === undefined || ax === 'x' ? p.top : p.top + ((p.top2 - p.top) * (v - u[0])) / (u[1] - u[0]));
    o.push(pl('', [[u[0], top(u[0]) - t], [u[1], top(u[1]) - t], [u[1], top(u[1])], [u[0], top(u[0])]], { close: true, fill: 'url(#conc)', w: 1.5 }));
  }
  for (const b of m.structure.beams) {
    const B = BEAMS[b.type], p = pt(m, b.a), q = pt(m, b.b);
    if (Math.abs(p[i] - q[i]) < 0.01) continue;
    const t = (at - p[i]) / (q[i] - p[i]); if (t < 0 || t > 1) continue;
    const u = p[j] + (q[j] - p[j]) * t, top = b.top + ((b.top2 ?? b.top) - b.top) * t;
    solid(u - B.b / 2, u + B.b / 2, top - B.h, top, 'url(#conc)');
  }
  for (const s of m.slabs) { const u = inRect(rectOf(m, s)); if (u) solid(u[0], u[1], Math.max(0, s.top - (s.t || (s.f > 1 ? 0.1 : 0.15))), s.top, 'url(#conc)'); }
  for (const w of m.walls) {
    const I = wallInfo(m, w), a = [I.ax, I.ay], b = [I.bx, I.by];
    if (Math.abs(a[i] - b[i]) < 0.01) continue;
    const t = (at - a[i]) / (b[i] - a[i]); if (t < 0 || t > 1) continue;
    const fl = levelOf(m, w.f), u = a[j] + (b[j] - a[j]) * t, L = t * I.L, x = ax === 'y' ? u : at, y = ax === 'y' ? at : u, top = wallTop(m, w, x, y);
    const ops = m.openings.filter((k) => k.wall === w.id && L > k.at && L < k.at + k.w).sort((p1, p2) => p1.sill - p2.sill), e = w.t / 2, wf = w.fin === 'siding' ? '#ead9b5' : 'url(#brick)';
    let base = w.base || (m.raised ? wallBase(m, w) : fl - 0.02);
    for (const op of ops) {
      const s0 = fl + op.sill, s1 = Math.min(s0 + op.h, top), lt = w.fin === 'siding' || s1 + 0.1 > top ? 0 : 0.1;
      solid(u - e, u + e, base, s0, wf); if (lt) solid(u - e, u + e, s1, s1 + lt, 'url(#conc)');
      o.push(pl('', [[u - 0.02, s0], [u + 0.02, s0], [u + 0.02, s1], [u - 0.02, s1]], { close: true, fill: '#fff' }));
      base = s1 + lt;
    }
    solid(u - e, u + e, base, top, wf);
  }
  const spans = (P) => { const u = []; P.forEach((a, k) => { const b = P[(k + 1) % P.length]; if ((a[i] > at) !== (b[i] > at)) u.push(a[j] + ((b[j] - a[j]) * (at - a[i])) / (b[i] - a[i])); }); u.sort((a, b) => a - b); return u.length > 1 ? [[u[0], u.at(-1)]] : []; };
  for (const [r, u] of m.roofs.flatMap((r) => (r.pieces ? roofPolys(m, r).flatMap(spans) : [inRect(rectOf(m, r))].filter(Boolean)).map((u) => [r, u]))) {
    const h = (v) => (ax === 'y' ? roofUnderside(m, r, v, at) : roofUnderside(m, r, at, v)), t = r.thick;
    o.push(pl('', [[u[0], h(u[0]) + t - 0.04], [u[1], h(u[1]) + t - 0.04], [u[1], h(u[1]) + t], [u[0], h(u[0]) + t]], { close: true, fill: '#222', w: 1 }));
    o.push(pl('', [[u[0], h(u[0])], [u[1], h(u[1])]], { w: 0.8 }), pl('', [[u[0], h(u[0])], [u[0], h(u[0]) + t]], { w: 1.2 }), pl('', [[u[1], h(u[1])], [u[1], h(u[1]) + t]], { w: 1.2 }));
  }
  for (const r of m.rooms) {
    if (OUTDOOR.test(r.name)) continue;
    const fl = levelOf(m, r.f), rl = m.raised || m.upper ? r.level : f0;
    const us = []; const P = r.poly.map((p) => pt(m, p));
    P.forEach((a, k) => { const b = P[(k + 1) % P.length]; if ((a[i] > at) !== (b[i] > at)) us.push(a[j] + ((b[j] - a[j]) * (at - a[i])) / (b[i] - a[i])); });
    us.sort((a, b) => a - b);
    for (let k = 0; k + 1 < us.length; k += 2) {
      const h = rl + (r.ceiling ?? 2.7);
      o.push(pl('', [[us[k] + 0.06, h], [us[k + 1] - 0.06, h]], { w: 1.2 }), tx('', [(us[k] + us[k + 1]) / 2, fl + 0.5], r.name, 0.2, { bold: true }), tx('', [(us[k] + us[k + 1]) / 2, fl + 0.22], `+${fmt(r.level)}`, 0.16));
      if (k === 0) o.push(...dim([us[0] + 0.35, rl], [us[0] + 0.35, h], undefined, { h: 0.16, tick: 0.07 }));
    }
  }
  return o;
}
function section(m, three, ax, at, title, scale) {
  const u = ax === 'y' ? 'x' : 'y', g = u === 'x' ? GX(m) : GY(m), a = g[0].pos - 1.6, b = g.at(-1).pos + 1.8, vt = cat(m).viewTop, f = { x0: a - 0.2, x1: b + 3.1, y0: -2.15, y1: vt + 0.1 };
  return fig(title, scale, svg(hatchDefs + primsToSVG(sectionDraw(m, three, ax, at)), f, scale));
}

// ---------- แบบขยายฐานราก ----------
function footingDetail(C, name, pile, m) {
  const F = C.FOOTINGS[name], W = F.w / 2, B = F.bottom ?? C.FOOTING_BOTTOM, ln = C.lean, sd = C.sand, by = F.barsY ?? F.bars, o = [], y0 = B - 0.6, cy = y0 - F.d / 2 - 0.05;
  const stub = !F.noCol;
  if (F.noCol && !C.custom) return landingDetail(C, name, F, pile);
  o.push(pl('', [[-W - 0.35, 0], [-0.1, 0]], { w: 1.6 }), pl('', [[0.1, 0], [W + 0.35, 0]], { w: 1.6 }), tx('', [-W - 0.1, 0.05], '±0.00', 0.075));
  if (pile) for (const x of [...new Set(F.piles.map((p) => p[0]))]) o.push(pl('', [[x - 0.075, B - 0.36], [x - 0.075, B + 0.03], [x + 0.075, B + 0.03], [x + 0.075, B - 0.36]], { w: 1, dash: '4 2' }));
  o.push(pl('', [[-W, B], [W, B], [W, B + F.t], ...(stub ? [[0.1, B + F.t], [0.1, 0.14], [-0.1, 0.14], [-0.1, B + F.t]] : []), [-W, B + F.t]], { close: true, w: 1.6, fill: 'rgba(200,200,200,.25)' }));
  o.push(pl('', [[-W - 0.05, B - ln], [W + 0.05, B - ln], [W + 0.05, B], [-W - 0.05, B]], { close: true, fill: '#bbb', w: 0.7 }), pl('', [[-W - 0.05, B - ln - sd], [W + 0.05, B - ln - sd], [W + 0.05, B - ln], [-W - 0.05, B - ln]], { close: true, fill: '#eadfc5', w: 0.7 }));
  o.push(pl('', [[-W + 0.1, B + F.t - 0.05], [-W + 0.05, B + F.t - 0.05], [-W + 0.05, B + 0.05], [W - 0.05, B + 0.05], [W - 0.05, B + F.t - 0.05], [W - 0.1, B + F.t - 0.05]], { w: 2, c: '#b91c1c' }));
  for (let i = 0; i < by; i++) o.push(ci('', [-W + 0.08 + ((F.w - 0.16) * i) / Math.max(1, by - 1), B + 0.065], 0.008, { fill: '#b91c1c', c: '#b91c1c' }));
  if (stub) for (const s of [-1, 1]) o.push(pl('', [[s * 0.06, 0.14], [s * 0.06, B + 0.08], [s * 0.26, B + 0.08]], { w: 1.6, c: '#1d4ed8' }));
  for (let h = B + 0.2; h < 0.13; h += 0.2) o.push(pl('', [[-0.06, h], [0.06, h]], { w: 0.8, c: '#1d4ed8' }));
  const t = (x, y, s) => o.push(tx('', [x, y], s, 0.065, { anchor: 'start' }));
  if (!stub) t(-W, B + F.t + 0.07, 'ฐานนี้ไม่มีเสาต่อขึ้นไปในข้อมูลที่นำเข้า'); else if (C.custom) { const on = m?.structure.footings.filter((f) => f.type === name || C.FOOTINGS[f.type]?.alias === name).map((f) => pt(m, f.at)) || [], ks = [...new Set((m?.structure.posts || []).filter((p) => p.base === undefined && on.some((q) => Math.hypot(pt(m, p.at)[0] - q[0], pt(m, p.at)[1] - q[1]) < 0.3)).map((p) => p.type))], k = ks[0] || Object.keys(C.COLUMNS)[0], c = C.COLUMNS[k]; if (c) { t(0.16, -0.18, `ตอม่อ ${k}: ${fmt(c.b)}×${fmt(c.h)} ${bars([c.bars])}${ks.length > 1 ? ` (${ks.slice(1).join(' ')} ดู S-05)` : ''}`); t(0.16, -0.28, `ป.RB${c.stir[0]}@${c.stir[1]}`); } } else { t(0.16, -0.18, 'ตอม่อ C1: 4-DB12'); t(0.16, -0.28, `ป.RB6@${fmt(C.COLUMNS.C1.stir[1]) === '0.20' ? '0.20' : C.COLUMNS.C1.stir[1]}`); }
  t(0.16, B + F.t + 0.17, F.mesh ? `RB${F.mesh[0]}@${F.mesh[1]} #` : `${F.bars}+${by} DB12 #${F.extra ? ` + ${F.extra[0]}-RB${F.extra[1]} #` : ''}`); if (F.tie) t(0.16, B + F.t + 0.07, `1-${F.tie >= 12 ? 'DB' : 'RB'}${F.tie} รัดรอบ`);
  t(W + 0.08 - W * 2 - 0.08, B - 0.45, `คอนกรีตหยาบ 1:3:5 หนา ${fmt(ln)} / ทราย ${fmt(sd)}`); if (pile) t(-W, B - 0.54, `เสาเข็ม${C.custom ? '' : ' หกเหลี่ยมกลวง'} Ø${fmt(C.PILE.d)}×${fmt(C.PILE.L)} ม. ${F.piles.length} ต้น`);
  o.push(...dim([-W - 0.22, B], [-W - 0.22, 0], fmt(-B), { h: 0.075, tick: 0.03 }), ...dim([W + 0.15, B], [W + 0.15, B + F.t], fmt(F.t), { h: 0.075, tick: 0.03 }));
  o.push(pl('', shift(F.shape, [0, cy]), { close: true, w: 1.6, fill: 'rgba(200,200,200,.2)' }), ...(stub ? [pl('', shift(rc(0.2, 0.2), [0, cy]), { close: true, fill: '#555' })] : []));
  if (pile) for (const p of F.piles) o.push(pl('', [[p[0] - 0.06, cy + p[1]], [p[0] + 0.06, cy + p[1]]]), pl('', [[p[0], cy + p[1] - 0.06], [p[0], cy + p[1] + 0.06]]));
  const uniq = (l) => [...new Set(l)].sort((a, b) => a - b), xs = [-W, ...(pile ? uniq(F.piles.map((p) => p[0])) : []), W], ys = [-F.d / 2, ...(pile ? uniq(F.piles.map((p) => p[1])) : []), F.d / 2];
  const num = (v) => (Math.abs(v * 100 - Math.round(v * 100)) > 0.01 ? v.toFixed(3) : fmt(v));
  for (let i = 1; i < xs.length; i++) o.push(...dim([xs[i - 1], cy - F.d / 2 - 0.12], [xs[i], cy - F.d / 2 - 0.12], num(xs[i] - xs[i - 1]), { h: 0.055, tick: 0.03 }));
  o.push(...dim([-W, cy - F.d / 2 - 0.26], [W, cy - F.d / 2 - 0.26], fmt(F.w), { h: 0.075, tick: 0.03 }));
  for (let i = 1; i < ys.length; i++) o.push(...dim([-W - 0.1, cy + ys[i - 1]], [-W - 0.1, cy + ys[i]], num(ys[i] - ys[i - 1]), { h: 0.055, tick: 0.03 }));
  o.push(...dim([-W - 0.25, cy - F.d / 2], [-W - 0.25, cy + F.d / 2], fmt(F.d), { h: 0.075, tick: 0.03 }));
  return fig(`ฐานราก ${F.alias || name} <small>(${F.ref})</small>`, 30, svg(primsToSVG(o), { x0: -W - 0.45, x1: W + 0.5, y0: cy - F.d / 2 - 0.3, y1: 0.17 }, 30));
}

// ฐานชานพักบันได (แผ่นพื้นบนคานและเสาเข็ม)
function landingDetail(C, name, F, pile) {
  const o = [], W = F.w / 2, B = F.bottom, H = C.BEAMS.B0, b = H.b / 2, cy = B - H.h - 0.75 - F.d / 2, t = (x, y, s) => o.push(tx('', [x, y], s, 0.065, { anchor: 'start' }));
  o.push(pl('', [[-W - 0.35, 0], [W + 0.35, 0]], { w: 1.6 }), tx('', [-W - 0.15, 0.05], '±0.00', 0.075));
  if (pile) for (const [x] of F.piles) o.push(pl('', [[x - 0.075, B - H.h - 0.3], [x - 0.075, B - H.h + 0.03], [x + 0.075, B - H.h + 0.03], [x + 0.075, B - H.h - 0.3]], { dash: '4 2' }));
  o.push(pl('', [[-W, B - H.h], [W, B - H.h], [W, B + F.t], [-W, B + F.t]], { close: true, w: 1.6, fill: 'rgba(200,200,200,.25)' }), pl('', [[-W, B], [W, B]], { w: 0.8 }));
  for (const h of [B + 0.03, B + F.t - 0.03]) { o.push(pl('', [[-W + 0.04, h], [W - 0.04, h]], { w: 1.6, c: '#b91c1c' })); for (let x = -W + 0.06; x < W; x += F.mesh[1]) o.push(ci('', [x, h], 0.006, { fill: '#b91c1c', c: '#b91c1c' })); }
  for (const h of [B - H.h + 0.05, B - 0.05]) o.push(pl('', [[-W + 0.04, h], [W - 0.04, h]], { w: 2, c: '#1d4ed8' }));
  t(-W, B + F.t + 0.06, `RB${F.mesh[0]}@${F.mesh[1]} # สองชั้น`); t(-W, B - H.h - 0.4, `คาน B0 ${fmt(H.b)}×${fmt(H.h)} บน 2DB16 ล่าง 2DB16`);
  o.push(...dim([W + 0.12, B], [W + 0.12, B + F.t], fmt(F.t), { h: 0.075, tick: 0.03 }), ...dim([W + 0.12, B - H.h], [W + 0.12, B], fmt(H.h), { h: 0.075, tick: 0.03 }));
  o.push(pl('', shift(F.shape, [0, cy]), { close: true, w: 1.6, fill: 'rgba(200,200,200,.2)' }), pl('', shift([[-W, -b], [W, -b], [W, b], [-W, b]], [0, cy]), { close: true, dash: '4 2' }));
  if (pile) for (const p of F.piles) o.push(ci('', [p[0], cy + p[1]], 0.075), pl('', [[p[0] - 0.1, cy + p[1]], [p[0] + 0.1, cy + p[1]]], { w: 0.6 }));
  o.push(...dim([-W, cy - F.d / 2 - 0.15], [W, cy - F.d / 2 - 0.15], fmt(F.w), { h: 0.075, tick: 0.03 }), ...dim([-W - 0.15, cy - F.d / 2], [-W - 0.15, cy + F.d / 2], fmt(F.d), { h: 0.075, tick: 0.03 }));
  return fig(`ฐานชานพัก ${name} <small>(${F.ref})</small>`, 30, svg(primsToSVG(o), { x0: -W - 0.45, x1: W + 0.5, y0: cy - F.d / 2 - 0.3, y1: B + F.t + 0.17 }, 30));
}

// บันไดและราวกันตก: รูปตัดและแปลนจากข้อมูลบันไดในโมเดล
function stairFigs(m, s) {
  const T = stairTreads(m, s), o = [], g = s.going, rise = (s.h1 - s.h0) / s.n, run = g * (s.n - 1), sl = m.slabs[0] && rectOf(m, m.slabs[0]), yT = s.dir < 0 ? T[0].y1 : T[0].y0, U = (y) => (yT - y) * -s.dir, D = { h: 0.09, tick: 0.035 };
  const L = (p, a = {}) => o.push(pl('', p.map(([u, h]) => [-u, h]), a)), B = (u0, u1, h0, h1, a = {}) => L([[u0, h0], [u1, h0], [u1, h1], [u0, h1]], { close: true, w: 1.2, ...a }); // u = ระยะจากขอบชานลงบันได
  const R = m.railings.find((r) => r.slope), h = R?.h || 0.9, u0 = -0.1, u1 = run + 0.1, at = (u) => s.h1 - (rise * u) / g;
  L([[-1.3, 0], [run + 1.1, 0]], { w: 2 });
  B(-1.3, 0, s.h1 - 0.1, s.h1, { fill: 'url(#conc)' }); B(-0.2, 0, s.h1 - 0.4, s.h1, { fill: 'url(#conc)' });
  if (sl) B(Math.min(U(sl.y0), U(sl.y1)), Math.max(U(sl.y0), U(sl.y1)), 0, s.h0, { fill: 'url(#conc)' });
  L([[0, at(0) - 0.02], [run, at(run) - 0.02], [run - 0.13, s.h0], [0, at(0) - 0.27]], { close: true, w: 1.2, fill: '#f3e3cc' });
  T.forEach((t, i) => { B(g * i, g * (i + 1), t.top - 0.05, t.top, { fill: '#d9b98c' }); o.push(tx('', [-(g * (i + 0.5)), t.top + 0.04], String(s.n - 1 - i), 0.08)); });
  for (const [u, b] of [[u0, s.h1], [u1, s.h0]]) B(u - 0.05, u + 0.05, b, b + h + 0.175, { fill: '#e8cfa8' });
  L([[u0, at(0) + h], [u1, at(run) + h]], { w: 1.2 }); L([[u0, at(0) + h - 0.05], [u1, at(run) + h - 0.05]], { w: 1.2 });
  for (let k = 0.125; k < run; k += 0.25) for (const d of [-0.025, 0.025]) L([[k + d, at(k + d) - (k % g) * 0 - 0.02], [k + d, at(k + d) + h - 0.05]], { w: 0.8 });
  const e = -(run + 0.75);
  o.push(...dim([e, s.h0], [e, s.h1], `${s.n} ลูกตั้ง @${rise.toFixed(3)} = ${(s.h1 - s.h0).toFixed(3)}`, D), ...dim([e, 0], [e, s.h0], s.h0.toFixed(3), D), ...dim([-run, -0.2], [0, -0.2], `${s.n - 1} ลูกนอน @${fmt(g)} = ${fmt(run)}`, D), ...dim([-u1 - 0.2, s.h0], [-u1 - 0.2, s.h0 + h + 0.175], (h + 0.175).toFixed(3), D));
  o.push(tx('', [0.75, s.h1 + 0.06], `ชานระเบียง +${fmt(s.h1)}`, 0.1), tx('', [0.75, 0.05], '±0.00', 0.1));
  const sec = fig(`รูปตัดบันได ${s.name.replace(/^บันได\s*/, '')}`, 25, svg(primsToSVG(o), { x0: e - 0.2, x1: 1.35, y0: -0.4, y1: s.h1 + h + 0.35 }, 25));
  const P = T.map((t) => pl('', [[t.x0, t.y0], [t.x1, t.y0], [t.x1, t.y1], [t.x0, t.y1]], { close: true, fill: '#f3e3cc' })), x0 = T[0].x0, x1 = T[0].x1, yB = yT + s.dir * run;
  if (sl) P.unshift(pl('', [[sl.x0, sl.y0], [sl.x1, sl.y0], [sl.x1, sl.y1], [sl.x0, sl.y1]], { close: true, w: 1.4, fill: '#eee' }), ...dim([sl.x0, sl.y0 - 0.15], [sl.x1, sl.y0 - 0.15], undefined, D), ...dim([sl.x1 + 0.2, sl.y0], [sl.x1 + 0.2, sl.y1], undefined, D));
  P.push(pl('', [[x0 - 0.4, yT], [x1 + 0.4, yT]], { w: 2 }), ...dim([x0 - 0.25, yB], [x0 - 0.25, yT], undefined, D), ...dim([x0, yT + 0.15], [x1, yT + 0.15], undefined, D), tx('', [(x0 + x1) / 2, yT + 0.4], 'ชานระเบียง', 0.1));
  for (const r of m.railings.filter((q) => q.slope)) { const [a, b] = r.pts.map((p) => pt(m, p)); P.push(pl('', [a, b], { w: 1 })); for (const c of [a, b]) P.push(pl('', shift(rc(0.1, 0.1), c), { close: true, w: 1.2, fill: '#e8cfa8' })); }
  const ys = [yT, yB, sl ? sl.y0 : yB];
  return sec + fig('แปลนบันได', 25, svg(primsToSVG(P), { x0: (sl ? sl.x0 : x0) - 0.5, x1: (sl ? sl.x1 : x1) + 0.5, y0: Math.min(...ys) - 0.35, y1: Math.max(...ys) + 0.6 }, 25));
}

// ---------- รูปตัดคาน/เสา ----------
function rcSection(name, B, use = '') {
  const o = [], w = B.b / 2, h = B.h, c = 0.025, bar = (l, dirn, y0) => l.forEach(([n, d], k) => { const y = y0 + dirn * k * 0.035; for (let i = 0; i < n; i++) o.push(ci('', [n === 1 ? 0 : -w + c + 0.014 + ((2 * w - 2 * c - 0.028) * i) / (n - 1), y], Math.max(0.006, d / 2000), { fill: '#b91c1c', c: '#b91c1c' })); });
  o.push(pl('', [[-w, 0], [w, 0], [w, h], [-w, h]], { close: true, w: 1.8, fill: 'rgba(200,200,200,.25)' }), pl('', [[-w + c, c], [w - c, c], [w - c, h - c], [-w + c, h - c]], { close: true, c: '#1d4ed8', w: 1.2 }));
  if (B.bars) { // เหล็กมุม 4 เส้น ที่เหลือกระจายสลับด้านบนล่างกับด้านข้าง
    const x = w - c - 0.014, y0 = c + 0.014, y1 = h - y0, half = Math.max(0, Math.ceil((B.bars[0] - 4) / 2)), a = Math.ceil(half / 2), P = [[-x, y0], [x, y0], [-x, y1], [x, y1]], at = (u, v, k, n) => u + ((v - u) * k) / (n + 1);
    for (let k = 1; k <= a; k++) P.push([at(-x, x, k, a), y0], [at(-x, x, k, a), y1]); for (let k = 1; k <= half - a; k++) P.push([-x, at(y0, y1, k, half - a)], [x, at(y0, y1, k, half - a)]);
    for (const p of P) o.push(ci('', p, Math.max(0.006, B.bars[1] / 2000), { fill: '#b91c1c', c: '#b91c1c' }));
  }
  else if (name === 'B8' && B.top[1]) { bar([B.bot[0], B.bot[1]], 1, c + 0.014); bar([B.top[0]], -1, h - c - 0.014); bar([B.top[1]], -1, 0.38); } else { const merge = (l) => (l.length > 1 && l[0][0] === 2 && l[1][0] === 1 ? l : l); // เหล็กกลางอยู่ชั้นเดียวกับเหล็กมุม
    const row = (l, y) => { l = merge(l); l.forEach(([n, d], k) => bar([[k ? 1 : n, d]], 1, y)); }; row(B.top, h - c - 0.014); row(B.bot, c + 0.014); if (B.mid) bar([[B.mid[0], B.mid[1]]], 1, c + (B.mid[0] === 1 ? 0.014 : 0.05)); }
  o.push(...dim([-w, h + 0.03], [w, h + 0.03], fmt(B.b), { h: 0.036, tick: 0.012 }), ...dim([-w - 0.035, 0], [-w - 0.035, h], fmt(h), { h: 0.036, tick: 0.012 }));
  const body = svg(primsToSVG(o), { x0: -w - 0.09, x1: w + 0.03, y0: -0.02, y1: h + 0.09 }, 15);
  const txt = B.bars ? `เหล็กยืน ${bars([B.bars])}` : `บน ${bars(B.top)}<br>ล่าง ${bars(B.bot)}${B.mid ? `<br>เสริมกลาง ${B.mid[0]}-DB${B.mid[1]} L=${fmt(B.mid[2])}` : ''}`;
  return `<div class="sec"><div class="secT">${name}${use} <small>${B.ref}</small></div><div class="secB">${body}<div>${txt}<br>${B.stirText || `ป.RB${B.stir[0]} @${B.stir[1]}${B.stir[2] ? ` (หัวคาน @${B.stir[2]})` : ''}`}</div></div>${B.sup ? `<div class="secN">${B.sup}</div>` : ''}</div>`;
}

// ---------- ตารางประตูหน้าต่าง ----------
function ventFig(o) { // ช่องบล็อกระบายอากาศ / เกล็ดไม้ใต้จั่ว
  const p = [], w = o.w, h = o.h, k = o.peak || 0, y = k ? 0.6 : o.sill, D = { h: 0.13, tick: 0.05 };
  p.push(pl('', [[-0.3, 0], [w + 0.3, 0]], { w: 1.6 }));
  if (o.louver) {
    p.push(pl('', [[0, y], [w, y], [w, y + h], [w / 2, y + h + k], [0, y + h]], { close: true, w: 1.6, fill: '#f3e7d8' }), pl('', [[w / 2, y], [w / 2, y + h + k]], { w: 2.4 }));
    for (let v = y + 0.07; v < y + h + k - 0.05; v += 0.07) { const q = k && v > y + h ? ((v - y - h) / k) * (w / 2) : 0; p.push(pl('', [[q + 0.04, v], [w - q - 0.04, v]], { w: 0.6 })); }
    p.push(tx('', [w / 2, 0.2], `ขอบล่าง +${fmt(o.sill)} จากพื้น`, 0.12));
  } else {
    const nx = Math.round(w / 0.2), ny = Math.round(h / 0.2);
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const a = (w * i) / nx, b = y + (h * j) / ny, u = w / nx, v = h / ny; p.push(pl('', [[a, b], [a + u, b], [a + u, b + v], [a, b + v]], { close: true, w: 0.8, fill: '#eee' }), pl('', [[a + 0.03, b + 0.03], [a + u - 0.03, b + 0.03], [a + u - 0.03, b + v - 0.03], [a + 0.03, b + v - 0.03]], { close: true, w: 0.5, fill: '#fff' }), pl('', [[a + 0.03, b + v / 2], [a + u - 0.03, b + v / 2]], { w: 0.5 })); }
    if (y) p.push(...dim([-0.2, 0], [-0.2, y], undefined, D));
  }
  p.push(...dim([0, y + h + k + 0.12], [w, y + h + k + 0.12], undefined, D), ...dim([-0.2, y], [-0.2, y + h], undefined, D));
  return svg(primsToSVG(p), { x0: -0.65, x1: w + 0.35, y0: -0.06, y1: Math.max(2.5, y + h + k + 0.35) }, 50);
}
const opScale = (o) => (o.shape || o.kind === 'vent' || o.sill + o.h < 3.3 ? 50 : 100); // ช่องสูงมาก: ย่อเป็น 1:100 ให้เห็นครบทั้งช่อง
function openingFig(o, hood = true) {
  const p = [], w = o.w, h = o.h, f = 0.05, y = o.sill, fix = o.fix || 0, fx = o.fixTop || 0;
  if (o.kind === 'vent') return ventFig(o);
  if (o.shape) { // ช่องกลม / ยอดโค้ง
    const r = w / 2, D = { h: 0.13, tick: 0.05 }, arc = (cx, cy, rr, a0, a1, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [cx + rr * Math.cos(a), cy + rr * Math.sin(a)]; });
    const glass = o.kind === 'window' || o.glass;
    p.push(pl('', [[-0.3, 0], [w + 0.3, 0]], { w: 1.6 }));
    if (o.shape === 'round') {
      p.push(ci('', [r, y + r], r, { fill: '#fff', w: 1.6 }), ci('', [r, y + r], r - f, { fill: '#e6f2f7' }), pl('', [[r, y + f], [r, y + h - f]], { w: 0.8 }), pl('', [[f, y + r], [w - f, y + r]], { w: 0.8 }));
    } else {
      const s = y + h - r;
      p.push(pl('', [[0, y], [w, y], ...arc(r, s, r, 0, Math.PI)], { close: true, w: 1.6, fill: '#fff' }), pl('', [[f, y + (o.kind === 'window' ? f : 0)], [w - f, y + (o.kind === 'window' ? f : 0)], ...arc(r, s, r - f, 0, Math.PI)], { close: true, fill: glass ? '#e6f2f7' : '#f3e7d8' }), pl('', [[r, y], [r, y + h - f]], { w: 0.8 }), pl('', [[f, s], [w - f, s]], { w: 0.8 }));
    }
    p.push(...dim([0, y + h + 0.2], [w, y + h + 0.2], undefined, D), ...dim([-0.45, 0], [-0.45, y + h], undefined, D));
    if (y) p.push(...dim([-0.2, 0], [-0.2, y], undefined, D));
    p.push(tx('', [r, y + h + 0.42], o.shape === 'round' ? `กลม Ø${fmt(w)}` : `ยอดโค้ง R${fmt(r)}`, 0.12));
    return svg(primsToSVG(p), { x0: -0.65, x1: w + 0.35, y0: -0.06, y1: Math.max(2.5, y + h + 0.55) }, 50);
  }
  const gridOn = (x0, x1, y0, y1, c, r) => { for (let i = 1; i < c; i++) p.push(pl('', [[x0 + ((x1 - x0) * i) / c, y0], [x0 + ((x1 - x0) * i) / c, y1]], { w: 0.6 })); for (let i = 1; i < r; i++) p.push(pl('', [[x0, y0 + ((y1 - y0) * i) / r], [x1, y0 + ((y1 - y0) * i) / r]], { w: 0.6 })); };
  if (o.tops) { // ขอบบนเอียงตามหลังคา / ยอดแหลม
    const T = o.tops, q = opScale(o), D = { h: 0.0026 * q, tick: 0.001 * q }, P = [[0, y], [w, y], ...[...T].reverse().map(([u, v]) => [u, y + v])], n = Math.max(1, o.panels || 1), at = (u) => { const i = Math.max(1, T.findIndex((z) => z[0] >= u - 1e-6)), [a, b] = [T[i - 1], T[i]]; return a[1] + ((b[1] - a[1]) * (u - a[0])) / (b[0] - a[0]); };
    p.push(pl('', [[-0.3, 0], [w + 0.3, 0]], { w: 1.6 }), pl('', P, { close: true, w: 1.6, fill: '#e6f2f7' })); for (let i = 1; i < n; i++) p.push(pl('', [[(w * i) / n, y], [(w * i) / n, y + at((w * i) / n)]], { w: 1.2 }));
    p.push(...dim([0, y + h + 0.2], [w, y + h + 0.2], undefined, D), ...dim([-0.2, y], [-0.2, y + T[0][1]], undefined, D), ...dim([w + 0.2, y], [w + 0.2, y + T.at(-1)[1]], undefined, D)); if (y) p.push(...dim([-0.5, 0], [-0.5, y], undefined, D)); p.push(tx('', [w / 2, 0.2], `ติดตาย ขอบล่าง +${fmt(y)} จากพื้น`, 0.0024 * q));
    return svg(primsToSVG(p), { x0: -0.8, x1: w + 0.5, y0: -0.06, y1: Math.max(2.5, y + h + 0.55) }, opScale(o));
  }
  if (o.kind === 'door' && o.panels > 1 && !o.glass) { // บานคู่ กระจกข้าง ช่องกระจกมน
    const D = { h: 0.13, tick: 0.05 }, sw = o.sideLight || 0, a = sw || f, b = w - (sw || f), c = (a + b) / 2;
    p.push(pl('', [[-0.3, 0], [w + 0.3, 0]], { w: 1.6 }), pl('', [[0, y], [w, y], [w, y + h], [0, y + h]], { close: true, w: 1.6, fill: '#fff' }));
    if (sw) for (const x of [f, b]) { p.push(pl('', [[x, y], [x + sw - f, y], [x + sw - f, y + h - f], [x, y + h - f]], { close: true, fill: '#e6f2f7' })); gridOn(x, x + sw - f, y, y + h - f, 2, 4); }
    for (const [x0, x1] of [[a, c], [c, b]]) { const l = x1 - x0; p.push(pl('', [[x0, y], [x1, y], [x1, y + h - f], [x0, y + h - f]], { close: true, w: 1, fill: '#f3e7d8' })); if (o.oval) { const r = l * 0.24, m1 = (x0 + x1) / 2, lo = y + h * 0.15 + r, hi = y + h * 0.88 - r, Q = Array.from({ length: 33 }, (_, i) => { const t = (Math.PI * i) / 16; return [m1 + r * Math.cos(t), (i <= 16 ? hi : lo) + r * Math.sin(t)]; }); p.push(pl('', Q, { close: true, fill: '#e6f2f7' })); } else for (const [q0, q1] of [[0.08, 0.45], [0.52, 0.92]]) p.push(pl('', [[x0 + l * 0.15, y + h * q0], [x1 - l * 0.15, y + h * q0], [x1 - l * 0.15, y + h * q1], [x0 + l * 0.15, y + h * q1]], { close: true, w: 0.6 })); }
    p.push(...dim([0, y + h + 0.2], [w, y + h + 0.2], undefined, D), ...dim([-0.2, y], [-0.2, y + h], undefined, D));
    return svg(primsToSVG(p), { x0: -0.65, x1: w + 0.35, y0: -0.06, y1: Math.max(2.5, y + h + 0.45) }, 50);
  }
  p.push(pl('', [[-0.3, 0], [w + 0.3, 0]], { w: 1.6 }), pl('', [[0, y], [w, y], [w, y + h], [0, y + h]], { close: true, w: 1.6, fill: '#fff' }));
  if (hood && !o.trim) p.push(pl('', [[-0.1, y + h], [w + 0.1, y + h], [w + 0.1, y + h + 0.1], [-0.1, y + h + 0.1]], { close: true, w: 1 }));
  if (o.trim) p.push(pl('', [[-0.12, y], [-0.12, y + h + 0.12], [w + 0.12, y + h + 0.12], [w + 0.12, y]], { w: 1 })); // คิ้วรอบช่อง
  const n = Math.max(1, o.panels || 1), glass = o.kind === 'window' || o.glass, b = y + fix;
  for (let i = 0; i < n; i++) p.push(pl('', [[(w * i) / n + f, b + f], [(w * (i + 1)) / n - f, b + f], [(w * (i + 1)) / n - f, y + h - fx - f], [(w * i) / n + f, y + h - fx - f]], { close: true, fill: glass ? '#e6f2f7' : '#f3e7d8' }));
  if (o.grid) gridOn(f, w - f, b + f, y + h - fx - f, o.grid[0], o.grid[1]);
  if (fx) p.push(pl('', [[f, y + h - fx + f / 2], [w - f, y + h - fx + f / 2], [w - f, y + h - f], [f, y + h - f]], { close: true, fill: '#e6f2f7' }), tx('', [w / 2, y + h - fx / 2 - 0.05], 'FIX', 0.13));
  if (fx) for (let i = 0; i < n; i++) { const a = (w * i) / n + f, c = (w * (i + 1)) / n - f, [hx, jx] = i % 2 ? [c, a] : [a, c]; p.push(pl('', [[jx, y + h - fx - f], [hx, (y + y + h - fx) / 2], [jx, y + f]], { dash: '4 3', w: 0.7 })); }
  if (fix) p.push(pl('', [[f, y + f], [w - f, y + f], [w - f, b - f], [f, b - f]], { close: true, fill: '#e6f2f7' }), tx('', [w / 2, y + fix / 2 - 0.05], 'FIX', 0.13));
  if (o.tag === 'D4' || o.pvc) for (let i = 0; i < 6; i++) p.push(pl('', [[0.15, 0.15 + i * 0.06], [w - 0.15, 0.15 + i * 0.06]], { w: 0.7 }));
  if (o.tag === 'D2' && !o.pvc) p.push(pl('', [[0.15, 1.0], [0.33, 1.0], [0.33, 1.9], [0.15, 1.9]], { close: true, fill: '#e6f2f7' }));
  if (o.kind === 'door' || (o.tag === 'W3' && !fx)) p.push(pl('', [[w - f, y + h - f], [f, (b + y + h) / 2], [w - f, b + f]], { dash: '4 3', w: 0.7 }));
  if (o.tag === 'W5') for (let i = 0; i < n; i++) p.push(pl('', [[(w * i) / n + f, y + f], [(w * (i + 0.5)) / n, y + h - f], [(w * (i + 1)) / n - f, y + f]], { dash: '4 3', w: 0.7 }));
  if (o.kind === 'slide' || (o.kind === 'window' && n > 1 && o.tag !== 'W5' && !fx)) for (const s of n > 1 ? [-1, 1] : [1]) { const c = w / 2 + (n > 1 ? s * (w / n) * 0.5 : 0), q = (b + y + h) / 2; p.push(pl('', [[c - 0.12, q], [c + 0.12, q]]), pl('', [[c + s * 0.05, q + 0.04], [c + s * 0.12, q], [c + s * 0.05, q - 0.04]])); }
  const D = { h: 0.0026 * opScale(o), tick: 0.001 * opScale(o) };
  p.push(...dim([0, y + h + 0.2], [w, y + h + 0.2], undefined, D), ...dim([-0.45, 0], [-0.45, y + h], undefined, D));
  if (y) p.push(...dim([-0.2, 0], [-0.2, y], undefined, D)); if (fix) p.push(...dim([-0.2, y], [-0.2, b], undefined, D)); if (fx) p.push(...dim([-0.2, y], [-0.2, y + h - fx], undefined, D), ...dim([-0.2, y + h - fx], [-0.2, y + h], undefined, D));
  return svg(primsToSVG(p), { x0: -0.65, x1: w + 0.35, y0: -0.06, y1: Math.max(2.5, y + h + 0.42) }, opScale(o));
}

// ---------- ไดอะแกรมไฟฟ้า EE-02 ----------
function singleLine({ CIRCUITS, main, custom }) {
  const o = [], T = (x, y, s, e = {}) => o.push(tx('', [x, y], s, 2.6, e)), L = (p, e = {}) => o.push(pl('', p, { w: 1.5, ...e }));
  T(40, 86, `เชื่อมต่อมิเตอร์การไฟฟ้า ${main.meter}`, { bold: true }); T(34, 82, 'N'); T(42, 82, 'L'); L([[34, 81], [34, 56]]); L([[42, 81], [42, 54]]);
  T(46, 74, main.feed, { anchor: 'start' });
  L([[22, 64], [196, 64], [196, 34], [22, 34]], { close: true, w: 1 }); T(25, 65.5, main.panel, { bold: true });
  o.push(pl('', [[28, 54], [30, 54], [30, 61], [28, 61]], { close: true, fill: '#ddd' }), pl('', [[28, 38], [30, 38], [30, 44], [28, 44]], { close: true, fill: '#ddd' })); T(29, 62, 'G'); T(29, 35, 'N');
  L([[34, 59], [30, 59]]); L([[30, 56], [34, 56]]); L([[8, 56], [28, 56]]); L([[8, 56], [8, 26]]);
  for (const [i, w] of [[0, 5], [1, 3.2], [2, 1.5]]) L([[8 - w, 26 - i * 1.5], [8 + w, 26 - i * 1.5]]); if (custom) T(1, 19, 'หลักดินและสายดิน: ตามแบบต้นฉบับ', { anchor: 'start' }); else T(1, 19, 'หลักดินทองแดง Ø14.20 มม. ยาว 2.40 ม. ฝังลึก 0.30 ม.', { anchor: 'start' }); if (!custom) T(1, 15, 'สายดิน 1-10 IEC 01 in Ø15 มม. PVC', { anchor: 'start' });
  for (const x of [34, 42]) L([[x, 54], [x + 3, 49]]); L([[34, 49], [34, 41], [30, 41]]); L([[42, 49], [42, 41], [58, 41], [58, 59], [194, 59]]); T(45.6, 50, main.breaker, { anchor: 'start', h: 2 }); if (!custom) T(45.6, 47, 'IC≥10kA', { anchor: 'start', h: 2 });
  CIRCUITS.forEach(([f, n, br], i) => {
    const x = 64 + i * 17; o.push(ci('', [x, 59], 0.7, { fill: '#222' })); L([[x, 59], [x, 54]]); L([[x, 54], [x + 3, 49]]); L([[x, 49], [x, 24]]); L([[x - 1.4, 26], [x, 23.5], [x + 1.4, 26]]); T(x - 3, 55.5, f, { bold: true });
    br.split(/ (?=IC|\d+mA|\(M)|(?<=RCBO) /).forEach((s, k) => T(x + 3.6, 47 - k * 3, s, { anchor: 'start', h: 2 })); o.push(tx('', [x + 0.8, 21.5], n, 2.3, { rot: 90, anchor: 'end' }));
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" style="width:205mm;height:102mm" viewBox="-2 -90 205 102">${primsToSVG(o)}</svg>`;
}
const symSVG = (t, houseId) => {
  const { DEVICES } = cat({ houseId });
  const d = { id: 'x', t, at: [0, 0], n: 1, dir: [0, 1] }, fake = { houseId, elec: { devices: [d], links: [] }, grids: { x: [], y: [] }, floorLevel: 0.4, rooms: [] }; return svg(primsToSVG(systemPrims(fake, DEVICES[t].sys === 'power' ? 'power' : 'light')), { x0: t === 'tvbox' ? -1.05 : -0.65, x1: 0.65, y0: -0.28, y1: t === 'wall' ? 0.55 : 0.36 }, 70); };

const CSS = `@page{size:420mm 297mm;margin:0}*{box-sizing:border-box}html,body{margin:0;background:#888;font:10.5px/1.4 Sarabun,"Leelawadee UI",Tahoma,sans-serif;color:#1a1a1a}
.tools{position:sticky;top:0;z-index:9;background:#1d3a4a;color:#fff;padding:8px 14px;display:flex;gap:14px;align-items:center;font-size:14px}.tools button{font:600 14px Sarabun,sans-serif;padding:5px 16px;border:0;border-radius:6px;background:#2fa37f;color:#fff;cursor:pointer}
.sheet{width:420mm;height:296.8mm;background:#fff;margin:6mm auto;padding:8mm 8mm 8mm 16mm;overflow:hidden;break-after:page;display:flex;position:relative}.sheet:last-child{break-after:auto}
.frame{flex:1;border:.5mm solid #111;display:flex;min-width:0}.draw{flex:1;padding:4mm;min-width:0;display:flex;flex-wrap:wrap;gap:4mm;align-items:center;justify-content:center;align-content:center;overflow:hidden}
.draw.top{align-content:flex-start;align-items:flex-start;justify-content:flex-start}.tb{width:58mm;border-left:.5mm solid #111;display:flex;flex-direction:column;font-size:9.5px}.tb>div{border-bottom:.25mm solid #111;padding:1.4mm 2mm}.tb .g{flex:1}.tb h2{font-size:15px;margin:0;line-height:1.25}.tb h3{font-size:12px;margin:0}.tb .no{font-size:24px;font-weight:700;text-align:center;border-bottom:0}.lab{color:#555;font-size:8.5px;display:block}.sign{height:15.5mm;display:flex;flex-direction:column;justify-content:space-between}.sign i{font-style:normal;border-top:.2mm dotted #333;display:block;padding-top:.4mm;font-size:8.5px}
.warn{background:#fff4d6;font-size:9px}.alert{background:#fde2df;color:#8f1d12;font-weight:600;font-size:9px}
figure{flex:none;margin:0;text-align:center}figure svg,figure img{display:block;margin:0 auto}figcaption{margin-top:1mm;font-size:12px;display:inline-flex;gap:3mm;padding:0 3mm;align-items:center}figcaption>b{border-bottom:.5mm solid #000;padding:0 2mm}figcaption small{font-weight:400}
table{border-collapse:collapse;width:100%;font-size:10.5px}th,td{border:.2mm solid #777;padding:.6mm 1.4mm;text-align:left;vertical-align:middle}th{background:#e9eef2}h4{margin:2mm 0 1mm;font-size:12.5px}.col{flex:1;min-width:0}.cols{display:flex;gap:6mm;width:100%;align-items:flex-start}.ok{color:#17694f}.bad{color:#b42318;font-weight:600}ol,ul{margin:0;padding-left:5mm}li{margin:.5mm 0}
.op{border:.2mm solid #999;padding:1.5mm;min-height:78mm}.op svg{display:block}.sec svg{flex:none}.sec{border:.2mm solid #999;width:50.5mm;height:88mm;padding:1.5mm;display:flex;flex-direction:column}.secT{font-weight:700;font-size:13px}.secT small{font-weight:400;color:#666}.secB{display:flex;gap:2mm;flex:1;align-items:center;font-size:10px}.secN{font-size:8.8px;color:#333;border-top:.2mm dashed #999}
.t-room{font:600 .28px Sarabun,Tahoma,sans-serif;fill:#222}.t-small{font:.17px Sarabun,Tahoma,sans-serif;fill:#444}.t-dim{font:.22px Sarabun,Tahoma,sans-serif;fill:#222}.t-grid{font:600 .36px Sarabun,Tahoma,sans-serif;fill:#222}.t-tag{font:600 .19px Sarabun,Tahoma,sans-serif}
.tiny table{font-size:8px;line-height:1.15}.tiny td,.tiny th{padding:.25mm 1mm}.bub{display:inline-flex;flex-direction:column;width:9mm;height:9mm;border:.35mm solid #000;border-radius:50%;font-style:normal;line-height:1.1;margin:0 0 0 -3mm;overflow:hidden;flex:none}.bub b{flex:1;font-size:9px;text-align:center}.bub b:first-child{border-bottom:.2mm solid #000;font-size:10px}.bub b:last-child{font-size:7.5px;padding-top:.3mm}
.cover h1{font-size:40px;margin:0 0 1mm}.ruler{width:50mm;height:2mm;border:.2mm solid #111;border-top:0;font-size:8px;text-align:center;line-height:1.8mm}
@media print{html,body{background:#fff}.tools{display:none}.sheet{margin:0}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}`;

// สร้าง HTML ของทั้งชุด
// o.pick = Set ของเลขแผ่นที่ต้องการ (ไม่ระบุ = ทุกแผ่น) · o.mono = เส้นขาวดำแบบ monochrome.ctb · o.paper = A3 | A1 | A4
export function buildSheetSet(m, log, three, o = {}) {
  const pick = o.pick, want = (re) => !pick || [...pick].some((n) => re.test(n));
  const keepO = { ...three.opts }, keepT = { ...three.sunTime }, P = m.project, Q = quantities(m), rev = structuralReview(m), chk = permitChecks(m), pile = m.structure.foundation === 'pile';
  const C = cat(m), { FOOTINGS, FOOTING_BOTTOM, PILE, BEAMS, COLUMNS, SLABS, STEEL, DEVICES, CIRCUITS, PIPES, ORIGINAL_BOQ, OPENING_TYPES, FINISHES, notes } = C;
  const V = eachStorey(m), many = V.length > 1, low = V[0][0], T = V.at(-1)[0], fno = (n, f) => (f > 1 ? `${n}/${f}` : n), fname = (t, f) => (many ? `${t}ชั้น ${f}` : `${t}ชั้นล่าง`), fs = (t, f) => (many ? `${t} ชั้น ${f}` : t), ES = many ? 100 : 75; // แผ่นแยกตามชั้น
  Object.assign(three.opts, { arch: 'solid', showRoof: true, cut: false, struct: false, steel: false, elec: false, san: false, hvac: false, real: true });
  three.build(m, null);
  const S = [], add = (no, title, scale, body, o = {}) => S.push({ no, title, scale, body, ...o }), has = (p) => !C.custom || C.parts[p];
  // บ้านที่นำเข้าอาจมีรายการมากกว่าหนึ่งแผ่น: จัดลงแผ่นตามขนาดจริง แล้วแยกเป็น S-03/1, S-03/2 ...
  const addList = (no, title, scale, items, o = {}) => {
    if (!C.custom) return add(no, title, scale, items.join(''), o);
    const pages = [[]], W = 318, H = 264; let x = 0, y = 0, h = 0;
    for (const s of items) {
      const mm = [...s.matchAll(/(width|height):([\d.]+)mm/g)], w = s.startsWith('<div class="sec"') ? 50.5 : Math.max(...mm.filter((q) => q[1] === 'width').map((q) => +q[2])), k = s.startsWith('<div class="sec"') ? 88 : Math.max(...mm.filter((q) => q[1] === 'height').map((q) => +q[2])) + (s.startsWith('<figure') ? 9 : 22);
      if (x && x + w > W) { x = 0; y += h + 4; h = 0; }
      if (y + Math.max(h, k) > H && pages.at(-1).length) { pages.push([]); x = y = h = 0; }
      pages.at(-1).push(s); x += w + 4; h = Math.max(h, k);
    }
    pages.forEach((p, i) => add(pages.length > 1 ? `${no}/${i + 1}` : no, title, scale, p.join(''), o));
  };
  const sun = (d, h) => { three.sunTime = { date: d, hour: h }; three.updateSun(); }, Y = keepT.date.slice(0, 4);
  let imgs;
  try {
    imgs = { A: {}, shade: [], inside: [] };
    if (want(/^A-01/)) {
    sun(`${Y}-03-21`, 9);
    const V = C.views || { hero: [-0.75, 0.3, 0.85], back: [0.8, 0.34, -0.7], shade: [-0.6, 0.75, 0.75], frame: [-0.7, 0.28, 0.85] }, hero = three.perspective(1900, 1140, V.hero), back = three.perspective(1500, 900, V.back);
    Object.assign(imgs, { hero, back }); }
    const V = C.views || { shade: [-0.6, 0.75, 0.75], frame: [-0.7, 0.28, 0.85] };
    three.opts.real = false; three.build(m, null); // รูปด้าน รูปตัด และภาพเงาใช้ภาพแบบเรียบ
    if (want(/^A-0[56]/)) imgs.A = { f: elevation(m, three, '-y', 'รูปด้าน 1 (ด้านหน้า)', ES), l: elevation(m, three, '-x', 'รูปด้าน 2 (ด้านซ้าย)', ES), b: elevation(m, three, '+y', 'รูปด้าน 3 (ด้านหลัง)', ES), r: elevation(m, three, '+x', 'รูปด้าน 4 (ด้านขวา)', ES) };
    const { yA, xB } = cuts(m);
    if (want(/^A-07/)) Object.assign(imgs, { sA: section(m, three, 'y', yA, 'รูปตัด A-A', ES), sB: section(m, three, 'x', xB, 'รูปตัด B-B', ES) });
    if (want(/^A-09/)) {
    imgs.shade = [['03-21', '21 มี.ค. (วิษุวัต)'], ['06-21', '21 มิ.ย. (ครีษมายัน)'], ['12-22', '22 ธ.ค. (เหมายัน)']].map(([d, n]) => [n, `${Y}-${d}`, [9, 12, 15].map((h) => { sun(`${Y}-${d}`, h); return { h, i: sunPosition(m.site.lat, m.site.lon, `${Y}-${d}`, h), img: three.perspective(760, 460, V.shade, 1.3) }; })]);
    Object.assign(three.opts, { cut: true }); three.build(m, null);
    imgs.inside = [9, 15].map((h) => { sun(`${Y}-12-22`, h); return { h, img: three.perspective(760, 460, [-0.2, 1, 0.45], 1.1) }; });
    }
    if (want(/^S-01/)) {
    Object.assign(three.opts, { cut: false, arch: 'hide', struct: true, steel: true }); three.build(m, null); sun(`${Y}-03-21`, 9);
    imgs.frame = three.perspective(1500, 1090, V.frame); }
    if (want(/^E-02/)) {
    Object.assign(three.opts, { cut: false, arch: 'xray', struct: false, steel: false, elec: true }); three.build(m, null);
    imgs.eImg = three.perspective(1200, 800, [-0.5, 0.7, 0.8]); }
    if (want(/^SN-01/)) {
    Object.assign(three.opts, { cut: false, arch: 'xray', struct: false, steel: false, elec: false, san: true }); three.build(m, null);
    imgs.sImg = three.perspective(1200, 800, [0.8, 0.6, 0.6]); }
  } finally {
    three.opts = keepO; three.sunTime = keepT; three.build(m, null);
  }

  // ---------- สถาปัตย์ ----------
  add('A-02', 'ผังบริเวณและเกณฑ์ขออนุญาต', '1:100', (() => {
    const { markup, G } = planMarkup(low, { cad: true, disc: 'site', ghost: 0.55, dims: false }), f = siteFrame(m, G.frame);
    return `<div style="display:flex;gap:5mm;align-items:center;max-width:100%">${fig('ผังบริเวณ (ที่ดินขนาดน้อยที่สุดตามแบบ ให้แทนด้วยแนวเขตจริง)', 100, svg(markup, { x0: Math.min(G.frame.x0 + 0.2, m.site.x0 - 1.3), x1: m.site.x1 + 2.6, y0: m.site.y0 - 0.8, y1: Math.max(G.frame.y1, m.site.y1 + 1.4) }, 100))}
      <div style="flex:0 1 126mm;min-width:88mm"><h4>ตรวจเกณฑ์เบื้องต้น</h4>${table(['รายการ', 'เกณฑ์', 'ในแบบ', 'ผล'], chk.map((c) => [many ? esc(c.name) : `${esc(c.name)}<br><small>${esc(c.src)}</small>`, esc(c.rule), esc(c.value), c.ok ? '<span class="ok">ผ่าน</span>' : '<span class="bad">ต้องแก้/ยืนยัน</span>']))}
      <p>ผังบริเวณจริงต้องแสดงอาคารเดิม ถนนสาธารณะ และทางระบายน้ำสาธารณะของที่ดินแปลงนั้น ค่าเกณฑ์เป็นการตรวจเบื้องต้น ให้ผู้ออกแบบยืนยันกับกฎหมายฉบับปัจจุบันและข้อบัญญัติท้องถิ่น</p></div></div>`;
  })());
  for (const [v, f] of V) add(fno('A-03', f), fname('แปลนพื้น', f), '1:100', `${planFig(v, fname('แปลนพื้น', f), { roof: false }, PLAN, () => [...openingDims(v), ...cutMarks(m)])}<div style="width:95mm"><h4>พื้นที่และวัสดุ</h4>${table(['ห้อง', 'ตร.ม.', 'ระดับ', 'ฝ้าสูง', 'วัสดุพื้น'], v.rooms.map((r) => [esc(r.name), polyArea(r.poly.map((p) => pt(m, p))).toFixed(2), `+${fmt(r.level)}`, OUTDOOR.test(r.name) ? '-' : fmt(r.ceiling ?? 2.7), FINISHES[r.finish] || '']))}<p>พื้นที่วัดถึงแนวศูนย์กลางผนัง</p><h4>ผนังและฝ้า (ตามแบบเดิม)</h4><ul>${notes.materials}</ul>${C.ask?.length ? `<h4 class="bad">จุดที่ AI อ่านไม่แน่ใจ ต้องเทียบแบบต้นฉบับ</h4><ul class="bad">${C.ask.slice(0, 14).map((s) => `<li>${esc(s)}</li>`).join('')}${C.ask.length > 14 ? `<li>และอีก ${C.ask.length - 14} รายการ</li>` : ''}</ul>` : ''}</div>`);
  add('A-04', 'แปลนหลังคา', '1:100', planFig(T, 'แปลนหลังคา', { disc: 'roof', roof: false, ghost: 0.25 }, PLAN, () => roofPlan(m)) + `<div style="width:80mm"><h4>หลังคา</h4>${table(['ส่วน', 'ลาด', 'หลังอะเส'], m.roofs.map((r) => [esc(r.name), r.pitch + '°', '+' + fmt(r.eaveH)]))}<ul>${notes.roof(Q.roofArea.toFixed(0))}</ul></div>`);
  add('A-05', 'รูปด้าน 1 และ 2', `1:${ES}`, imgs.A.f + imgs.A.l);
  add('A-06', 'รูปด้าน 3 และ 4', `1:${ES}`, imgs.A.b + imgs.A.r);
  add('A-07', 'รูปตัด A-A และ B-B', `1:${ES}`, imgs.sA + imgs.sB);
  addList('A-08', 'แบบขยายประตู–หน้าต่าง', '1:50', (() => {
    const seen = {}; for (const o of m.openings) { const k = `${o.tag}|${fmt(o.w)}|${fmt(o.h)}|${fmt(o.sill)}`; (seen[k] ||= { o, n: 0 }).n++; }
    return Object.values(seen).sort((a, b) => a.o.tag.localeCompare(b.o.tag)).map(({ o, n }) => { const T = OPENING_TYPES[o.tag], std = T && T.w === o.w && T.h === o.h && T.sill === o.sill; return `<div class="op" style="width:${Math.max(74, (o.w + 1.0) * 20 + 4)}mm"><b style="font-size:13px">${esc(o.tag)}</b> · ${KIND_LABEL[o.kind]} · <b>${n} ชุด</b>${opScale(o) > 50 ? ' · 1:100' : ''}${openingFig(o, m.look?.hood !== 'none')}<div>กว้าง ${fmt(o.w)} × สูง ${fmt(o.h)} ม. ขอบล่าง +${fmt(o.sill)} จากพื้น</div><div>${esc(o.spec || T?.spec || 'ไม่มีรายละเอียดในแบบเดิม ผู้ออกแบบต้องกำหนด')}</div>${std ? '' : '<div class="bad">ขนาดต่างจากตารางในแบบเดิม</div>'}</div>`; });
  })());
  add('A-09', 'ศึกษาแสงแดดและเงา', 'ไม่ตามมาตราส่วน', `<div class="cols" style="gap:3mm;flex-wrap:wrap;justify-content:center">${imgs.shade.map(([n, d, l]) => l.map((x) => `<figure><img src="${x.img}" style="width:101mm;height:61mm;object-fit:cover"><div>${n} เวลา ${hhmm(x.h)} น. · ดวงอาทิตย์สูง ${x.i.alt.toFixed(0)}° ทิศ ${x.i.az.toFixed(0)}°</div></figure>`).join('')).join('')}${imgs.inside.map((x) => `<figure><img src="${x.img}" style="width:84mm;height:50mm;object-fit:cover"><div>แสงเข้าบ้าน 22 ธ.ค. ${hhmm(x.h)} น. (ตัดผนังที่ 1.50 ม.)</div></figure>`).join('')}<div style="width:118mm"><h4>เงื่อนไขการคำนวณ</h4><ul><li>ละติจูด ${m.site.lat}° ลองจิจูด ${m.site.lon}° เวลาไทย UTC+7</li><li>ด้านหลังบ้าน (${notes.back}) หันไปมุมทิศ ${m.site.north}° จากทิศเหนือ</li><li>คิดเฉพาะเงาตัวบ้าน ไม่รวมอาคารและต้นไม้ข้างเคียง</li><li>ให้กรอกพิกัดและทิศของที่ดินจริงก่อนใช้งาน</li></ul></div></div>`, { top: true });

  const flights = (m.stairs || []).slice(0, 2).map((s) => (s.axis === 'x' ? { ...s, axis: undefined, x0: ry(m, s.y0), x1: ry(m, s.y1), yTop: rx(m, s.xTop) } : s));
  if (m.stairs?.length && m.stairs[0].axis === 'x') flights.forEach((f, i) => add(fno('A-10', i + 1), `แบบขยายบันไดในบ้าน${flights.length > 1 ? ` ช่วงที่ ${i + 1}` : ''}`, '1:25', `<div class="cols" style="justify-content:center;gap:12mm">${stairFigs({ ...m, slabs: [], railings: m.railings.filter((r) => r.slope) }, f)}</div><p>รูปนี้แสดงจำนวนขั้น ลูกตั้ง ลูกนอน และระดับ · โครงสร้างบันไดและเหล็กเสริมให้ยึดตามแบบวิศวกรรม</p>`));
  else if (m.stairs?.length) add('A-10', 'แบบขยายบันไดและราวกันตก', '1:25', `<div class="cols" style="justify-content:center;gap:12mm">${stairFigs(m, m.stairs[0])}</div><div style="width:200mm"><h4>รายการไม้</h4><ul>${notes.stair || ''}</ul></div>`);

  for (const [v, f] of V) add(fno('A-11', f), fs('ผังแนวผนังและระยะภายใน', f), '1:100', planFig(v, fs('ผังแนวผนังและระยะภายใน', f), { roof: false, names: 'small' }, PLAN, () => setOut(v)) + (() => { const L = wallList(v), P = (x, y) => `${gridRef(v, 'x', x)} / ${gridRef(v, 'y', y)}`; return `<div style="width:112mm" class="${L.length > 34 ? 'tiny' : ''}"><h4>ตารางแนวผนัง (แนวศูนย์กลาง เทียบกริด หน่วยเมตร)</h4>${table(['ผนัง', 'หนา', 'จุดเริ่ม', 'จุดจบ', 'ยาว', 'หลังผนัง'], L.map(({ w, n, I }) => [n, fmt(w.t), P(I.ax, I.ay), P(I.bx, I.by), I.L.toFixed(3), '+' + fmt(wallTop(v, w, (I.ax + I.bx) / 2, (I.ay + I.by) / 2))]))}<p>ระยะในห้องวัดจากผิวผนังถึงผิวผนัง (ก่อนกรุผิว) · ตรวจระยะรวมกับกริดก่อนก่อทุกครั้ง</p></div>`; })());

  // ---------- โครงสร้าง ----------
  if (has('struct')) {
  add('S-01', 'รายการประกอบแบบโครงสร้าง', '-', `<div class="cols"><div class="col">${C.custom ? `<h4>รายการประกอบแบบ</h4><ul>${notes.struct}</ul><p class="bad">กำลังคอนกรีตและชั้นคุณภาพเหล็กให้ยึดตามแบบต้นฉบับ</p>` : `<h4>รายการประกอบแบบ (จากแผ่น S-01 เดิม)</h4><ol>
    <li>ใช้มาตรฐานกรมโยธาธิการและผังเมือง มยผ. 1101-52 ถึง 1106-52</li><li>คอนกรีต: ชนิด ค.3 กำลังอัดทรงกระบอกที่ 28 วัน ไม่น้อยกว่า 210 กก./ตร.ซม.</li><li>เหล็ก RB6, RB9 ชั้น SR-24 (fy ≥ 2,400 กก./ตร.ซม.)</li><li>เหล็ก DB12 ขึ้นไป ชั้น SD-40 หรือ SD-40T (fy ≥ 4,000 กก./ตร.ซม.) · SD-40T ห้ามต่อด้วยข้อต่อเกลียว</li>
    <li>ฐานรากชนิดแผ่: ใช้เมื่อดินระดับฐานรากรับน้ำหนักปลอดภัยได้มากกว่า 6 ตัน/ตร.ม. ก่อสร้างตาม ${notes.sRef} และยกเลิกเสาเข็มทั้งหมด</li><li>ฐานรากชนิดเสาเข็ม: ใช้เมื่อดินรับไม่ได้ตามข้อ 5 เข็มคอนกรีตอัดแรงหกเหลี่ยมกลวง Ø0.15×6.00 ม. รับน้ำหนักปลอดภัยไม่น้อยกว่า 1.7 ตัน/ต้น</li>
    <li>${SLABS.SP.text}</li><li>เหล็กรูปพรรณ fy ≥ 2,400 กก./ตร.ซม. ปราศจากสนิมขุม เชื่อมไฟฟ้าตลอดแนวสัมผัสโดยรอบ ทาสีกันสนิม LEAD OXIDE ≥ 2 ชั้น</li></ol>`}
    <p class="${pile ? '' : 'bad'}"><b>ชุดนี้เลือก: ${pile ? 'ฐานรากเสาเข็ม' : 'ฐานรากแผ่ (ต้องมีผลทดสอบดินยืนยัน > 6 ตัน/ตร.ม.)'}</b> · ผลทดสอบดิน: ${esc(P.soil) || '................................ (ยังไม่ระบุ)'}</p>
    <h4>แผ่นพื้น</h4>${table(['รหัส', 'หนา', 'เหล็กเสริม', 'แผ่นเดิม'], Object.entries(SLABS).map(([k, s]) => [k, fmt(s.t), s.text, s.ref]))}<h4>เหล็กรูปพรรณ</h4>${table(['รหัส', 'หน้าตัด (มม.)', 'แผ่นเดิม'], Object.entries(STEEL).map(([k, s]) => [k, s.name, s.ref]))}</div>
    <div class="col">${fig('โครงสร้างรวม', 0, `<img src="${imgs.frame}" style="width:150mm">`, 'ภาพ 3 มิติจากโมเดล')}<h4>ส่วนที่เปลี่ยนจากแบบเดิม (วิศวกรต้องตรวจ)</h4>${rev.length ? `<ol class="bad">${rev.map((r) => `<li>${esc(r.text)}</li>`).join('')}</ol>` : `<p class="ok">ไม่มี: ขนาดและช่วงของโครงสร้างตรงกับแบบเลขที่ ${C.structNo}</p>`}</div></div>`, { top: true });
  add('S-02', 'แปลนฐานราก เสาตอม่อ', '1:100', planFig(low, `แปลนฐานราก (${pile ? 'เสาเข็ม' : 'ฐานแผ่'})`, { disc: 'found', roof: false, ghost: 0.14 }) + `<div style="width:80mm"><h4>สรุปฐานราก</h4>${table(['ชนิด', 'ขนาด (ม.)', 'หนา', 'เหล็ก', 'เข็ม/ฐาน', 'จำนวน'], Object.entries(FOOTINGS).filter(([, F]) => !F.alias).map(([k, F]) => [k, `${fmt(F.w)}×${fmt(F.d)}`, fmt(F.t), F.mesh ? `RB${F.mesh[0]}@${F.mesh[1]}#${F.mesh[2] > 1 ? ' 2 ชั้น' : ''}` : `${F.bars}+${F.barsY ?? F.bars} DB12#${F.extra ? ` +${F.extra[0]}RB${F.extra[1]}#` : ''}`, pile ? F.piles.length : '-', m.structure.footings.filter((f) => (FOOTINGS[f.type].alias || f.type) === k).length]))}<p>รวมเสาเข็ม <b>${Q.piles}</b> ต้น (${pile ? `Ø${fmt(PILE.d)}×${PILE.L.toFixed(2)} ม.${PILE.cap ? ` ≥ ${PILE.cap} ตัน/ต้น` : ''}` : 'ไม่ใช้เข็ม'})<br>ท้องฐานราก ${fmt(FOOTING_BOTTOM)} ม. จากระดับพื้นถนน${!C.custom && FOOTINGS.F2?.noCol ? ' (F2 = ฐานชานพักบันได ท้องคาน B0 −0.43)' : ''}</p>${notes.ask ? `<p class="bad">จุดที่ต้องให้ผู้ออกแบบยืนยัน</p><ul class="bad">${notes.ask}</ul>` : ''}</div>`);
  addList('S-03', 'แบบขยายฐานราก', '1:30', Object.keys(FOOTINGS).filter((k) => !FOOTINGS[k].alias).map((k) => footingDetail(C, k, pile, m)));
  for (const [v, f] of V) add(fno('S-04', f), fname('แปลนเสา คาน และพื้น', f), '1:100', planFig(v, fname('แปลนเสา คาน และพื้น', f), { disc: 'floor', roof: false, ghost: 0.1 }) + `<div style="width:72mm"><h4>${fname('คาน', f)}</h4>${table(['คาน', 'ขนาด', 'จำนวนช่วง'], Object.entries(BEAMS).map(([k, b]) => [k, `${fmt(b.b)}×${fmt(b.h)}`, v.structure.beams.filter((x) => x.type === k && x.level === 'floor').length]).filter((r) => r[2]))}<p>ลูกศร SP = ทิศพาดแผ่นพื้นสำเร็จรูป<br>ระดับหลังคาน/พื้น: ${notes.levelsS04(fmt(v.floorLevel))}</p></div>`);
  const RC = roleCount(m), use = (k) => { const l = Object.keys(ROLE).filter((r) => RC[r]?.[k]).map((r) => ROLE[r]); return l.length ? ` (${l.join(' และ')})` : ''; };
  addList('S-05', 'รูปตัดเสาและคาน', '1:15', (C.custom ? Object.entries(COLUMNS).map(([k, c]) => rcSection(k, c, use(k))) : [rcSection('C1', COLUMNS.C1), ...Object.entries(m.structure.colTypes || {}).map(([k, c]) => rcSection(k, c, use(k)))]).concat(Object.entries(BEAMS).filter(([k]) => m.structure.beams.some((b) => b.type === k)).map(([k, b]) => rcSection(k, b))), { top: true });
  add('S-06', notes.steelPlan === 'แปลนเสา คานระดับอะเส' ? 'แปลนคานระดับอะเส' : notes.steelPlan, '1:100', planFig(T, notes.steelPlan, { disc: 'roofbeam', ghost: 0.1 }) + `<div style="width:72mm"><h4>สัญลักษณ์</h4><ul>${notes.tie}</ul>${notes.tieAsk ? `<p class="bad">${notes.tieAsk}</p>` : ''}</div>`);
  add('S-07', 'แปลนโครงหลังคาเหล็ก', '1:100', planFig(T, 'แปลนโครงหลังคาเหล็ก', { disc: 'rafter', ghost: 0.1 }) + `<div style="width:80mm"><h4>รายการเหล็ก (สุทธิ)</h4>${table(['ส่วน', 'ยาวรวม (ม.)', 'น้ำหนัก (กก.)'], Object.entries(STEEL).map(([k, s]) => [s.name, (Q.steel[k] / s.kg).toFixed(1), Q.steel[k].toFixed(0)]))}<ul>${notes.rafter}</ul></div>`);

  { // พิกัดเสาและฐานรากสำหรับวางผัง
    const F = m.structure.footings.map((f, i) => ({ f, n: i + 1, p: pt(m, f.at) })), near = (p) => m.structure.posts.filter((q) => { const c = pt(m, q.at); return Math.hypot(c[0] - p[0], c[1] - p[1]) < 0.3; }).sort((a, b) => (a.base ?? -9) - (b.base ?? -9))[0];
    const row = ({ f, n, p }) => { const T = FOOTINGS[f.type], c = near(p); return [n, `${gridRef(m, 'x', p[0])} / ${gridRef(m, 'y', p[1])}`, p[0].toFixed(3), p[1].toFixed(3), T.alias || f.type, fmt(T.bottom ?? FOOTING_BOTTOM), c?.type || '-', c ? '+' + fmt(c.top) : '-']; };
    if (F.length) { const k = 46, cut = [F.slice(0, k), F.slice(k)].filter((x) => x.length); cut.forEach((L, i) => add(cut.length > 1 ? `S-08/${i + 1}` : 'S-08', 'ผังพิกัดเสาและฐานราก', '1:100', planFig(low, 'ผังหมายเลขฐานราก', { disc: 'found', roof: false, ghost: 0.08 }, PLAN, () => L.map(({ f, n, p }) => tx('S-TEXT', [p[0] + FOOTINGS[f.type].w / 2 + 0.2, p[1] - 0.09], n, 0.26, { bold: true, c: '#b91c1c', halo: true }))) + `<div style="width:112mm" class="${L.length > 30 ? 'tiny' : ''}"><h4>พิกัดศูนย์กลางฐานราก (เมตร)</h4>${table(['ที่', 'กริด x / y', 'x', 'y', 'ฐาน', 'ท้องฐาน', 'เสา', 'หัวเสา'], L.map(row))}<p>หมุดอ้างอิง: กริด ${m.grids.x.map((g) => `${esc(g.id)}=${g.pos.toFixed(3)}`).join(' ')} · ${m.grids.y.map((g) => `${esc(g.id)}=${g.pos.toFixed(3)}`).join(' ')}</p></div>`)); }
  }
  add('S-09', 'รายละเอียดมาตรฐานเหล็กเสริม', '1:20', `${beamTypical()}<div class="cols"><div class="col"><h4>ระยะต่อทาบและงอขอ (ค่าทั่วไป)</h4>${table(['เหล็ก', 'ทาบเหล็กล่าง/เสา (40d)', 'ทาบเหล็กบน (50d)', 'ขอ 90° (12d)', 'ขอปลอก 135° (6d)'], [6, 9, 12, 16, 20].map((d) => { const u = (k, lo = 0) => (Math.ceil(Math.max(lo, (k * d) / 1000) * 20) / 20).toFixed(2); return [`${d < 12 ? 'RB' : 'DB'}${d}`, u(40, 0.3), u(50, 0.3), u(12), u(6, 0.075)]; }))}<p>หน่วยเมตร ปัดขึ้นทีละ 5 ซม. · ต่อเหล็กสลับตำแหน่ง ไม่ต่อพร้อมกันเกินครึ่งหนึ่งของหน้าตัด</p></div><div class="col"><h4>ระยะหุ้มคอนกรีตน้อยที่สุด (ค่าทั่วไป)</h4>${table(['ส่วน', 'ระยะหุ้ม (ซม.)'], [['ฐานราก หล่อติดดิน', '7.5'], ['เสา คาน สัมผัสดินหรือน้ำ', '4–5'], ['เสา คาน ในร่ม', '3'], ['พื้น ผนัง ในร่ม', '2']])}<p class="bad">เป็นค่าใช้งานทั่วไป ถ้าแบบโครงสร้างหรือวิศวกรกำหนดต่างจากนี้ ให้ใช้ค่านั้น</p></div></div>`, { top: true });
  }
  // ---------- ไฟฟ้า ----------
  const used = Object.entries(Q.dev);
  if (has('elec')) {
  add('E-01', 'สัญลักษณ์ รายการประกอบ และไดอะแกรมไฟฟ้า', '-', `<div class="cols"><div class="col">${fig(C.custom ? 'ไดอะแกรมไฟฟ้า' : 'ไดอะแกรมไฟฟ้า (EE-02)', 0, singleLine(C), '')}<h4>ตารางวงจรย่อย</h4>${table(['วงจร', 'โหลด', 'เบรกเกอร์', 'สาย/ท่อ'], CIRCUITS)}</div><div style="width:118mm"><h4>สัญลักษณ์และจำนวน</h4>${table(['', 'รายการ', 'จำนวน'], used.map(([t, n]) => [symSVG(t, m.houseId), DEVICES[t].name, `${n} ${DEVICES[t].unit}`]))}<h4>รายการประกอบ</h4><ul>${notes.elec}</ul></div></div>`, { top: true });
  for (const [v, f] of V) add(fno('E-02', f), fs('ผังไฟฟ้าแสงสว่าง', f), '1:100', planFig(v, fs('ผังไฟฟ้าแสงสว่าง', f), { disc: 'light', roof: false, dims: true }) + `<div style="width:92mm">${fig('แนวเดินสายในโมเดล', 0, `<img src="${imgs.eImg}" style="width:92mm">`, 'เดินเหนือฝ้า')}<p>โหลดแสงสว่างติดตั้ง ${m.elec.devices.reduce((a, d) => a + (DEVICES[d.t].w || 0), 0)} วัตต์ (วงจร ${C.lightCkt})<br>ตัวอักษรข้างโคม = รหัสสวิตช์ที่ควบคุม</p></div>`);
  for (const [v, f] of V) add(fno('E-03', f), fs(C.noHvac || C.custom ? 'ผังเต้ารับไฟฟ้า' : 'ผังเต้ารับ ทีวี และคอมพิวเตอร์', f), '1:100', planFig(v, fs(C.noHvac || C.custom ? 'ผังเต้ารับไฟฟ้า' : 'ผังเต้ารับไฟฟ้า ทีวี LAN', f), { disc: 'power', roof: false }) + `<div style="width:92mm"><h4>ตำแหน่งอุปกรณ์ (เมตร จากกริด ${GX(m)[0].id}/${GY(m)[0].id})</h4>${table(['รหัส', 'ชนิด', 'x', 'y', 'ระดับ', 'วงจร'], v.elec.devices.filter((d) => DEVICES[d.t].sys !== 'light').map((d) => { const [x, y] = pt(m, d.at); return [d.id, DEVICES[d.t].name.split(' ')[0], fmt(x), fmt(y), '+' + fmt(deviceHeight(m, d)), d.ckt || '-']; }))}<p>${notes.power}</p></div>`);
  }
  // ---------- สุขาภิบาล ----------
  if (has('san')) {
  for (const [v, f] of V) add(fno('SN-01', f), fs('แปลนระบบสุขาภิบาล', f), '1:100', planFig(v, fs('แปลนระบบสุขาภิบาล', f), { disc: 'san', roof: false, dims: false }) + `<div style="width:88mm">${fig('แนวท่อในโมเดล', 0, `<img src="${imgs.sImg}" style="width:86mm">`, '')}<h4>ความยาวท่อในแปลน (ไม่รวมแนวดิ่ง)</h4>${table(['ท่อ', 'ยาว (ม.)'], Object.entries(Q.pipes).map(([k, v]) => [k, v.toFixed(1)]))}</div>`);
  const BS = many ? 35 : 25;
  add('SN-02', 'แบบขยายระบบสุขาภิบาลห้องน้ำ', `1:${BS}`, (() => {
    const baths = m.rooms.filter((r) => r.name.includes('ห้องน้ำ')).slice(0, many ? 3 : m.raised ? 2 : 1), figs = (baths.length ? baths : [null]).map((b) => {
    const p = b ? b.poly.map((q) => pt(m, q)) : [[6.5, 6.5], [12, 9.1]], xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
    const f = { x0: Math.min(...xs) - 0.4, x1: Math.max(...xs) + (m.raised || many ? 0.4 : 2.0), y0: Math.min(...ys) - 0.4, y1: Math.max(...ys) + 0.45 };
    return fig(baths.length > 1 ? `แปลนระบบสุขาภิบาล${esc(b.name)}` : 'แปลนระบบสุขาภิบาลห้องน้ำ', BS, svg(planMarkup(V.find(([, f]) => f === (b?.f || 1))[0], { cad: true, disc: 'san', roof: false, dims: false, ghost: 0.4 }).markup, f, BS));
    });
    const E = m.sanitary.equipment.filter((e, i, a) => a.findIndex((x) => x.name === e.name) === i).map((e) => [esc(e.name), m.sanitary.equipment.filter((x) => x.name === e.name).length]);
    return (figs.length > 1 ? `<div class="cols" style="justify-content:center;gap:15mm">${figs.join('')}</div>` : figs[0]) + `<div class="cols"><div class="col">${C.custom ? '<h4>รายการประกอบแบบสุขาภิบาล</h4>' : `<h4>ขนาดท่อย่อยที่ต่อเข้าสุขภัณฑ์ (นิ้ว)</h4>${table(['สุขภัณฑ์', 'CW', 'S', 'V', 'W'], notes.fixtures)}`}${C.custom ? `<ul>${notes.san}</ul>` : ''}<h4>สัญลักษณ์ท่อ</h4><p>${Object.entries(PIPES).map(([k, v]) => `<b style="color:${v.color}">${k}</b> ${v.name}`).join(' · ')}</p><p class="bad">${notes.sanAsk}</p></div><div class="col"><h4>อุปกรณ์</h4>${table(['รายการ', 'จำนวน'], E)}</div></div>`;
  })());
  }
  if (!C.noHvac) for (const [v, f] of V) if (v.hvac.units.length) add(fno('M-01', f), fs('ระบบปรับอากาศและระบายอากาศ', f), '1:100', planFig(v, fs('แปลนปรับอากาศและระบายอากาศ', f), { disc: 'hvac', roof: false }) + (C.custom ? `<div style="width:96mm"><h4>เครื่องปรับอากาศ</h4>${table(['ห้อง', 'ขนาด'], v.hvac.units.filter((u) => u.t === 'wall' || u.t === 'cassette').map((u) => [esc(u.name), esc(u.text)]))}<p>พัดลมดูดอากาศ ${v.hvac.units.filter((u) => u.t === 'fan').length} จุด · ${esc((C.CIRCUITS || []).filter((k) => /แอร์/.test(k[1])).map((k) => `${k[1]} ${k[2]}`).join(' · '))}</p></div>` : `<div style="width:96mm"><h4>เครื่องปรับอากาศ (M-01)</h4>${table(['เครื่อง', 'BTU/ชม.', 'ท่อน้ำยา L/S', 'น้ำทิ้ง', 'CB', 'สาย'], [['FCS-1/01 พักผ่อน (4 ทิศทาง)', '36,000', '3/8" / 3/4"', '1"', '40/1', '2-10, G-6'], ['FCW-1/02 นอน 1 (ผนัง)', '15,000', '1/4" / 3/8"', '3/4"', '20/1', '2-2.5, G-2.5'], ['FCW-1/03 นอน 2 (ผนัง)', '18,000', '1/4" / 1/2"', '3/4"', '20/1', '2-2.5, G-2.5']])}<h4>พัดลมระบายอากาศ</h4>${table(['รหัส', 'ชนิด', 'จำนวน', 'ปริมาณลม'], [['EF-1', 'ใบพัดติดผนัง', '1', '520 CFM'], ['CEF-1', 'ฝังฝ้า', '2', '50 CFM'], ['CEF-2', 'ฝังฝ้า', '1', '80 CFM'], ['CEF-3', 'ฝังฝ้า', '1', '230 CFM']])}<p>ไฟฟ้าพัดลมมาจากวงจรแสงสว่างประจำห้อง สาย 2-2.5/G-2.5 ใน EMT Ø1/2"</p></div>`));
  { const items = interiorOf(m).items; if (items.length) for (const [v, f] of V) { const mine = items.filter((it) => (it.f || 1) === f); if (!mine.length) continue; const n = {}; for (const it of mine) { const k = FURN[it.t].perM ? `${FURN[it.t].name} ยาว ${sizeOf(it)[0].toFixed(2)} ม.` : FURN[it.t].name; n[k] = (n[k] || 0) + 1; } add(fno('I-01', f), fs('ผังตกแต่งภายใน', f), '1:100', planFig(v, fs('ผังตกแต่งภายในและเฟอร์นิเจอร์', f), { disc: 'interior', roof: false, ghost: 0.55 }) + `<div style="width:100mm"><h4>รายการเฟอร์นิเจอร์และครุภัณฑ์</h4>${table(['รายการ', 'จำนวน'], Object.entries(n).map(([k, c]) => [esc(k), c]))}<p class="note">ตำแหน่งและขนาดเป็นแนวทาง ตรวจระยะจริงหน้างานก่อนสั่งผลิต</p></div>`); } }
  if (m.site) { const GQ = gardenQty(m); add('L-01', 'ผังจัดสวนและรายการพรรณไม้', '1:100', planFig(low, 'ผังจัดสวน', { disc: 'garden', roof: false, dims: false, ghost: 0.5 }) + `<div style="width:110mm"><h4>รายการพรรณไม้</h4>${table(['ชื่อ', 'ชื่อวิทยาศาสตร์', 'ขนาดปลูก', 'จำนวน'], Object.entries(GQ.count).map(([t, n]) => [esc(PLANTS[t].name), `<i>${esc(PLANTS[t].sci)}</i>`, esc(PLANTS[t].size), `${n} ต้น`]))}<h4>พื้นที่</h4>${table(['รายการ', 'ตร.ม.'], Object.entries(ZONES).filter(([k]) => GQ.area[k]).map(([k, z]) => [esc(z[0]), GQ.area[k].toFixed(1)]))}<p>วงทึบ = ทรงพุ่มราว 3 ปีหลังปลูก วงประ = ทรงพุ่มเมื่อโตเต็มที่ · ไม้ยืนต้นปลูกห่างตัวบ้านไม่น้อยกว่าครึ่งทรงพุ่ม ขุดหลุม 0.60×0.60×0.60 ม. ผสมดินปลูกและปุ๋ยคอก ค้ำยันไม้ไผ่ 3 ทิศ รดน้ำทุกวันใน 1 เดือนแรก</p></div>`); }
  const shopUse = new Map(); for (const g of estimate(m).groups) for (const i of g.items) if (i.product && !shopUse.has(i.slot)) shopUse.set(i.slot, [esc(i.slot.startsWith('op_') ? i.slot.slice(3) : i.name), esc(i.product.name), esc([i.product.shop, i.product.sku].filter(Boolean).join(' '))]);
  const shopList = [...shopUse.values()];
  const pct = (a, b) => (b ? `${((100 * (a - b)) / b).toFixed(0)}%` : '-');
  add('Q-01', 'ปริมาณวัสดุและประวัติการแก้ไข', '-', `<div class="cols"><div class="col"><h4>ปริมาณงานโครงสร้าง (คิดสุทธิจากแบบนี้ เทียบ ปร.4 เดิม)</h4>${table(['รายการ', 'หน่วย', 'แบบนี้', 'ปร.4 เดิม', 'ต่าง'], [[`เสาเข็ม Ø${fmt(PILE.d)}×${fmt(PILE.L)} ม.`, 'ต้น', Q.piles, ORIGINAL_BOQ.piles], [C.custom ? 'คอนกรีตโครงสร้าง' : 'คอนกรีตโครงสร้าง 210 ksc', 'ลบ.ม.', +Q.concrete.toFixed(1), ORIGINAL_BOQ.concrete], ['คอนกรีตหยาบ', 'ลบ.ม.', +Q.V.lean.toFixed(1), ORIGINAL_BOQ.lean], ...['RB6', 'RB9', 'DB12', 'DB16', 'DB20'].filter((k) => ORIGINAL_BOQ[k] || (C.custom && Q.rebar[k])).map((k) => [`เหล็กเสริม ${k}`, 'กก.', Math.round(Q.rebar[k]), ORIGINAL_BOQ[k]]), ['พื้นสำเร็จรูป SP', 'ตร.ม.', Math.round(Q.plank), ORIGINAL_BOQ.plank], ...(C.steelGroups || Object.keys(STEEL).map((k) => [STEEL[k].name, [k], ORIGINAL_BOQ[k]])).map(([nm, ks, v]) => [nm, 'กก.', Math.round(ks.reduce((a, k) => a + Q.steel[k], 0)), v]), [notes.roofUnit, 'ตร.ม.', Math.round(Q.roofArea), ORIGINAL_BOQ.roof]].filter((r) => !C.custom || r[2] || r[3]).map((r) => [...r.slice(0, 3), r[3] ?? '-', pct(r[2], r[3])]))}<p>ปริมาณนี้คิดสุทธิ ยังไม่รวมระยะทาบ งอขอ เหล็กเสริมพิเศษ และเผื่อเสียหาย ซึ่ง ปร.4 รวมไว้ รายการที่ต่างเกิน 10% ให้ถอดปริมาณซ้ำก่อนสั่งของ · ไม่ใช่ราคากลาง</p></div>
    <div class="col">${shopList.length ? `<h4>สินค้าที่เลือกใช้ (${shopList.length} รายการ)</h4>${table(['ใช้กับ', 'สินค้า', 'ร้าน / รหัส'], shopList)}` : ''}<h4>ประวัติการแก้ไขจากแบบเดิม (${log.length} รายการ)</h4>${log.length ? table(['ที่', 'วันที่', 'รายการ'], log.slice(-45).map((l, i) => [Math.max(0, log.length - 45) + i + 1, new Date(l.t).toLocaleDateString('th-TH'), esc(l.desc)])) : '<p>ยังไม่มีการแก้ไข</p>'}</div></div>`, { top: true });

  // ---------- ปก ----------
  S.unshift({ no: 'A-01', title: 'ปก สารบัญแบบ', scale: '-', cover: true, top: true, body: `<div class="cover" style="width:100%"><h1>${esc(m.name)}</h1><div style="font-size:14px;margin-bottom:3mm">${esc(P.location) || 'สถานที่ก่อสร้าง ........................................................................'} · เจ้าของ ${esc(P.owner) || '................................................'}</div><div class="cols"><div style="width:196mm"><img src="${imgs.hero}" style="width:196mm"><img src="${imgs.back}" style="width:196mm;margin-top:2mm"></div><div class="col"><h4>สารบัญแบบ</h4>__INDEX__<h4>ก่อนยื่นขออนุญาตต้องมีเพิ่ม</h4><ul><li>ลายมือชื่อและเลขใบอนุญาตของสถาปนิก/วิศวกรในทุกแผ่นที่เกี่ยวข้อง พร้อมหนังสือรับรองผู้ประกอบวิชาชีพ</li><li>คำขอ ข.1 สำเนาโฉนด และผังบริเวณของที่ดินจริง</li><li>รายการคำนวณโครงสร้างเมื่อแก้ไขจากแบบเดิม และผลทดสอบดิน</li><li>ตรวจกับข้อบัญญัติของ อบต./เทศบาล/เขต ที่จะยื่น</li></ul></div></div></div>` });

  if (pick) S.splice(0, S.length, ...S.filter((s) => pick.has(s.no)));
  const Z = { A1: 2, A4: 0.7071 }[o.paper] || 1, page = o.paper || 'A3', ink = o.mono ? mono : (h) => h;
  for (const s of S) { let k = 0; s.body = ink(s.body.replace(/<figcaption>/g, () => `<figcaption><i class="bub"><b>${++k}</b><b>${s.no}</b></i>`)); }
  fitSheets(S);
  for (const s of S) { const n = s.body.match(/มาตราส่วน 1:(\d+)</)?.[1]; if (n && /^1:\d+$/.test(s.scale)) s.scale = `1:${n}`; if (!o.list) s.body = tidyHTML(s.body); }
  if (!o.list) fitSheets(S); // จัดตัวอักษรแล้วรูปอาจกว้างขึ้น ตรวจซ้ำ
  if (o.list) return S.map((s) => ({ no: s.no, title: s.title, scale: s.scale }));
  const n = S.length, idx = S.map((s) => [s.no, s.title, s.scale]);
  const sign = (role, name, no) => `<div class="sign"><span class="lab">${role}</span><i>${esc(name) || '(........................................)'}<br>เลขใบอนุญาต ${esc(no) || '......................'}</i></div>`;
  const tb = (s, i) => `<div class="tb"><div><span class="lab">โครงการ</span><h2>${esc(m.name)}</h2></div><div><span class="lab">เจ้าของอาคาร</span>${esc(P.owner) || '&nbsp;'}</div><div><span class="lab">สถานที่ก่อสร้าง</span>${esc(P.location) || '&nbsp;'}${P.deed ? `<br>โฉนด ${esc(P.deed)}` : ''}</div>
    ${sign('สถาปนิก', P.architect, P.architectNo)}${sign('วิศวกรโครงสร้าง', P.engineer, P.engineerNo)}${sign('วิศวกรไฟฟ้า', P.electrical, P.electricalNo)}${sign('วิศวกรสุขาภิบาล', P.sanitaryEng, P.sanitaryNo)}
    <div class="warn">ใช้ก่อสร้างหรือยื่นอนุญาตได้เมื่อผู้ประกอบวิชาชีพตรวจและลงนามแล้วเท่านั้น</div>${rev.length ? `<div class="alert">โครงสร้างต่างจากแบบเดิม ${rev.length} จุด ดู S-01</div>` : ''}
    <div class="g"><span class="lab">ที่มาของข้อมูล</span>${esc(m.source)}</div><div><span class="lab">ตรวจมาตราส่วนหลังพิมพ์: แถบนี้ยาว 50 มม.</span><div class="ruler">0 ———— 50 มม.</div></div><div><span class="lab">ชื่อแผ่น</span><h3>${s.title}</h3></div><div style="display:flex;justify-content:space-between"><span><span class="lab">มาตราส่วน (A3)</span>${s.scale}</span><span><span class="lab">วันที่</span>${new Date().toLocaleDateString('th-TH')}</span><span><span class="lab">แก้ไขครั้งที่</span>${log.length}</span></div><div class="no">${s.no}<div style="font-size:10px;font-weight:400">แผ่นที่ ${i + 1} / ${n}</div></div></div>`;
  return `<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"><title>${esc(m.name)} - ชุดแบบ ${page}</title><link href="https://fonts.googleapis.com/css2?family=Sarabun:wght@400;600;700&display=swap" rel="stylesheet"><style>${CSS}${Z === 1 ? '' : `@page{size:${Z === 2 ? '841mm 594mm' : '297mm 210mm'}}@media print{.sheet{zoom:${Z}}}`}</style></head><body class="${o.mono ? 'mono' : ''}"><div class="tools"><button onclick="print()">พิมพ์ / บันทึก PDF</button> ${n} แผ่น · ตั้งค่าพิมพ์: กระดาษ ${page} แนวนอน${Z === 1 ? '' : ` (${Z === 2 ? 'ขยาย 200%' : 'ย่อ 70.7%'} จาก A3 มาตราส่วนในแบบเป็นของ A3)`}, ขนาด 100%, ขอบกระดาษ "ไม่มี", เปิด "กราฟิกพื้นหลัง"</div>${S.map((s, i) => `<section class="sheet" id="${s.no}"><div class="frame"><div class="draw ${s.top ? 'top' : ''}">${s.cover ? s.body.replace('__INDEX__', (n > 36 ? '<style>.cover .col table{font-size:9.5px;line-height:1.15}.cover .col td,.cover .col th{padding:.3mm 1mm}</style>' : '') + table(['แผ่น', 'ชื่อแบบ', 'มาตราส่วน'], idx)) : s.body}</div>${tb(s, i)}</div></section>`).join('')}</body></html>`;
}

// แผ่นที่รูปล้นกรอบ: ลดเป็นมาตราส่วนมาตรฐานถัดไปจนพอดี (วัดจากการจัดหน้าจริง) และแก้เลขมาตราส่วนให้ตรง
const STD = [10, 15, 20, 25, 30, 50, 75, 100, 125, 150, 200, 250];
const fewerNotes = (html) => html.replace(/<ul class="bad">([\s\S]*?)<\/ul>/, (all, list) => {
  const li = list.match(/<li>[\s\S]*?<\/li>/g) || [], more = +(li.at(-1)?.match(/^<li>และอีก (\d+) รายการ/)?.[1] || 0); if (more) li.pop();
  if (li.length < 2) return all;
  return `<ul class="bad">${li.slice(0, -1).join('')}<li>และอีก ${more + 1} รายการ</li></ul>`;
});
function fitSheets(S) {
  const host = document.createElement('div'), root = host.attachShadow({ mode: 'open' }); host.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden'; document.body.append(host);
  root.innerHTML = `<style>${CSS}</style><section class="sheet"><div class="frame"><div class="draw"></div><div class="tb"></div></div></section>`;
  const d = root.querySelector('.draw');
  const over = (html, top) => {
    d.className = `draw ${top ? 'top' : ''}`; d.innerHTML = html.replace(/ src="data:[^"]*"/g, ''); const R = d.getBoundingClientRect();
    return d.scrollHeight - d.clientHeight > 3 || d.scrollWidth - d.clientWidth > 3 || [...d.querySelectorAll('figure,table')].some((e) => { const r = e.getBoundingClientRect(); return R.top - r.top > 1 || R.left - r.left > 1; });
  };
  const smaller = (html) => html.replace(/<figure>[\s\S]*?<\/figure>/g, (f) => {
    const n = +(f.match(/มาตราส่วน 1:(\d+)</)?.[1] || 0), to = STD.find((v) => v > n); if (!n || !to) return f;
    return f.replace(/style="width:([\d.]+)mm;height:([\d.]+)mm"/, (_, w, h) => `style="width:${((w * n) / to).toFixed(2)}mm;height:${((h * n) / to).toFixed(2)}mm"`).replace(`มาตราส่วน 1:${n}<`, `มาตราส่วน 1:${to}<`);
  });
  try {
    for (const s of S) {
      if (s.cover || !over(s.body, s.top)) continue;
      const was = s.body.match(/มาตราส่วน 1:(\d+)</)?.[1] || 0;
      const fit = (body) => {
        for (const wrap of [(h) => h, (h) => `<div class="tiny" style="display:contents">${h}</div>`]) { // ยังล้นเพราะตารางยาว: ใช้ตารางตัวเล็ก
          let html = body;
          for (let k = 0; k < 7; k++) {
            if (!over(wrap(html), s.top)) { s.body = wrap(html); s.scale = String(s.scale).replace(`1:${was}`, `1:${html.match(/มาตราส่วน 1:(\d+)</)?.[1] || was}`); return true; }
            const h = smaller(html); if (h === html) break; html = h;
          }
        }
        return false;
      };
      // หมายเหตุยาวเกินแผ่น ลดมาตราส่วนเท่าไรก็ไม่พอดี: ตัดข้อท้ายทีละข้อและบอกจำนวนที่เหลือ
      for (let body = s.body; !fit(body);) { const b = fewerNotes(body); if (b === body) break; body = b; }
    }
  } finally { host.remove(); }
}
// ขาวดำแบบพิมพ์ด้วย monochrome.ctb: เส้นและตัวอักษรสีเป็นดำ พื้นสีเป็นเทาอ่อน (รูปถ่ายและภาพ 3 มิติคงสี)
function mono(html) {
  const lum = (c) => { const h = c.length === 4 ? [1, 2, 3].map((i) => parseInt(c[i] + c[i], 16)) : [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)); return [(0.3 * h[0] + 0.59 * h[1] + 0.11 * h[2]) / 255, Math.max(...h) - Math.min(...h)]; };
  const grey = (v) => `#${Math.round(v * 255).toString(16).padStart(2, '0').repeat(3)}`;
  return html.replace(/<svg[\s\S]*?<\/svg>/g, (s) => s.replace(/stroke="(#[0-9a-f]{3,6})"/gi, (_, c) => { const [l, sat] = lum(c); return `stroke="${sat > 24 || l < 0.42 ? '#000' : c}"`; }).replace(/fill="(#[0-9a-f]{3,6})"/gi, (_, c) => { const [l, sat] = lum(c); return `fill="${l < 0.55 ? '#000' : sat > 6 ? grey(0.55 + l * 0.45) : c}"`; }).replace(/fill="rgba\((\d+),(\d+),(\d+),([\d.]+)\)"/g, (_, r, g, b, a) => `fill="${grey(1 - (1 - (0.3 * r + 0.59 * g + 0.11 * b) / 255) * a)}"`));
}
// รายชื่อแผ่นของแบบนี้ โดยไม่ต้องสร้างภาพ
export function listSheets(m, log = []) {
  const three = { stub: true, opts: {}, sunTime: { date: '2026-03-21', hour: 9 }, build() {}, updateSun() {}, perspective: () => '' };
  return buildSheetSet(m, log, three, { list: true });
}

export function openSheetSet(m, log, three, done, opts = {}) {
  const win = window.open('', '_blank');
  if (!win) { alert('เบราว์เซอร์บล็อกหน้าต่างใหม่ กรุณาอนุญาต pop-up แล้วลองอีกครั้ง'); return; }
  win.document.write('<meta charset="utf-8"><p style="font:18px sans-serif;padding:40px">กำลังสร้างชุดแบบ ...</p>');
  setTimeout(() => {
    try {
      const html = buildSheetSet(m, log, three, opts);
      win.document.open(); win.document.write(html); win.document.close();
    } catch (e) { win.document.body.textContent = 'สร้างชุดแบบไม่สำเร็จ: ' + e.message; throw e; } finally { done && done(); }
  }, 60);
}
export { roofSteel };
