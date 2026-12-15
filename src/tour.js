// ทัวร์ชมบ้าน: เดินจากหน้าบ้านผ่านประตูเข้าทุกห้องทุกชั้น หยุดมองรอบห้อง แล้วถอยออกมาดูภาพรวม
// เส้นทางคิดจากแปลน (ประตู ช่องเปิดโล่งระหว่างห้อง และบันได) จึงใช้ได้กับทุกแบบที่นำเข้า
import * as THREE from 'three';
import { pt, inPoly, eachStorey, stairTreads, polyArea } from './model.js';
import { context, roomIs } from './autogen.js';

const EYE = 1.6; // ความสูงสายตา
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

// ---------- การเคลื่อนไหวแบบคนเดิน ----------
// ขาเดิน: เร่งออกตัว ชะลอก่อนหยุด เดินขึ้นบันไดช้าลง · หยุดหน้าประตูให้บานเปิดก่อนเดินผ่าน · ในห้องหันมองซ้ายขวา
const WALK = 1.05, STAIR = 0.5, RAMP = 0.7, DOOR_WAIT = 0.9, ROOM_LOOK = 4.6, FRONT_LOOK = 2.4, ORBIT = 12;
function legs(route) {
  const out = route[0].look ? [{ type: 'look', p: route[0].p, label: route[0], front: true, at: route[0].look }] : []; let walk = [route[0].p];
  const flush = () => { if (walk.length > 1) out.push({ type: 'walk', pts: walk }); walk = [walk.at(-1)]; };
  for (let i = 1; i < route.length; i++) {
    const r = route[i], prev = route[i - 1];
    if (dist(r.p, walk.at(-1)) > 0.02 || Math.abs(r.p[2] - walk.at(-1)[2]) > 0.02) walk.push(r.p);
    if (r.door && !(prev.door && prev.door === r.door)) { flush(); out.push({ type: 'door', p: r.p, door: r.door, next: route[i + 1]?.p }); }
    if (r.stay || r.look) { flush(); out.push({ type: 'look', p: r.p, label: r, front: !!r.look, at: r.look, next: route.slice(i + 1).find((q) => dist(q.p, r.p) > 0.3)?.p }); }
  }
  flush();
  return out;
}
// ระยะ "ออกแรง": บันไดนับยาวกว่าระยะจริงตามความเร็วที่ช้าลง
function track(pts) {
  const seg = []; let E = 0;
  for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], h = dist(a, b), z = Math.abs(b[2] - a[2]), L = Math.hypot(h, z), v = z > 0.1 && z / Math.max(h, 0.01) > 0.2 ? STAIR : WALK; seg.push({ a, b, L, e0: E, e: L * (WALK / v) }); E += L * (WALK / v); }
  const at = (e) => { e = Math.max(0, Math.min(E, e)); const s = seg.find((q) => e <= q.e0 + q.e + 1e-9) || seg.at(-1); if (!s) return [...pts[0]]; const u = s.e ? (e - s.e0) / s.e : 1; return [s.a[0] + (s.b[0] - s.a[0]) * u, s.a[1] + (s.b[1] - s.a[1]) * u, s.a[2] + (s.b[2] - s.a[2]) * u]; };
  return { E, at, stair: (e) => { const s = seg.find((q) => e <= q.e0 + q.e + 1e-9); return s && s.e > s.L * 1.5; } };
}
export function tourClips(m, route) {
  const clips = []; let t = 0;
  for (const g of legs(route)) {
    if (g.type === 'walk') { const T = track(g.pts), d = T.E / WALK + RAMP; clips.push({ ...g, T, t, d }); t += d; }
    else if (g.type === 'door') { clips.push({ ...g, t, d: DOOR_WAIT }); t += DOOR_WAIT; }
    else { const d = g.front ? FRONT_LOOK : ROOM_LOOK; clips.push({ ...g, t, d }); t += d; }
  }
  return { clips, total: t + ORBIT + 2.5 };
}
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// ระยะที่เดินได้ตามเวลา: เร่งช่วงแรก ชะลอช่วงท้าย
const travelled = (E, T, t) => { const a = Math.min(RAMP, T / 2), v = E / (T - a); return t < a ? (v * t * t) / (2 * a) : t > T - a ? E - (v * (T - t) ** 2) / (2 * a) : v * (t - a / 2); };

export function playTour(three, m, { onLabel, onProgress, onEnd, speed = 1 } = {}) {
  const route = tourRoute(m), { clips, total } = tourClips(m, route); if (!clips.length) return null;
  const cam = three.camera, keep = { pos: cam.position.clone(), fov: cam.fov, near: cam.near, target: three.controls.target.clone() }, light = new THREE.PointLight(0xfff4e0, 1.6, 9, 1.2);
  // ซ่อนต้นไม้ที่ขวางทางเดินระหว่างทัวร์
  const pts = route.map((x) => x.p), hidden = [], near = (x, y) => pts.some((p, i) => { const q = pts[i + 1] || p, dx = q[0] - p[0], dy = q[1] - p[1], L2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (y - p[1]) * dy) / L2)); return Math.hypot(x - p[0] - t * dx, y - p[1] - t * dy) < 1.3; });
  three.garden?.children.forEach((o) => { if (o.userData.kind === 'plant' && o.visible && near(o.position.x, -o.position.z)) { o.visible = false; hidden.push(o); } });
  three.scene.add(light); cam.fov = 66; cam.near = 0.05; cam.updateProjectionMatrix();
  const box = new THREE.Box3().setFromObject(three.arch), c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()).length();
  const ease = (x) => x * x * (3 - 2 * x), first = clips.find((k) => k.type === 'walk');
  let clock = 0, last = performance.now(), paused = false, lab = null, done = false, yaw = first ? Math.atan2(first.pts[1][1] - first.pts[0][1], first.pts[1][0] - first.pts[0][0]) : 0, pitch = 0, pos = null, orbit = null;
  const doors = three.doors || [];
  three.drive = () => {
    const now = performance.now(), dt = paused ? 0 : Math.min(0.5, ((now - last) / 1000) * speed); last = now; clock += dt;
    const k = clips.find((x) => clock < x.t + x.d);
    let p, wantYaw = yaw, wantPitch = 0, bob = 0, follow = 3.2;
    if (k?.type === 'walk') {
      const e = travelled(k.T.E, k.d, clock - k.t), ahead = k.T.at(e + 1.3), q = k.T.at(e), v = Math.abs(travelled(k.T.E, k.d, Math.min(k.d, clock - k.t + 0.05)) - e) / 0.05;
      p = q; const dx = ahead[0] - q[0], dy = ahead[1] - q[1];
      if (Math.hypot(dx, dy) > 0.2) wantYaw = Math.atan2(dy, dx);
      wantPitch = Math.max(-0.35, Math.min(0.3, Math.atan2(ahead[2] - q[2], Math.max(0.4, Math.hypot(dx, dy))) * 0.8));
      bob = 0.022 * Math.min(1, v / WALK) * Math.sin((e / 0.62) * Math.PI * 2); // ก้าวละ 0.62 ม.
      follow = k.T.stair(e) ? 2.4 : 3.2;
    } else if (k?.type === 'door') { // ยืนหน้าประตู มองบานที่กำลังเปิด
      p = k.p; wantYaw = Math.atan2(k.door[1] - p[1], k.door[0] - p[0]); wantPitch = -0.02;
    } else if (k?.type === 'look') {
      const u = (clock - k.t) / k.d; p = k.p;
      if (k.front) { wantYaw = Math.atan2(k.at[1] - p[1], k.at[0] - p[0]); wantPitch = 0.12; }
      else { const base = k.base ??= yaw, out = k.next ? Math.atan2(k.next[1] - p[1], k.next[0] - p[0]) : base, turn = wrap(out - base); // มองซ้าย มองขวา แล้วหันไปทางที่จะเดินต่อ
        wantYaw = u < 0.75 ? base + 1.0 * Math.sin((u / 0.75) * Math.PI * 2) * Math.sin((u / 0.75) * Math.PI) : base + turn * ease((u - 0.75) / 0.25); wantPitch = 0.04 * Math.sin(u * Math.PI); follow = 4; }
      if (k.label !== lab) { lab = k.label; onLabel?.(lab); }
    }
    if (p) {
      yaw += wrap(wantYaw - yaw) * Math.min(1, dt * follow); pitch += (wantPitch - pitch) * Math.min(1, dt * 3);
      const eye = new THREE.Vector3(p[0], p[2] + EYE + bob, -p[1]); cam.position.copy(eye); pos = eye;
      cam.lookAt(eye.x + Math.cos(yaw) * Math.cos(pitch), eye.y + Math.sin(pitch) - 0.06, eye.z - Math.sin(yaw) * Math.cos(pitch)); light.position.copy(eye);
      // ประตูเปิดเมื่อเดินมาถึง ปิดเมื่อเดินห่างออกไป
      for (const d of doors) {
        const r = Math.hypot(d.at[0] - p[0], d.at[1] - p[1]), same = Math.abs(p[2] - d.lv) < 1.2;
        if (same && r < 1.9 && Math.abs(d.a) < 0.05) { // เปิดบานออกไปด้านที่ไกลจากคนเดิน ไม่เปิดเข้าหาตัว
          let best = 0, w = new THREE.Vector3(); for (const s of [1, -1]) { d.pv.rotation.y = s * 1.45; d.pv.updateMatrixWorld(true); const g = d.leaf.getWorldPosition(w).distanceTo(eye); if (g > best) { best = g; d.open = s * 1.45; } } d.pv.rotation.y = d.a;
        }
        const want = same && r < 1.9 ? d.open : !same || r > 2.8 ? 0 : d.a; d.a += (want - d.a) * Math.min(1, dt * 3.5); d.pv.rotation.y = d.a; }
    } else { // ออกจากบ้าน ขึ้นมุมสูง แล้วเดินกล้องรอบบ้าน
      const t = clock - (total - ORBIT - 2.5), R = size * 0.75, H = c.y + size * 0.35;
      orbit ??= { from: (pos || cam.position).clone(), a0: Math.atan2(cam.position.z - c.z, cam.position.x - c.x) };
      const a = orbit.a0 + (Math.max(0, t - 2.5) / ORBIT) * Math.PI * 2, to = new THREE.Vector3(c.x + Math.cos(a) * R, H, c.z + Math.sin(a) * R);
      cam.position.copy(t < 2.5 ? orbit.from.clone().lerp(to, ease(t / 2.5)) : to); cam.lookAt(c);
      for (const d of doors) { d.a += -d.a * Math.min(1, dt * 3); d.pv.rotation.y = d.a; }
      if (lab !== 'end') { lab = 'end'; onLabel?.({ name: m.name, end: true }); }
      if (clock >= total && !done) { done = true; finish(); onEnd?.(); }
    }
    onProgress?.(Math.min(1, clock / total), clock, total);
  };
  function finish() { hidden.forEach((o) => { o.visible = true; }); three.drive = null; three.scene.remove(light); light.dispose(); cam.fov = keep.fov; cam.near = keep.near; cam.updateProjectionMatrix(); cam.position.copy(keep.pos); three.controls.target.copy(keep.target); three.controls.update(); }
  return { total, rooms: route.filter((r) => r.stay).length, stop() { if (!done) { done = true; finish(); } }, pause(v) { paused = v ?? !paused; return paused; }, get paused() { return paused; } };
}

// บันทึกทัวร์เป็นวิดีโอ: วาดภาพจากฉากลงผืนผ้าใบ 1280x720 พร้อมป้ายชื่อห้อง แล้วอัดด้วย MediaRecorder
export function videoType() {
  if (typeof MediaRecorder === 'undefined') return null;
  for (const [t, ext] of [['video/mp4;codecs=avc1', 'mp4'], ['video/mp4', 'mp4'], ['video/webm;codecs=vp9', 'webm'], ['video/webm;codecs=vp8', 'webm'], ['video/webm', 'webm']]) if (MediaRecorder.isTypeSupported(t)) return { type: t, ext };
  return null;
}
export function recordTour(three, m, { onLabel, onProgress, title = '', speed = 1 } = {}) {
  const vt = videoType(); if (!vt) throw new Error('เบราว์เซอร์นี้บันทึกวิดีโอไม่ได้ ลองใช้ Chrome หรือ Edge');
  const W = 1280, H = 720, out = document.createElement('canvas'); out.width = W; out.height = H;
  const g = out.getContext('2d'), stream = out.captureStream(30), rec = new MediaRecorder(stream, { mimeType: vt.type, videoBitsPerSecond: 6e6 }), parts = [];
  rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
  const r = three.renderer, keep = r.getPixelRatio(); r.setPixelRatio(1); r.setSize(W, H, false); three.camera.aspect = W / H; three.camera.updateProjectionMatrix();
  let label = null;
  return new Promise((ok, fail) => {
    const tour = playTour(three, m, { onLabel: (l) => { label = l; onLabel?.(l); }, onProgress, speed, onEnd: () => { setTimeout(() => rec.state !== 'inactive' && rec.stop(), 300); } });
    if (!tour) { fail(new Error('ไม่พบห้องในแบบ')); return; }
    three.afterRender = () => {
      g.drawImage(r.domElement, 0, 0, W, H);
      if (label) { // ป้ายชื่อห้องมุมล่างซ้าย
        const t1 = label.end ? label.name : label.name || '', t2 = label.end ? 'ขอบคุณที่เข้าชม' : label.area ? `${label.area.toFixed(1)} ตร.ม.${label.f ? ` · ชั้น ${label.f}` : ''}` : '';
        g.fillStyle = 'rgba(20,32,40,.72)'; g.fillRect(36, H - 128, Math.max(320, g.measureText(t1).width + 80), 92);
        g.fillStyle = '#fff'; g.font = '600 34px Sarabun, Tahoma, sans-serif'; g.fillText(t1, 60, H - 78); g.font = '24px Sarabun, Tahoma, sans-serif'; g.fillStyle = '#d8e4ea'; g.fillText(t2, 60, H - 46);
      }
      g.font = '20px Sarabun, Tahoma, sans-serif'; g.fillStyle = 'rgba(255,255,255,.85)'; g.textAlign = 'right'; g.fillText(title, W - 30, 40); g.textAlign = 'left';
    };
    const end = () => { three.afterRender = null; r.setPixelRatio(keep); three.resize(); };
    rec.onstop = () => { end(); ok({ blob: new Blob(parts, { type: vt.type.split(';')[0] }), ext: vt.ext, seconds: tour.total }); };
    rec.onerror = (e) => { end(); tour.stop(); fail(e.error || new Error('บันทึกวิดีโอไม่ได้')); };
    rec.start(1000);
    recordTour.current = { stop: () => { tour.stop(); rec.state !== 'inactive' && rec.stop(); }, tour };
  });
}
