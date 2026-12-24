// ตำแหน่งฝ้าเพดานที่ติดตั้งได้จริง: ไม่ทะลุพื้น คาน ชานพักบันได หรือหลังคา · โถงบันไดไม่มีฝ้าขวางช่องบันได · โรงจอดรถเปิดโล่งไม่มีฝ้าลอย
import { pt, rectOf, inPoly, polyArea, roofCovers, roofUnderside, levelOf, storeys, OUTDOOR } from './model.js';
import { context, roomIs } from './autogen.js';

const STAIR = /บันได/, UNDER = /ใต้|เก็บของ/, GAP = 0.03;
// ของที่อยู่เหนือห้องนี้และเป็นเพดานกั้น: { h: ระดับใต้ท้อง, has(x,y), xs, ys }
function above(full, f, level) {
  const out = [], push = (p, h) => out.push({ h, has: (x, y) => inPoly(x, y, p, 0), xs: p.map((q) => q[0]), ys: p.map((q) => q[1]) });
  const box = (b, h) => push([[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]], h);
  for (const r of full.rooms) if ((r.f || 1) > f && r.level > level + 1.2) push(r.poly.map((q) => pt(full, q)), r.level - 0.12);
  for (const s of full.slabs) if (s.top > level + 1.2) box(rectOf(full, s), s.top - (s.t || 0.1));
  return out;
}
const memo = new WeakMap();
// คืน { cells: [{ pts, h }], none: เหตุผลที่ไม่มีฝ้า }
export function ceilingOf(full, f, room, c) {
  const k = c.rooms.find((q) => q.r === room || q.r.id === room.id); if (!k || k.out || OUTDOOR.test(room.name)) return { cells: [], none: 'นอกอาคาร' };
  // ด้านที่เปิดออกนอกบ้านโดยไม่มีผนัง
  let per = 0, open = 0; const inner = f > 1 ? full.rooms.filter((r) => (r.f || 1) < f && !OUTDOOR.test(r.name) && !roomIs(r, 'garage')).map((r) => r.poly.map((q) => pt(full, q))) : []; // ช่องเปิดโล่งหรือช่องบันไดติดห้องชั้นบน ไม่ใช่ด้านนอกบ้าน
  k.p.forEach((a, i) => {
    const b = k.p[(i + 1) % k.p.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 0.3)); per += L;
    for (let j = 0; j < n; j++) { const t = (j + 0.5) / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t; if (c.onWall(x, y, 0.15)) continue; const nx = ((b[1] - a[1]) / (L || 1)) * 0.25, ny = (-(b[0] - a[0]) / (L || 1)) * 0.25; if (![[x + nx, y + ny], [x - nx, y - ny]].some((q) => { const o = c.at(...q); return (o && o !== k && !o.out && !roomIs(o.r, 'garage')) || (!o && f > 1 && inner.some((p) => inPoly(...q, p, 0))); })) open += L / n; }
  });
  if (open / (per || 1) > (roomIs(room, 'garage') ? 0.2 : 0.45)) return { cells: [], none: 'เปิดโล่ง' };
  const top = levelOf(full, storeys(full).at(-1)), stair = STAIR.test(room.name) && !UNDER.test(room.name) && !/โถง/.test(room.name), H = +room.ceiling > 0 ? +room.ceiling : 2.7;
  let want = room.level + H;
  const cover = above(full, f, room.level);
  if (stair && !(+room.ceiling > 0)) { if (full.upper?.length && f < storeys(full).at(-1)) { const hs = full.rooms.filter((r) => r.f === storeys(full).at(-1) && +r.ceiling > 0).map((r) => +r.ceiling); want = top + (hs.length ? Math.min(...hs) : 2.6); } } // โถงบันไดสูงขึ้นไปถึงฝ้าชั้นบนสุด
  const limit = (x, y) => { let h = want; for (const s of cover) if (s.h - GAP < h && s.has(x, y)) h = s.h - GAP; return h; };
  // ใต้หลังคาลาด: ฝ้าทั้งห้องอยู่ต่ำกว่าจุดต่ำสุดของใต้หลังคาในห้อง
  let roof = Infinity; const cx = (k.x0 + k.x1) / 2, cy = (k.y0 + k.y1) / 2;
  for (const [x, y] of [...k.p.map(([x, y]) => [x + Math.sign(cx - x) * 0.12, y + Math.sign(cy - y) * 0.12]), [cx, cy]]) for (const r of full.roofs) if (inPoly(x, y, k.p, 0) && roofCovers(full, r, x, y)) { const h = roofUnderside(full, r, x, y); if (h > room.level + 1.8) roof = Math.min(roof, h - GAP); }
  if (roof < want && want - roof < 0.6) want = roof;
  const hit = cover.filter((s) => s.h - GAP < want);
  if (!hit.length) return { cells: [{ pts: k.p, h: want }] };
  // แบ่งตามแนวขอบของสิ่งที่อยู่เหนือห้อง
  const uniq = (l, a, b) => [...new Set([a, b, ...l.filter((v) => v > a + 0.02 && v < b - 0.02)].map((v) => Math.round(v * 1000) / 1000))].sort((p, q) => p - q);
  const landings = stair ? [] : hit, use = stair ? hit.filter((s) => s.h > room.level + 2.3) : landings; // ชานพักในช่องบันไดไม่ใช่ฝ้า
  const X = uniq([...k.p.map((q) => q[0]), ...use.flatMap((s) => s.xs)], k.x0, k.x1), Y = uniq([...k.p.map((q) => q[1]), ...use.flatMap((s) => s.ys)], k.y0, k.y1), cells = [];
  const square = k.p.every((a, i) => { const b = k.p[(i + 1) % k.p.length]; return Math.abs(a[0] - b[0]) < 1e-3 || Math.abs(a[1] - b[1]) < 1e-3; });
  const lim = (x, y) => { let h = want; for (const s of use) if (s.h - GAP < h && s.has(x, y)) h = s.h - GAP; return h; };
  if (!square) { const hs = [limit(cx, cy), ...k.p.map(([x, y]) => lim(x + (cx - x) * 0.3, y + (cy - y) * 0.3))].filter((h) => h > room.level + 2); return { cells: [{ pts: k.p, h: Math.min(want, ...hs) }] }; }
  for (let j = 1; j < Y.length; j++) for (let i = 1; i < X.length; i++) { const x = (X[i] + X[i - 1]) / 2, y = (Y[j] + Y[j - 1]) / 2; if (!inPoly(x, y, k.p, 0)) continue; const h = lim(x, y), p = cells.at(-1); if (p && p.j === j && p.i === i - 1 && Math.abs(p.h - h) < 1e-6) { p.pts[1][0] = p.pts[2][0] = X[i]; p.i = i; } else cells.push({ i, j, h, pts: [[X[i - 1], Y[j - 1]], [X[i], Y[j - 1]], [X[i], Y[j]], [X[i - 1], Y[j]]] }); }
  // ส่วนที่ต่ำเพียงแถบแคบริมผนัง (ขอบพื้นเหลื่อม) ไม่แยกระดับ
  const area = polyArea(k.p), main = cells.reduce((a, q) => { const s = polyArea(q.pts); a[q.h] = (a[q.h] || 0) + s; return a; }, {}), best = +Object.entries(main).sort((a, b) => b[1] - a[1])[0]?.[0];
  for (const q of cells) if (Math.abs(q.h - best) < 0.45 || main[q.h] < area * 0.03) q.h = Math.min(best, Math.abs(q.h - best) < 0.45 ? Math.min(...cells.filter((z) => Math.abs(z.h - best) < 0.45).map((z) => z.h)) : best);
  return { cells };
}
// ทุกห้องของชั้น f (จำผลไว้ต่อโมเดลในการวาดหนึ่งครั้ง)
export function ceilings(full, view, f, c = context(view)) { return c.rooms.map((k) => ({ k, ...ceilingOf(full, f, k.r, c) })); }
// ระดับติดตั้งโคมฝ้า ณ จุด (x,y): ใต้ฝ้า หรือใต้ท้องพื้น/หลังคาเมื่อห้องไม่มีฝ้า
export function lampLevel(full, view, f, x, y, fallback) {
  let M = memo.get(full); if (!M) memo.set(full, (M = {})); const key = JSON.stringify([f, full.rooms.length, full.slabs.length]); const L = (M[key] ||= ceilings(full, view, f));
  for (const r of L) { const q = r.cells.find((z) => inPoly(x, y, z.pts, 0.01)); if (q) return q.h; }
  const level = levelOf(full, f), hs = above(full, f, level + 0.6).filter((s) => s.has(x, y)).map((s) => s.h); for (const r of full.roofs) if (roofCovers(full, r, x, y)) { const h = roofUnderside(full, r, x, y); if (h > level + 1.8) hs.push(h); }
  return hs.length ? Math.min(...hs) - 0.01 : fallback;
}
export const forgetCeilings = (full) => memo.delete(full);
// ฝ้าเหนือช่องเปิดโล่งและช่องบันไดที่ชั้นบนสุดไม่มีห้อง: ปิดไม่ให้เห็นใต้หลังคาจากในบ้าน · คืนแถบ { pts, h }
export function voidLids(full) {
  const T = storeys(full).at(-1); if (!(T > 1)) return [];
  const lv = levelOf(full, T), poly = (r) => r.poly.map((q) => pt(full, q)), up = full.rooms.filter((r) => r.f === T).map(poly), low = full.rooms.filter((r) => (r.f || 1) < T && !OUTDOOR.test(r.name) && !roomIs(r, 'garage')).map(poly); if (!up.length || !low.length) return [];
  const hs = full.rooms.filter((r) => r.f === T && +r.ceiling > 0 && !roomIs(r, 'bath')).map((r) => +r.ceiling), h0 = lv + (hs.length ? Math.min(...hs) : 2.6), P = low.flat(), x0 = Math.min(...P.map((q) => q[0])), x1 = Math.max(...P.map((q) => q[0])), y0 = Math.min(...P.map((q) => q[1])), y1 = Math.max(...P.map((q) => q[1])), out = [], G = 0.1;
  const slabs = full.slabs.filter((s) => s.top > lv - 0.6 && s.top < h0).map((s) => rectOf(full, s));
  for (let y = y0; y < y1 - 1e-6; y += G) { let run = null; for (let x = x0; x < x1 + G; x += G) {
    const cx = x + G / 2, cy = y + G / 2; let h = null;
    if (x < x1 && low.some((p) => inPoly(cx, cy, p, 0.05)) && !up.some((p) => inPoly(cx, cy, p, 0)) && !slabs.some((b) => cx > b.x0 && cx < b.x1 && cy > b.y0 && cy < b.y1)) { const u = full.roofs.filter((r) => roofCovers(full, r, cx, cy)).map((r) => roofUnderside(full, r, cx, cy)); if (u.length && Math.min(...u) > h0 + 0.05) h = h0; }
    if (run && h === null) { run.pts[1][0] = run.pts[2][0] = x; out.push(run); run = null; } else if (!run && h !== null) run = { h, pts: [[x, y], [x, y], [x, y + G], [x, y + G]] };
  } }
  return out;
}
