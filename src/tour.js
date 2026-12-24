// ทัวร์ชมบ้านแบบคลิปขายบ้าน: ภาพมุมสูง หน้าบ้าน เดินเข้าประตู ชมทีละห้อง แล้วปิดด้วยภาพรอบบ้านช่วงเย็น
// เส้นทางคิดจากแปลน (ประตู ช่องเปิดโล่งระหว่างห้อง และบันได) จึงใช้ได้กับทุกแบบที่นำเข้า
import * as THREE from 'three';
import { pt, inPoly, eachStorey, stairTreads, polyArea } from './model.js';
import { context, roomIs } from './autogen.js';
import { interiorOf, corners } from './interior.js';

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// จุดในห้องที่ห่างผนังมากที่สุด (ห้องรูปตัว L ก็อยู่ในห้องเสมอ)
function middle(k) {
  let best = null, s = Math.max(0.15, Math.min(k.x1 - k.x0, k.y1 - k.y0) / 8);
  for (let x = k.x0 + s / 2; x < k.x1; x += s) for (let y = k.y0 + s / 2; y < k.y1; y += s) {
    if (!inPoly(x, y, k.p, 0)) continue;
    const d = k.p.reduce((m, a, i) => { const b = k.p[(i + 1) % k.p.length], L2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / L2)); return Math.min(m, Math.hypot(x - a[0] - t * (b[0] - a[0]), y - a[1] - t * (b[1] - a[1]))); }, Infinity);
    if (!best || d > best[2] + 0.01) best = [x, y, d];
  }
  return best ? [best[0], best[1]] : [(k.x0 + k.x1) / 2, (k.y0 + k.y1) / 2];
}
// ขอบร่วมที่เปิดโล่ง (ไม่มีผนัง) ระหว่างห้อง a กับ b: คืนจุดกลางของช่วงที่เดินผ่านได้
function opening(c, a, b) {
  const hits = [];
  a.p.forEach((p, i) => { const q = a.p[(i + 1) % a.p.length], L = dist(p, q); for (let d = 0.05; d < L; d += 0.1) { const x = p[0] + ((q[0] - p[0]) * d) / L, y = p[1] + ((q[1] - p[1]) * d) / L; if (inPoly(x, y, b.p, 0.12) && !c.onWall(x, y, 0.15)) hits.push([x, y]); } });
  return hits.length * 0.1 > 0.6 ? hits[Math.floor(hits.length / 2)] : null;
}

// สร้างเส้นทาง: รายการจุด {p: [x, y, ระดับพื้น], room, look}
export function tourRoute(m) {
  const floors = eachStorey(m).map(([v, f]) => ({ f, c: context(v), level: v.floorLevel })), nodes = [], edges = [];
  for (const F of floors) for (const k of F.c.rooms) nodes.push({ k, f: F.f, at: [...middle(k), k.r.level], name: k.r.name });
  const id = (f, k) => nodes.findIndex((n) => n.f === f && n.k === k), link = (a, b, via) => { if (a < 0 || b < 0 || a === b) return; edges.push({ a, b, via }, { a: b, b: a, via: [...via].reverse() }); };
  for (const F of floors) {
    for (const o of F.c.ops) if ((o.o.kind === 'door' || o.o.kind === 'slide') && o.side[0] && o.side[1]) { const n = [o.k.I.nx, o.k.I.ny], lv = (k) => k.r.level; const a = [o.c[0] + n[0] * 0.6, o.c[1] + n[1] * 0.6, lv(o.side[0])], b = [o.c[0] - n[0] * 0.6, o.c[1] - n[1] * 0.6, lv(o.side[1])]; a.door = b.door = o.c; link(id(F.f, o.side[0]), id(F.f, o.side[1]), [a, b]); }
    const R = F.c.rooms; for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) { if (edges.some((e) => e.a === id(F.f, R[i]) && e.b === id(F.f, R[j]))) continue; const q = opening(F.c, R[i], R[j]); if (q) link(id(F.f, R[i]), id(F.f, R[j]), [[...q, Math.max(R[i].r.level, R[j].r.level)]]); }
  }
  // บันไดระหว่างชั้น: ต่อช่วงบันไดจากระดับพื้นชั้นล่างขึ้นถึงชั้นบน
  const ends = (s) => { const T = stairTreads(m, s), a = T[0], b = T.at(-1), mid = (t) => [(t.x0 + t.x1) / 2, (t.y0 + t.y1) / 2]; return { top: [...mid(a), s.h1], bot: [...mid(b), s.h0] }; };
  for (let i = 1; i < floors.length; i++) {
    const lo = floors[i - 1], hi = floors[i], chain = []; let h = hi.level;
    while (chain.length < 4) { const s = (m.stairs || []).find((q) => Math.abs(q.h1 - h) < 0.08 && !chain.includes(q)); if (!s) break; chain.unshift(s); h = s.h0; if (Math.abs(h - lo.level) < 0.2) break; }
    if (!chain.length) continue;
    const fl = chain.flatMap((s) => { const e = ends(s); return [e.bot, e.top]; }), dir = (a, b) => { const L = dist(a, b) || 1; return [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; }, d0 = dir(fl[0], fl[1]), d1 = dir(fl.at(-2), fl.at(-1));
    const pts = [[fl[0][0] - d0[0] * 0.6, fl[0][1] - d0[1] * 0.6, fl[0][2]], ...fl, [fl.at(-1)[0] + d1[0] * 0.7, fl.at(-1)[1] + d1[1] * 0.7, fl.at(-1)[2]]], near = (F, p) => F.c.rooms.slice().sort((a, b) => dist(middle(a), p) - dist(middle(b), p)).find((k) => inPoly(p[0], p[1], k.p, 0.8));
    const a = near(lo, pts[0]), b = near(hi, pts.at(-1)); if (a && b) link(id(lo.f, a), id(hi.f, b), pts);
  }
  // จุดเริ่ม: หน้าประตูหลักนอกบ้าน
  const c1 = floors[0].c, doors = c1.ops.filter((o) => (o.o.kind === 'door' || o.o.kind === 'slide') && o.side.some((s) => s && !s.out && !roomIs(s.r, 'bath'))), main = doors.filter((o) => !o.side[0] || !o.side[1] || o.side.some((s) => s?.out)).sort((a, b) => a.c[1] - b.c[1])[0] || doors[0];
  const route = [];
  let cur = -1, first = -1;
  if (main) {
    const inner = main.side.find((s) => s && !s.out), outer = main.side.find((s) => s !== inner), n = [main.k.I.nx, main.k.I.ny], sgn = inPoly(main.c[0] + n[0] * 0.4, main.c[1] + n[1] * 0.4, inner.p, 0) ? -1 : 1, S = m.site, room = S ? Math.max(2, Math.min(6, Math.abs(sgn * n[1] < 0 ? main.c[1] - S.y0 : sgn * n[1] > 0 ? S.y1 - main.c[1] : sgn * n[0] < 0 ? main.c[0] - S.x0 : S.x1 - main.c[0]) - 0.6)) : 6, out = [main.c[0] + n[0] * sgn * room, main.c[1] + n[1] * sgn * room];
    route.push({ p: [...out, 0], name: 'หน้าบ้าน', look: main.c });
    if (outer) { route.push({ p: [...middle(outer), outer.r.level], name: outer.r.name, stay: outer.A >= 2.2, f: 1, area: polyArea(outer.p) }); first = id(1, outer); }
    route.push({ p: [main.c[0] + n[0] * sgn * 0.6, main.c[1] + n[1] * sgn * 0.6, outer?.r.level ?? inner.r.level], door: main.c }, { p: [main.c[0] - n[0] * sgn * 0.6, main.c[1] - n[1] * sgn * 0.6, inner.r.level], door: main.c });
    cur = id(1, inner);
  } else cur = nodes.findIndex((x) => !x.k.out);
  if (cur < 0) return route;
  // เยี่ยมห้องที่ใกล้ที่สุดที่ยังไม่ได้ไปทีละห้อง (หาทางด้วย Dijkstra)
  const want = new Set(nodes.map((n, i) => (n.k.A >= 2.2 && !/บันได/.test(n.name) ? i : -1)).filter((i) => i >= 0)), seen = new Set();
  const visit = (i) => { const n = nodes[i]; route.push({ p: n.at, name: n.name, f: n.f, area: polyArea(n.k.p), stay: !seen.has(i) && want.has(i) }); seen.add(i); };
  if (first >= 0) seen.add(first);
  visit(cur);
  while ([...want].some((i) => !seen.has(i))) {
    const D = nodes.map(() => Infinity), prev = nodes.map(() => null); D[cur] = 0; const q = new Set(nodes.map((_, i) => i));
    while (q.size) { let u = -1; for (const i of q) if (u < 0 || D[i] < D[u]) u = i; if (D[u] === Infinity) break; q.delete(u); for (const e of edges.filter((x) => x.a === u)) { const w = dist(nodes[u].at, e.via[0]) + dist(e.via.at(-1), nodes[e.b].at) + 0.1; if (D[u] + w < D[e.b]) { D[e.b] = D[u] + w; prev[e.b] = e; } } }
    const next = [...want].filter((i) => !seen.has(i) && D[i] < Infinity).sort((a, b) => D[a] - D[b])[0];
    if (next === undefined) break; // ห้องที่ไปไม่ถึง (ไม่มีประตูในข้อมูล)
    const steps = []; for (let v = next; prev[v]; v = prev[v].a) steps.unshift(prev[v]);
    for (const e of steps) { for (const p of e.via) route.push({ p, door: p.door }); visit(e.b); }
    cur = next;
  }
  return route;
}

// ---------- ลำดับภาพแบบคลิปขายบ้าน ----------
// หนึ่งช็อต = กล้องเคลื่อนช้า ๆ ไปทิศเดียว มองทิศเดียว ตัดภาพด้วยการเฟด ไม่หันไปมา
// เปิดเรื่องด้วยภาพมุมสูงและหน้าบ้าน เดินเข้าประตู ชมห้องทีละห้องตามชั้น ปิดท้ายด้วยภาพรอบบ้านช่วงเย็น
const FADE = 0.45, RANK = ['living', 'kitchen', 'bed', 'bath'];
const rankOf = (r) => { const i = RANK.findIndex((k) => roomIs(r, k)); return /โถง/.test(r.name) ? 0.5 : /ทาน|อาหาร/.test(r.name) ? 0.8 : i < 0 ? 5 : i + (i ? 1 : 0); };
const segHit = (p, d, a, b) => { const ex = b[0] - a[0], ey = b[1] - a[1], q = d[0] * ey - d[1] * ex; if (Math.abs(q) < 1e-9) return Infinity; const t = ((a[0] - p[0]) * ey - (a[1] - p[1]) * ex) / q, u = ((a[0] - p[0]) * d[1] - (a[1] - p[1]) * d[0]) / q; return t > 0 && u >= 0 && u <= 1 ? t : Infinity; };

// มุมกล้องที่ดีที่สุดของห้อง: เห็นลึกที่สุด เห็นหน้าต่าง ไม่มีของบังหน้า และมีที่ให้กล้องเลื่อน
export function roomShot(m, F, k, three, n) {
  const c = F.c, walls = c.walls.map((w) => [[w.I.ax, w.I.ay], [w.I.bx, w.I.by]]), items = interiorOf(m).items.filter((it) => (it.f || 1) === F.f).map((it) => corners(it, [-0.5, 0.5], [-0.5, 0.5]));
  const clear = (x, y, d) => inPoly(x, y, k.p, 0) && c.walls.every((w) => { const u = Math.max(0, Math.min(w.I.L, (x - w.I.ax) * w.I.ux + (y - w.I.ay) * w.I.uy)); return Math.hypot(x - w.I.ax - w.I.ux * u, y - w.I.ay - w.I.uy * u) > w.w.t / 2 + d; }) && !items.some((p) => inPoly(x, y, p, d * 0.6));
  const wins = c.ops.filter((o) => o.side.includes(k) && (o.o.kind === 'window' || o.o.glass || o.o.kind === 'slide')), depth = (p, a) => { const d = [Math.cos(a), Math.sin(a)]; let t = 12; for (const [q, r] of walls) t = Math.min(t, segHit(p, d, q, r)); return t; };
  const show = interiorOf(m).items.filter((it) => (it.f || 1) === F.f && inPoly(it.at[0], it.at[1], k.p, 0.1) && /^(bed|sofa|dining|counter|wc|lav|tv|desk)/.test(it.t)).map((it) => it.at);
  const w = k.x1 - k.x0, h = k.y1 - k.y0, st = Math.max(0.2, Math.min(w, h) / 9), list = [];
  for (const gap of [0.32, 0.2, 0.08]) {
    for (let x = k.x0 + st / 2; x < k.x1; x += st) for (let y = k.y0 + st / 2; y < k.y1; y += st) {
      if (!clear(x, y, gap)) continue;
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2, D = [-0.5, -0.25, 0, 0.25, 0.5].map((q) => depth([x, y], a + q)); let v = D.reduce((s, q) => s + Math.min(q, 9), 0) / 5;
        if (Math.min(...D) < 0.7) v -= 1.5;
        for (const o of wins) { const dx = o.c[0] - x, dy = o.c[1] - y, off = Math.abs(wrap(Math.atan2(dy, dx) - a)); if (off < 0.5 && Math.hypot(dx, dy) < D[2] + 1.5) v += 0.9 * (1 - off); }
        let see = 0; for (const [fx, fy] of show) { const dx = fx - x, dy = fy - y, q = Math.hypot(dx, dy), off = Math.abs(wrap(Math.atan2(dy, dx) - a)); if (q > 1.2 && off < 0.55 && q < D[2] + 1.2) see += 1 - off * 0.8; } v += Math.min(2.4, see); // ให้เห็นเตียง โซฟา โต๊ะ หรือสุขภัณฑ์ในภาพ
        list.push({ x, y, a, v, d: D[2] });
      }
    }
    if (list.length) break;
  }
  if (!list.length) return null;
  list.sort((p, q) => q.v - p.v);
  // ตรวจของจริงในฉาก: ตู้ เตียง หรือเสาที่บังเลนส์
  const ray = new THREE.Raycaster(), eye = k.r.level + (roomIs(k.r, 'bath') ? 1.5 : 1.4), pick = []; for (const q of list) { if (pick.length >= 10) break; if (!pick.some((p) => Math.hypot(p.x - q.x, p.y - q.y) < 0.3 && Math.abs(wrap(p.a - q.a)) < 0.3)) pick.push(q); }
  const seen = (x, y, a, pitch) => { ray.set(new THREE.Vector3(x, eye, -y), new THREE.Vector3(Math.cos(a) * Math.cos(pitch), Math.sin(pitch), -Math.sin(a) * Math.cos(pitch))); ray.far = 12; return ray.intersectObjects(three.solids, false)[0]?.distance ?? 12; };
  for (const q of pick) { let near = 0, sum = 0; for (const da of [-0.45, 0, 0.45]) for (const pt0 of [-0.28, 0.04]) { const d = seen(q.x, q.y, q.a + da, pt0); sum += Math.min(d, 7); if (d < 0.9) near++; } q.s = q.v * 0.6 + sum / 6 - near * 1.2; }
  pick.sort((p, q) => q.s - p.s); const b = pick[0], dir = [Math.cos(b.a), Math.sin(b.a)], side = [-dir[1], dir[0]];
  const go = (d) => { let t = 0; while (t < 1.5 && clear(b.x + d[0] * (t + 0.1), b.y + d[1] * (t + 0.1), 0.12)) t += 0.1; return t; };
  const f = Math.min(go(dir), b.d * 0.35), l = go(side), r = go([-side[0], -side[1]]), slide = Math.min(1.3, l + r); // เลื่อนเข้า หรือเลื่อนข้าง สลับกันให้ไม่ซ้ำ
  let from = [b.x, b.y], to = [b.x + dir[0] * Math.min(1.1, f), b.y + dir[1] * Math.min(1.1, f)];
  if (slide > 0.5 && (n % 2 || f < 0.4)) { const s = n % 4 < 2 ? 1 : -1, A = Math.min(l, 0.65), B = Math.min(r, 0.65); from = [b.x + side[0] * (s > 0 ? -B : A), b.y + side[1] * (s > 0 ? -B : A)]; to = [b.x + side[0] * (s > 0 ? A : -B), b.y + side[1] * (s > 0 ? A : -B)]; }
  // ปลายทางที่บานประตู เสา หรือตู้บังเลนส์: ร่นกลับมาหามุมหลัก
  const shut = ([x, y]) => { let near = 0; for (const da of [-0.55, -0.3, 0, 0.3, 0.55]) { const d = seen(x, y, b.a + da, -0.05); if (d < 0.5) return true; if (d < 1.2) near++; } return near > 1; };
  const back = (p) => { for (let i = 0; i < 5 && shut(p); i++) p = [b.x + (p[0] - b.x) * 0.6, b.y + (p[1] - b.y) * 0.6]; return p; }; from = back(from); to = back(to);
  const look = Math.max(2.2, Math.min(6, b.d)), at = [b.x + dir[0] * look, b.y + dir[1] * look];
  return { from: [...from, eye], to: [...to, eye], at: [...at, eye - (roomIs(k.r, 'bath') ? 0.28 : 0.2)], fov: k.A < 6 ? 78 : k.A < 14 ? 68 : 62 };
}

export const floorsOf = (m) => eachStorey(m).map(([v, f]) => ({ f, c: context(v), level: v.floorLevel }));
export function tourShots(three, m) {
  const route = tourRoute(m), floors = eachStorey(m).map(([v, f]) => ({ f, c: context(v), level: v.floorLevel })), S = m.site, shots = [];
  const box = new THREE.Box3().setFromObject(three.arch), c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3()), R = Math.hypot(sz.x, sz.z) / 2, asp = Math.max(1, 1.5 / three.camera.aspect);
  const cy = -c.z, front = S ? Math.min(S.y0, cy - sz.z / 2) : cy - sz.z / 2, H = box.max.y;
  three.solids = []; three.group.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && o.visible && o.material !== three.mats.glass) three.solids.push(o); });
  const add = (d, o) => shots.push({ d, ...o }), dMin = R * 1.75 * asp;
  // 1 มุมสูงลดระดับลงมาหน้าบ้าน · 2 เลื่อนขนานหน้าบ้านระดับสายตา
  add(7, { from: [c.x - R * 1.15 * asp, cy - dMin * 1.35, H + R * 0.75], to: [c.x - R * 0.7 * asp, cy - dMin * 1.12, H * 0.62 + 1.2], at: [c.x, cy, H * 0.42], fov: 42, label: { name: m.name, intro: true } });
  const y2 = Math.min(front - 3.2, cy - sz.z / 2 - R * 0.8 * asp); add(5.5, { from: [c.x + R * 0.62, y2, 2.4], to: [c.x - R * 0.1, y2, 2.4], at: [c.x, cy, H * 0.45], pan: 0.35, fov: 56, label: { name: 'หน้าบ้าน' } });
  // 3 เดินเข้าประตูหลัก มองตรงไปที่ประตู
  const e = route.findIndex((r, i) => r.door && route[i + 1]?.door === r.door); if (e > 0 && route[0].look) {
    // เข้าตรงตั้งฉากกับประตู ถอยได้ไกลเท่าที่ไม่ชนเสา ผนัง หรือราว
    const inn = route[e + 1].p, out = route[e].p, dr = route[e].door, L = dist(out, inn) || 1, d = [(inn[0] - out[0]) / L, (inn[1] - out[1]) / L], ray = new THREE.Raycaster(); let far = 5;
    for (const h of [0.75, 1.5]) for (const w of [-0.22, 0, 0.22]) { ray.set(new THREE.Vector3(out[0] - d[1] * w, out[2] + h, -(out[1] + d[0] * w)), new THREE.Vector3(-d[0], 0, d[1])); ray.far = 6; far = Math.min(far, (ray.intersectObjects(three.solids, false)[0]?.distance ?? 6) - 0.35); }
    const swing = (three.doors || []).some((q) => Math.hypot(q.at[0] - dr[0], q.at[1] - dr[1]) < 0.3), end = swing ? [inn[0] + d[0] * 0.4, inn[1] + d[1] * 0.4, inn[2] + 1.5] : [out[0] - d[0] * 0.35, out[1] - d[1] * 0.35, out[2] + 1.5]; // บานเลื่อนกระจก: หยุดหน้าบาน ไม่ทะลุกระจก
    if (far > 0.8) add(Math.max(4, (far + 1.8) / 0.95), { from: [out[0] - d[0] * far, out[1] - d[1] * far, out[2] + 1.5], to: end, at: [dr[0] + d[0] * 7, dr[1] + d[1] * 7, inn[2] + 1.4], pan: 1, fov: 62, door: dr, label: { name: 'ทางเข้าบ้าน' } });
  }
  // 4 ชมห้องตามชั้น: ห้องพักผ่อน ทานอาหาร ครัว นอน น้ำ
  const reach = new Set(route.map((r) => `${r.f}|${r.name}|${r.area?.toFixed(2)}`)); let n = 0, rooms = 0;
  floors.forEach((F, i) => {
    const list = F.c.rooms.filter((k) => k.A >= 2.2 && !/บันได|ซักล้าง|เก็บของ|ใต้|คนใช้/.test(k.r.name) && !roomIs(k.r, 'garage') && (!k.out || (k.A > 4 && F.f > 1))).sort((a, b) => (a.out ? 9 : rankOf(a.r)) - (b.out ? 9 : rankOf(b.r)) || b.A - a.A);
    if (i) { // บันไดขึ้นชั้นบน: มองขึ้นไปตามบันได ไม่ต้องหมุนตามชานพัก
      const s = (m.stairs || []).filter((q) => Math.abs(q.h0 - floors[i - 1].level) < 0.9).sort((a, b) => a.h0 - b.h0)[0];
      if (s) { const T = stairTreads(m, s), mid = (t) => [(t.x0 + t.x1) / 2, (t.y0 + t.y1) / 2], b = mid(T.at(-1)), t = mid(T[0]), L = dist(b, t) || 1, d = [(t[0] - b[0]) / L, (t[1] - b[1]) / L]; add(4.4, { from: [b[0] - d[0] * 1.25, b[1] - d[1] * 1.25, s.h0 + 1.5], to: [b[0] - d[0] * 0.35, b[1] - d[1] * 0.35, s.h0 + 1.65], at: [t[0] + d[0] * 0.6, t[1] + d[1] * 0.6, s.h1 + 1.0], fov: 70, label: { name: `บันไดขึ้นชั้น ${F.f}` } }); }
    }
    for (const k of list) { const q = roomShot(m, F, k, three, n); if (!q) continue; n++; rooms++; add(k.A > 16 ? 5.6 : k.A < 6 ? 3.6 : 4.8, { ...q, label: { name: k.r.name, f: F.f, area: polyArea(k.p), out: !reach.has(`${F.f}|${k.r.name}|${polyArea(k.p).toFixed(2)}`) } }); }
  });
  // 5 ปิดท้าย: โคจรช้า ๆ ทิศเดียวช่วงแดดเย็น
  add(11, { orbit: { c: [c.x, cy, H * 0.42], R: dMin * 1.15, h: [H * 0.85, H + R * 0.55], a0: -Math.PI / 2 + 0.75, a1: -Math.PI / 2 - 0.75 }, fov: 42, sunset: true, label: { name: m.name, end: true } });
  let t = 0; for (const s of shots) { s.t = t; t += s.d; }
  return { shots, total: t, rooms };
}
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// เคลื่อนด้วยความเร็วคงที่ นุ่มเฉพาะหัวและท้ายช็อต
const glide = (u) => { const r = 0.18, v = 1 / (1 - r); return u < r ? (v * u * u) / (2 * r) : u > 1 - r ? 1 - (v * (1 - u) ** 2) / (2 * r) : v * (u - r / 2); };

export function playTour(three, m, { onLabel, onProgress, onEnd, onFade, speed = 1 } = {}) {
  const { shots, total, rooms } = tourShots(three, m); if (!rooms) return null;
  const cam = three.camera, keep = { pos: cam.position.clone(), fov: cam.fov, near: cam.near, target: three.controls.target.clone(), hour: three.sunTime.hour }, light = new THREE.PointLight(0xfff4e0, 0, 9, 1.2), veil = new THREE.Vector3();
  const plants = (three.garden?.children || []).filter((o) => o.userData.kind === 'plant'); three.scene.add(light);
  let clock = 0, last = performance.now(), paused = false, cur = null, done = false; const doors = three.doors || [];
  // เริ่มช็อต: ตั้งเลนส์ แสง และซ่อนต้นไม้ที่บังแนวกล้อง
  const start = (s) => {
    cur = s; cam.fov = s.fov; cam.near = 0.05; cam.updateProjectionMatrix(); light.intensity = s.label.area && !s.label.out ? 1.3 : 0;
    const hour = s.sunset ? 17.2 : keep.hour; if (three.sunTime.hour !== hour) { three.sunTime.hour = hour; three.updateSun(); }
    const eyes = s.orbit ? [] : [s.from, s.to].map((p) => new THREE.Vector3(p[0], p[2], -p[1])), at = s.at && new THREE.Vector3(s.at[0], s.at[2], -s.at[1]);
    for (const o of plants) { o.visible = true; for (const e of eyes) { if (e.y > 5) continue; const d = Math.hypot(o.position.x - e.x, o.position.z - e.z); if (d < 1.5) o.visible = false; else if (o.userData.sway?.tree && at) { const vx = at.x - e.x, vz = at.z - e.z, L = Math.hypot(vx, vz) || 1, z = ((o.position.x - e.x) * vx + (o.position.z - e.z) * vz) / L, side = Math.abs((o.position.x - e.x) * vz - (o.position.z - e.z) * vx) / L; if (z > 0 && z < L && side < 1.7) o.visible = false; } } }
    if (s.door) for (const d of doors) if (Math.hypot(d.at[0] - s.door[0], d.at[1] - s.door[1]) < 0.3) { let best = 0; const w = new THREE.Vector3(), e = eyes[0]; for (const g of [1, -1]) { d.pv.rotation.y = g * 1.45; d.pv.updateMatrixWorld(true); const q = d.leaf.getWorldPosition(w).distanceTo(e); if (q > best) { best = q; d.open = g * 1.45; } } d.pv.rotation.y = d.a; } // เปิดบานไปด้านที่ไกลจากกล้อง
    onLabel?.(s.label);
  };
  three.drive = () => {
    const now = performance.now(), dt = paused ? 0 : Math.min(0.25, ((now - last) / 1000) * speed); last = now; clock += dt;
    const s = shots.find((x) => clock < x.t + x.d);
    if (!s) { onFade?.(0); if (!done) { done = true; finish(); onEnd?.(); } return; }
    if (s !== cur) start(s);
    const t = clock - s.t, u = glide(Math.min(1, t / s.d)); onFade?.(Math.max(0, 1 - Math.min(t, s === shots.at(-1) ? Infinity : s.d - t) / FADE));
    if (s.orbit) { const o = s.orbit, a = o.a0 + (o.a1 - o.a0) * u; cam.position.set(o.c[0] + Math.cos(a) * o.R, o.h[0] + (o.h[1] - o.h[0]) * u, -(o.c[1] + Math.sin(a) * o.R)); s.at = o.c; }
    else cam.position.set(s.from[0] + (s.to[0] - s.from[0]) * u, s.from[2] + (s.to[2] - s.from[2]) * u, -(s.from[1] + (s.to[1] - s.from[1]) * u));
    const k = s.orbit || s.label.intro ? 1 : s.pan ?? 0.35; // ห้อง: เล็งตามกล้องเพียงบางส่วน ภาพจึงเลื่อนนุ่ม ไม่หมุน
    veil.set(s.at[0], s.at[2], -s.at[1]); if (k < 1) { veil.x += (s.to[0] - s.from[0]) * (u - 0.5) * (1 - k); veil.z -= (s.to[1] - s.from[1]) * (u - 0.5) * (1 - k); }
    cam.lookAt(veil); light.position.copy(cam.position);
    for (const d of doors) { const want = s.door && Math.hypot(d.at[0] - s.door[0], d.at[1] - s.door[1]) < 0.3 ? 1 : 0, a = want ? d.open * Math.min(1, Math.max(0, (u - 0.12) / 0.3)) : 0; if (d.a !== a) { d.a = a; d.pv.rotation.y = a; } }
    onProgress?.(Math.min(1, clock / total), clock, total);
  };
  function finish() { for (const o of plants) o.visible = true; three.solids = null; three.drive = null; three.scene.remove(light); light.dispose(); if (three.sunTime.hour !== keep.hour) { three.sunTime.hour = keep.hour; three.updateSun(); } cam.fov = keep.fov; cam.near = keep.near; cam.updateProjectionMatrix(); cam.position.copy(keep.pos); three.controls.target.copy(keep.target); three.controls.update(); }
  return { total, rooms, shots, seek(t) { clock = t; }, stop() { if (!done) { done = true; onFade?.(0); finish(); } }, pause(v) { paused = v ?? !paused; return paused; }, get paused() { return paused; } };
}

// บันทึกทัวร์เป็นวิดีโอ: วาดภาพจากฉากลงผืนผ้าใบ 1280x720 พร้อมป้ายชื่อห้อง แล้วอัดด้วย MediaRecorder
export function videoType() {
  if (typeof MediaRecorder === 'undefined') return null;
  for (const [t, ext] of [['video/mp4;codecs=avc1', 'mp4'], ['video/mp4', 'mp4'], ['video/webm;codecs=vp9', 'webm'], ['video/webm;codecs=vp8', 'webm'], ['video/webm', 'webm']]) if (MediaRecorder.isTypeSupported(t)) return { type: t, ext };
  return null;
}
export const recordTour = (three, m, o = {}) => recordClip(three, m, (opt) => playTour(three, m, opt), o);
export function recordClip(three, m, play, { onLabel, onProgress, onFade, title = '', speed = 1 } = {}) {
  const vt = videoType(); if (!vt) throw new Error('เบราว์เซอร์นี้บันทึกวิดีโอไม่ได้ ลองใช้ Chrome หรือ Edge');
  const W = 1280, H = 720, out = document.createElement('canvas'); out.width = W; out.height = H;
  const g = out.getContext('2d'), stream = out.captureStream(30), rec = new MediaRecorder(stream, { mimeType: vt.type, videoBitsPerSecond: 6e6 }), parts = [];
  rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
  const r = three.renderer, keep = r.getPixelRatio(); r.setPixelRatio(1); r.setSize(W, H, false); three.camera.aspect = W / H; three.camera.updateProjectionMatrix();
  let label = null, fade = 0;
  const wide = (a, b) => { g.font = '600 34px Sarabun, Tahoma, sans-serif'; const w = g.measureText(a).width; g.font = '24px Sarabun, Tahoma, sans-serif'; return Math.min(W - 72, Math.max(320, w + 60, g.measureText(b).width + 60)); };
  return new Promise((ok, fail) => {
    const tour = play({ onLabel: (l) => { label = l; onLabel?.(l); }, onProgress, onFade: (v) => { fade = v; onFade?.(v); }, speed, onEnd: () => { setTimeout(() => rec.state !== 'inactive' && rec.stop(), 300); } });
    if (!tour) { fail(new Error('ไม่พบห้องในแบบ')); return; }
    three.afterRender = () => {
      g.drawImage(r.domElement, 0, 0, W, H);
      if (fade > 0) { g.fillStyle = `rgba(0,0,0,${fade})`; g.fillRect(0, 0, W, H); }
      if (label) { // ป้ายชื่อห้องมุมล่างซ้าย
        const t1 = label.no ? `${label.no}. ${label.name}` : label.name || '', t2 = label.desc ? label.desc :  label.end ? 'ขอบคุณที่เข้าชม' : label.area ? `${label.area.toFixed(1)} ตร.ม.${label.f ? ` · ชั้น ${label.f}` : ''}` : '';
        g.fillStyle = 'rgba(20,32,40,.72)'; g.fillRect(36, H - 128, wide(t1, t2), 92);
        g.fillStyle = '#fff'; g.font = '600 34px Sarabun, Tahoma, sans-serif'; g.fillText(t1, 60, H - 78); g.font = '24px Sarabun, Tahoma, sans-serif'; g.fillStyle = '#d8e4ea'; g.fillText(t2, 60, H - 46);
      }
      g.font = '20px Sarabun, Tahoma, sans-serif'; g.fillStyle = 'rgba(255,255,255,.85)'; g.textAlign = 'right'; g.fillText(title, W - 30, 40); g.textAlign = 'left';
    };
    const end = () => { three.afterRender = null; r.setPixelRatio(keep); three.resize(); };
    rec.onstop = () => { end(); ok({ blob: new Blob(parts, { type: vt.type.split(';')[0] }), ext: vt.ext, seconds: tour.total }); };
    rec.onerror = (e) => { end(); tour.stop(); fail(e.error || new Error('บันทึกวิดีโอไม่ได้')); };
    rec.start(1000);
    recordClip.current = { stop: () => { tour.stop(); rec.state !== 'inactive' && rec.stop(); }, tour };
  });
}
