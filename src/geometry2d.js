// คำนวณรูปทรง 2 มิติของแปลน (ใช้ร่วมกันทั้งหน้าจอ SVG และไฟล์ DXF)
import { pt, rx, ry, wallInfo, onWall, polyArea, polyCenter, rectOf, rectPts, fmt, fmtL, roofPolys, roofEdges, stairTreads, planPosts } from './model.js';
import { cat } from './catalog.js';
import { roofSteel } from './engineering.js';

// ช่วงผนังทึบ (ตัดช่องเปิดออก) ตามแนวผนัง
function solidIntervals(L, ea, eb, opens) {
  const cuts = opens.map((o) => [Math.max(0, o.at), Math.min(L, o.at + o.w)]).filter(([a, b]) => b - a > 0.01).sort((a, b) => a[0] - b[0]);
  const out = [];
  let s = -ea;
  for (const [a, b] of cuts) {
    if (a > s + 1e-3) out.push([s, a]);
    s = Math.max(s, b);
  }
  if (L + eb > s + 1e-3) out.push([s, L + eb]);
  return out;
}

const quad = (I, u0, u1, n0, n1) => [onWall(I, u0, n0), onWall(I, u1, n0), onWall(I, u1, n1), onWall(I, u0, n1)];

// ช่องระบายอากาศเหนือระดับตัดแปลน: ไม่ตัดผนัง แสดงเป็นเส้นประ
const isHigh = (o) => o.kind === 'vent' && o.sill > 1.8;

export function extents(m) {
  const xs = m.grids.x.map((g) => g.pos), ys = m.grids.y.map((g) => g.pos);
  const addPts = (pts) => pts.forEach(([x, y]) => { xs.push(x); ys.push(y); });
  if (m.pad) for (const l of [xs, ys]) l.push(Math.min(...l) - m.pad, Math.max(...l) + m.pad); // เว้นที่ให้เส้นระยะช่องเปิด
  m.rooms.forEach((r) => addPts(r.poly.map((p) => pt(m, p))));
  [...m.slabs, ...m.ramps, ...m.roofs, ...(m.facade || [])].forEach((o) => addPts(rectPts(rectOf(m, o))));
  (m.stairs || []).forEach((s) => stairTreads(m, s).forEach((t) => addPts(rectPts(t))));
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}

export function planGeometry(m) {
  const G = { walls: [], openings: [], rooms: [], grids: [], dims: [], columns: [], railings: [], slabs: [], ramps: [], roofs: [] };
  const E = extents(m);
  G.extents = E;

  for (const w of m.walls) {
    const I = wallInfo(m, w);
    if (I.L < 0.05) continue;
    const e = w.t / 2;
    const opens = m.openings.filter((o) => o.wall === w.id);
    if (w.base) { G.walls.push({ id: w.id, kind: 'high', parts: [quad(I, 0, I.L, -e, e)], axis: quad(I, 0, I.L, 0, 0).slice(0, 2) }); continue; }
    const parts = solidIntervals(I.L, w.ea ?? e, w.eb ?? e, opens.filter((o) => !isHigh(o))).map(([a, b]) => quad(I, a, b, -e, e));
    G.walls.push({ id: w.id, kind: w.kind, parts, axis: quad(I, 0, I.L, 0, 0).slice(0, 2) });

    for (const o of opens) {
      const u0 = Math.max(0, o.at), u1 = Math.min(I.L, o.at + o.w);
      if (u1 - u0 < 0.02) continue;
      const g = { id: o.id, tag: o.tag, kind: o.kind, wall: w.id, hit: quad(I, u0, u1, -e - 0.12, e + 0.12), rects: [], lines: [], arcs: [] };
      g.lines.push([onWall(I, u0, -e), onWall(I, u0, e)], [onWall(I, u1, -e), onWall(I, u1, e)]);
      if (isHigh(o)) { g.high = true; g.hit = quad(I, u0, u1, -e, e); g.rects.push(g.hit); g.lines = []; }
      else if (o.kind === 'vent') {
        const n = Math.max(1, Math.round((u1 - u0) / 0.2));
        g.rects.push(quad(I, u0, u1, -e, e));
        for (let k = 1; k < n; k++) { const u = u0 + ((u1 - u0) * k) / n; g.lines.push([onWall(I, u, -e), onWall(I, u, e)]); }
      } else if (o.kind === 'window') {
        g.rects.push(quad(I, u0, u1, -e * 0.45, e * 0.45));
        g.lines.push([onWall(I, u0, 0), onWall(I, u1, 0)]);
      } else if (o.kind === 'slide') {
        const mid = (u0 + u1) / 2, th = Math.min(0.04, e * 0.5);
        g.rects.push(quad(I, u0, mid + 0.05, -e / 3 - th / 2, -e / 3 + th / 2));
        g.rects.push(quad(I, mid - 0.05, u1, e / 3 - th / 2, e / 3 + th / 2));
      } else {
        const side = o.side >= 0 ? 1 : -1;
        if (o.panels > 1 && !o.glass) { // บานคู่: วงเปิดสองบาน กระจกข้างเป็นเส้นคู่
          const sw = o.sideLight || 0, a = u0 + sw, b = u1 - sw, mid = (a + b) / 2, r = (b - a) / 2, J = onWall(I, mid, side * e);
          if (sw) g.rects.push(quad(I, u0, a, -e * 0.45, e * 0.45), quad(I, b, u1, -e * 0.45, e * 0.45));
          for (const uh of [a, b]) { const H = onWall(I, uh, side * e), L = [H[0] + I.nx * side * r, H[1] + I.ny * side * r]; g.lines.push([H, L]); g.arcs.push({ c: H, r, from: L, to: J }); }
        } else {
        const uh = o.hinge === 'end' ? u1 : u0, uj = o.hinge === 'end' ? u0 : u1;
        const H = onWall(I, uh, side * e), J = onWall(I, uj, side * e);
        const width = u1 - u0;
        const L = [H[0] + I.nx * side * width, H[1] + I.ny * side * width];
        g.lines.push([H, L]);
        g.arcs.push({ c: H, r: width, from: L, to: J });
        }
      }
      g.tagAt = onWall(I, (u0 + u1) / 2, (o.side >= 0 ? -1 : 1) * (e + 0.28) * (g.high ? -1 : 1));
      G.openings.push(g);
    }
  }

  for (const r of m.rooms) {
    const pts = r.poly.map((p) => pt(m, p));
    G.rooms.push({ id: r.id, name: r.name, pts, area: polyArea(pts), level: r.level, finish: r.finish, center: polyCenter(pts) });
  }
  for (const s of m.slabs) G.slabs.push({ id: s.id, pts: rectPts(rectOf(m, s)) });
  for (const rp of m.ramps) {
    const b = rectOf(m, rp);
    const ax = rx(m, rp.x0), bx = rx(m, rp.x1), yMid = (b.y0 + b.y1) / 2;
    const run = Math.abs(bx - ax), rise = Math.abs(rp.h0 - rp.h1);
    const up = rp.h0 > rp.h1 ? [[bx, yMid], [ax, yMid]] : [[ax, yMid], [bx, yMid]];
    G.ramps.push({ id: rp.id, pts: rectPts(b), arrow: up, text: rise > 0 ? `ลาด 1:${(run / rise).toFixed(1)}` : 'ราบ' });
  }
  for (const c of m.columns) {
    const [x, y] = pt(m, c.at), h = c.size / 2;
    G.columns.push({ id: c.id, pts: rectPts({ x0: x - h, x1: x + h, y0: y - h, y1: y + h }) });
  }
  for (const f of m.facade || []) { // ชิ้นตกแต่งหน้าบ้าน: ขากรอบ เสา ช่องลม เป็นหน้าตัดทึบ · กระบะเป็นเส้นขอบ
    const b = rectOf(m, f), tall = f.h1 === 'roof' || f.h1 > (m.floorLevel || 0) + 1.2; if (['lamp', 'down', 'pot'].includes(f.t) || (f.h0 || 0) > (m.floorLevel || 0) + 1) continue;
    if (f.t === 'planter' || !tall) { G.slabs.push({ id: f.id, pts: rectPts(b) }); continue; }
    if (Math.min(b.x1 - b.x0, b.y1 - b.y0) < 0.04) continue;
    if (f.t === 'fin') { const n = f.n || 4, w = f.b || 0.06, x = b.x1 - b.x0 >= b.y1 - b.y0; for (let i = 0; i < n; i++) { const c = { ...b }; if (x) { c.x0 += ((b.x1 - b.x0 - w) * i) / Math.max(1, n - 1); c.x1 = c.x0 + w; } else { c.y0 += ((b.y1 - b.y0 - w) * i) / Math.max(1, n - 1); c.y1 = c.y0 + w; } G.columns.push({ id: `${f.id}_${i}`, pts: rectPts(c) }); } continue; }
    G.columns.push({ id: f.id, pts: rectPts(b) });
  }
  if (m.structure) for (const p of planPosts(m, cat(m), roofSteel(m))) G.columns.push({ id: p.id, post: true, pts: rectPts({ x0: p.x - p.b / 2, x1: p.x + p.b / 2, y0: p.y - p.h / 2, y1: p.y + p.h / 2 }) });
  for (const r of m.railings) G.railings.push({ id: r.id, pts: r.pts.map((p) => pt(m, p)) });
  const edges = m.roofs.some((r) => r.split) ? roofEdges(m) : [];
  for (const r of m.roofs) for (const [i, p] of roofPolys(m, r).entries()) G.roofs.push({ id: r.id, pts: p, ...(r.split ? { edges: i ? [] : edges.filter((e) => e.r === r.id).map((e) => [e.a, e.b]) } : {}) });
  G.stairs = (m.stairs || []).map((s) => {
    const t = stairTreads(m, s), x = (t[0].x0 + t[0].x1) / 2, dn = s.dir < 0;
    if (s.axis === 'x') { const y = (t[0].y0 + t[0].y1) / 2; return { id: s.id, treads: t.map(rectPts), arrow: [[dn ? t.at(-1).x0 : t.at(-1).x1, y], [dn ? t[0].x1 : t[0].x0, y]], text: `${s.n} ขั้น` }; }
    return { id: s.id, treads: t.map(rectPts), arrow: [[x, dn ? t.at(-1).y0 : t.at(-1).y1], [x, dn ? t[0].y1 : t[0].y0]], text: `ขึ้น ${s.n} ขั้น` };
  });

  // เส้นกริด + วงกลมชื่อกริด
  const dimTop = E.y1 + 0.9, dimTop2 = E.y1 + 1.5, bubTop = E.y1 + 2.4;
  const dimLeft = E.x0 - 0.9, dimLeft2 = E.x0 - 1.5, bubLeft = E.x0 - 2.4;
  for (const g of m.grids.x) G.grids.push({ axis: 'x', id: g.id, line: [[g.pos, E.y0 - 0.6], [g.pos, bubTop - 0.42]], bubble: [g.pos, bubTop] });
  for (const g of m.grids.y) G.grids.push({ axis: 'y', id: g.id, line: [[bubLeft + 0.42, g.pos], [E.x1 + 0.6, g.pos]], bubble: [bubLeft, g.pos] });

  // เส้นบอกระยะระหว่างกริด
  const xs = [...m.grids.x].sort((a, b) => a.pos - b.pos), ys = [...m.grids.y].sort((a, b) => a.pos - b.pos);
  const dimH = (a, b, y) => G.dims.push({ a: [a, y], b: [b, y], text: fmtL(b - a), at: [(a + b) / 2, y + 0.12], rot: 0 });
  const dimV = (a, b, x) => G.dims.push({ a: [x, a], b: [x, b], text: fmtL(b - a), at: [x - 0.12, (a + b) / 2], rot: 90 });
  for (let i = 1; i < xs.length; i++) dimH(xs[i - 1].pos, xs[i].pos, dimTop);
  if (xs.length > 2) dimH(xs[0].pos, xs[xs.length - 1].pos, dimTop2);
  for (let i = 1; i < ys.length; i++) dimV(ys[i - 1].pos, ys[i].pos, dimLeft);
  if (ys.length > 2) dimV(ys[0].pos, ys[ys.length - 1].pos, dimLeft2);

  G.frame = { x0: bubLeft - 0.8, x1: E.x1 + 1.2, y0: E.y0 - 1.6, y1: bubTop + 0.8 };
  return G;
}
