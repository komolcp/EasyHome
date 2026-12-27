// แยกเสาคอนกรีตเป็นช่วงตามหน้าที่: ตอม่อ (ฐานรากถึงคานคอดิน) · เสาใต้ถุน · เสารับชั้นบนหรือหลังคา · เสาตั้งบนคาน
// ตอม่ออยู่ในดิน สั้น มีดินยันข้าง รับแรงทั้งหมดรวมคานคอดิน · เสาอยู่เหนือพื้น ยาวกว่า ต้องดูความชะลูด รับเฉพาะแรงจากด้านบน
import { pt, storeys, levelOf } from './model.js';

export const ROLE = { stub: 'ตอม่อ', under: 'เสาใต้ถุน', col: 'เสา', plant: 'เสาตั้งบนคาน' };
const COVER = { stub: 0.04, col: 0.035 }; // ระยะหุ้มเหล็กทั่วไป: ถูกดิน 4 ซม. (เหล็กไม่เกิน 16 มม.) ในอาคาร 3.5 ซม.
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), f2 = (v) => (Math.round(v * 100) / 100).toFixed(2);
const near = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1e-9))); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
const area = (T) => (T.bars[0] * Math.PI * (T.bars[1] / 10) ** 2) / 4;

const beamTops = (m, at) => m.structure.beams.filter((b) => b.level !== 'roof' && near(at, pt(m, b.a), pt(m, b.b)) < 0.3).map((b) => b.top);
// ระดับหัวตอม่อ: คานคอดินที่จุดนั้น ถ้าไม่มีคานใช้ระดับดิน · บ้านยกใต้ถุน ตอม่อสิ้นสุดที่ดิน ช่วงเหนือดินเป็นเสาใต้ถุน
export function stubTop(m, at) {
  const fl = m.floorLevel || 0; if (fl >= 1) return { lv: 0, tied: beamTops(m, at).some((v) => Math.abs(v) < 0.6) };
  const g = beamTops(m, at).filter((v) => v <= fl + 0.35 && v >= -0.6); return g.length ? { lv: Math.max(...g), tied: true } : { lv: 0, tied: false };
}
// ช่วงของเสาหนึ่งต้น เรียงจากล่างขึ้นบน: [{ role, lo, hi, tied, skip }] · skip = ชั้นที่เสาผ่านโดยไม่มีคานยึด
export function segments(m, p, base) {
  const at = pt(m, p.at), fl = m.floorLevel || 0, g = stubTop(m, at), tops = beamTops(m, at), cuts = [], skip = [], out = [];
  if (p.base === undefined) { if (p.top <= g.lv + 0.5 || p.top <= Math.min(fl, 1) + 0.35) return [{ role: 'stub', lo: base, hi: p.top, tied: g.tied, skip: [] }]; cuts.push(g.lv); }
  for (const f of storeys(m)) { const lv = levelOf(m, f); if ((f === 1 && fl < 1) || lv < base + 0.5 || lv > p.top - 0.5) continue; const b = tops.filter((v) => Math.abs(v - lv) < 0.45); if (b.length) cuts.push(Math.max(...b)); else skip.push(lv); }
  const L = [base, ...cuts, p.top], stub = p.base === undefined, on = p.base !== undefined && !m.structure.posts.some((q) => q !== p && dist(pt(m, q.at), at) < 0.35 && q.top >= p.base - 0.35 && (q.base ?? -9) < p.base);
  for (let i = 0; i + 1 < L.length; i++) { const lo = L[i], hi = L[i + 1]; out.push({ role: stub && !i ? 'stub' : on && !i ? 'plant' : fl >= 1 && lo < fl - 0.5 ? 'under' : 'col', lo, hi, tied: i || !stub ? true : g.tied, skip: skip.filter((v) => v > lo && v < hi) }); }
  return out;
}
// ช่องว่างระหว่างเหล็กยืนที่แคบที่สุด (ม.) เมื่อหักระยะหุ้มและปลอกแล้ว: เหล็กมุม 4 เส้น ที่เหลือแบ่งเข้าด้านยาวก่อน
export function barGap(T, role) {
  const lo = Math.min(T.b, T.h), hi = Math.max(T.b, T.h), half = Math.max(0, Math.ceil((T.bars[0] - 4) / 2)), s = Math.floor((half * lo) / (lo + hi) + 1e-6), d = T.bars[1] / 1000, gap = (w, n) => (w - 2 * (COVER[role] || COVER.col) - (2 * T.stir[0]) / 1000 - n * d) / (n - 1);
  return Math.min(gap(lo, 2 + s), gap(hi, 2 + half - s));
}

// ข้อสังเกตเฉพาะเรื่องเสากับตอม่อ จัดกลุ่มตามเรื่อง: [{ key, text, ids }]
export function roleChecks(m, C) {
  const S = m.structure, G = {}, add = (key, p, tag) => { const g = (G[key] ||= { ids: [], tags: new Set() }); g.ids.push(p.id); g.tags.add(tag); }, all = (S?.posts || []).filter((p) => C.COLUMNS[p.type]).map((p) => ({ p, T: C.COLUMNS[p.type], at: pt(m, p.at), segs: segments(m, p, p.base ?? (C.FOOTING_BOTTOM ?? -1)) }));
  for (const q of all) {
    const { p, T, at, segs } = q, stub = segs.find((s) => s.role === 'stub');
    if (stub) {
      if (barGap(T, 'stub') < 0.0295) add('tight', p, `${p.type} ${f2(T.b)}×${f2(T.h)}`);
      const up = segs.length > 1 ? null : all.find((o) => o !== q && o.p.base !== undefined && dist(o.at, at) < 0.3 && Math.abs(o.p.base - p.top) < 0.35);
      if (up) {
        if (up.T.b > T.b + 0.005 || up.T.h > T.h + 0.005) add('small', p, `${p.type} ${f2(T.b)}×${f2(T.h)} ใต้เสา ${up.p.type} ${f2(up.T.b)}×${f2(up.T.h)}`);
        if (area(up.T) > area(T) * 1.02) add('steel', p, `${p.type} ${area(T).toFixed(1)} ใต้เสา ${up.p.type} ${area(up.T).toFixed(1)} ตร.ซม.`);
        const e = dist(up.at, at); if (e > Math.max(0.05, (Math.min(T.b, T.h) - Math.min(up.T.b, up.T.h)) / 2 + 0.02)) add('off', p, `${p.type} เยื้อง ${Math.round(e * 100)} ซม.`);
      }
    }
    for (const s of segs) if (s.skip.length) add('tall', p, `${p.type} ช่วง ${s.lo < 0 ? '' : '+'}${f2(s.lo)} ถึง +${f2(s.hi)}`);
  }
  const say = { small: 'ตอม่อหน้าตัดเล็กกว่าเสาที่ตั้งอยู่ ตอม่อควรใหญ่เท่าหรือใหญ่กว่าเสา', steel: 'เหล็กยืนตอม่อน้อยกว่าเสาด้านบน เหล็กเสาต้องต่อลงถึงฐานรากครบทุกเส้น', off: 'ศูนย์กลางเสาไม่ตรงกับตอม่อ ทำให้ตอม่อและฐานรากรับแรงเยื้องศูนย์', tight: 'ตอม่อแคบ เมื่อหุ้มเหล็ก 4 ซม. กันความชื้นในดินแล้วเหลือช่องเทคอนกรีตไม่ถึง 3 ซม. (ตอม่อสำเร็จรูปให้ดูแบบผู้ผลิต)', tall: 'เสาผ่านระดับพื้นชั้นบนโดยไม่มีคานยึด จึงคิดเป็นเสายาวช่วงเดียว' };
  return Object.keys(say).filter((k) => G[k]).map((k) => ({ key: k, ids: G[k].ids, text: `${say[k]}: ${[...G[k].tags].slice(0, 4).join(', ')}${G[k].tags.size > 4 ? ` และอีก ${G[k].tags.size - 4} แบบ` : ''} (${G[k].ids.length} ต้น)` }));
}
// จำนวนแยกตามหน้าที่และชนิดหน้าตัด: { stub: {C1: 4}, col: {...} } · เสาต้นเดียวที่ยาวต่อเนื่องนับทั้งตอม่อและเสา
export function roleCount(m) {
  const o = {}; for (const p of m.structure?.posts || []) for (const r of new Set(segments(m, p, p.base ?? -1).map((s) => s.role))) { (o[r] ||= {})[p.type] = (o[r][p.type] || 0) + 1; } return o;
}
// แบบที่เขียนหมายเหตุ "ตอม่อ 0.25x0.25 8DB16" ไว้กับเสา: คืนหน้าตัดตอม่อที่ต่างจากเสา
export function stubNote(txt, T) {
  const q = (txt || '').match(/^ตอม่อ\s*(?:([\d.]+)x([\d.]+))?\s*(?:(\d+)DB(\d+)(?![\d+]))?/); if (!q || (!q[1] && !q[3])) return null;
  const n = { ...T, ...(q[1] ? { b: +q[1], h: +q[2] } : {}), ...(q[3] ? { bars: [+q[3], +q[4]] } : {}) }; return n.b === T.b && n.h === T.h && n.bars[0] === T.bars[0] && n.bars[1] === T.bars[1] ? null : n;
}
