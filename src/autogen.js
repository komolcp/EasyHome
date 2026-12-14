// เติมส่วนที่แบบไม่มี (หลังคา โครงสร้าง ไฟฟ้า แอร์ สุขาภิบาล) ด้วยค่ามาตรฐานและการคำนวณเบื้องต้น
// ผลลัพธ์เป็นข้อความย่อรูปแบบเดียวกับที่ AI ถอดจากแบบ (src/importer.js) จึงตรวจและแก้ต่อได้เหมือนกัน
// ทุกบล็อกที่โปรแกรมเติมมีบรรทัด AUTO_MARK · ต้องให้วิศวกรออกแบบและรับรองก่อนก่อสร้าง
import { pt, inPoly, wallInfo, OUTDOOR } from './model.js';

export const AUTO_MARK = '# AUTO โปรแกรมเติมให้ ไม่ได้อ่านจากแบบ';
export const ROOM = { bed: /นอน/, bath: /ห้องน้ำ|ส้วม|สุขา|^\s*WC/i, kitchen: /ครัว|แพนทรี่/, living: /พัก|รับแขก|นั่งเล่น|โถง(?!ทางเดิน)/, garage: /จอดรถ|โรงรถ/, dining: /ทาน|อาหาร/ };
export const roomIs = (r, k) => ROOM[k].test(r.name) && !(k === 'living' && ROOM.bed.test(r.name));
export const SOIL = { hard: { q: 10, bottom: -1.5 }, soft: { d: 0.18, L: 21, cap: 15 }, water: { d: 0.18, L: 21, cap: 12 } };
export const WALL_W = { mon: 180, aac: 90, block: 130 }; // กก./ตร.ม. รวมปูนฉาบ
const n2 = (v) => String(Math.round(v * 100) / 100), P = (x, y) => `${n2(x)},${n2(y)}`;
const up = (v, s) => Math.ceil(v / s - 1e-6) * s, uniq = (l, d = 0.01) => l.sort((a, b) => a - b).reduce((o, v) => (o.length && v - o.at(-1) <= d ? o : [...o, v]), []);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// ---------- แยกส่วนที่อ่านจากแบบกับส่วนที่โปรแกรมเติม ----------
const blocksOf = (text) => text.split(/\n(?=\s*=)/);
export const stripAuto = (text) => blocksOf(text).filter((b) => !b.includes('# AUTO')).join('\n').trimEnd();
export const autoParts = (text) => blocksOf(text).filter((b) => b.includes('# AUTO')).map((b) => b.match(/=\s*(\w+)/)?.[1].toLowerCase()).filter(Boolean);

// ---------- ข้อมูลที่ใช้ร่วมกัน ----------
export function context(m) {
  const rooms = m.rooms.map((r) => {
    const p = r.poly.map((q) => pt(m, q)), xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
    const A = Math.abs(p.reduce((a, [x, y], i) => { const q = p[(i + 1) % p.length]; return a + x * q[1] - q[0] * y; }, 0)) / 2;
    return { r, p, A, out: OUTDOOR.test(r.name), x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  });
  const walls = m.walls.map((w) => { const I = wallInfo(m, w), v = Math.abs(I.ux) < 0.01; return { w, I, v, c: v ? I.ax : I.ay, a: v ? Math.min(I.ay, I.by) : Math.min(I.ax, I.bx), b: v ? Math.max(I.ay, I.by) : Math.max(I.ax, I.bx) }; });
  const at = (x, y, t = 0) => rooms.find((k) => inPoly(x, y, k.p, t));
  const onWall = (x, y, d = 0.2) => walls.find((k) => { const [u, n] = k.v ? [y, x] : [x, y]; return u > k.a - d && u < k.b + d && Math.abs(n - k.c) < d; });
  const ops = m.openings.map((o) => { const k = walls.find((q) => q.w.id === o.wall); if (!k) return null; const I = k.I, u = o.at + o.w / 2, c = [I.ax + I.ux * u, I.ay + I.uy * u]; return { o, k, c, side: [1, -1].map((s) => at(c[0] + I.nx * 0.35 * s, c[1] + I.ny * 0.35 * s)) }; }).filter(Boolean);
  const X = rooms.flatMap((k) => [k.x0, k.x1]).concat(walls.flatMap((k) => [k.I.ax, k.I.bx])), Y = rooms.flatMap((k) => [k.y0, k.y1]).concat(walls.flatMap((k) => [k.I.ay, k.I.by]));
  return { m, rooms, walls, ops, at, onWall, box: { x0: Math.min(...X), x1: Math.max(...X), y0: Math.min(...Y), y1: Math.max(...Y) } };
}
const isDoor = (o) => o.o.kind === 'door' || o.o.kind === 'slide';
const doorsOf = (c, k) => c.ops.filter((o) => isDoor(o) && o.side.includes(k));
const mainDoor = (c) => {
  const rank = (o) => { const k = o.side.find((q) => q && !q.out); return (roomIs(k.r, 'living') ? 0 : roomIs(k.r, 'kitchen') || roomIs(k.r, 'bed') ? 2 : 1) + o.c[1] / 1000; };
  return c.ops.filter((o) => isDoor(o) && o.k.w.kind === 'ext' && o.side.some((s) => s && !s.out && !roomIs(s.r, 'bath'))).sort((a, b) => rank(a) - rank(b))[0];
};
const inner = (k, x, y, d = 0.12) => [Math.min(k.x1 - d, Math.max(k.x0 + d, x)), Math.min(k.y1 - d, Math.max(k.y0 + d, y))];

// ---------- หลังคา ----------
function footprint(c) { // สี่เหลี่ยมหนึ่งหรือสองผืนที่คลุมทุกห้อง
  const X = uniq(c.rooms.flatMap((k) => k.p.map((q) => q[0])), 0.3), Y = uniq(c.rooms.flatMap((k) => k.p.map((q) => q[1])), 0.3), cells = [], all = c.box;
  for (let i = 1; i < X.length; i++) for (let j = 1; j < Y.length; j++) cells.push({ x0: X[i - 1], x1: X[i], y0: Y[j - 1], y1: Y[j], a: (X[i] - X[i - 1]) * (Y[j] - Y[j - 1]), on: !!c.at((X[i] + X[i - 1]) / 2, (Y[j] + Y[j - 1]) / 2) });
  const total = cells.reduce((s, k) => s + (k.on ? k.a : 0), 0); if (total / ((all.x1 - all.x0) * (all.y1 - all.y0)) > 0.86 || X.length * Y.length > 160) return [all];
  const R = [];
  for (let a = 0; a < X.length; a++) for (let b = a + 1; b < X.length; b++) for (let d = 0; d < Y.length; d++) for (let e = d + 1; e < Y.length; e++) {
    const q = { x0: X[a], x1: X[b], y0: Y[d], y1: Y[e] };
    if (q.x1 - q.x0 > 2 && q.y1 - q.y0 > 2 && cells.every((k) => k.on || k.x1 <= q.x0 + 0.01 || k.x0 >= q.x1 - 0.01 || k.y1 <= q.y0 + 0.01 || k.y0 >= q.y1 - 0.01)) R.push(q);
  }
  const has = (q, k) => k.x0 > q.x0 - 0.01 && k.x1 < q.x1 + 0.01 && k.y0 > q.y0 - 0.01 && k.y1 < q.y1 + 0.01, size = (q) => (q.x1 - q.x0) * (q.y1 - q.y0);
  const top = R.filter((q) => !R.some((o) => o !== q && has(o, q))).sort((a, b) => size(b) - size(a)).slice(0, 60);
  let best = null;
  for (let i = 0; i < top.length; i++) for (let j = i; j < top.length; j++) { const v = cells.reduce((s, k) => s + (k.on && (has(top[i], k) || has(top[j], k)) ? k.a : 0), 0); if (!best || v > best.v + 0.01) best = { v, l: i === j ? [top[i]] : [top[i], top[j]] }; }
  return best && best.v / total > 0.97 ? best.l : [all];
}
const ROOF_NOTE = { cpac: 'กระเบื้องคอนกรีต พร้อมแผ่นสะท้อนความร้อน', metal: 'เมทัลชีทบุฉนวน PU', lon: 'กระเบื้องลอนคู่ไฟเบอร์ซีเมนต์ พร้อมแผ่นสะท้อนความร้อน' };
export function genRoof(m, A) {
  const c = context(m), modern = A.roofShape === 'modern', mat = modern ? 'metal' : A.roofMat, R = modern ? [c.box] : footprint(c), eave = n2(m.defaultWallTop), pitch = modern ? 8 : mat === 'metal' ? 15 : 30, flag = mat === 'metal' ? ' metal' : '';
  const L = R.map((q, i) => {
    const ridge = q.x1 - q.x0 >= q.y1 - q.y0 ? 'x' : 'y', f = `${P(q.x0, q.y0)} ${P(q.x1, q.y1)}`;
    return modern ? `RF shed ${pitch} ${eave} ${f} rise=${ridge === 'x' ? '+y' : '+x'} over=0.80,0.80${flag} "หลังคาโมเดิร์น"` : `RF ${A.roofShape} ${pitch} ${eave} ${f} ridge=${ridge} over=0.80,0.80${flag} "หลังคา${R.length > 1 ? ` ${i + 1}` : ''}"`;
  });
  return ['=ROOF', AUTO_MARK, ...L, `N roof ${ROOF_NOTE[mat]}`, 'N roof โครงหลังคาเหล็กชุบกัลวาไนซ์'].join('\n');
}

// ---------- ผังเสาและคาน ----------
export function frame(m, A = {}) {
  const c = context(m), X = m.grids.x.map((g) => g.pos), Y = m.grids.y.map((g) => g.pos), Q = [[0.4, 0.4], [-0.4, 0.4], [-0.4, -0.4], [0.4, -0.4]];
  const quad = (x, y) => Q.map(([a, b]) => (c.at(x + a, y + b) ? 1 : 0)), far = (l, p, d) => l.every((q) => dist(q, p) >= d);
  const turns = (x, y) => { const q = quad(x, y), n = q.reduce((a, b) => a + b, 0); return n === 1 || n === 3 || (n === 2 && q[0] === q[2]); };
  const corner = [], mid = [], cols = [];
  for (const x of X) for (const y of Y) if (c.rooms.some((k) => inPoly(x, y, k.p, 0.2)) && (c.onWall(x, y, 0.25) || quad(x, y).includes(0))) (turns(x, y) ? corner : mid).push([x, y]);
  for (const p of corner) if (far(cols, p, 0.8)) cols.push(p);
  for (const k of c.rooms) for (const p of k.p) if (turns(...p) && far(cols, p, 0.8)) cols.push(p); // มุมบ้านและมุมระเบียงที่ไม่อยู่บนกริด
  for (const p of mid) if (far(cols, p, 2)) cols.push(p);

  // แนวคาน: ใต้ผนังทุกแนว ขอบห้อง และแนวกริดที่มีเสาสองข้าง
  const lines = { v: new Map(), h: new Map() };
  const snap = (ax, v) => (ax === 'v' ? X : Y).find((q) => Math.abs(q - v) < 0.16) ?? [...lines[ax].keys()].find((q) => Math.abs(q - v) < 0.12) ?? v;
  const put = (ax, v, a, b) => { if (b - a < 0.3) return; const q = snap(ax, v); if (!lines[ax].has(q)) lines[ax].set(q, []); lines[ax].get(q).push([a, b]); };
  for (const k of c.walls) if (!k.w.base) put(k.v ? 'v' : 'h', k.c, k.a, k.b);
  for (const k of c.rooms) k.p.forEach((p, i) => {
    const q = k.p[(i + 1) % k.p.length];
    if (Math.abs(p[0] - q[0]) < 0.01) put('v', p[0], Math.min(p[1], q[1]), Math.max(p[1], q[1])); else if (Math.abs(p[1] - q[1]) < 0.01) put('h', p[1], Math.min(p[0], q[0]), Math.max(p[0], q[0]));
  });
  for (const [ax, G, i] of [['v', X, 0], ['h', Y, 1]]) for (const g of G) {
    const C = cols.filter((p) => Math.abs(p[i] - g) < 0.16).map((p) => p[1 - i]).sort((a, b) => a - b);
    for (let j = 1; j < C.length; j++) if ([0.25, 0.5, 0.75].every((t) => { const w = C[j - 1] + (C[j] - C[j - 1]) * t; return i ? c.at(w, g, 0.05) : c.at(g, w, 0.05); })) put(ax, g, C[j - 1], C[j]);
  }
  for (const ax of ['v', 'h']) for (const [v, l] of lines[ax]) {
    l.sort((a, b) => a[0] - b[0]); const o = [];
    for (const s of l) { if (o.length && s[0] <= o.at(-1)[1] + 0.16) o.at(-1)[1] = Math.max(o.at(-1)[1], s[1]); else o.push([...s]); }
    lines[ax].set(v, o);
  }
  for (const ax of ['v', 'h']) for (const [v, l] of lines[ax]) for (const s of l) for (const e of [0, 1]) { // ดึงปลายให้ตรงแนวคานตั้งฉาก ถ้าไม่มีให้เพิ่มเสา
    const hit = [...lines[ax === 'v' ? 'h' : 'v']].find(([q, t]) => Math.abs(q - s[e]) < 0.25 && t.some((u) => v > u[0] - 0.2 && v < u[1] + 0.2));
    if (hit) { s[e] = hit[0]; continue; }
    const p = ax === 'v' ? [v, s[e]] : [s[e], v]; if (far(cols, p, 0.3)) cols.push(p);
  }
  const wide = [];
  const split = () => {
    const out = [];
    for (const ax of ['v', 'h']) for (const [v, l] of lines[ax]) for (const [a, b] of l) {
      const i = ax === 'v' ? 0 : 1, C = uniq([a, b, ...cols.filter((p) => Math.abs(p[i] - v) < 0.26 && p[1 - i] > a + 0.3 && p[1 - i] < b - 0.3).map((p) => p[1 - i])], 0.2);
      for (let k = 1; k < C.length; k++) out.push({ ax, v, a: C[k - 1], b: C[k], L: C[k] - C[k - 1] });
    }
    return out;
  };
  let spans = split();
  for (const s of spans) if (s.L > 6.01) { // ช่วงกว้างเกิน 6 ม.
    wide.push(s); if (A.span === 'long') continue;
    const n = Math.ceil(s.L / 4.5); for (let k = 1; k < n; k++) { const u = s.a + (s.L * k) / n, p = s.ax === 'v' ? [s.v, u] : [u, s.v]; if (far(cols, p, 1)) cols.push(p); }
  }
  if (wide.length) spans = split();
  return { c, cols, lines, spans, wide };
}

// ---------- โครงสร้าง: คิดแรงโดยประมาณ ----------
const AS = { 12: 1.131, 16: 2.011, 20: 3.142 }, FY = 4000, FC = 210;
const bars = (As, b) => { const q = [[2, 12], [3, 12], [2, 16], [3, 16], [4, 16], [3, 20], [4, 20], [5, 20]].find(([n, d]) => n * AS[d] >= As && n <= Math.floor((b * 100 - 4) / 3.6)); return q ? `${q[0]}DB${q[1]}` : null; };
export function beamFor(L, w, b0, h0) { // w = แรงประลัย กก./ม. คิดเป็นคานช่วงเดียว ซึ่งปลอดภัยกว่าคานต่อเนื่อง
  for (let h = h0; h <= 0.81; h += 0.1) {
    const b = h > 0.55 ? Math.max(b0, 0.25) : b0, d = h * 100 - 5, wt = w + b * h * 2400 * 1.4, M = (wt * L * L) / 8, V = (wt * L) / 2, min = 0.0035 * b * 100 * d, As = Math.max((M * 100) / (0.9 * FY * 0.87 * d), min);
    const bot = bars(As, b), top = bars(Math.max(0.8 * As, min), b); if (!bot || !top || (M * 100) / (b * 100 * d * d) > 45) continue;
    const Vs = V / 0.85 - 0.53 * Math.sqrt(FC) * b * 100 * d, s = Math.min(Vs > 0 ? (0.566 * 2400 * d) / Vs / 100 : 1, d / 200, 0.2), st = [0.2, 0.175, 0.15, 0.125, 0.1, 0.075].find((q) => q <= s + 0.001);
    if (st) return { b, h: Math.round(h * 100) / 100, bot, top, st };
  }
  return null;
}
function spreadFor(N, q) { // ฐานแผ่รับแรง N ตัน
  const a = [1, 1.2, 1.5, 1.8, 2.1, 2.5, 3].find((v) => v * v >= (N * 1.1) / q) || 3, t = a <= 1.2 ? 0.25 : a <= 1.8 ? 0.3 : 0.4, l = (a - 0.2) / 2, Mu = (((N * 1500) / (a * a)) * a * l * l) / 2;
  const As = Math.max((Mu * 100) / (0.9 * FY * 0.87 * (t * 100 - 9)), 0.002 * a * 100 * t * 100), n = Math.max(Math.ceil((a - 0.1) / 0.2) + 1, Math.ceil(As / AS[12]));
  return [`${a.toFixed(2)}x${a.toFixed(2)}x${t.toFixed(2)} bars=${n} tie=9`, a];
}
export function genStruct(m, A) {
  const { c, cols, lines, spans } = frame(m, A), S = SOIL[A.soil] || SOIL.hard, wu = WALL_W[A.brick] || 180, warn = [], L = [];
  const eave = m.roofs.length ? Math.min(...m.roofs.map((r) => r.eaveH)) : m.defaultWallTop, wallH = eave - m.floorLevel, tile = !m.roofs.length || m.roofs.some((r) => r.fin === 'tile'), FL = 340 * 1.4 + 150 * 1.7, roofW = tile ? 130 : 80;
  const level = (x, y) => Math.max(...[[0.3, 0.3], [-0.3, 0.3], [0.3, -0.3], [-0.3, -0.3]].map(([a, b]) => c.at(x + a, y + b)?.r.level ?? -9), ...[c.at(x, y, 0.2)?.r.level ?? -9]), on = (s, t) => (s.ax === 'v' ? [s.v, s.a + s.L * t] : [s.a + s.L * t, s.v]);
  // คาน
  const types = new Map(), B = spans.map((s) => {
    const u = (s.a + s.b) / 2, other = [...lines[s.ax]].filter(([, l]) => l.some((q) => q[0] < u && q[1] > u)).map(([v]) => v), lo = Math.max(-Infinity, ...other.filter((v) => v < s.v - 0.1)), hi = Math.min(Infinity, ...other.filter((v) => v > s.v + 0.1)), [x, y] = on(s, 0.5);
    const half = (d, v) => { const k = s.ax === 'v' ? c.at(x + d, y) : c.at(x, y + d); return !k || roomIs(k.r, 'garage') ? 0 : Math.min((Number.isFinite(v) ? Math.abs(v - s.v) : 2) / 2, 2.5); };
    const trib = half(-0.3, lo) + half(0.3, hi), wall = [0.2, 0.5, 0.8].some((t) => c.onWall(...on(s, t), 0.2)), w = trib * FL + (wall ? wu * 1.4 * wallH : 0);
    let d = beamFor(s.L, w, s.L < 2.6 && !wall ? 0.15 : 0.2, s.L > 4.5 ? 0.5 : s.L < 2.6 ? 0.35 : 0.4);
    if (!d) { d = { b: 0.3, h: 0.8, bot: '5DB20', top: '5DB20', st: 0.1 }; warn.push(`คานช่วง ${n2(s.L)} ม. ที่ ${P(x, y)} รับแรงเกินขนาดที่โปรแกรมเลือกได้ ใช้ 0.30x0.80 ไปก่อน`); }
    const key = `${d.b.toFixed(2)}x${d.h.toFixed(2)} RB6@${d.st} top=${d.top} bot=${d.bot}`, h = Math.max(...[0.1, 0.5, 0.9].map((t) => level(...on(s, t)))); types.set(key, d);
    return { s, key, top: h > -9 ? h : m.floorLevel };
  });
  const order = [...types.keys()].sort((a, b) => types.get(a).h - types.get(b).h || a.localeCompare(b)), nameOf = (k) => `B${order.indexOf(k) + 1}`;
  // น้ำหนักลงเสา: แบ่งพื้นที่ ผนัง และคานให้เสาที่ใกล้ที่สุด
  const load = cols.map(() => 0), near = (x, y) => { let b = 0, d = Infinity; cols.forEach((p, i) => { const q = (p[0] - x) ** 2 + (p[1] - y) ** 2; if (q < d) { d = q; b = i; } }); return b; }, g = 0.25;
  for (let x = c.box.x0 - 0.75; x < c.box.x1 + 0.75; x += g) for (let y = c.box.y0 - 0.75; y < c.box.y1 + 0.75; y += g) { const k = c.at(x, y); load[near(x, y)] += g * g * ((k && !roomIs(k.r, 'garage') ? 490 : 0) + roofW); }
  for (const k of c.walls) for (let u = 0.125; u < k.I.L; u += 0.25) load[near(k.I.ax + k.I.ux * u, k.I.ay + k.I.uy * u)] += 0.25 * wu * wallH;
  for (const b of B) { const d = types.get(b.key); for (let u = 0.125; u < b.s.L; u += 0.25) load[near(...on(b.s, u / b.s.L))] += 0.25 * d.b * d.h * 2400; }
  // ฐานราก
  const FT = new Map(), foot = cols.map((p, i) => {
    const N = (load[i] + 0.04 * 2400 * (eave + 1.5)) / 1000; let k, size;
    if (S.q) { [k, size] = spreadFor(N, S.q); if (N * 1.1 > 9 * S.q) warn.push(`เสาที่ ${P(...p)} รับราว ${N.toFixed(0)} ตัน เกินฐานแผ่ 3.00x3.00`); } else { size = Math.ceil(N / S.cap - 1e-6); if (size > 2) warn.push(`เสาที่ ${P(...p)} รับราว ${N.toFixed(0)} ตัน ต้องใช้เข็มมากกว่า 2 ต้น`); k = size < 2 ? '0.60x0.60x0.50 bars=4 tie=9 piles=1' : '1.30x0.60x0.60 bars=4/7 tie=9 piles=-0.35,0;0.35,0'; }
    FT.set(k, size); return { p, k, N };
  });
  const fo = [...FT.keys()].sort((a, b) => FT.get(a) - FT.get(b)), big = foot.some((f) => f.N > 22);
  // พื้น: แบ่งตามแนวคาน
  const pan = { SP: [], S1: [], SG: [] }, cut = (ax, a, b, u, v) => [...lines[ax]].filter(([q, l]) => q > a + 0.3 && q < b - 0.3 && l.some((t) => t[0] < (u + v) / 2 && t[1] > (u + v) / 2)).map(([q]) => q);
  for (const k of c.rooms) {
    const type = roomIs(k.r, 'garage') ? 'SG' : roomIs(k.r, 'bath') || k.out ? 'S1' : 'SP', X = uniq([...k.p.map((q) => q[0]), ...cut('v', k.x0, k.x1, k.y0, k.y1)], 0.05), Y = uniq([...k.p.map((q) => q[1]), ...cut('h', k.y0, k.y1, k.x0, k.x1)], 0.05);
    const cells = [], held = (ax, v, u) => [...lines[ax]].some(([q, l]) => Math.abs(q - v) < 0.26 && l.some((t) => t[0] < u + 0.01 && t[1] > u - 0.01)), same = (a, b) => Math.abs(a - b) < 0.01;
    for (let i = 1; i < X.length; i++) for (let j = 1; j < Y.length; j++) if (inPoly((X[i] + X[i - 1]) / 2, (Y[j] + Y[j - 1]) / 2, k.p, 0)) cells.push({ x0: X[i - 1], x1: X[i], y0: Y[j - 1], y1: Y[j] });
    for (let go = true; go;) { // รวมแผ่นที่รอยต่อไม่มีคานรับ
      go = false;
      for (const a of cells) { const b = cells.find((q) => q !== a && ((same(q.x0, a.x1) && same(q.y0, a.y0) && same(q.y1, a.y1) && !held('v', a.x1, (a.y0 + a.y1) / 2)) || (same(q.y0, a.y1) && same(q.x0, a.x0) && same(q.x1, a.x1) && !held('h', a.y1, (a.x0 + a.x1) / 2)))); if (b) { a.x1 = b.x1; a.y1 = b.y1; cells.splice(cells.indexOf(b), 1); go = true; break; } }
    }
    for (const q of cells) {
      const w = q.x1 - q.x0, h = q.y1 - q.y0, mx = (q.x0 + q.x1) / 2, my = (q.y0 + q.y1) / 2, sx = held('v', q.x0, my) && held('v', q.x1, my), sy = held('h', q.y0, mx) && held('h', q.y1, mx), span = sx === sy ? (w <= h ? 'x' : 'y') : sx ? 'x' : 'y';
      if (type === 'SP' && (span === 'x' ? w : h) > 4.5) warn.push(`พื้นสำเร็จรูป ${k.r.name} พาดยาว ${n2(span === 'x' ? w : h)} ม. เกิน 4.50 ม. ตรวจกับผู้ผลิตหรือเพิ่มคาน`);
      pan[type].push({ q: `${P(q.x0, q.y0)} ${P(q.x1, q.y1)}`, top: k.r.level, span, L: Math.min(w, h) });
    }
  }
  const thick = Math.max(0.1, up(Math.max(0, ...pan.S1.map((q) => q.L)) / 33, 0.01));
  L.push('=STRUCT', AUTO_MARK, S.q ? `FDN type=spread bottom=${S.bottom.toFixed(2)} lean=0.05 sand=0.05` : `FDN type=pile bottom=-1.00 lean=0.05 sand=0.05 pile=${S.d}x${S.L.toFixed(2)} cap=${S.cap}`);
  fo.forEach((k, i) => L.push(`FT F${i + 1} ${k} ref=คำนวณเบื้องต้น`));
  L.push(`CT C1 ${big ? '0.25x0.25 8DB12' : '0.20x0.20 4DB12'} RB6@0.15 ref=คำนวณเบื้องต้น`); order.forEach((k) => L.push(`BT ${nameOf(k)} ${k} ref=คำนวณเบื้องต้น`));
  if (pan.SP.length) L.push('SL SP 0.10 "แผ่นพื้นสำเร็จรูป 5 ซม. ทับหน้า 5 ซม."');
  if (pan.S1.length) L.push(`SL S1 ${n2(thick)} RB9@0.20 RB9@0.20 RB9@0.20 RB9@0.20 "พื้นหล่อในที่ ห้องน้ำและระเบียง ผสมน้ำยากันซึม"`);
  if (pan.SG.length) L.push(`SL SG ${A.cars === '2' ? '0.15' : '0.12'} RB9@0.20 RB9@0.20 "พื้นวางบนดิน โรงจอดรถ"`);
  L.push('MT TB tie 0.10x0.10 9.74 "อะเส 2[ 100x50x20x2.8 ชุบกัลวาไนซ์"', 'MT RAF main 0.05x0.125 6.13 "จันทัน [ 125x50x20x3.2 ชุบกัลวาไนซ์"', 'MT RG main 0.10x0.125 12.26 "อกไก่/ตะเฆ่ 2[ 125x50x20x3.2 ชุบกัลวาไนซ์"', 'MT PUR purlin 0.045x0.075 3.25 "แป [ 75x45x15x2.3 ชุบกัลวาไนซ์"');
  fo.forEach((k, i) => L.push(`F F${i + 1} ${foot.filter((f) => f.k === k).map((f) => P(...f.p)).join(' ')}`));
  L.push(`C C1 ${n2(eave - 0.1)} ${cols.map((p) => P(...p)).join(' ')}`);
  const group = (l, key, val) => { const M = new Map(); for (const q of l) M.set(key(q), [...(M.get(key(q)) || []), val(q)]); return [...M]; }, ends = (s) => `${P(...on(s, 0))} ${P(...on(s, 1))}`;
  for (const [k, l] of group(B, (b) => `${nameOf(b.key)} ${n2(b.top)}`, (b) => ends(b.s)).sort((a, b) => a[0].localeCompare(b[0], 'en', { numeric: true }))) L.push(`B ${k} ${l.join(' | ')}`);
  for (const [t, l] of Object.entries(pan)) for (const [k, v] of group(l, (q) => `${n2(q.top)} ${t === 'SP' ? q.span : 'xy'}`, (q) => q.q)) L.push(`S ${t} ${k} ${v.join(' | ')}`);
  const tie = spans.filter((s) => [0, 1].every((t) => cols.some((q) => dist(q, on(s, t)) < 0.3))).map(ends); if (tie.length) L.push(`TI TB ${n2(eave)} ${tie.join(' | ')}`);
  L.push(`RS raf=RAF@1.00 pur=PUR@${tile ? '0.32' : '1.00'} ridge=RG hip=RG`, 'N struct คอนกรีต 210 กก./ตร.ซม. (ทรงกระบอก) เหล็ก SD40/SR24 · น้ำหนักจร 150 กก./ตร.ม.');
  L.push(`N struct น้ำหนักลงฐานรากสูงสุดราว ${Math.max(...foot.map((f) => f.N)).toFixed(1)} ตัน · ${S.q ? `สมมติดินรับได้ ${S.q} ตัน/ตร.ม. ที่ลึก ${-S.bottom} ม.` : `สมมติเข็ม ${S.d}x${S.d} ยาว ${S.L} ม. รับได้ ${S.cap} ตัน/ต้น`} ต้องทดสอบดินก่อน`);
  if (big) L.push('N struct เสาบางต้นรับน้ำหนักมาก จึงใช้เสา 0.25x0.25 ทั้งหลัง');
  for (const w of warn) L.push(`? ${w}`);
  return L.join('\n');
}

// ---------- แอร์ ----------
export const BTU = [9000, 12000, 15000, 18000, 24000, 30000, 36000];
function openSide(c, a, b) { // ขอบร่วมกันที่ไม่มีผนังยาวกว่า 1.2 ม.
  let n = 0;
  a.p.forEach((p, i) => { const q = a.p[(i + 1) % a.p.length], L = dist(p, q); for (let d = 0.05; d < L; d += 0.1) { const x = p[0] + ((q[0] - p[0]) * d) / L, y = p[1] + ((q[1] - p[1]) * d) / L; if (inPoly(x, y, b.p, 0.2) && !c.onWall(x, y, 0.15)) n += 0.1; } });
  return n > 1.2;
}
const joined = (c, k) => c.rooms.filter((q) => q !== k && !q.out && (roomIs(q.r, 'kitchen') || roomIs(q.r, 'dining')) && openSide(c, k, q));
export const zoneOpen = (c) => c.rooms.filter((k) => !k.out && roomIs(k.r, 'living')).find((k) => roomIs(k.r, 'kitchen') || joined(c, k).length) || null;
export function airPlan(m, A) {
  const c = context(m), join = A.zone === 'one' ? zoneOpen(c) : null, out = [];
  for (const k of c.rooms) {
    const bed = roomIs(k.r, 'bed'); if (k.out || (!bed && !roomIs(k.r, 'living'))) continue;
    const a = k.A + (k === join ? joined(c, k).reduce((s, q) => s + q.A, 0) : 0), need = a * (bed ? 750 : 950), n = Math.max(1, Math.ceil(need / 36000)), btu = BTU.find((b) => b >= need / n) || 36000;
    for (let i = 0; i < n; i++) out.push({ k, btu, need, a, i, n });
  }
  return out;
}

// ---------- ไฟฟ้า ----------
export function genElec(m, A) {
  const c = context(m), E = [], link = [], ex = new Set(A.power || []), inR = c.rooms.filter((k) => !k.out);
  const chain = (from, list, ck) => { let cur = from; const rest = [...list], s = []; while (rest.length) { rest.sort((a, b) => dist(a.p, cur.p) - dist(b.p, cur.p)); const n = rest.shift(); s.push(`${cur.id}-${n.id}`); cur = n; } if (s.length) link.push(`LK ${ck} ${s.join(' ')}`); };
  const beside = (o, k, d) => { // ข้างประตูด้านที่ไม่ใช่บานพับ ในห้อง k
    const I = o.k.I, s = inPoly(o.c[0] + I.nx * 0.35, o.c[1] + I.ny * 0.35, k.p, 0.02) ? 1 : -1, at = (u) => [I.ax + I.ux * u + I.nx * 0.12 * s, I.ay + I.uy * u + I.ny * 0.12 * s], lo = o.o.at - d, hi = o.o.at + o.o.w + d, l = o.o.hinge === 'end' ? [lo, hi] : [hi, lo];
    return inner(k, ...at(l.find((v) => v > 0.1 && v < I.L - 0.1 && inPoly(...at(v), k.p, 0.02)) ?? l[0]));
  };
  const md = mainDoor(c), mk = md?.side.find((s) => s && !s.out) || inR[0] || c.rooms[0]; if (!mk) return '';
  const cu = { id: 'cu', p: md ? beside(md, mk, 0.7) : inner(mk, mk.x0, mk.y0) }; E.push(`E cu cu ${P(...cu.p)}`);
  // ดวงโคมและสวิตช์
  const lights = []; let nl = 0;
  c.rooms.forEach((k, j) => {
    const small = roomIs(k.r, 'bath') || k.out || k.A < 6, n = Math.max(1, Math.ceil(k.A / (small ? 8 : 14))), wide = k.x1 - k.x0 >= k.y1 - k.y0, key = 'abcdefghijklmnopqrstuvwxyz'[j % 26] + (j >= 26 ? Math.floor(j / 26) : '');
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n; let p = wide ? [k.x0 + (k.x1 - k.x0) * t, (k.y0 + k.y1) / 2] : [(k.x0 + k.x1) / 2, k.y0 + (k.y1 - k.y0) * t];
      if (!inPoly(...p, k.p, 0)) p = [[0.6, 0.6], [-0.6, 0.6], [0.6, -0.6], [-0.6, -0.6]].map(([a, b]) => [k.p[i % k.p.length][0] + a, k.p[i % k.p.length][1] + b]).find((q) => inPoly(...q, k.p, 0)) || p; // ห้องรูปตัว L
      lights.push({ id: `l${++nl}`, p }); E.push(`E l${nl} ${small ? 'down' : 'batten'} ${P(...p)} sw=${key}${!small && !wide ? ' rot=90' : ''}`);
    }
    const hall = (o) => (o.side.some((s) => s && s !== k && !s.out && !roomIs(s.r, 'bath')) ? 0 : 1), D = doorsOf(c, k).sort((a, b) => hall(a) - hall(b))[0], host = k.out && D ? D.side.find((s) => s && s !== k) || k : k, sp = D ? beside(D, host, k.out ? 0.4 : 0.2) : inner(k, k.x0, k.y0 + 0.5);
    lights.push({ id: `s${j + 1}`, p: sp }); E.push(`E s${j + 1} sw ${P(...sp)} sw=${key}`);
  });
  chain(cu, lights, '1');
  // เต้ารับทุกระยะราว 3 ม. ตามผนัง
  const out = [];
  for (const k of inR) {
    if (roomIs(k.r, 'bath')) continue; const pts = []; let carry = 1;
    k.p.forEach((p, i) => {
      const q = k.p[(i + 1) % k.p.length], l = dist(p, q), ux = (q[0] - p[0]) / l, uy = (q[1] - p[1]) / l; let d = carry;
      for (; d < l - 0.2; d += 3) for (const t of [0, 0.5, -0.5, 1, -1]) {
        const u = d + t, x = p[0] + ux * u, y = p[1] + uy * u; if (u < 0.25 || u > l - 0.25) continue;
        const W = c.onWall(x, y, 0.12); if (!W) continue; const v = (x - W.I.ax) * W.I.ux + (y - W.I.ay) * W.I.uy;
        if (m.openings.some((o) => o.wall === W.w.id && o.sill < 0.5 && v > o.at - 0.15 && v < o.at + o.w + 0.15)) continue;
        pts.push(inner(k, x, y)); break;
      }
      carry = Math.max(0.4, d - l);
    });
    if (pts.length < 2) pts.push(inner(k, k.x1, (k.y0 + k.y1) / 2));
    for (const p of pts) if (!out.some((o) => o.k === k && dist(o.p, p) < 0.8)) out.push({ id: `r${out.length + 1}`, p, k });
  }
  const CK = [['1', 'light "แสงสว่าง"', '10AT-1P', '2-1.5/G1.5 IEC 01']], ck = (t, b, w) => { const id = String(CK.length + 1); CK.push([id, `"${t}"`, b, w]); return id; }, put = (l, id, t = 'outlet') => { l.forEach((o) => E.push(`E ${o.id} ${t} ${P(...o.p)} ckt=${id}`)); chain(cu, l, id); };
  const kit = out.filter((o) => roomIs(o.k.r, 'kitchen')), gen = out.filter((o) => !kit.includes(o));
  for (let i = 0; i < gen.length; i += 10) put(gen.slice(i, i + 10), ck('เต้ารับทั่วไป', 'RCBO 16AT-1P 30mA', '2-2.5/G2.5 IEC 01'));
  if (kit.length) put(kit, ck('เต้ารับครัว', 'RCBO 20AT-1P 30mA', '2-4/G2.5 IEC 01'));
  if (ex.has('ih')) ck('เตาไฟฟ้า', '32AT-1P', '2-6/G4 IEC 01');
  c.rooms.filter((k) => roomIs(k.r, 'bath')).forEach((k, i) => put([{ id: `w${i + 1}`, p: inner(k, ...spots(c, k).sh, 0.15) }], ck(`${k.r.name} กันดูด${ex.has('wh') ? ' น้ำอุ่น' : ''}`, 'RCBO 20AT-1P 30mA', '2-4/G4 IEC 01'), ex.has('wh') ? 'wh' : 'wp'));
  if (ex.has('ev')) { const g = c.rooms.find((k) => roomIs(k.r, 'garage')); put([{ id: 'ev', p: g ? inner(g, g.x1, g.y1, 0.2) : inner(mk, mk.x0, mk.y0) }], ck('เครื่องชาร์จรถไฟฟ้า EV', 'RCBO 40AT-2P 30mA Type B', '2-10/G10 IEC 01'), 'wp'); }
  // แอร์บนผนังภายนอก คอยล์ร้อนอยู่ด้านนอก
  const air = airPlan(m, A); air.forEach((u) => ck(`แอร์ ${u.k.r.name}${u.n > 1 ? ` ${u.i + 1}` : ''}`, u.btu > 24000 ? '32AT-1P' : u.btu > 15000 ? '20AT-1P' : '16AT-1P', u.btu > 24000 ? '2-6/G4 IEC 01' : '2-4/G2.5 IEC 01'));
  const AC = air.map((u, i) => {
    const k = u.k, mx = (k.x0 + k.x1) / 2, my = (k.y0 + k.y1) / 2, S = [[[mx, k.y1], [0, 1], 0], [[k.x0, my], [-1, 0], 90], [[k.x1, my], [1, 0], 90], [[mx, k.y0], [0, -1], 0]].filter(([p, d]) => c.onWall(...p, 0.3)?.w.kind === 'ext' && !c.at(p[0] + d[0] * 0.6, p[1] + d[1] * 0.6));
    const [q, d, rot] = S[u.i % Math.max(1, S.length)] || [[k.x0, my], [-1, 0], 90], off = u.n > 1 && S.length < u.n ? (u.i - (u.n - 1) / 2) * 1.6 : 0, p = [q[0] + (d[1] ? off : 0), q[1] + (d[0] ? off : 0)];
    return `AC a${i + 1} ${u.btu} ${P(p[0] - d[0] * 0.17, p[1] - d[1] * 0.17)} cdu=${P(p[0] + d[0] * 0.55, p[1] + d[1] * 0.55)} rot=${rot} "${k.r.name}${u.n > 1 ? ` ${u.i + 1}` : ''}"`;
  });
  const heavy = air.length > 3 || ex.has('ev') || ex.has('ih');
  return ['=ELEC', AUTO_MARK, ...CK.map(([i, t, b, w]) => `CK ${i} ${t} "${b}" "${w}"`), `MN meter="${heavy ? '30(100)A' : '15(45)A'} 1 เฟส" feed="${heavy ? '2-35' : '2-16'} IEC 01" breaker="${heavy ? '100AT-2P' : '50AT-2P'}" panel="MDB"`, ...E, ...link, ...AC,
    ...c.rooms.filter((k) => roomIs(k.r, 'bath')).map((k, i) => `EF ef${i + 1} ${P(...inner(k, (k.x0 + k.x1) / 2, k.y1, 0.35))} "EF-${i + 1}"`),
    'N elec เต้ารับและห้องน้ำใช้ RCBO ไม่เกิน 30 mA ทุกวงจรมีสายดิน', 'N elec ภาระรวม ขนาดสาย และขนาดมิเตอร์ต้องให้วิศวกรไฟฟ้าตรวจ', ...(air.length ? ['N elec ขนาดแอร์คิดห้องนอน 750 และห้องรับแขก 950 BTU/ตร.ม.'] : [])].join('\n');
}

// ---------- สุขาภิบาล ----------
// เรียงจากด้านไกลประตู: ที่อาบน้ำ โถส้วม อ่างล้างหน้า หันหลังชนผนังที่ไม่มีประตู
export function spots(c, k) {
  const u = k.y1 - k.y0 >= k.x1 - k.x0 ? 1 : 0, D = doorsOf(c, k)[0]?.c || [(k.x0 + k.x1) / 2, k.y0], lo = [k.x0, k.y0], hi = [k.x1, k.y1], len = hi[u] - lo[u], wid = hi[1 - u] - lo[1 - u], fromHi = D[u] < (lo[u] + hi[u]) / 2, back = D[1 - u] < (lo[1 - u] + hi[1 - u]) / 2, f = Math.min(1, (len - 0.1) / 2.3);
  const at = (d, n) => { const p = [0, 0]; p[u] = fromHi ? hi[u] - d * f : lo[u] + d * f; p[1 - u] = back ? hi[1 - u] - n : lo[1 - u] + n; return p; };
  return { sh: at(0.4, 0.12), fd: at(0.25, Math.min(0.5, wid / 2)), wc: at(1.25, 0.4), lav: at(1.98, 0.3), rot: u ? (back ? 270 : 90) : back ? 0 : 180 };
}
export function genSan(m) {
  const c = context(m), S = m.site, B = c.box, F = c.rooms.filter((k) => roomIs(k.r, 'bath')).map((k) => ({ k, ...spots(c, k) })), kit = c.rooms.find((k) => roomIs(k.r, 'kitchen') && !k.out) || c.rooms.find((k) => roomIs(k.r, 'kitchen')); if (!F.length && !kit) return '';
  // ด้านที่วางถังบำบัด: ใกล้โถส้วมที่สุดและมีที่ว่างพอ ไม่ใช้ด้านหน้า
  const gap = { l: B.x0 - S.x0, r: S.x1 - B.x1, b: S.y1 - B.y1 }, cost = (s) => (gap[s] < 1.4 ? 100 : 0) + F.reduce((a, { wc }) => a + { l: wc[0] - B.x0, r: B.x1 - wc[0], b: B.y1 - wc[1] }[s], 0), side = ['l', 'r', 'b'].sort((a, b) => cost(a) - cost(b))[0];
  const v = side !== 'b', sg = side === 'l' ? -1 : 1, base = { l: B.x0, r: B.x1, b: B.y1 }[side], T = base + sg * Math.min(1.1, Math.max(0.5, gap[side] - 0.7)), M = base + sg * Math.min(1.8, Math.max(0.8, gap[side] - 0.3)), U = (p) => p[v ? 1 : 0], pos = (u, n) => (v ? P(n, u) : P(u, n));
  const L = ['=SAN', AUTO_MARK], us = F.map((f) => U(f.wc)), avg = us.reduce((a, b) => a + b, 0) / (us.length || 1), sep = us.length ? us.reduce((a, b) => (Math.abs(b - avg) < Math.abs(a - avg) ? b : a)) : null, mh = v ? [S.y0 + 0.3, B.y1 + 0.5] : [B.x0 - 0.5, B.x1 + 0.5];
  if (F.length) {
    L.push(`Q septic ${pos(sep, T)} d=1.2 "ถังบำบัดน้ำเสียสำเร็จรูป ${F.length > 2 ? '1,600' : '1,000'} ลิตร"`, `P W 4" ${pos(sep, T)} ${pos(sep, M)}`); mh.push(sep);
    for (const f of F) {
      L.push(`Q wc ${P(...f.wc)} rot=${f.rot}`, `Q lav ${P(...f.lav)} rot=${f.rot}`, `Q sh ${P(...f.sh)}`, `Q fd ${P(...f.fd)}`, `P S 4" ${P(...f.wc)} ${pos(U(f.wc), T)}${Math.abs(U(f.wc) - sep) > 0.05 ? ` ${pos(sep, T)}` : ''}`, `P V 2" ${P(...f.wc)} ${P(...f.sh)}`, `P W 2" ${P(...f.lav)} ${P(...f.fd)} ${pos(U(f.fd), M)}`);
      mh.push(U(f.fd));
    }
  }
  let sink = null;
  if (kit) {
    const mx = (kit.x0 + kit.x1) / 2, my = (kit.y0 + kit.y1) / 2, E = [['l', [kit.x0, my], [1, 0], 90], ['r', [kit.x1, my], [-1, 0], 270], ['b', [mx, kit.y1], [0, -1], 0], ['f', [mx, kit.y0], [0, 1], 180]].filter(([, p]) => c.onWall(...p, 0.25)), e = E.find(([s]) => s === side) || E.find(([, p]) => c.onWall(...p, 0.25).w.kind === 'ext') || E[0] || ['b', [mx, kit.y1], [0, -1], 0];
    sink = [e[1][0] + e[2][0] * 0.3, e[1][1] + e[2][1] * 0.3]; let g = U(sink); if (sep !== null && Math.abs(g - sep) < 1.1) g = sep + (g >= sep ? 1.1 : -1.1);
    L.push(`Q sink ${P(...sink)} rot=${e[3]}`, `Q box ${pos(g, T)} "ถังดักไขมัน 30 ลิตร"`, `P K 2" ${P(...sink)} ${v ? P(sink[0], g) : P(g, sink[1])} ${pos(g, T)} ${pos(g, M)}`); mh.push(g);
  }
  // บ่อพักห่างไม่เกิน 10 ม. ระบายออกหน้าบ้าน
  const fill = (l) => { const o = [l[0]]; for (let i = 1; i < l.length; i++) { const n = Math.ceil((l[i] - l[i - 1]) / 10 - 1e-6); for (let k = 1; k <= n; k++) o.push(l[i - 1] + ((l[i] - l[i - 1]) * k) / n); } return o; }, pts = fill(uniq(mh, 0.6));
  let D = [...pts].reverse().map((u) => pos(u, M));
  if (!v) { const left = gap.l > gap.r, x = left ? B.x0 - 0.5 : B.x1 + 0.5; D = (left ? [...pts].reverse() : pts).map((u) => P(u, M)).concat(fill([S.y0 + 0.3, M]).reverse().slice(1).map((y) => P(x, y))); }
  L.push(`Q mh ${D.join(' ')}`, `P D Ø0.15 ${D.join(' ')}`);
  // น้ำดี: มิเตอร์หน้าบ้าน เดินท่อข้างบ้าน
  const mx = S.x0 + 0.4, my = S.y0 + 0.4, cx = Math.max(S.x0 + 0.2, B.x0 - 0.35), far = Math.max(my + 1, ...F.map((f) => f.lav[1]), ...(sink ? [sink[1]] : []));
  L.push(`Q meter ${P(mx, my)}`, `P CW 1" ${P(mx, my)} ${P(cx, my)} ${P(cx, far)}`, `Q tank ${P(Math.max(S.x0 + 0.6, cx - 0.45), my + 1.2)} "ถังเก็บน้ำ 1 ลบ.ม."`);
  for (const f of F) L.push(`P CW 3/4" ${P(cx, f.lav[1])} ${P(...f.lav)}`, `P CW 1/2" ${P(...f.lav)} ${P(...f.wc)} ${P(...f.sh)}`);
  if (sink) L.push(`P CW 1/2" ${P(cx, sink[1])} ${P(...sink)}`);
  L.push('DR 200', 'N san ท่อน้ำดี PPR หรือ PVC ชั้น 13.5 · ท่อระบาย PVC ชั้น 8.5 ลาดไม่น้อยกว่า 1:100', 'N san ตำแหน่งสุขภัณฑ์เป็นผังมาตรฐาน ให้ปรับตามแบบห้องน้ำจริง');
  return L.join('\n');
}
