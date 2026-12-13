// ชุดแบบก่อสร้างขนาด A3 แนวนอน (420×297 มม.) มาตราส่วนจริงเมื่อพิมพ์ที่ 100%
import { pt, rectOf, wallInfo, wallTopAt, roofUnderside, polyArea, fmt, OPENING_TYPES, FINISHES, KIND_LABEL } from './model.js';
import { FOOTINGS, FOOTING_BOTTOM, PILE, BEAMS, COLUMNS, SLABS, STEEL, DEVICES, CIRCUITS, PIPES, ORIGINAL_BOQ, quantities, structuralReview, permitChecks, deviceHeight, roofSteel } from './engineering.js';
import { planMarkup, siteFrame } from './plan2d.js';
import { primsToSVG, systemPrims, pl, ci, tx, rc, shift, dim } from './systems2d.js';
import { sunPosition, hhmm } from './sun.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const table = (head, rows, cls = '') => `<table class="${cls}"><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
// กล่องวาด: f = ขอบเขตเป็นเมตร, scale = ตัวหารมาตราส่วน
const svg = (markup, f, scale) => `<svg xmlns="http://www.w3.org/2000/svg" style="width:${(((f.x1 - f.x0) * 1000) / scale).toFixed(2)}mm;height:${(((f.y1 - f.y0) * 1000) / scale).toFixed(2)}mm" viewBox="${f.x0} ${-f.y1} ${f.x1 - f.x0} ${f.y1 - f.y0}">${markup}</svg>`;
const fig = (title, scale, body, note = '') => `<figure>${body}<figcaption><b>${title}</b><span>${scale ? `มาตราส่วน 1:${scale}` : note}</span></figcaption></figure>`;
const bars = (l) => l.map(([n, d]) => `${n}-${d >= 12 ? 'DB' : 'RB'}${d}`).join(' + ');

// ---------- แปลน ----------
function planFig(m, title, opts, scale = 100, extra) {
  const { markup, G } = planMarkup(m, { underlay: false, ...opts });
  return fig(title, scale, svg(markup + (extra ? primsToSVG(extra(G)) : ''), G.frame, scale));
}

const cuts = (m) => ({ yA: (m.grids.y.find((g) => g.id === 'C')?.pos ?? 6.5) + 0.7, xB: (m.grids.x[0].pos || 0) + 3.25 });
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
    const I = wallInfo(m, w), v = Math.abs(I.ux) < 0.01;
    for (const p of m.openings.filter((q) => q.wall === w.id)) { const f = (u) => (v ? I.ay + I.uy * u : I.ax + I.ux * u), c = v ? I.ax : I.ay, t = v ? ys : xs; t[c < mid(v ? X : Y) ? 'lo' : 'hi'].push(f(p.at), f(p.at + p.w)); }
  }
  const run = (list, G, mk) => { if (!list.length) return; const u = [...list, ...G.map((g) => g.pos)].sort((a, b) => a - b).filter((v, i, a) => !i || v - a[i - 1] > 0.02); for (let i = 1; i < u.length; i++) o.push(...mk(u[i - 1], u[i])); };
  const D = { h: 0.17, tick: 0.06 }, inX = X, inY = Y.slice(1);
  run(ys.lo, inY, (a, b) => dim([X[0].pos - 0.4, a], [X[0].pos - 0.4, b], undefined, D));
  run(ys.hi, inY, (a, b) => dim([X.at(-1).pos + 1.35, a], [X.at(-1).pos + 1.35, b], undefined, D));
  run(xs.hi, inX, (a, b) => dim([a, Y.at(-1).pos + 1.75], [b, Y.at(-1).pos + 1.75], undefined, D));
  run(xs.lo, inX, (a, b) => dim([a, Y[0].pos - 0.95], [b, Y[0].pos - 0.95], undefined, D));
  return o;
}
function roofPlan(m) {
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
  const r = (id) => m.roofs.find((x) => x.id === id)?.eaveH;
  return [['ระดับพื้นถนน', 0], ['ระดับพื้นชั้นล่าง', m.floorLevel], ['ระดับหลังอะเส 1', r('rf1')], ['ระดับหลังอะเส 2', r('rf2')]].filter((l) => l[1] !== undefined);
}
function viewOverlay(m, ax, flip, u0, u1) {
  const s = flip ? -1 : 1, g = (ax === 'x' ? GX(m) : GY(m)), o = [], base = -0.9;
  o.push(pl('', [[u0 - 0.3, 0], [u1 + 0.3, 0]], { w: 2 }));
  for (const q of g) o.push(pl('', [[s * q.pos, 5.6], [s * q.pos, base - 0.55]], { w: 0.6, dash: '10 3 2 3', c: '#888' }), ci('', [s * q.pos, base - 0.85], 0.3, { fill: '#fff' }), tx('', [s * q.pos, base - 0.95], q.id, 0.3, { bold: true }));
  for (let i = 1; i < g.length; i++) o.push(...dim([s * g[i - 1].pos, base], [s * g[i].pos, base], undefined, { h: 0.2 }));
  levels(m).forEach(([n, h], i) => { const x = u1 + 0.3; o.push(pl('', [[x - 0.1, h], [x + 2.6, h]], { w: 0.6, dash: '8 3 2 3' }), pl('', [[x + 0.1, h + 0.17], [x + 0.3, h + 0.17], [x + 0.2, h + 0.01]], { close: true }), tx('', [x + 0.42, h + (n.endsWith('2') ? -0.2 : 0.05)], `${n} ${h ? '+' : '±'}${fmt(h)}`, 0.17, { anchor: 'start' })); });
  return o;
}
function elevation(m, three, from, title, scale = 75) {
  const ax = from[1] === 'y' ? 'x' : 'y', flip = from === '+y' || from === '-x';
  const lo = ax === 'x' ? -1.6 : -1.1, g = ax === 'x' ? GX(m) : GY(m), a = g[0].pos + lo, b = g.at(-1).pos + 1.7;
  const img = three.lineView(from, { u0: a, u1: b, h0: -0.1, h1: 6.1 }, 110);
  const u0 = flip ? -b : a, u1 = flip ? -a : b, f = { x0: u0 - 0.3, x1: u1 + 3.1, y0: -2.15, y1: 6.2 };
  return fig(title, scale, svg(`<image href="${img}" x="${u0}" y="-6.1" width="${b - a}" height="6.2"/>` + primsToSVG(viewOverlay(m, ax, flip, u0, u1)), f, scale));
}

const hatchDefs = '<defs><pattern id="brick" patternUnits="userSpaceOnUse" width=".09" height=".09" patternTransform="rotate(45)"><rect width=".09" height=".09" fill="#fff"/><line x1="0" y1="0" x2="0" y2=".09" stroke="#333" stroke-width=".018"/></pattern><pattern id="conc" patternUnits="userSpaceOnUse" width=".12" height=".12"><rect width=".12" height=".12" fill="#d7d7d7"/><circle cx=".03" cy=".04" r=".011" fill="#333"/><circle cx=".09" cy=".09" r=".008" fill="#333"/></pattern><pattern id="earth" patternUnits="userSpaceOnUse" width=".2" height=".2" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2=".2" stroke="#777" stroke-width=".02"/></pattern></defs>';
export function sectionPrims(m, ax, at) { // ax = แกนที่ตั้งฉากกับแนวตัด
  const o = [], i = ax === 'y' ? 1 : 0, j = 1 - i, fl = m.floorLevel;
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
  for (const s of m.slabs) { const u = inRect(rectOf(m, s)); if (u) solid(u[0], u[1], Math.max(0, s.top - 0.15), s.top, 'url(#conc)'); }
  for (const w of m.walls) {
    const I = wallInfo(m, w), a = [I.ax, I.ay], b = [I.bx, I.by];
    if (Math.abs(a[i] - b[i]) < 0.01) continue;
    const t = (at - a[i]) / (b[i] - a[i]); if (t < 0 || t > 1) continue;
    const u = a[j] + (b[j] - a[j]) * t, L = t * I.L, x = ax === 'y' ? u : at, y = ax === 'y' ? at : u, top = wallTopAt(m, x, y, !!w.base);
    const op = m.openings.find((k) => k.wall === w.id && L > k.at && L < k.at + k.w), e = w.t / 2;
    const base = w.base || fl - 0.02;
    if (!op) solid(u - e, u + e, base, top, 'url(#brick)');
    else {
      const s0 = fl + op.sill, s1 = s0 + op.h;
      solid(u - e, u + e, base, s0, 'url(#brick)'); solid(u - e, u + e, s1, s1 + 0.1, 'url(#conc)'); solid(u - e, u + e, s1 + 0.1, top, 'url(#brick)');
      o.push(pl('', [[u - 0.02, s0], [u + 0.02, s0], [u + 0.02, s1], [u - 0.02, s1]], { close: true, fill: '#fff' }));
    }
  }
  for (const r of m.roofs) {
    const u = inRect(rectOf(m, r)); if (!u) continue;
    const h = (v) => (ax === 'y' ? roofUnderside(m, r, v, at) : roofUnderside(m, r, at, v)), t = r.thick;
    o.push(pl('', [[u[0], h(u[0]) + t - 0.04], [u[1], h(u[1]) + t - 0.04], [u[1], h(u[1]) + t], [u[0], h(u[0]) + t]], { close: true, fill: '#222', w: 1 }));
    o.push(pl('', [[u[0], h(u[0])], [u[1], h(u[1])]], { w: 0.8 }), pl('', [[u[0], h(u[0])], [u[0], h(u[0]) + t]], { w: 1.2 }), pl('', [[u[1], h(u[1])], [u[1], h(u[1]) + t]], { w: 1.2 }));
  }
  for (const r of m.rooms) {
    if (/เฉลียง|ซักล้าง/.test(r.name)) continue;
    const us = []; const P = r.poly.map((p) => pt(m, p));
    P.forEach((a, k) => { const b = P[(k + 1) % P.length]; if ((a[i] > at) !== (b[i] > at)) us.push(a[j] + ((b[j] - a[j]) * (at - a[i])) / (b[i] - a[i])); });
    us.sort((a, b) => a - b);
    for (let k = 0; k + 1 < us.length; k += 2) {
      const h = fl + (r.ceiling ?? 2.7);
      o.push(pl('', [[us[k] + 0.06, h], [us[k + 1] - 0.06, h]], { w: 1.2 }), tx('', [(us[k] + us[k + 1]) / 2, fl + 0.5], r.name, 0.2, { bold: true }), tx('', [(us[k] + us[k + 1]) / 2, fl + 0.22], `+${fmt(r.level)}`, 0.16));
      if (k === 0) o.push(...dim([us[0] + 0.35, fl], [us[0] + 0.35, h], undefined, { h: 0.16, tick: 0.07 }));
    }
  }
  return o;
}
function section(m, three, ax, at, title, scale) {
  const from = ax === 'y' ? '-y' : '+x', u = ax === 'y' ? 'x' : 'y', g = u === 'x' ? GX(m) : GY(m), a = g[0].pos - 1.6, b = g.at(-1).pos + 1.8;
  const img = three.lineView(from, { u0: a, u1: b, h0: -0.6, h1: 6.1 }, 110, at), f = { x0: a - 0.2, x1: b + 3.1, y0: -2.15, y1: 6.2 };
  const earth = pl('', [[a, -0.02], [b, -0.02], [b, -0.16], [a, -0.16]], { close: true, fill: 'url(#earth)', w: 0, c: 'none' });
  return fig(title, scale, svg(hatchDefs + `<image href="${img}" x="${a}" y="-6.1" width="${b - a}" height="6.7" opacity=".55"/>` + primsToSVG([earth, ...viewOverlay(m, u, false, a, b), ...sectionPrims(m, ax, at)]), f, scale));
}

// ---------- แบบขยายฐานราก ----------
function footingDetail(name, pile) {
  const F = FOOTINGS[name], W = F.w / 2, B = FOOTING_BOTTOM, o = [], y0 = B - 0.6, cy = y0 - F.d / 2 - 0.05;
  o.push(pl('', [[-W - 0.35, 0], [-0.1, 0]], { w: 1.6 }), pl('', [[0.1, 0], [W + 0.35, 0]], { w: 1.6 }), tx('', [-W - 0.1, 0.05], '±0.00', 0.075));
  if (pile) for (const x of [...new Set(F.piles.map((p) => p[0]))]) o.push(pl('', [[x - 0.075, B - 0.36], [x - 0.075, B + 0.03], [x + 0.075, B + 0.03], [x + 0.075, B - 0.36]], { w: 1, dash: '4 2' }));
  o.push(pl('', [[-W, B], [W, B], [W, B + F.t], [0.1, B + F.t], [0.1, 0.14], [-0.1, 0.14], [-0.1, B + F.t], [-W, B + F.t]], { close: true, w: 1.6, fill: 'rgba(200,200,200,.25)' }));
  o.push(pl('', [[-W - 0.05, B - 0.05], [W + 0.05, B - 0.05], [W + 0.05, B], [-W - 0.05, B]], { close: true, fill: '#bbb', w: 0.7 }), pl('', [[-W - 0.05, B - 0.1], [W + 0.05, B - 0.1], [W + 0.05, B - 0.05], [-W - 0.05, B - 0.05]], { close: true, fill: '#eadfc5', w: 0.7 }));
  o.push(pl('', [[-W + 0.1, B + F.t - 0.05], [-W + 0.05, B + F.t - 0.05], [-W + 0.05, B + 0.05], [W - 0.05, B + 0.05], [W - 0.05, B + F.t - 0.05], [W - 0.1, B + F.t - 0.05]], { w: 2, c: '#b91c1c' }));
  for (let i = 0; i < F.bars; i++) o.push(ci('', [-W + 0.08 + ((F.w - 0.16) * i) / (F.bars - 1), B + 0.065], 0.008, { fill: '#b91c1c', c: '#b91c1c' }));
  for (const s of [-1, 1]) o.push(pl('', [[s * 0.06, 0.14], [s * 0.06, B + 0.08], [s * 0.26, B + 0.08]], { w: 1.6, c: '#1d4ed8' }));
  for (let h = B + 0.2; h < 0.13; h += 0.2) o.push(pl('', [[-0.06, h], [0.06, h]], { w: 0.8, c: '#1d4ed8' }));
  const t = (x, y, s) => o.push(tx('', [x, y], s, 0.065, { anchor: 'start' }));
  t(0.16, -0.18, 'ตอม่อ C1: 4-DB12'); t(0.16, -0.28, 'ป.RB6@0.20');
  t(0.16, B + F.t + 0.17, `${F.bars}+${F.bars} DB12 #`); t(0.16, B + F.t + 0.07, `1-${F.tie >= 12 ? 'DB' : 'RB'}${F.tie} รัดรอบ`);
  t(W + 0.08 - W * 2 - 0.08, B - 0.45, 'คอนกรีตหยาบ 1:3:5 หนา 0.05 / ทราย 0.05'); if (pile) t(-W, B - 0.54, `เสาเข็ม หกเหลี่ยมกลวง Ø0.15×6.00 ม. ${F.piles.length} ต้น`);
  o.push(...dim([-W - 0.22, B], [-W - 0.22, 0], fmt(-B), { h: 0.075, tick: 0.03 }), ...dim([W + 0.15, B], [W + 0.15, B + F.t], fmt(F.t), { h: 0.075, tick: 0.03 }));
  o.push(pl('', shift(F.shape, [0, cy]), { close: true, w: 1.6, fill: 'rgba(200,200,200,.2)' }), pl('', shift(rc(0.2, 0.2), [0, cy]), { close: true, fill: '#555' }));
  if (pile) for (const p of F.piles) o.push(pl('', [[p[0] - 0.06, cy + p[1]], [p[0] + 0.06, cy + p[1]]]), pl('', [[p[0], cy + p[1] - 0.06], [p[0], cy + p[1] + 0.06]]));
  const uniq = (l) => [...new Set(l)].sort((a, b) => a - b), xs = [-W, ...(pile ? uniq(F.piles.map((p) => p[0])) : []), W], ys = [-F.d / 2, ...(pile ? uniq(F.piles.map((p) => p[1])) : []), F.d / 2];
  const num = (v) => (Math.abs(v * 100 - Math.round(v * 100)) > 0.01 ? v.toFixed(3) : fmt(v));
  for (let i = 1; i < xs.length; i++) o.push(...dim([xs[i - 1], cy - F.d / 2 - 0.12], [xs[i], cy - F.d / 2 - 0.12], num(xs[i] - xs[i - 1]), { h: 0.055, tick: 0.03 }));
  o.push(...dim([-W, cy - F.d / 2 - 0.26], [W, cy - F.d / 2 - 0.26], fmt(F.w), { h: 0.075, tick: 0.03 }));
  for (let i = 1; i < ys.length; i++) o.push(...dim([-W - 0.1, cy + ys[i - 1]], [-W - 0.1, cy + ys[i]], num(ys[i] - ys[i - 1]), { h: 0.055, tick: 0.03 }));
  o.push(...dim([-W - 0.25, cy - F.d / 2], [-W - 0.25, cy + F.d / 2], fmt(F.d), { h: 0.075, tick: 0.03 }));
  return fig(`ฐานราก ${name} <small>(${F.ref})</small>`, 30, svg(primsToSVG(o), { x0: -W - 0.45, x1: W + 0.5, y0: cy - F.d / 2 - 0.3, y1: 0.17 }, 30));
}

// ---------- รูปตัดคาน/เสา ----------
function rcSection(name, B) {
  const o = [], w = B.b / 2, h = B.h, c = 0.025, bar = (l, dirn, y0) => l.forEach(([n, d], k) => { const y = y0 + dirn * k * 0.035; for (let i = 0; i < n; i++) o.push(ci('', [n === 1 ? 0 : -w + c + 0.014 + ((2 * w - 2 * c - 0.028) * i) / (n - 1), y], Math.max(0.006, d / 2000), { fill: '#b91c1c', c: '#b91c1c' })); });
  o.push(pl('', [[-w, 0], [w, 0], [w, h], [-w, h]], { close: true, w: 1.8, fill: 'rgba(200,200,200,.25)' }), pl('', [[-w + c, c], [w - c, c], [w - c, h - c], [-w + c, h - c]], { close: true, c: '#1d4ed8', w: 1.2 }));
  if (B.bars) bar([[2, B.bars[1]], [0, 0]], 1, c + 0.014), bar([[2, B.bars[1]]], -1, h - c - 0.014);
  else if (name === 'B8') { bar([B.bot[0], B.bot[1]], 1, c + 0.014); bar([B.top[0]], -1, h - c - 0.014); bar([B.top[1]], -1, 0.38); } else { const merge = (l) => (l.length > 1 && l[0][0] === 2 && l[1][0] === 1 ? l : l); // เหล็กกลางอยู่ชั้นเดียวกับเหล็กมุม
    const row = (l, y) => { l = merge(l); l.forEach(([n, d], k) => bar([[k ? 1 : n, d]], 1, y)); }; row(B.top, h - c - 0.014); row(B.bot, c + 0.014); if (B.mid) bar([[B.mid[0], B.mid[1]]], 1, c + 0.05); }
  o.push(...dim([-w, h + 0.03], [w, h + 0.03], fmt(B.b), { h: 0.036, tick: 0.012 }), ...dim([-w - 0.035, 0], [-w - 0.035, h], fmt(h), { h: 0.036, tick: 0.012 }));
  const body = svg(primsToSVG(o), { x0: -w - 0.09, x1: w + 0.03, y0: -0.02, y1: h + 0.09 }, 15);
  const txt = B.bars ? `เหล็กยืน ${bars([B.bars])}` : `บน ${bars(B.top)}<br>ล่าง ${bars(B.bot)}${B.mid ? `<br>เสริมกลาง ${B.mid[0]}-DB${B.mid[1]} L=${fmt(B.mid[2])}` : ''}`;
  return `<div class="sec"><div class="secT">${name} <small>${B.ref}</small></div><div class="secB">${body}<div>${txt}<br>ป.RB${B.stir[0]} @${B.stir[1]}${B.stir[2] ? ` (หัวคาน @${B.stir[2]})` : ''}</div></div>${B.sup ? `<div class="secN">${B.sup}</div>` : ''}</div>`;
}

// ---------- ตารางประตูหน้าต่าง ----------
function openingFig(o) {
  const p = [], w = o.w, h = o.h, f = 0.05, y = o.sill, fix = o.fix || 0;
  p.push(pl('', [[-0.3, 0], [w + 0.3, 0]], { w: 1.6 }), pl('', [[0, y], [w, y], [w, y + h], [0, y + h]], { close: true, w: 1.6, fill: '#fff' }), pl('', [[-0.1, y + h], [w + 0.1, y + h], [w + 0.1, y + h + 0.1], [-0.1, y + h + 0.1]], { close: true, w: 1 }));
  const n = Math.max(1, o.panels || 1), glass = o.kind === 'window' || o.glass, b = y + fix;
  for (let i = 0; i < n; i++) p.push(pl('', [[(w * i) / n + f, b + f], [(w * (i + 1)) / n - f, b + f], [(w * (i + 1)) / n - f, y + h - f], [(w * i) / n + f, y + h - f]], { close: true, fill: glass ? '#e6f2f7' : '#f3e7d8' }));
  if (fix) p.push(pl('', [[f, y + f], [w - f, y + f], [w - f, b - f], [f, b - f]], { close: true, fill: '#e6f2f7' }), tx('', [w / 2, y + fix / 2 - 0.05], 'FIX', 0.13));
  if (o.tag === 'D4') for (let i = 0; i < 6; i++) p.push(pl('', [[0.15, 0.15 + i * 0.06], [w - 0.15, 0.15 + i * 0.06]], { w: 0.7 }));
  if (o.tag === 'D2') p.push(pl('', [[0.15, 1.0], [0.33, 1.0], [0.33, 1.9], [0.15, 1.9]], { close: true, fill: '#e6f2f7' }));
  if (o.kind === 'door' || o.tag === 'W3') p.push(pl('', [[w - f, y + h - f], [f, (b + y + h) / 2], [w - f, b + f]], { dash: '4 3', w: 0.7 }));
  if (o.tag === 'W5') for (let i = 0; i < n; i++) p.push(pl('', [[(w * i) / n + f, y + f], [(w * (i + 0.5)) / n, y + h - f], [(w * (i + 1)) / n - f, y + f]], { dash: '4 3', w: 0.7 }));
  if (o.kind === 'slide' || (o.kind === 'window' && n > 1 && o.tag !== 'W5')) for (const s of n > 1 ? [-1, 1] : [1]) { const c = w / 2 + (n > 1 ? s * (w / n) * 0.5 : 0), q = (b + y + h) / 2; p.push(pl('', [[c - 0.12, q], [c + 0.12, q]]), pl('', [[c + s * 0.05, q + 0.04], [c + s * 0.12, q], [c + s * 0.05, q - 0.04]])); }
  const D = { h: 0.13, tick: 0.05 };
  p.push(...dim([0, y + h + 0.2], [w, y + h + 0.2], undefined, D), ...dim([-0.45, 0], [-0.45, y + h], undefined, D));
  if (y) p.push(...dim([-0.2, 0], [-0.2, y], undefined, D)); if (fix) p.push(...dim([-0.2, y], [-0.2, b], undefined, D));
  return svg(primsToSVG(p), { x0: -0.65, x1: w + 0.35, y0: -0.06, y1: 2.5 }, 50);
}

// ---------- ไดอะแกรมไฟฟ้า EE-02 ----------
function singleLine() {
  const o = [], T = (x, y, s, e = {}) => o.push(tx('', [x, y], s, 2.6, e)), L = (p, e = {}) => o.push(pl('', p, { w: 1.5, ...e }));
  T(40, 86, 'เชื่อมต่อมิเตอร์การไฟฟ้า 15(45)A', { bold: true }); T(34, 82, 'N'); T(42, 82, 'L'); L([[34, 81], [34, 56]]); L([[42, 81], [42, 54]]);
  T(46, 74, '2-1/C-10 NYY in Ø32 มม. HDPE (PN6) ฝังดิน ระยะประมาณ 20 ม.', { anchor: 'start' });
  L([[22, 64], [196, 64], [196, 34], [22, 34]], { close: true, w: 1 }); T(25, 65.5, 'CU', { bold: true });
  o.push(pl('', [[28, 54], [30, 54], [30, 61], [28, 61]], { close: true, fill: '#ddd' }), pl('', [[28, 38], [30, 38], [30, 44], [28, 44]], { close: true, fill: '#ddd' })); T(29, 62, 'G'); T(29, 35, 'N');
  L([[34, 59], [30, 59]]); L([[30, 56], [34, 56]]); L([[8, 56], [28, 56]]); L([[8, 56], [8, 26]]);
  for (const [i, w] of [[0, 5], [1, 3.2], [2, 1.5]]) L([[8 - w, 26 - i * 1.5], [8 + w, 26 - i * 1.5]]); T(1, 19, 'หลักดินทองแดง Ø14.20 มม. ยาว 2.40 ม. ฝังลึก 0.30 ม.', { anchor: 'start' }); T(1, 15, 'สายดิน 1-10 IEC 01 in Ø15 มม. PVC', { anchor: 'start' });
  for (const x of [34, 42]) L([[x, 54], [x + 3, 49]]); L([[34, 49], [34, 41], [30, 41]]); L([[42, 49], [42, 41], [58, 41], [58, 59], [194, 59]]); T(45.6, 50, '50AT-2P', { anchor: 'start', h: 2 }); T(45.6, 47, 'IC≥10kA', { anchor: 'start', h: 2 });
  CIRCUITS.forEach(([f, n, br], i) => {
    const x = 64 + i * 17; o.push(ci('', [x, 59], 0.7, { fill: '#222' })); L([[x, 59], [x, 54]]); L([[x, 54], [x + 3, 49]]); L([[x, 49], [x, 24]]); L([[x - 1.4, 26], [x, 23.5], [x + 1.4, 26]]); T(x - 3, 55.5, f, { bold: true });
    br.split(/ (?=IC|\d+mA|\(M)|(?<=RCBO) /).forEach((s, k) => T(x + 3.6, 47 - k * 3, s, { anchor: 'start', h: 2 })); o.push(tx('', [x + 0.8, 21.5], n, 2.3, { rot: 90, anchor: 'end' }));
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" style="width:205mm;height:102mm" viewBox="-2 -90 205 102">${primsToSVG(o)}</svg>`;
}
const symSVG = (t) => { const d = { id: 'x', t, at: [0, 0], n: 1, dir: [0, 1] }, fake = { elec: { devices: [d], links: [] }, grids: { x: [], y: [] }, floorLevel: 0.4, rooms: [] }; return svg(primsToSVG(systemPrims(fake, DEVICES[t].sys === 'power' ? 'power' : 'light')), { x0: t === 'tvbox' ? -1.05 : -0.65, x1: 0.65, y0: -0.28, y1: t === 'wall' ? 0.55 : 0.36 }, 70); };

const CSS = `@page{size:420mm 297mm;margin:0}*{box-sizing:border-box}html,body{margin:0;background:#888;font:10.5px/1.4 Sarabun,"Leelawadee UI",Tahoma,sans-serif;color:#1a1a1a}
.tools{position:sticky;top:0;z-index:9;background:#1d3a4a;color:#fff;padding:8px 14px;display:flex;gap:14px;align-items:center;font-size:14px}.tools button{font:600 14px Sarabun,sans-serif;padding:5px 16px;border:0;border-radius:6px;background:#2fa37f;color:#fff;cursor:pointer}
.sheet{width:420mm;height:296.8mm;background:#fff;margin:6mm auto;padding:8mm 8mm 8mm 16mm;overflow:hidden;break-after:page;display:flex;position:relative}.sheet:last-child{break-after:auto}
.frame{flex:1;border:.5mm solid #111;display:flex;min-width:0}.draw{flex:1;padding:4mm;min-width:0;display:flex;flex-wrap:wrap;gap:4mm;align-items:center;justify-content:center;align-content:center;overflow:hidden}
.draw.top{align-content:flex-start;align-items:flex-start;justify-content:flex-start}.tb{width:58mm;border-left:.5mm solid #111;display:flex;flex-direction:column;font-size:9.5px}.tb>div{border-bottom:.25mm solid #111;padding:1.4mm 2mm}.tb .g{flex:1}.tb h2{font-size:15px;margin:0;line-height:1.25}.tb h3{font-size:12px;margin:0}.tb .no{font-size:24px;font-weight:700;text-align:center;border-bottom:0}.lab{color:#555;font-size:8.5px;display:block}.sign{height:15.5mm;display:flex;flex-direction:column;justify-content:space-between}.sign i{font-style:normal;border-top:.2mm dotted #333;display:block;padding-top:.4mm;font-size:8.5px}
.warn{background:#fff4d6;font-size:9px}.alert{background:#fde2df;color:#8f1d12;font-weight:600;font-size:9px}
figure{margin:0;text-align:center}figure svg,figure img{display:block;margin:0 auto}figcaption{margin-top:1mm;font-size:12px;border-top:.3mm solid #111;display:inline-flex;gap:8mm;padding:.5mm 3mm}figcaption small{font-weight:400}
table{border-collapse:collapse;width:100%;font-size:10px}th,td{border:.2mm solid #777;padding:.6mm 1.4mm;text-align:left;vertical-align:middle}th{background:#e9eef2}h4{margin:2mm 0 1mm;font-size:12.5px}.col{flex:1;min-width:0}.cols{display:flex;gap:6mm;width:100%;align-items:flex-start}.ok{color:#17694f}.bad{color:#b42318;font-weight:600}ol,ul{margin:0;padding-left:5mm}li{margin:.5mm 0}
.op{border:.2mm solid #999;padding:1.5mm;min-height:78mm}.op svg{display:block}.sec svg{flex:none}.sec{border:.2mm solid #999;width:50.5mm;height:88mm;padding:1.5mm;display:flex;flex-direction:column}.secT{font-weight:700;font-size:13px}.secT small{font-weight:400;color:#666}.secB{display:flex;gap:2mm;flex:1;align-items:center;font-size:10px}.secN{font-size:8.8px;color:#333;border-top:.2mm dashed #999}
.t-room{font:600 .28px Sarabun,Tahoma,sans-serif;fill:#222}.t-small{font:.17px Sarabun,Tahoma,sans-serif;fill:#444}.t-dim{font:.22px Sarabun,Tahoma,sans-serif;fill:#222}.t-grid{font:600 .36px Sarabun,Tahoma,sans-serif;fill:#222}.t-tag{font:600 .19px Sarabun,Tahoma,sans-serif}
.cover h1{font-size:40px;margin:0 0 1mm}.ruler{width:50mm;height:2mm;border:.2mm solid #111;border-top:0;font-size:8px;text-align:center;line-height:1.8mm}
@media print{html,body{background:#fff}.tools{display:none}.sheet{margin:0}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}`;

// สร้าง HTML ของทั้งชุด
export function buildSheetSet(m, log, three) {
  const keepO = { ...three.opts }, keepT = { ...three.sunTime }, P = m.project, Q = quantities(m), rev = structuralReview(m), chk = permitChecks(m), pile = m.structure.foundation === 'pile';
  Object.assign(three.opts, { arch: 'solid', showRoof: true, cut: false, struct: false, steel: false, elec: false, san: false, hvac: false });
  three.build(m, null);
  const S = [], add = (no, title, scale, body, o = {}) => S.push({ no, title, scale, body, ...o });
  const sun = (d, h) => { three.sunTime = { date: d, hour: h }; three.updateSun(); }, Y = keepT.date.slice(0, 4);
  let imgs;
  try {
    sun(`${Y}-03-21`, 9);
    const hero = three.perspective(1500, 900, [-0.75, 0.3, 0.85]), back = three.perspective(1000, 600, [0.8, 0.34, -0.7]);
    const A = { f: elevation(m, three, '-y', 'รูปด้าน 1 (ด้านหน้า)'), l: elevation(m, three, '-x', 'รูปด้าน 2 (ด้านซ้าย)'), b: elevation(m, three, '+y', 'รูปด้าน 3 (ด้านหลัง)'), r: elevation(m, three, '+x', 'รูปด้าน 4 (ด้านขวา)') };
    const { yA, xB } = cuts(m);
    const sA = section(m, three, 'y', yA, 'รูปตัด A-A', 75), sB = section(m, three, 'x', xB, 'รูปตัด B-B', 75);
    const shade = [['03-21', '21 มี.ค. (วิษุวัต)'], ['06-21', '21 มิ.ย. (ครีษมายัน)'], ['12-22', '22 ธ.ค. (เหมายัน)']].map(([d, n]) => [n, `${Y}-${d}`, [9, 12, 15].map((h) => { sun(`${Y}-${d}`, h); return { h, i: sunPosition(m.site.lat, m.site.lon, `${Y}-${d}`, h), img: three.perspective(760, 460, [-0.6, 0.75, 0.75], 1.3) }; })]);
    Object.assign(three.opts, { cut: true }); three.build(m, null);
    const inside = [9, 15].map((h) => { sun(`${Y}-12-22`, h); return { h, img: three.perspective(760, 460, [-0.2, 1, 0.45], 1.1) }; });
    Object.assign(three.opts, { cut: false, arch: 'hide', struct: true, steel: true }); three.build(m, null); sun(`${Y}-03-21`, 9);
    const frame = three.perspective(1100, 800, [-0.7, 0.28, 0.85]);
    Object.assign(three.opts, { arch: 'xray', struct: false, steel: false, elec: true }); three.build(m, null);
    const eImg = three.perspective(900, 600, [-0.5, 0.7, 0.8]);
    Object.assign(three.opts, { elec: false, san: true }); three.build(m, null);
    const sImg = three.perspective(900, 600, [0.8, 0.6, 0.6]);
    imgs = { hero, back, A, sA, sB, shade, inside, frame, eImg, sImg };
  } finally {
    three.opts = keepO; three.sunTime = keepT; three.build(m, null);
  }

  // ---------- สถาปัตย์ ----------
  add('A-02', 'ผังบริเวณและเกณฑ์ขออนุญาต', '1:100', (() => {
    const { markup, G } = planMarkup(m, { disc: 'site', ghost: 0.55, dims: false }), f = siteFrame(m, G.frame);
    return `<div style="display:flex;gap:5mm;align-items:center">${fig('ผังบริเวณ (ที่ดินขนาดน้อยที่สุดตามแบบ ให้แทนด้วยแนวเขตจริง)', 100, svg(markup, { x0: G.frame.x0 + 0.2, x1: m.site.x1 + 2.6, y0: m.site.y0 - 0.8, y1: Math.max(G.frame.y1, m.site.y1 + 1.4) }, 100))}
      <div style="width:126mm"><h4>ตรวจเกณฑ์เบื้องต้น</h4>${table(['รายการ', 'เกณฑ์', 'ในแบบ', 'ผล'], chk.map((c) => [`${esc(c.name)}<br><small>${esc(c.src)}</small>`, esc(c.rule), esc(c.value), c.ok ? '<span class="ok">ผ่าน</span>' : '<span class="bad">ต้องแก้/ยืนยัน</span>']))}
      <p>ผังบริเวณจริงต้องแสดงอาคารเดิม ถนนสาธารณะ และทางระบายน้ำสาธารณะของที่ดินแปลงนั้น ค่าเกณฑ์เป็นการตรวจเบื้องต้น ให้ผู้ออกแบบยืนยันกับกฎหมายฉบับปัจจุบันและข้อบัญญัติท้องถิ่น</p></div></div>`;
  })());
  add('A-03', 'แปลนพื้นชั้นล่าง', '1:100', `${planFig(m, 'แปลนพื้นชั้นล่าง', { roof: false }, 100, () => [...openingDims(m), ...cutMarks(m)])}<div style="width:95mm"><h4>พื้นที่และวัสดุ</h4>${table(['ห้อง', 'ตร.ม.', 'ระดับ', 'ฝ้าสูง', 'วัสดุพื้น'], m.rooms.map((r) => [esc(r.name), polyArea(r.poly.map((p) => pt(m, p))).toFixed(2), `+${fmt(r.level)}`, /เฉลียง|ซักล้าง/.test(r.name) ? '-' : fmt(r.ceiling ?? 2.7), FINISHES[r.finish] || '']))}<p>พื้นที่วัดถึงแนวศูนย์กลางผนัง</p><h4>ผนังและฝ้า (ตามแบบเดิม)</h4><ul><li>ผ1 ก่ออิฐฉาบเรียบทาสี</li><li>ผ2 กระเบื้องเซรามิก 12"×12" (ห้องน้ำ)</li><li>ผ3 กระเบื้องแกรนิต 2"×8" (เสาเฉลียง)</li><li>ฝ1 ยิปซัม 9 มม. · ฝ2 ยิปซัมกันชื้น 9 มม. (ห้องน้ำ)</li><li>ฝ3 ไฟเบอร์ซีเมนต์ 4 มม. · ฝ4 ไฟเบอร์ซีเมนต์มีช่องระบายอากาศ (ชายคา)</li></ul></div>`);
  add('A-04', 'แปลนหลังคา', '1:100', planFig(m, 'แปลนหลังคา', { disc: 'roof', roof: false, ghost: 0.25 }, 100, () => roofPlan(m)) + `<div style="width:80mm"><h4>หลังคา</h4>${table(['ส่วน', 'ลาด', 'หลังอะเส'], m.roofs.map((r) => [esc(r.name), r.pitch + '°', '+' + fmt(r.eaveH)]))}<ul><li>แผ่นเหล็กรีดลอน (METAL SHEET) รวม ${Q.roofArea.toFixed(0)} ตร.ม.</li><li>เชิงชายไม้ไฟเบอร์ซีเมนต์ 8"+8" หนา 12 มม. ทาสี</li><li>FLASHING วัสดุเดียวกับหลังคา</li><li>หลังคา ค.ส.ล. เฉลียง ระดับ +3.55 ผสมน้ำยากันซึม รูระบายน้ำ RD+RL 3"</li></ul></div>`);
  add('A-05', 'รูปด้าน 1 และ 2', '1:75', imgs.A.f + imgs.A.l);
  add('A-06', 'รูปด้าน 3 และ 4', '1:75', imgs.A.b + imgs.A.r);
  add('A-07', 'รูปตัด A-A และ B-B', '1:75', imgs.sA + imgs.sB);
  add('A-08', 'แบบขยายประตู–หน้าต่าง', '1:50', (() => {
    const seen = {}; for (const o of m.openings) { const k = `${o.tag}|${fmt(o.w)}|${fmt(o.h)}|${fmt(o.sill)}`; (seen[k] ||= { o, n: 0 }).n++; }
    return Object.values(seen).sort((a, b) => a.o.tag.localeCompare(b.o.tag)).map(({ o, n }) => { const T = OPENING_TYPES[o.tag], std = T && T.w === o.w && T.h === o.h && T.sill === o.sill; return `<div class="op" style="width:${Math.max(74, (o.w + 1.0) * 20 + 4)}mm"><b style="font-size:13px">${esc(o.tag)}</b> · ${KIND_LABEL[o.kind]} · <b>${n} ชุด</b>${openingFig(o)}<div>กว้าง ${fmt(o.w)} × สูง ${fmt(o.h)} ม. ขอบล่าง +${fmt(o.sill)} จากพื้น</div><div>${esc(o.spec || T?.spec || 'ไม่มีรายละเอียดในแบบเดิม ผู้ออกแบบต้องกำหนด')}</div>${std ? '' : '<div class="bad">ขนาดต่างจากตารางในแบบเดิม</div>'}</div>`; }).join('');
  })());
  add('A-09', 'ศึกษาแสงแดดและเงา', 'ไม่ตามมาตราส่วน', `<div class="cols" style="gap:3mm;flex-wrap:wrap;justify-content:center">${imgs.shade.map(([n, d, l]) => l.map((x) => `<figure><img src="${x.img}" style="width:101mm;height:61mm;object-fit:cover"><div>${n} เวลา ${hhmm(x.h)} น. · ดวงอาทิตย์สูง ${x.i.alt.toFixed(0)}° ทิศ ${x.i.az.toFixed(0)}°</div></figure>`).join('')).join('')}${imgs.inside.map((x) => `<figure><img src="${x.img}" style="width:84mm;height:50mm;object-fit:cover"><div>แสงเข้าบ้าน 22 ธ.ค. ${hhmm(x.h)} น. (ตัดผนังที่ 1.50 ม.)</div></figure>`).join('')}<div style="width:118mm"><h4>เงื่อนไขการคำนวณ</h4><ul><li>ละติจูด ${m.site.lat}° ลองจิจูด ${m.site.lon}° เวลาไทย UTC+7</li><li>ด้านหลังบ้าน (แนว E) หันไปมุมทิศ ${m.site.north}° จากทิศเหนือ</li><li>คิดเฉพาะเงาตัวบ้าน ไม่รวมอาคารและต้นไม้ข้างเคียง</li><li>ให้กรอกพิกัดและทิศของที่ดินจริงก่อนใช้งาน</li></ul></div></div>`, { top: true });

  // ---------- โครงสร้าง ----------
  add('S-01', 'รายการประกอบแบบโครงสร้าง', '-', `<div class="cols"><div class="col"><h4>รายการประกอบแบบ (จากแผ่น S-01 เดิม)</h4><ol>
    <li>ใช้มาตรฐานกรมโยธาธิการและผังเมือง มยผ. 1101-52 ถึง 1106-52</li><li>คอนกรีต: ชนิด ค.3 กำลังอัดทรงกระบอกที่ 28 วัน ไม่น้อยกว่า 210 กก./ตร.ซม.</li><li>เหล็ก RB6, RB9 ชั้น SR-24 (fy ≥ 2,400 กก./ตร.ซม.)</li><li>เหล็ก DB12 ขึ้นไป ชั้น SD-40 หรือ SD-40T (fy ≥ 4,000 กก./ตร.ซม.) · SD-40T ห้ามต่อด้วยข้อต่อเกลียว</li>
    <li>ฐานรากชนิดแผ่: ใช้เมื่อดินระดับฐานรากรับน้ำหนักปลอดภัยได้มากกว่า 6 ตัน/ตร.ม. ก่อสร้างตาม S-02, S-07 ถึง S-10 และยกเลิกเสาเข็มทั้งหมด</li><li>ฐานรากชนิดเสาเข็ม: ใช้เมื่อดินรับไม่ได้ตามข้อ 5 เข็มคอนกรีตอัดแรงหกเหลี่ยมกลวง Ø0.15×6.00 ม. รับน้ำหนักปลอดภัยไม่น้อยกว่า 1.7 ตัน/ต้น</li>
    <li>${SLABS.SP.text}</li><li>เหล็กรูปพรรณ fy ≥ 2,400 กก./ตร.ซม. ปราศจากสนิมขุม เชื่อมไฟฟ้าตลอดแนวสัมผัสโดยรอบ ทาสีกันสนิม LEAD OXIDE ≥ 2 ชั้น</li></ol>
    <p class="${pile ? '' : 'bad'}"><b>ชุดนี้เลือก: ${pile ? 'ฐานรากเสาเข็ม' : 'ฐานรากแผ่ (ต้องมีผลทดสอบดินยืนยัน > 6 ตัน/ตร.ม.)'}</b> · ผลทดสอบดิน: ${esc(P.soil) || '................................ (ยังไม่ระบุ)'}</p>
    <h4>แผ่นพื้น</h4>${table(['รหัส', 'หนา', 'เหล็กเสริม', 'แผ่นเดิม'], Object.entries(SLABS).map(([k, s]) => [k, fmt(s.t), s.text, s.ref]))}<h4>เหล็กรูปพรรณ</h4>${table(['รหัส', 'หน้าตัด (มม.)', 'แผ่นเดิม'], Object.entries(STEEL).map(([k, s]) => [k, s.name, s.ref]))}</div>
    <div class="col">${fig('โครงสร้างรวม', 0, `<img src="${imgs.frame}" style="width:150mm">`, 'ภาพ 3 มิติจากโมเดล')}<h4>ส่วนที่เปลี่ยนจากแบบเดิม (วิศวกรต้องตรวจ)</h4>${rev.length ? `<ol class="bad">${rev.map((r) => `<li>${esc(r.text)}</li>`).join('')}</ol>` : '<p class="ok">ไม่มี: ขนาดและช่วงของโครงสร้างตรงกับแบบเลขที่ S-62076</p>'}</div></div>`, { top: true });
  add('S-02', 'แปลนฐานราก เสาตอม่อ', '1:100', planFig(m, `แปลนฐานราก (${pile ? 'เสาเข็ม' : 'ฐานแผ่'})`, { disc: 'found', roof: false, ghost: 0.14 }) + `<div style="width:80mm"><h4>สรุปฐานราก</h4>${table(['ชนิด', 'ขนาด (ม.)', 'หนา', 'เหล็ก', 'เข็ม/ฐาน', 'จำนวน'], Object.entries(FOOTINGS).map(([k, F]) => [k, `${fmt(F.w)}×${fmt(F.d)}`, fmt(F.t), `${F.bars}+${F.bars} DB12#`, pile ? F.piles.length : '-', m.structure.footings.filter((f) => f.type === k).length]))}<p>รวมเสาเข็ม <b>${Q.piles}</b> ต้น (${pile ? `Ø0.15×${PILE.L.toFixed(2)} ม. ≥ ${PILE.cap} ตัน/ต้น` : 'ไม่ใช้เข็ม'})<br>ท้องฐานราก ${fmt(FOOTING_BOTTOM)} ม. จากระดับพื้นถนน</p></div>`);
  add('S-03', 'แบบขยายฐานราก', '1:30', Object.keys(FOOTINGS).map((k) => footingDetail(k, pile)).join(''));
  add('S-04', 'แปลนเสา คาน และพื้นชั้นล่าง', '1:100', planFig(m, 'แปลนเสา คาน และพื้นชั้นล่าง', { disc: 'floor', roof: false, ghost: 0.1 }) + `<div style="width:72mm"><h4>คานชั้นล่าง</h4>${table(['คาน', 'ขนาด', 'จำนวนช่วง'], Object.entries(BEAMS).map(([k, b]) => [k, `${fmt(b.b)}×${fmt(b.h)}`, m.structure.beams.filter((x) => x.type === k && x.level === 'floor').length]).filter((r) => r[2]))}<p>ลูกศร SP = ทิศพาดแผ่นพื้นสำเร็จรูป<br>ระดับหลังคาน/พื้น: ภายใน +${fmt(m.floorLevel)} · ห้องน้ำ เฉลียง ซักล้าง +0.38 · ที่วางแอร์ +0.30 · คานยื่น BZ ลดระดับตามแบบ S-15</p></div>`);
  add('S-05', 'รูปตัดเสาและคาน', '1:15', rcSection('C1', COLUMNS.C1) + Object.entries(BEAMS).filter(([k]) => m.structure.beams.some((b) => b.type === k)).map(([k, b]) => rcSection(k, b)).join(''), { top: true });
  add('S-06', 'แปลนคานระดับอะเส', '1:100', planFig(m, 'แปลนเสา คานระดับอะเส', { disc: 'roofbeam', ghost: 0.1 }) + `<div style="width:72mm"><h4>สัญลักษณ์</h4><ul><li>BS1 = อะเสเหล็ก [ 150×75×20×3.2 มม.</li><li>CX = ดั้งเหล็กกล่อง 100×75×3.2 มม.</li><li>แผ่นเหล็กหัวเสา 200×200×9 มม. เชื่อมเหล็ก 4Ø9 ฝังลึก 0.30 ม.</li><li>S3 = หลังคา ค.ส.ล. เฉลียง +3.55</li></ul><p class="bad">ให้วิศวกรยืนยัน: แบบ S-04 เดิมไม่แสดงอะเสแนวกริด 2 ช่วง D–E แต่แบบสถาปัตย์ (A-09, A-13) มีผนังก่ออิฐแนวนี้เหนือระดับ +3.65 และไม่ระบุระดับอะเสแนวกริด 2 (โมเดลใช้ +3.80)</p></div>`);
  add('S-07', 'แปลนโครงหลังคาเหล็ก', '1:100', planFig(m, 'แปลนโครงหลังคาเหล็ก', { disc: 'rafter', ghost: 0.1 }) + `<div style="width:80mm"><h4>รายการเหล็ก (สุทธิ)</h4>${table(['ส่วน', 'ยาวรวม (ม.)', 'น้ำหนัก (กก.)'], Object.entries(STEEL).map(([k, s]) => [s.name, (Q.steel[k] / s.kg).toFixed(1), Q.steel[k].toFixed(0)]))}<ul><li>จันทัน (เส้นหนา) ทุกแนวเสา B, C, D, E</li><li>แป (เส้นบาง) ระยะตามแบบ S-05, S-06 เดิม</li><li>SAG ROD 1Ø15 มม. กึ่งกลางช่วง B–C และ D–E</li><li>เหล็กยันแป 1Ø9 มม. ทุกจุด</li><li>หลังคาคลุมซักล้าง: จันทัน/ค้ำยัน [ 125×50×20×3.2 ยึดแผ่นเหล็ก 0.20×0.20 ม. หนา 6 มม. ฝังในเสา ระยะดิ่ง 0.70 ม. (S-17)</li></ul></div>`);

  // ---------- ไฟฟ้า ----------
  const used = Object.entries(Q.dev);
  add('E-01', 'สัญลักษณ์ รายการประกอบ และไดอะแกรมไฟฟ้า', '-', `<div class="cols"><div class="col">${fig('ไดอะแกรมไฟฟ้า (EE-02)', 0, singleLine(), '')}<h4>ตารางวงจรย่อย</h4>${table(['วงจร', 'โหลด', 'เบรกเกอร์', 'สาย/ท่อ'], CIRCUITS)}</div><div style="width:118mm"><h4>สัญลักษณ์และจำนวน</h4>${table(['', 'รายการ', 'จำนวน'], used.map(([t, n]) => [symSVG(t), DEVICES[t].name, `${n} ${DEVICES[t].unit}`]))}<h4>รายการประกอบ</h4><ul><li>ติดตั้งตามมาตรฐานการติดตั้งทางไฟฟ้าสำหรับประเทศไทย วสท. ฉบับล่าสุด</li><li>สาย IEC 01: เฟสสีน้ำตาล ศูนย์สีฟ้า ดินสีเขียว (มอก.11-2553)</li><li>ทดสอบการทำงานทั้งระบบก่อนส่งมอบ</li><li>ตำแหน่งหลักดินไม่ระบุในแปลนเดิม ให้กำหนดหน้างาน</li></ul></div></div>`, { top: true });
  add('E-02', 'ผังไฟฟ้าแสงสว่าง', '1:100', planFig(m, 'ผังไฟฟ้าแสงสว่าง', { disc: 'light', roof: false, dims: true }) + `<div style="width:92mm">${fig('แนวเดินสายในโมเดล', 0, `<img src="${imgs.eImg}" style="width:92mm">`, 'เดินเหนือฝ้า')}<p>โหลดแสงสว่างติดตั้ง ${m.elec.devices.reduce((a, d) => a + (DEVICES[d.t].w || 0), 0)} วัตต์ (วงจร F1)<br>ตัวอักษรข้างโคม = รหัสสวิตช์ที่ควบคุม</p></div>`);
  add('E-03', 'ผังเต้ารับ ทีวี และคอมพิวเตอร์', '1:100', planFig(m, 'ผังเต้ารับไฟฟ้า ทีวี LAN', { disc: 'power', roof: false }) + `<div style="width:92mm"><h4>ตำแหน่งอุปกรณ์ (เมตร จากกริด 1/A)</h4>${table(['รหัส', 'ชนิด', 'x', 'y', 'ระดับ', 'วงจร'], m.elec.devices.filter((d) => DEVICES[d.t].sys !== 'light').map((d) => { const [x, y] = pt(m, d.at); return [d.id, DEVICES[d.t].name.split(' ')[0], fmt(x), fmt(y), '+' + fmt(deviceHeight(m, d)), d.ckt || '-']; }))}<p>แดง = F3 · น้ำเงิน = F2 · ส้ม = F4 · ม่วงประ = ทีวี RG6 · เขียวประ = LAN CAT6</p></div>`);
  // ---------- สุขาภิบาล ----------
  add('SN-01', 'แปลนระบบสุขาภิบาล', '1:100', planFig(m, 'แปลนระบบสุขาภิบาล', { disc: 'san', roof: false, dims: false }) + `<div style="width:88mm">${fig('แนวท่อในโมเดล', 0, `<img src="${imgs.sImg}" style="width:86mm">`, '')}<h4>ความยาวท่อในแปลน (ไม่รวมแนวดิ่ง)</h4>${table(['ท่อ', 'ยาว (ม.)'], Object.entries(Q.pipes).map(([k, v]) => [k, v.toFixed(1)]))}</div>`);
  add('SN-02', 'แบบขยายระบบสุขาภิบาลห้องน้ำ', '1:25', (() => {
    const b = m.rooms.find((r) => r.name.includes('ห้องน้ำ')), p = b ? b.poly.map((q) => pt(m, q)) : [[6.5, 6.5], [12, 9.1]], xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
    const f = { x0: Math.min(...xs) - 0.4, x1: Math.max(...xs) + 2.0, y0: Math.min(...ys) - 0.4, y1: Math.max(...ys) + 0.45 };
    const E = m.sanitary.equipment.filter((e, i, a) => a.findIndex((x) => x.name === e.name) === i).map((e) => [esc(e.name), m.sanitary.equipment.filter((x) => x.name === e.name).length]);
    return fig('แปลนระบบสุขาภิบาลห้องน้ำ', 25, svg(planMarkup(m, { disc: 'san', roof: false, dims: false, ghost: 0.4 }).markup, f, 25)) + `<div class="cols"><div class="col"><h4>ขนาดท่อย่อยที่ต่อเข้าสุขภัณฑ์ (นิ้ว)</h4>${table(['สุขภัณฑ์', 'CW', 'S', 'V', 'W'], [['โถส้วม (WC, FT)', '3/4', '4', '2', '-'], ['อ่างล้างหน้า (LAV)', '3/4', '-', '1 1/2', '2'], ['ฝักบัว (SH)', '3/4', '-', '-', '-'], ['ก๊อกน้ำ (C)', '1/2', '-', '-', '-'], ['อ่างล้าง (SINK)', '1/2', '-', '1 1/2', '2'], ['ช่องระบายน้ำพื้น (FD)', '-', '-', '-', '2']])}<h4>สัญลักษณ์ท่อ</h4><p>${Object.entries(PIPES).map(([k, v]) => `<b style="color:${v.color}">${k}</b> ${v.name}`).join(' · ')}</p><p class="bad">จุดที่ต้องให้ผู้ออกแบบยืนยัน: แปลน SN-04 เดิมไม่แสดงแนวท่อน้ำดีเข้าอ่างล้างจาน และท่อระบายน้ำรอบบ้านลาด 1:400 ซึ่งน้อยกว่าเกณฑ์ 1:200</p></div><div class="col"><h4>อุปกรณ์</h4>${table(['รายการ', 'จำนวน'], E)}</div></div>`;
  })());
  add('M-01', 'ระบบปรับอากาศและระบายอากาศ', '1:100', planFig(m, 'แปลนปรับอากาศและระบายอากาศ', { disc: 'hvac', roof: false }) + `<div style="width:96mm"><h4>เครื่องปรับอากาศ (M-01)</h4>${table(['เครื่อง', 'BTU/ชม.', 'ท่อน้ำยา L/S', 'น้ำทิ้ง', 'CB', 'สาย'], [['FCS-1/01 พักผ่อน (4 ทิศทาง)', '36,000', '3/8" / 3/4"', '1"', '40/1', '2-10, G-6'], ['FCW-1/02 นอน 1 (ผนัง)', '15,000', '1/4" / 3/8"', '3/4"', '20/1', '2-2.5, G-2.5'], ['FCW-1/03 นอน 2 (ผนัง)', '18,000', '1/4" / 1/2"', '3/4"', '20/1', '2-2.5, G-2.5']])}<h4>พัดลมระบายอากาศ</h4>${table(['รหัส', 'ชนิด', 'จำนวน', 'ปริมาณลม'], [['EF-1', 'ใบพัดติดผนัง', '1', '520 CFM'], ['CEF-1', 'ฝังฝ้า', '2', '50 CFM'], ['CEF-2', 'ฝังฝ้า', '1', '80 CFM'], ['CEF-3', 'ฝังฝ้า', '1', '230 CFM']])}<p>ไฟฟ้าพัดลมมาจากวงจรแสงสว่างประจำห้อง สาย 2-2.5/G-2.5 ใน EMT Ø1/2"</p></div>`);
  const pct = (a, b) => `${((100 * (a - b)) / b).toFixed(0)}%`;
  add('Q-01', 'ปริมาณวัสดุและประวัติการแก้ไข', '-', `<div class="cols"><div class="col"><h4>ปริมาณงานโครงสร้าง (คิดสุทธิจากแบบนี้ เทียบ ปร.4 เดิม)</h4>${table(['รายการ', 'หน่วย', 'แบบนี้', 'ปร.4 เดิม', 'ต่าง'], [['เสาเข็ม Ø0.15×6.00 ม.', 'ต้น', Q.piles, ORIGINAL_BOQ.piles], ['คอนกรีตโครงสร้าง 210 ksc', 'ลบ.ม.', +Q.concrete.toFixed(1), ORIGINAL_BOQ.concrete], ['คอนกรีตหยาบ', 'ลบ.ม.', +Q.V.lean.toFixed(1), ORIGINAL_BOQ.lean], ...['RB6', 'RB9', 'DB12', 'DB16', 'DB20'].map((k) => [`เหล็กเสริม ${k}`, 'กก.', Math.round(Q.rebar[k]), ORIGINAL_BOQ[k]]), ['พื้นสำเร็จรูป SP', 'ตร.ม.', Math.round(Q.plank), ORIGINAL_BOQ.plank], ...Object.keys(STEEL).map((k) => [STEEL[k].name, 'กก.', Math.round(Q.steel[k]), ORIGINAL_BOQ[k]]), ['แผ่นหลังคา METAL SHEET', 'ตร.ม.', Math.round(Q.roofArea), ORIGINAL_BOQ.roof]].map((r) => [...r, pct(r[2], r[3])]))}<p>ปริมาณนี้คิดสุทธิ ยังไม่รวมระยะทาบ งอขอ เหล็กเสริมพิเศษ และเผื่อเสียหาย ซึ่ง ปร.4 รวมไว้ รายการที่ต่างเกิน 10% ให้ถอดปริมาณซ้ำก่อนสั่งของ · ไม่ใช่ราคากลาง</p></div>
    <div class="col"><h4>ประวัติการแก้ไขจากแบบเดิม (${log.length} รายการ)</h4>${log.length ? table(['ที่', 'วันที่', 'รายการ'], log.slice(-45).map((l, i) => [Math.max(0, log.length - 45) + i + 1, new Date(l.t).toLocaleDateString('th-TH'), esc(l.desc)])) : '<p>ยังไม่มีการแก้ไข</p>'}</div></div>`, { top: true });

  // ---------- ปก ----------
  S.unshift({ no: 'A-01', title: 'ปก สารบัญแบบ', scale: '-', cover: true, top: true, body: `<div class="cover" style="width:100%"><h1>${esc(m.name)}</h1><div style="font-size:14px;margin-bottom:3mm">${esc(P.location) || 'สถานที่ก่อสร้าง ........................................................................'} · เจ้าของ ${esc(P.owner) || '................................................'}</div><div class="cols"><div style="width:196mm"><img src="${imgs.hero}" style="width:196mm"><img src="${imgs.back}" style="width:196mm;margin-top:2mm"></div><div class="col"><h4>สารบัญแบบ</h4>__INDEX__<h4>ก่อนยื่นขออนุญาตต้องมีเพิ่ม</h4><ul><li>ลายมือชื่อและเลขใบอนุญาตของสถาปนิก/วิศวกรในทุกแผ่นที่เกี่ยวข้อง พร้อมหนังสือรับรองผู้ประกอบวิชาชีพ</li><li>คำขอ ข.1 สำเนาโฉนด และผังบริเวณของที่ดินจริง</li><li>รายการคำนวณโครงสร้างเมื่อแก้ไขจากแบบเดิม และผลทดสอบดิน</li><li>ตรวจกับข้อบัญญัติของ อบต./เทศบาล/เขต ที่จะยื่น</li></ul></div></div></div>` });

  const n = S.length, idx = S.map((s) => [s.no, s.title, s.scale]);
  const sign = (role, name, no) => `<div class="sign"><span class="lab">${role}</span><i>${esc(name) || '(........................................)'}<br>เลขใบอนุญาต ${esc(no) || '......................'}</i></div>`;
  const tb = (s, i) => `<div class="tb"><div><span class="lab">โครงการ</span><h2>${esc(m.name)}</h2></div><div><span class="lab">เจ้าของอาคาร</span>${esc(P.owner) || '&nbsp;'}</div><div><span class="lab">สถานที่ก่อสร้าง</span>${esc(P.location) || '&nbsp;'}${P.deed ? `<br>โฉนด ${esc(P.deed)}` : ''}</div>
    ${sign('สถาปนิก', P.architect, P.architectNo)}${sign('วิศวกรโครงสร้าง', P.engineer, P.engineerNo)}${sign('วิศวกรไฟฟ้า', P.electrical, P.electricalNo)}${sign('วิศวกรสุขาภิบาล', P.sanitaryEng, P.sanitaryNo)}
    <div class="warn">ใช้ก่อสร้างหรือยื่นอนุญาตได้เมื่อผู้ประกอบวิชาชีพตรวจและลงนามแล้วเท่านั้น</div>${rev.length ? `<div class="alert">โครงสร้างต่างจากแบบเดิม ${rev.length} จุด ดู S-01</div>` : ''}
    <div class="g"><span class="lab">ที่มาของข้อมูล</span>${esc(m.source)}</div><div><span class="lab">ตรวจมาตราส่วนหลังพิมพ์: แถบนี้ยาว 50 มม.</span><div class="ruler">0 ———— 50 มม.</div></div><div><span class="lab">ชื่อแผ่น</span><h3>${s.title}</h3></div><div style="display:flex;justify-content:space-between"><span><span class="lab">มาตราส่วน (A3)</span>${s.scale}</span><span><span class="lab">วันที่</span>${new Date().toLocaleDateString('th-TH')}</span><span><span class="lab">แก้ไขครั้งที่</span>${log.length}</span></div><div class="no">${s.no}<div style="font-size:10px;font-weight:400">แผ่นที่ ${i + 1} / ${n}</div></div></div>`;
  return `<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"><title>${esc(m.name)} - ชุดแบบ A3</title><link href="https://fonts.googleapis.com/css2?family=Sarabun:wght@400;600;700&display=swap" rel="stylesheet"><style>${CSS}</style></head><body><div class="tools"><button onclick="print()">พิมพ์ / บันทึก PDF</button> ${n} แผ่น · ตั้งค่าพิมพ์: กระดาษ A3 แนวนอน, ขนาด 100%, ขอบกระดาษ "ไม่มี", เปิด "กราฟิกพื้นหลัง"</div>${S.map((s, i) => `<section class="sheet" id="${s.no}"><div class="frame"><div class="draw ${s.top ? 'top' : ''}">${s.cover ? s.body.replace('__INDEX__', table(['แผ่น', 'ชื่อแบบ', 'มาตราส่วน'], idx)) : s.body}</div>${tb(s, i)}</div></section>`).join('')}</body></html>`;
}

export function openSheetSet(m, log, three, done) {
  const win = window.open('', '_blank');
  if (!win) { alert('เบราว์เซอร์บล็อกหน้าต่างใหม่ กรุณาอนุญาต pop-up แล้วลองอีกครั้ง'); return; }
  win.document.write('<meta charset="utf-8"><p style="font:18px sans-serif;padding:40px">กำลังสร้างชุดแบบ A3 ...</p>');
  setTimeout(() => {
    try {
      const html = buildSheetSet(m, log, three);
      win.document.open(); win.document.write(html); win.document.close();
    } catch (e) { win.document.body.textContent = 'สร้างชุดแบบไม่สำเร็จ: ' + e.message; throw e; } finally { done && done(); }
  }, 60);
}
export { roofSteel };
