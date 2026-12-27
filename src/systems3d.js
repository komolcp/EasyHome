// โมเดล 3 มิติของโครงสร้างและงานระบบ (อ่านข้อมูลชุดเดียวกับแบบ 2 มิติ)
import * as THREE from 'three';
import { pt, rectOf, rectPts, groundAt, levelOf, roofCovers, roofUnderside } from './model.js';
import { roofSteel, deviceHeight } from './engineering.js';
import { cat } from './catalog.js';
import { V, prism, extrudePlan, bar } from './scene3d.js';

let MAT = null;
const mats = () => {
  if (MAT) return MAT;
  const s = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...o });
  MAT = {
    conc: s(0xb9bcbd), foot: s(0x9aa4ab), pile: s(0x7f8a92), slab: s(0xd3d0c6, { transparent: true, opacity: 0.75 }), steel: s(0xb4532a, { metalness: 0.4, roughness: 0.5 }), purlin: s(0xd98a3d, { metalness: 0.4, roughness: 0.5 }),
    sel: s(0x2f6fed, { emissive: 0x2f6fed, emissiveIntensity: 0.5 }), lamp: s(0xfff2c4, { emissive: 0xffdf8a, emissiveIntensity: 0.9 }), dev: s(0xffffff), panel: s(0x41525f),
    wire: { F1: s(0xe0a800), F2: s(0x1769c2), F3: s(0xc81e1e), F4: s(0xd97706), 1: s(0xe0a800), 2: s(0x1769c2), TV: s(0x8a4fbf), LAN: s(0x1f8a4c) },
    pipe: Object.fromEntries(Object.entries({ CW: '#1769c2', S: '#7a3b12', W: '#1f8a4c', K: '#b8860b', V: '#8a4fbf', R: '#0b8f9c', D: '#444444' }).map(([k, c]) => [k, s(new THREE.Color(c))])),
    tank: s(0xcfd8de, { metalness: 0.7, roughness: 0.3 }), septic: s(0x4b5a3a), box: s(0x8d8d86), white: s(0xfafafa, { roughness: 0.3 }), ref: s(0x1769c2), duct: s(0xaab4bb, { metalness: 0.5, roughness: 0.4 }),
  };
  return MAT;
};
const inch = (s) => { const t = s.replace(/["″].*/, '').replace('Ø', '').trim(); if (s.startsWith('Ø')) return parseFloat(t); return t.split(' ').reduce((a, x) => a + (x.includes('/') ? x.split('/')[0] / x.split('/')[1] : +x), 0) * 0.0254; };

// ข้อมูลบ้านวัดระดับหลังคาที่ใต้แผ่นมุง และ roofSteel คำนวณจันทันกับแปซ้อนขึ้นจากระดับนั้น
// ภาพ 3 มิติจึงต้องลดโครงทั้งชุดลง ให้หลังแปแนบใต้กระเบื้อง: กระเบื้อง > แป > จันทัน > อะเส
const SKIN = 0.035; // ความหนาแผ่นมุงเหนือหลังแป (ม.)
export function hungSteel(m) {
  const { STEEL } = cat(m), list = roofSteel(m), drop = {}, flat = (t) => ['tie', 'post'].includes(STEEL[t.type].draw);
  const near = (t) => { // ผืนหลังคาที่ชิ้นนี้รองรับ และระยะที่หลังชิ้นงานสูงกว่าใต้แผ่นมุง
    const x = (t.a[0] + t.b[0]) / 2, y = (t.a[1] + t.b[1]) / 2, z = (t.a[2] + t.b[2]) / 2; let best = null;
    for (const r of m.roofs) if (t.roof ? r.id === t.roof : roofCovers(m, r, x, y, 0.05)) { const g = z - roofUnderside(m, r, x, y); if (Math.abs(g) < 0.6 && (!best || Math.abs(g) < Math.abs(best.g))) best = { r, g }; }
    return best && { r: best.r, up: best.g + STEEL[t.type].h / 2 / Math.cos((best.r.pitch * Math.PI) / 180) - (best.r.thick || 0.15) + SKIN };
  };
  const at = list.map((t) => (flat(t) ? null : near(t)));
  for (const n of at) if (n) drop[n.r.id] = Math.max(drop[n.r.id] || 0, n.up);
  return list.map((t, i) => {
    const n = at[i];
    if (n) { // ปลายชิ้นงานหยุดก่อนเชิงชาย ไม่โผล่พ้นขอบหลังคา
      const L = Math.hypot(t.b[0] - t.a[0], t.b[1] - t.a[1], t.b[2] - t.a[2]), k = L > 0.6 ? 0.05 / L : 0, d = drop[n.r.id], mix = (p, q) => p.map((v, j) => v + (q[j] - v) * k - (j === 2 ? d : 0));
      return { ...t, a: mix(t.a, t.b), b: mix(t.b, t.a) };
    }
    if (STEEL[t.type].draw !== 'post') return t;
    const hit = m.roofs.filter((r) => drop[r.id] && roofCovers(m, r, t.b[0], t.b[1], 0.05)).map((r) => roofUnderside(m, r, t.b[0], t.b[1]) - drop[r.id]).filter((h) => h < t.b[2] && h > t.a[2] + 0.05 && t.b[2] - h < 0.6); // ดั้งหยุดใต้อกไก่
    return hit.length ? { ...t, b: [t.b[0], t.b[1], Math.min(...hit)] } : t;
  });
}

export function buildSystems(m, o, sel) {
  const G = new THREE.Group(), M = mats(), { FOOTINGS, FOOTING_BOTTOM, PILE, BEAMS, COLUMNS, SLABS, STEEL, PIPES, DEVICES } = cat(m);
  const on = (k, id, mt) => (sel && sel.kind === k && sel.id === id ? M.sel : mt);
  const add = (geo, mt, pos, shadow = true) => { const x = new THREE.Mesh(geo, mt); if (pos) x.position.copy(pos); x.castShadow = shadow; x.receiveShadow = true; G.add(x); return x; };
  const poly = (pts, r, mt) => { for (let i = 1; i < pts.length; i++) if (pts[i].distanceTo(pts[i - 1]) > 0.005) { const q = bar(pts[i - 1], pts[i], r, mt); q.userData.a = pts[i - 1]; q.userData.b = pts[i]; G.add(q); if (i < pts.length - 1) add(new THREE.SphereGeometry(r, 8, 6), mt, pts[i]); } };

  if (o.struct) {
    for (const f of m.structure.footings) {
      const F = FOOTINGS[f.type], [x, y] = pt(m, f.at), B = F.bottom ?? FOOTING_BOTTOM;
      add(extrudePlan(F.shape.map((p) => [p[0] + x, p[1] + y]), B, B + F.t), on('footing', f.id, M.foot)).userData.pick = { kind: 'footing', id: f.id };
      if (m.structure.foundation === 'pile') for (const p of F.piles) add(new THREE.CylinderGeometry(PILE.d / 2, PILE.d / 2, PILE.L, 6), M.pile, V(x + p[0], B - PILE.L / 2 + 0.03, y + p[1]), false).userData.part = 'pile';
    }
    for (const p of m.structure.posts) { const C = COLUMNS[p.type], [x, y] = pt(m, p.at), h = p.base !== undefined ? p.top - p.base : p.top - FOOTING_BOTTOM - 0.2; add(new THREE.BoxGeometry(C.b, h, C.h), on('post', p.id, M.conc), V(x, p.top - h / 2, y)); }
    for (const b of m.structure.beams) {
      const B = BEAMS[b.type], p = pt(m, b.a), q = pt(m, b.b), d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < 0.05) continue;
      const n = [(-(q[1] - p[1]) / d) * (B.b / 2), ((q[0] - p[0]) / d) * (B.b / 2)], t1 = b.top - 0.01, t2 = (b.top2 ?? b.top) - 0.01;
      const c = [[p[0] - n[0], p[1] - n[1]], [q[0] - n[0], q[1] - n[1]], [q[0] + n[0], q[1] + n[1]], [p[0] + n[0], p[1] + n[1]]];
      add(prism(c, [t1 - B.h, t2 - B.h, t2 - B.h, t1 - B.h], [t1, t2, t2, t1]), on('beam', b.id, M.conc)).userData.pick = { kind: 'beam', id: b.id };
    }
    for (const s of m.structure.panels) { const c = rectPts(rectOf(m, s)), a = s.top - 0.02, b = (s.top2 ?? s.top) - 0.02, t = SLABS[s.type].t; add(prism(c, [a - t, b - t, b - t, a - t], [a, b, b, a]), M.slab); }
  }
  if (o.steel) for (const t of hungSteel(m)) {
    const S = STEEL[t.type], a = V(t.a[0], t.a[2], t.a[1]), b = V(t.b[0], t.b[2], t.b[1]), L = a.distanceTo(b); if (L < 0.02) continue;
    const x = add(S.draw === 'post' ? new THREE.BoxGeometry(S.b, L, S.h) : new THREE.BoxGeometry(S.b, S.h, L), S.draw === 'purlin' ? M.purlin : M.steel, a.clone().lerp(b, 0.5));
    x.userData.type = t.type; if (S.draw !== 'post') x.lookAt(b);
  }
  if (o.elec) {
    const by = {}, r = 0.012;
    for (const d of m.elec.devices) {
      const [x, y] = pt(m, d.at), h = deviceHeight(m, d), v = d.dir || [0, 0], p = V(x, h, y);
      by[d.id] = { d, p, x, y, h };
      const k = DEVICES[d.t], mt = on('device', d.id, k.lm ? M.lamp : d.t === 'cu' || d.t === 'rb' || d.t === 'tvbox' ? M.panel : M.dev);
      if (d.t === 'down') add(new THREE.CylinderGeometry(0.065, 0.065, 0.05, 16), mt, p, false);
      else if (d.t === 'batten') { const w = add(new THREE.BoxGeometry(1.2, 0.06, 0.08), mt, V(x, h - 0.04, y), false); w.rotation.y = ((d.rot || 0) * Math.PI) / 180; }
      else if (d.t === 'wall') add(new THREE.SphereGeometry(0.1, 14, 10), mt, V(x + v[0] * 0.1, h, y + v[1] * 0.1), false);
      else if (d.t === 'cu' || d.t === 'rb') add(new THREE.BoxGeometry(0.09, 0.3, 0.36), mt, p, false);
      else add(new THREE.BoxGeometry(0.09 * (d.n > 1 ? 1.6 : 1), 0.1, 0.09), mt, p, false);
    }
    for (const [a, b, c] of m.elec.links) {
      const A = by[a], B = by[b]; if (!A || !B) continue;
      const top = levelOf(m, Math.max(A.d.f || 1, B.d.f || 1)) + 2.82, mt = M.wire[c] || M.wire.F1; // ท่อร้อยสายเดินเหนือฝ้า แล้วลงตามผนัง
      poly([A.p, V(A.x, top, A.y), V(A.x, top, B.y), V(B.x, top, B.y), B.p], r, mt);
    }
  }
  if (o.san) {
    for (const p of m.sanitary.pipes) {
      const from = G.children.length, mark = () => { for (const q of G.children.slice(from)) q.userData.pipe = p; };
      const P = PIPES[p.t], r = Math.max(0.012, inch(p.size) / 2), up = p.f > 1 ? levelOf(m, p.f) : 0, h = up ? up - (p.t === 'CW' ? 0.2 : p.t === 'V' ? 0.15 : 0.3) : p.h ?? P.h, q = p.pts.map((x) => pt(m, x));
      if (p.riser) { G.add(bar(V(q[0][0], p.riser[0], q[0][1]), V(q[0][0], p.riser[1], q[0][1]), r, M.pipe[p.t])); mark(); continue; }
      const out = (x, y) => !m.rooms.some((R) => { const b = R.poly.map((k) => pt(m, k)), xs = b.map((k) => k[0]), ys = b.map((k) => k[1]); return x > Math.min(...xs) - 0.1 && x < Math.max(...xs) + 0.1 && y > Math.min(...ys) - 0.1 && y < Math.max(...ys) + 0.1; });
      const lvl = (x, y) => (!up && P.out !== undefined && p.h === undefined && out(x, y) ? P.out : h); // ท่อน้ำดีนอกบ้านฝังดิน 0.30 ม. (สมมติเพื่อแสดงภาพ)
      const pts = [];
      q.forEach(([x, y], i) => { const z = lvl(x, y); if (i && Math.abs(pts.at(-1).y - z) > 0.01) pts.push(V(x, pts.at(-1).y, y)); pts.push(V(x, z, y)); });
      poly(pts, r, M.pipe[p.t]); mark();
    }
    const st = (x, y, a, b, r, k) => G.add(bar(V(x, a, y), V(x, b, y), r, M.pipe[k]));
    for (const e of m.sanitary.equipment) {
      const [x, y] = pt(m, e.at), up = e.f > 1, lv = levelOf(m, e.f), fl = up || m.raised ? Math.max(lv - 0.1, groundAt(m, x, y, e.f)) : 0.38, dn = up || m.raised ? lv - 0.4 : null, a = ((e.rot || 0) * Math.PI) / 180, at = (h, dx, dy) => V(x + dx * Math.cos(a) - dy * Math.sin(a), h, y + dx * Math.sin(a) + dy * Math.cos(a));
      if (e.t === 'tank') { add(new THREE.CylinderGeometry(e.d / 2, e.d / 2, e.h, 28), M.tank, V(x, 0.3 + e.h / 2, y)); add(new THREE.BoxGeometry(1.2, 0.1, 1.2), M.conc, V(x, 0.05, y)); }
      else if (e.t === 'septic') add(new THREE.CylinderGeometry(e.d / 2, e.d / 2, e.h, 28), M.septic, V(x, -0.15 - e.h / 2, y), false);
      else if (e.t === 'pump') add(new THREE.BoxGeometry(e.w, e.h, e.l), M.ref, V(x, e.h / 2, y));
      else if (e.t === 'box') add(new THREE.BoxGeometry(e.w, 0.4, e.l), M.box, V(x, -0.15, y));
      else if (e.t === 'mh') add(new THREE.BoxGeometry(0.5, 0.8, 0.5), M.box, V(x, -0.38, y), false);
      else if (e.t === 'wc') { add(new THREE.CylinderGeometry(0.2, 0.14, 0.4, 20), M.white, at(fl + 0.2, 0, -0.08)); add(new THREE.BoxGeometry(0.42, 0.4, 0.18), M.white, at(fl + 0.6, 0, 0.2)).rotation.y = a; st(x, y, fl, dn ?? -0.2, 0.05, 'S'); }
      else if (e.t === 'lav') { add(new THREE.BoxGeometry(0.5, 0.14, 0.42), M.white, V(x, fl + 0.78, y)).rotation.y = a; st(x, y, fl + 0.7, dn ?? -0.25, 0.02, 'W'); }
      else if (e.t === 'sink') { add(new THREE.BoxGeometry(0.45, 0.16, 0.8), M.tank, V(x, lv + 0.8, y)); st(x, y, lv + 0.72, -0.15, 0.025, 'K'); }
      else if (e.t === 'sh') { st(x, y, up ? lv - 0.2 : m.raised ? PIPES.CW.h : 0.55, fl + 1.9, 0.01, 'CW'); add(new THREE.CylinderGeometry(0.06, 0.03, 0.05, 12), M.tank, V(x, fl + 1.9, y - 0.08)); }
      else if (e.t === 'fd' && e.id === 'rd') st(x, y, 3.5, -0.3, 0.038, 'R');
      else if (e.t === 'fd') st(x, y, fl, dn ?? -0.25, 0.025, 'W');
      else if (e.t === 'tap') add(new THREE.BoxGeometry(0.05, 0.05, 0.1), M.tank, V(x, (m.raised ? groundAt(m, x, y) + 0.2 : m.floorLevel) + 0.4, y));
    }
    for (const g of m.sanitary.gutters) { const q = g.pts.map((p) => pt(m, p)); for (let i = 1; i < q.length; i++) { const [a, b] = [q[i - 1], q[i]], h = Math.abs(a[0] - b[0]) > Math.abs(a[1] - b[1]); add(new THREE.BoxGeometry(h ? Math.abs(a[0] - b[0]) : g.w, 0.2, h ? g.w : Math.abs(a[1] - b[1])), M.box, V((a[0] + b[0]) / 2, -0.09, (a[1] + b[1]) / 2)); } }
  }
  if (o.hvac) {
    for (const u of m.hvac.units) {
      const [x, y] = pt(m, u.at), s = { cassette: [0.84, 0.25, 0.84], wall: [1, 0.3, 0.22], cdu: [0.34, 0.7, 0.82], fan: [0.3, 0.25, 0.3] }[u.t];
      const b = add(new THREE.BoxGeometry(...s), u.t === 'cdu' ? M.duct : M.white, V(x, u.t === 'cdu' ? u.h + 0.35 : u.h, y)); if (u.rot) b.rotation.y = (u.rot * Math.PI) / 180;
    }
    for (const l of m.hvac.lines) poly(l.pts.map((p) => { const [x, y] = pt(m, p); return V(x, l.h ?? 3.2, y); }), l.t === 'duct' ? (l.size.includes('10') ? 0.127 : 0.076) : 0.02, l.t === 'duct' ? M.duct : M.ref);
  }
  return G;
}

// แสงไฟในบ้านตอนกลางคืน ตามค่าลูเมนของ EE-01 (ไม่คิดเงาของโคม)
export function buildLamps(m) {
  const g = new THREE.Group(), M = mats(), { DEVICES } = cat(m);
  for (const d of m.elec.devices) {
    const k = DEVICES[d.t]; if (!k.lm) continue;
    const [x, y] = pt(m, d.at), v = d.dir || [0, 0], h = deviceHeight(m, d), p = V(x + v[0] * 0.25, h - 0.12, y + v[1] * 0.25);
    const L = new THREE.PointLight(d.t === 'batten' ? 0xf4f7ff : 0xffd9a0, (k.lm / (4 * Math.PI)) * 0.12, 5.5, 2);
    L.position.copy(p); g.add(L);
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), M.lamp); b.position.copy(p); g.add(b);
  }
  return g;
}
