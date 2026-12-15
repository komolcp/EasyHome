// ทัวร์ชมบ้าน: เดินจากหน้าบ้านผ่านประตูเข้าทุกห้องทุกชั้น หยุดมองรอบห้อง แล้วถอยออกมาดูภาพรวม
// เส้นทางคิดจากแปลน (ประตู ช่องเปิดโล่งระหว่างห้อง และบันได) จึงใช้ได้กับทุกแบบที่นำเข้า
import * as THREE from 'three';
import { pt, inPoly, eachStorey, stairTreads, polyArea } from './model.js';
import { context, roomIs } from './autogen.js';

const EYE = 1.6, SPEED = 1.1, LOOK = 3.2; // ความสูงสายตา ความเร็วเดิน (ม./วินาที) เวลามองรอบห้อง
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
    for (const o of F.c.ops) if ((o.o.kind === 'door' || o.o.kind === 'slide') && o.side[0] && o.side[1]) { const n = [o.k.I.nx, o.k.I.ny], lv = (k) => k.r.level; link(id(F.f, o.side[0]), id(F.f, o.side[1]), [[o.c[0] + n[0] * 0.5, o.c[1] + n[1] * 0.5, lv(o.side[0])], [o.c[0] - n[0] * 0.5, o.c[1] - n[1] * 0.5, lv(o.side[1])]]); }
    const R = F.c.rooms; for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) { if (edges.some((e) => e.a === id(F.f, R[i]) && e.b === id(F.f, R[j]))) continue; const q = opening(F.c, R[i], R[j]); if (q) link(id(F.f, R[i]), id(F.f, R[j]), [[...q, Math.max(R[i].r.level, R[j].r.level)]]); }
  }
  // บันไดระหว่างชั้น: ต่อช่วงบันไดจากระดับพื้นชั้นล่างขึ้นถึงชั้นบน
  const ends = (s) => { const T = stairTreads(m, s), a = T[0], b = T.at(-1), mid = (t) => [(t.x0 + t.x1) / 2, (t.y0 + t.y1) / 2]; return { top: [...mid(a), s.h1], bot: [...mid(b), s.h0] }; };
  for (let i = 1; i < floors.length; i++) {
    const lo = floors[i - 1], hi = floors[i], chain = []; let h = hi.level;
    while (chain.length < 4) { const s = (m.stairs || []).find((q) => Math.abs(q.h1 - h) < 0.08 && !chain.includes(q)); if (!s) break; chain.unshift(s); h = s.h0; if (Math.abs(h - lo.level) < 0.2) break; }
    if (!chain.length) continue;
    const pts = chain.flatMap((s) => { const e = ends(s); return [e.bot, e.top]; }), near = (F, p) => F.c.rooms.slice().sort((a, b) => dist(middle(a), p) - dist(middle(b), p)).find((k) => inPoly(p[0], p[1], k.p, 0.8));
    const a = near(lo, pts[0]), b = near(hi, pts.at(-1)); if (a && b) link(id(lo.f, a), id(hi.f, b), pts);
  }
  // จุดเริ่ม: หน้าประตูหลักนอกบ้าน
  const c1 = floors[0].c, doors = c1.ops.filter((o) => (o.o.kind === 'door' || o.o.kind === 'slide') && o.side.some((s) => s && !s.out && !roomIs(s.r, 'bath'))), main = doors.filter((o) => !o.side[0] || !o.side[1] || o.side.some((s) => s?.out)).sort((a, b) => a.c[1] - b.c[1])[0] || doors[0];
  const route = [];
  let cur = -1;
  if (main) {
    const inner = main.side.find((s) => s && !s.out), outer = main.side.find((s) => s !== inner), n = [main.k.I.nx, main.k.I.ny], sgn = inPoly(main.c[0] + n[0] * 0.4, main.c[1] + n[1] * 0.4, inner.p, 0) ? -1 : 1, S = m.site, room = S ? Math.max(2, Math.min(6, Math.abs(sgn * n[1] < 0 ? main.c[1] - S.y0 : sgn * n[1] > 0 ? S.y1 - main.c[1] : sgn * n[0] < 0 ? main.c[0] - S.x0 : S.x1 - main.c[0]) - 0.6)) : 6, out = [main.c[0] + n[0] * sgn * room, main.c[1] + n[1] * sgn * room];
    route.push({ p: [...out, 0], name: 'หน้าบ้าน', look: main.c });
    if (outer) { route.push({ p: [...middle(outer), outer.r.level], name: outer.r.name }); }
    route.push({ p: [main.c[0] + n[0] * sgn * 0.5, main.c[1] + n[1] * sgn * 0.5, outer?.r.level ?? inner.r.level] }, { p: [main.c[0] - n[0] * sgn * 0.5, main.c[1] - n[1] * sgn * 0.5, inner.r.level] });
    cur = id(1, inner);
  } else cur = nodes.findIndex((x) => !x.k.out);
  if (cur < 0) return route;
  // เยี่ยมห้องที่ใกล้ที่สุดที่ยังไม่ได้ไปทีละห้อง (หาทางด้วย Dijkstra)
  const want = new Set(nodes.map((n, i) => (n.k.A >= 2.2 && !/บันได/.test(n.name) ? i : -1)).filter((i) => i >= 0)), seen = new Set();
  const visit = (i) => { const n = nodes[i]; route.push({ p: n.at, name: n.name, f: n.f, area: polyArea(n.k.p), stay: !seen.has(i) && want.has(i) }); seen.add(i); };
  visit(cur);
  while ([...want].some((i) => !seen.has(i))) {
    const D = nodes.map(() => Infinity), prev = nodes.map(() => null); D[cur] = 0; const q = new Set(nodes.map((_, i) => i));
    while (q.size) { let u = -1; for (const i of q) if (u < 0 || D[i] < D[u]) u = i; if (D[u] === Infinity) break; q.delete(u); for (const e of edges.filter((x) => x.a === u)) { const w = dist(nodes[u].at, e.via[0]) + dist(e.via.at(-1), nodes[e.b].at) + 0.1; if (D[u] + w < D[e.b]) { D[e.b] = D[u] + w; prev[e.b] = e; } } }
    const next = [...want].filter((i) => !seen.has(i) && D[i] < Infinity).sort((a, b) => D[a] - D[b])[0];
    if (next === undefined) break; // ห้องที่ไปไม่ถึง (ไม่มีประตูในข้อมูล)
    const steps = []; for (let v = next; prev[v]; v = prev[v].a) steps.unshift(prev[v]);
    for (const e of steps) { for (const p of e.via) route.push({ p }); visit(e.b); }
    cur = next;
  }
  return route;
}

// แปลงเส้นทางเป็นช่วงเวลา: เดินตามเส้น แล้วหยุดมองรอบห้อง · ช่วงท้ายถอยออกไปมุมสูง
export function tourClips(m, route) {
  const clips = []; let yaw = 0, t = 0;
  const yawTo = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]);
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1], b = route[i], L = Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1], (b.p[2] - a.p[2]) * 1.5);
    if (L > 0.05) { const y1 = yawTo(a.p, b.p); clips.push({ t, d: L / SPEED, a: a.p, b: b.p, y0: yaw, y1, label: b.name ? null : undefined }); t += L / SPEED; yaw = y1; }
    if (b.stay) { clips.push({ t, d: LOOK, a: b.p, b: b.p, y0: yaw - 1.1, y1: yaw + 1.1, look: true, label: b }); t += LOOK; yaw += 1.1; }
    else if (b.look) { const y1 = yawTo(b.p, b.look); clips.push({ t, d: 1.5, a: b.p, b: b.p, y0: y1, y1, label: b }); t += 1.5; yaw = y1; }
  }
  return { clips, total: t + 5 };
}

// เล่นทัวร์บนฉาก House3D · onLabel(ป้าย) onEnd() · คืนตัวควบคุม {stop, pause}
export function playTour(three, m, { onLabel, onProgress, onEnd, speed = 1 } = {}) {
  const route = tourRoute(m), { clips, total } = tourClips(m, route); if (!clips.length) return null;
  const cam = three.camera, keep = { pos: cam.position.clone(), fov: cam.fov, near: cam.near, target: three.controls.target.clone() }, light = new THREE.PointLight(0xfff4e0, 1.6, 9, 1.2);
  // ซ่อนต้นไม้ที่ขวางทางเดินระหว่างทัวร์
  const pts = route.map((x) => x.p), hidden = [], near = (x, y) => pts.some((p, i) => { const q = pts[i + 1] || p, dx = q[0] - p[0], dy = q[1] - p[1], L2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (y - p[1]) * dy) / L2)); return Math.hypot(x - p[0] - t * dx, y - p[1] - t * dy) < 1.3; });
  three.garden?.children.forEach((o) => { if (o.userData.kind === 'plant' && o.visible && near(o.position.x, -o.position.z)) { o.visible = false; hidden.push(o); } });
  three.scene.add(light); cam.fov = 68; cam.near = 0.05; cam.updateProjectionMatrix();
  let clock = 0, last = performance.now(), paused = false, lab = null, done = false;
  const box = new THREE.Box3().setFromObject(three.arch), c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()).length();
  const ease = (x) => x * x * (3 - 2 * x);
  three.drive = () => {
    const now = performance.now(); if (!paused) clock += ((now - last) / 1000) * speed; last = now;
    const k = clips.find((x) => clock < x.t + x.d) || null;
    if (k) {
      const u = Math.min(1, (clock - k.t) / k.d), s = k.look ? u : ease(u), p = [k.a[0] + (k.b[0] - k.a[0]) * s, k.a[1] + (k.b[1] - k.a[1]) * s, k.a[2] + (k.b[2] - k.a[2]) * s];
      let dy = k.y1 - k.y0; if (!k.look) { dy = ((dy + Math.PI * 3) % (Math.PI * 2)) - Math.PI; } const y = k.y0 + dy * (k.look ? 0.5 - 0.5 * Math.cos(u * Math.PI) : Math.min(1, u * 3));
      const eye = new THREE.Vector3(p[0], p[2] + EYE, -p[1]), pitch = (k.b[2] - k.a[2]) / Math.max(0.5, Math.hypot(k.b[0] - k.a[0], k.b[1] - k.a[1])) * 0.6;
      cam.position.copy(eye); cam.lookAt(eye.x + Math.cos(y), eye.y - 0.08 + pitch, eye.z - Math.sin(y)); light.position.copy(eye);
      if (k.label && k.label !== lab) { lab = k.label; onLabel?.(lab); }
    } else { // ถอยออกไปมุมสูงด้านหน้า
      const u = ease(Math.min(1, (clock - (total - 5)) / 5)), to = c.clone().add(new THREE.Vector3(-0.55, 0.55, 0.85).normalize().multiplyScalar(size * 1.4));
      cam.position.lerp(to, u * 0.08 + 0.02); cam.lookAt(c); if (lab !== 'end') { lab = 'end'; onLabel?.({ name: m.name, end: true }); }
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
