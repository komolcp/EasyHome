// การวางจุดและระยะแม่นยำแบบ Revit: จับจุด ระยะชั่วคราวที่พิมพ์แก้ได้ จัดแนว ตัด/ต่อผนัง วัดระยะ
// ทุกฟังก์ชันรับโมเดลแล้วแก้โมเดลที่ให้มา (ผู้เรียกทำสำเนาและบันทึกประวัติเอง)
import { wallInfo, refAt, pt, fmtL } from './model.js';

const E = 1e-3, NS = 'vector-effect="non-scaling-stroke"', mm = (v) => Math.round(v * 1000) / 1000;
const V = (I) => Math.abs(I.ux) < E, H = (I) => Math.abs(I.uy) < E;
const mid = (I) => [(I.ax + I.bx) / 2, (I.ay + I.by) / 2];

// จุดที่จับได้: ปลายผนัง กึ่งกลาง จุดตัดของผนัง จุดตัดกริด
function points(m) {
  const L = m.walls.map((w) => wallInfo(m, w)), out = [];
  for (const I of L) out.push([I.ax, I.ay, 'end', 'ปลายผนัง'], [I.bx, I.by, 'end', 'ปลายผนัง'], [...mid(I), 'mid', 'กึ่งกลางผนัง']);
  for (const a of L) if (V(a)) for (const b of L) if (H(b)) { const x = a.ax, y = b.ay; if (y > Math.min(a.ay, a.by) - E && y < Math.max(a.ay, a.by) + E && x > Math.min(b.ax, b.bx) - E && x < Math.max(b.ax, b.bx) + E) out.push([x, y, 'int', 'จุดตัดผนัง']); }
  for (const x of m.grids.x) for (const y of m.grids.y) out.push([x.pos, y.pos, 'int', `กริด ${x.id}/${y.id}`]);
  return out;
}
const RANK = { end: 0, int: 1, mid: 2 };
const lines = (m, i) => [...m.grids[i ? 'y' : 'x'].map((g) => [g.pos, `กริด ${g.id}`]), ...m.walls.map((w) => wallInfo(m, w)).filter(i ? H : V).map((I) => [i ? I.ay : I.ax, 'แนวผนัง'])];
const near = (L, v, tol) => L.reduce((b, q) => (Math.abs(q[0] - v) <= tol && (!b || Math.abs(q[0] - v) < Math.abs(b[0] - v) - 1e-9) ? q : b), null);
const roundTo = (m, i, v, step) => { const g = m.grids[i ? 'y' : 'x'].reduce((a, q) => (Math.abs(q.pos - v) < Math.abs(a.pos - v) ? q : a)); return mm(g.pos + Math.round((v - g.pos) / step) * step); };

// จับจุดที่ใกล้เมาส์ที่สุด · from = จุดเริ่ม (ล็อกตั้งฉาก และปัดความยาวตามขั้นระยะ)
export function snapPoint(m, w, { step, tol, from }) {
  const hit = points(m).map((p) => [Math.hypot(p[0] - w[0], p[1] - w[1]), p]).filter(([d]) => d <= tol).sort((a, b) => a[0] - b[0] || RANK[a[1][2]] - RANK[b[1][2]])[0]?.[1];
  if (from) {
    const i = Math.abs(w[0] - from[0]) >= Math.abs(w[1] - from[1]) ? 0 : 1, p = [...from];
    if (hit) { p[i] = mm(hit[i]); return { p, kind: Math.abs(hit[1 - i] - from[1 - i]) < E ? hit[2] : 'ext', label: Math.abs(hit[1 - i] - from[1 - i]) < E ? hit[3] : `ตรงแนว${hit[3]}` }; }
    const l = near(lines(m, i), w[i], tol); if (l) { p[i] = mm(l[0]); return { p, kind: 'ext', label: l[1] }; }
    p[i] = mm(from[i] + Math.round((w[i] - from[i]) / step) * step); return { p, kind: '', label: '' };
  }
  if (hit) return { p: [mm(hit[0]), mm(hit[1])], kind: hit[2], label: hit[3] };
  const lx = near(lines(m, 0), w[0], tol), ly = near(lines(m, 1), w[1], tol);
  return { p: [lx ? mm(lx[0]) : roundTo(m, 0, w[0], step), ly ? mm(ly[0]) : roundTo(m, 1, w[1], step)], kind: lx || ly ? 'ext' : '', label: [...new Set([lx?.[1], ly?.[1]].filter(Boolean))].join(' / ') };
}

// ช่องเปิดคงตำแหน่งจริงเมื่อต้นผนังขยับ
function keepOpenings(m, base) {
  for (const w of m.walls) {
    const o = base.walls.find((q) => q.id === w.id); if (!o) continue;
    const A = wallInfo(base, o), B = wallInfo(m, w), s = (A.ax - B.ax) * B.ux + (A.ay - B.ay) * B.uy; if (Math.abs(s) < 1e-6) continue;
    for (const q of m.openings) if (q.wall === w.id) q.at = mm(Math.max(0, Math.min(Math.max(0, B.L - q.w), q.at + s)));
  }
}
// ย้ายผนังขนานตัวเอง: ปลายผนังที่ชนและมุมห้องบนช่วงผนังนี้ตามไปด้วย กริดและผนังอื่นอยู่ที่เดิม
export function moveWall(m, id, value) {
  const base = JSON.parse(JSON.stringify(m)), w = m.walls.find((q) => q.id === id), I = wallInfo(m, w), i = V(I) ? 0 : H(I) ? 1 : -1; if (i < 0) return false;
  const ax = i ? 'y' : 'x', c = i ? I.ay : I.ax, j = 1 - i, lo = Math.min(j ? I.ay : I.ax, j ? I.by : I.bx) - 0.01, hi = Math.max(j ? I.ay : I.ax, j ? I.by : I.bx) + 0.01, f = w.f || 1;
  const on = (p) => { const q = pt(m, p); return Math.abs(q[i] - c) < 0.011 && q[j] > lo && q[j] < hi; }, line = (p) => Math.abs(pt(m, p)[i] - c) < 0.011, set = (p) => { p[i] = refAt(m, ax, mm(value + pt(m, p)[i] - c)); };
  const move = [w.a, w.b];
  for (const q of m.walls) if (q !== w && (q.f || 1) === f) { const a = on(q.a), b = on(q.b); if (line(q.a) && line(q.b) ? a && b : a || b) { if (a) move.push(q.a); if (b) move.push(q.b); } }
  for (const r of m.rooms) if ((r.f || 1) === f) { const n = r.poly.length, k = r.poly.map(on); if (r.poly.every((p, t) => !k[t] || [r.poly[(t + 1) % n], r.poly[(t + n - 1) % n]].every((q) => !line(q) || on(q)))) r.poly.forEach((p, t) => k[t] && move.push(p)); }
  move.forEach(set); keepOpenings(m, base); return true;
}
// เลื่อนปลายผนังตามแนวเดิมจนยาว L ช่องเปิดต้องยังอยู่ในผนัง คืนความยาวที่ได้จริง
export function setEnd(m, id, end, L) {
  const base = JSON.parse(JSON.stringify(m)), w = m.walls.find((q) => q.id === id), I = wallInfo(m, w), ops = m.openings.filter((o) => o.wall === id);
  const min = Math.max(0.1, ...ops.map((o) => (end === 'b' ? o.at + o.w : I.L - o.at))); L = mm(Math.max(min, L));
  const p = end === 'b' ? [I.ax + I.ux * L, I.ay + I.uy * L] : [I.bx - I.ux * L, I.by - I.uy * L];
  w[end] = [V(I) ? w[end][0] : refAt(m, 'x', mm(p[0])), H(I) ? w[end][1] : refAt(m, 'y', mm(p[1]))]; keepOpenings(m, base); return L;
}
// เส้นที่ใกล้จุดคลิกที่สุดของผนัง: แนวกลางหรือผิวผนัง
export function pickLine(m, info, w) {
  if (info?.kind === 'grid') { const g = m.grids[info.axis].find((q) => q.id === info.id); return g && { i: info.axis === 'x' ? 0 : 1, v: g.pos, name: `กริด ${g.id}` }; }
  const q = info?.kind === 'wall' && m.walls.find((x) => x.id === info.id); if (!q) return null;
  const I = wallInfo(m, q), i = V(I) ? 0 : H(I) ? 1 : -1; if (i < 0) return null; const c = i ? I.ay : I.ax;
  const [v, n] = [[c, 'แนวกลาง'], [c - q.t / 2, 'ผิว'], [c + q.t / 2, 'ผิว']].sort((a, b) => Math.abs(a[0] - w[i]) - Math.abs(b[0] - w[i]))[0];
  return { i, v, c, id: q.id, name: `${n}ผนัง ${String(q.name || q.id).replace(/^ผนัง\s*/, '')}` };
}
// ตัดหรือต่อผนังให้ชนเส้น · w = จุดคลิกบนฝั่งที่เก็บไว้
export function trimTo(m, id, line, w) {
  const I = wallInfo(m, m.walls.find((q) => q.id === id)), i = H(I) ? 0 : V(I) ? 1 : -1; if (i < 0 || i !== line.i) return 'ผนังกับเส้นขอบต้องตั้งฉากกัน';
  const a = i ? I.ay : I.ax, d = i ? I.uy : I.ux, t = (line.c ?? line.v) * d - a * d, u = w[i] * d - a * d, end = t > I.L ? 'b' : t < 0 ? 'a' : u < t ? 'b' : 'a', L = end === 'b' ? t : I.L - t;
  return Math.abs(setEnd(m, id, end, L) - mm(L)) > E ? 'มีประตูหรือหน้าต่างอยู่ในช่วงที่จะตัด' : null;
}

// ---------- ระยะชั่วคราวของชิ้นที่เลือก: [{ key, a, b, v, off }] ----------
export function tempDims(m, sel) {
  if (!sel) return [];
  const D = [], add = (key, a, b, off, dir) => { const v = Math.hypot(a[0] - b[0], a[1] - b[1]); if (v > 0.005) D.push({ key, a, b, v: mm(v), off, dir }); };
  if (sel.kind === 'wall') {
    const w = m.walls.find((q) => q.id === sel.id); if (!w) return D; const I = wallInfo(m, w), i = V(I) ? 0 : H(I) ? 1 : -1;
    add('len', [I.ax, I.ay], [I.bx, I.by], w.t / 2 + 0.05);
    if (i < 0) return D;
    const j = 1 - i, c = i ? I.ay : I.ax, lo = Math.min(j ? I.ay : I.ax, j ? I.by : I.bx), hi = Math.max(j ? I.ay : I.ax, j ? I.by : I.bx);
    for (const s of [-1, 1]) {
      let best = null; // ผนังขนานที่ใกล้ที่สุดซึ่งมีช่วงซ้อนกัน
      for (const q of m.walls) { if (q === w) continue; const K = wallInfo(m, q); if (!(i ? H(K) : V(K))) continue; const k = i ? K.ay : K.ax, a = Math.max(lo, Math.min(j ? K.ay : K.ax, j ? K.by : K.bx)), b = Math.min(hi, Math.max(j ? K.ay : K.ax, j ? K.by : K.bx)); if (b - a > 0.05 && (k - c) * s > 0.02 && (!best || (k - best.k) * s < 0)) best = { k, at: (a + b) / 2 }; }
      if (best) { const P = (v) => (i ? [best.at, v] : [v, best.at]); add(s < 0 ? 'neg' : 'pos', P(best.k), P(c), 0); }
    }
  } else if (sel.kind === 'opening') {
    const o = m.openings.find((q) => q.id === sel.id), w = o && m.walls.find((q) => q.id === o.wall); if (!w) return D;
    const I = wallInfo(m, w), P = (u) => [I.ax + I.ux * u, I.ay + I.uy * u], S = m.openings.filter((q) => q.wall === w.id && q !== o), a = Math.max(0, ...S.map((q) => q.at + q.w).filter((v) => v <= o.at + E)), b = Math.min(I.L, ...S.map((q) => q.at).filter((v) => v >= o.at + o.w - E)), off = w.t / 2 + 0.3;
    add('before', P(a), P(o.at), off); add('w', P(o.at), P(o.at + o.w), off); add('after', P(o.at + o.w), P(b), off);
  } else if (sel.kind === 'grid') {
    const i = sel.axis === 'x' ? 0 : 1, G = [...m.grids[sel.axis]].sort((a, b) => a.pos - b.pos), k = G.findIndex((g) => g.id === sel.id), O = m.grids[i ? 'x' : 'y'].map((g) => g.pos), at = Math.min(...O) - 0.35, P = (v) => (i ? [at, v] : [v, at]);
    if (G[k - 1]) add('neg', P(G[k - 1].pos), P(G[k].pos), 0); if (G[k + 1]) add('pos', P(G[k + 1].pos), P(G[k].pos), 0);
  }
  return D;
}

// ---------- วาดทับแปลน (ขนาดตัวอักษรคงที่บนจอ: k = เมตรต่อพิกเซล) ----------
const n = (v) => +v.toFixed(4), ln = (a, b, w = 1, c = '#2f6fed', d = '') => `<line x1="${n(a[0])}" y1="${n(-a[1])}" x2="${n(b[0])}" y2="${n(-b[1])}" stroke="${c}" stroke-width="${w}" ${d && `stroke-dasharray="${d}"`} ${NS} pointer-events="none"/>`;
export function label(p, text, k, { key = '', c = '#1d4ed8', edit = false } = {}) {
  const w = (text.length * 7.2 + 10) * k, h = 18 * k;
  return `<g ${key ? `data-td="${key}"` : 'pointer-events="none"'} class="td${edit ? ' ed' : ''}"><rect x="${n(p[0] - w / 2)}" y="${n(-p[1] - h / 2)}" width="${n(w)}" height="${n(h)}" rx="${n(3 * k)}" fill="#fff" stroke="${c}" stroke-width="${edit ? 1 : 0.5}" ${NS}/><text x="${n(p[0])}" y="${n(-p[1] + 4.5 * k)}" text-anchor="middle" fill="${c}" style="font:600 ${n(12.5 * k)}px Sarabun,Tahoma,sans-serif">${text}</text></g>`;
}
export function dimMark(d, k, edit) {
  if (d.v < 0.005) return '';
  const L = Math.hypot(d.b[0] - d.a[0], d.b[1] - d.a[1]) || 1, u = [(d.b[0] - d.a[0]) / L, (d.b[1] - d.a[1]) / L], N = [-u[1], u[0]], o = d.off ? d.off + 16 * k : 0, A = [d.a[0] + N[0] * o, d.a[1] + N[1] * o], B = [d.b[0] + N[0] * o, d.b[1] + N[1] * o], t = 5 * k;
  const tick = (p) => ln([p[0] - t * (u[0] + N[0]), p[1] - t * (u[1] + N[1])], [p[0] + t * (u[0] + N[0]), p[1] + t * (u[1] + N[1])], 1.6);
  const short = L < 46 * k, m = [(A[0] + B[0]) / 2 + (short ? N[0] * 16 * k : 0), (A[1] + B[1]) / 2 + (short ? N[1] * 16 * k : 0)];
  return (o ? ln(d.a, A, 0.6) + ln(d.b, B, 0.6) : '') + ln(A, B, 1) + tick(A) + tick(B) + label(m, fmtL(d.v), k, { key: d.key, edit });
}
export function wallHandles(m, sel, k) {
  const w = sel?.kind === 'wall' && m.walls.find((q) => q.id === sel.id); if (!w) return '';
  const I = wallInfo(m, w); return [['a', I.ax, I.ay], ['b', I.bx, I.by]].map(([e, x, y]) => `<circle data-kind="wend" data-id="${w.id}" data-axis="${e}" cx="${n(x)}" cy="${n(-y)}" r="${n(6 * k)}" fill="#fff" stroke="#2f6fed" stroke-width="2" ${NS}/>`).join('');
}
export function snapMark(s, k) {
  const [x, y] = [s.p[0], -s.p[1]], r = 7 * k, a = `fill="none" stroke="#d9480f" stroke-width="2" ${NS} pointer-events="none"`;
  const g = { end: `<rect x="${n(x - r)}" y="${n(y - r)}" width="${n(2 * r)}" height="${n(2 * r)}" ${a}/>`, mid: `<polygon points="${n(x)},${n(y - r)} ${n(x + r)},${n(y + r)} ${n(x - r)},${n(y + r)}" ${a}/>`, int: `<path d="M${n(x - r)},${n(y - r)}L${n(x + r)},${n(y + r)}M${n(x + r)},${n(y - r)}L${n(x - r)},${n(y + r)}" ${a}/>`, ext: `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r * 0.6)}" ${a}/>` }[s.kind] || `<circle cx="${n(x)}" cy="${n(y)}" r="${n(2.5 * k)}" fill="#2f6fed" pointer-events="none"/>`;
  return g + (s.label ? label([s.p[0], s.p[1] - 22 * k], s.label, k, { c: '#d9480f' }) : '');
}
export const guide = (a, b, w, d) => ln(a, b, w, '#2f6fed', d);
