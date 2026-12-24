// ออกแบบภายใน: เฟอร์นิเจอร์และครุภัณฑ์ (เตียง ตู้ โซฟา ทีวี โต๊ะอาหาร เคาน์เตอร์ครัว เครื่องครัว สุขภัณฑ์)
// จัดวางอัตโนมัติตามชนิดห้อง ชิดผนัง ไม่ขวางประตู หน้าต่าง บันได และสุขภัณฑ์ในแบบ · เก็บใน m.interior จึงย้าย หมุน เปลี่ยน และลบได้
import { pt, inPoly, storeyView, eachStorey, levelOf, stairTreads, rectOf, OUTDOOR } from './model.js';
import { context, roomIs } from './autogen.js';

// w × d × h (ม.) · price = [ค่าของ, ค่าติดตั้ง] ต่อชุด (ราคาประเมิน) · tall = สูงเกินขอบหน้าต่าง · counter ราคาต่อเมตร
export const FURN = {
  bed6: { name: 'เตียงนอน 6 ฟุต พร้อมที่นอน', w: 1.9, d: 2.1, h: 1.0, price: [18000, 0], room: 'นอน' },
  bed5: { name: 'เตียงนอน 5 ฟุต พร้อมที่นอน', w: 1.6, d: 2.1, h: 1.0, price: [15000, 0], room: 'นอน' },
  bed35: { name: 'เตียงเดี่ยว 3.5 ฟุต พร้อมที่นอน', w: 1.15, d: 2.05, h: 0.9, price: [8500, 0], room: 'นอน' },
  night: { name: 'โต๊ะข้างเตียงพร้อมโคมไฟ', w: 0.45, d: 0.4, h: 0.55, price: [2400, 0], room: 'นอน' },
  wardrobe: { name: 'ตู้เสื้อผ้า 2 บาน', w: 1.2, d: 0.6, h: 2.0, tall: true, price: [8900, 300], room: 'นอน' },
  dresser: { name: 'โต๊ะเครื่องแป้งพร้อมกระจก', w: 0.9, d: 0.45, h: 1.5, tall: true, price: [4500, 0], room: 'นอน' },
  desk: { name: 'โต๊ะทำงานพร้อมเก้าอี้', w: 1.2, d: 0.6, h: 0.75, price: [5900, 0], room: 'นอน/ทำงาน' },
  sofa3: { name: 'โซฟา 3 ที่นั่ง', w: 2.0, d: 0.9, h: 0.85, price: [15900, 0], room: 'พักผ่อน' },
  sofa2: { name: 'โซฟา 2 ที่นั่ง', w: 1.5, d: 0.85, h: 0.85, price: [9900, 0], room: 'พักผ่อน' },
  coffee: { name: 'โต๊ะกลางพร้อมพรม', w: 1.0, d: 0.55, h: 0.42, free: true, price: [3500, 0], room: 'พักผ่อน' },
  tv: { name: 'ชั้นวางทีวีและทีวี 55 นิ้ว', w: 1.6, d: 0.42, h: 1.25, price: [22000, 500], room: 'พักผ่อน' },
  dining4: { name: 'ชุดโต๊ะอาหาร 4 ที่นั่ง', w: 1.4, d: 1.8, h: 0.75, free: true, price: [12900, 0], room: 'ทานอาหาร' },
  dining6: { name: 'ชุดโต๊ะอาหาร 6 ที่นั่ง', w: 1.8, d: 1.9, h: 0.75, free: true, price: [18900, 0], room: 'ทานอาหาร' },
  counter: { name: 'เคาน์เตอร์ครัว พร้อมอ่างล้าง เตาแก๊ส เครื่องดูดควัน และตู้แขวน', w: 2.4, d: 0.6, h: 0.85, perM: true, price: [9500, 1500], room: 'ครัว' },
  fridge: { name: 'ตู้เย็น 2 ประตู', w: 0.7, d: 0.7, h: 1.7, tall: true, price: [12900, 0], room: 'ครัว' },
  washer: { name: 'เครื่องซักผ้าฝาหน้า', w: 0.6, d: 0.62, h: 0.85, price: [9900, 300], room: 'ซักล้าง' },
  wc: { name: 'สุขภัณฑ์ชักโครก', w: 0.42, d: 0.7, h: 0.78, price: [4500, 800], room: 'ห้องน้ำ' },
  lav: { name: 'อ่างล้างหน้าพร้อมตู้และกระจก', w: 0.6, d: 0.48, h: 0.85, price: [3900, 600], room: 'ห้องน้ำ' },
  shower: { name: 'ฉากกั้นอาบน้ำและฝักบัว', w: 0.9, d: 0.9, h: 2.0, tall: true, price: [5500, 800], room: 'ห้องน้ำ' },
  altar: { name: 'โต๊ะหมู่บูชา', w: 0.9, d: 0.45, h: 1.1, price: [4900, 0], room: 'พระ' },
};
const GAP = 0.1; // แนวกึ่งกลางผนังถึงหลังเฟอร์นิเจอร์
export const ROTS = { 0: 'หันหน้าลงล่างของแปลน', 90: 'หันหน้าไปทางขวา', 180: 'หันหน้าขึ้นบน', 270: 'หันหน้าไปทางซ้าย' };
export const sizeOf = (it) => { const F = FURN[it.t] || FURN.night; return [it.w || F.w, F.d, F.h]; };
// กล่องในแปลน (หมุนทีละ 90°): rot 0 = หลังชิดด้าน +y
export function box(it) {
  const [w, d] = sizeOf(it), q = ((it.rot || 0) % 180 + 180) % 180 === 90, hw = (q ? d : w) / 2, hd = (q ? w : d) / 2;
  return { x0: it.at[0] - hw, x1: it.at[0] + hw, y0: it.at[1] - hd, y1: it.at[1] + hd };
}
// มุมของชิ้น (ใช้วาดแปลน): local x = กว้าง, local y = ลึก (หลัง = +y)
export function corners(it, lx = [-0.5, 0.5], ly = [-0.5, 0.5]) {
  const [w, d] = sizeOf(it), a = ((it.rot || 0) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), P = (u, v) => [it.at[0] + u * w * c - v * d * s, it.at[1] + u * w * s + v * d * c];
  return [P(lx[0], ly[0]), P(lx[1], ly[0]), P(lx[1], ly[1]), P(lx[0], ly[1])];
}
const hit = (a, b, e = 0.01) => a.x0 < b.x1 - e && a.x1 > b.x0 + e && a.y0 < b.y1 - e && a.y1 > b.y0 + e;
const grow = (b, e) => ({ x0: b.x0 - e, x1: b.x1 + e, y0: b.y0 - e, y1: b.y1 + e });

// ชนิดห้องสำหรับจัดเฟอร์นิเจอร์
function kindOf(r) {
  const n = r.name;
  if (/แต่งตัว/.test(n)) return 'dress';
  if (/พระ/.test(n)) return 'altar';
  if (/ซักล้าง|ซักรีด|ซักผ้า/.test(n)) return 'laundry';
  if (roomIs(r, 'bath')) return 'bath';
  if (roomIs(r, 'bed')) return 'bed';
  if (roomIs(r, 'kitchen')) return 'kitchen';
  if (/ทำงาน|อ่านหนังสือ/.test(n)) return 'work';
  if (roomIs(r, 'living') && roomIs(r, 'dining')) return 'livdin';
  if (roomIs(r, 'living')) return 'living';
  if (roomIs(r, 'dining')) return 'dining';
  return null;
}
const SANI = new Set(['wc', 'lav', 'sh', 'sink', 'fd', 'urinal']);

// จัดทั้งหลัง
export function makeInterior(m0) {
  const full = m0.full || m0, items = [];
  for (const [v, f] of eachStorey(full)) {
    const c = context(v), lv = levelOf(full, f), kitchen = c.rooms.find((k) => roomIs(k.r, 'kitchen'));
    const isDoor = (o) => o.o.kind === 'door' || o.o.kind === 'slide';
    // ช่องเปิดเป็นสิ่งกีดขวาง: ประตูกันพื้นที่เปิดบาน 0.9 ม. หน้าต่างกันของสูง
    const zone = (o, depth) => { const I = o.k.I, vert = Math.abs(I.ux) < 0.5, h = o.o.w / 2 + 0.08; return vert ? { x0: o.c[0] - depth, x1: o.c[0] + depth, y0: o.c[1] - h, y1: o.c[1] + h } : { x0: o.c[0] - h, x1: o.c[0] + h, y0: o.c[1] - depth, y1: o.c[1] + depth }; };
    const doors = c.ops.filter(isDoor).map((o) => zone(o, 0.95)), wins = c.ops.filter((o) => !isDoor(o)).map((o) => ({ ...zone(o, 0.45), sill: o.o.sill }));
    const stairs = (v.stairs || []).flatMap((s) => { const T = stairTreads(v, s); if (!T.length) return []; const b = { x0: Math.min(...T.map((t) => t.x0)), x1: Math.max(...T.map((t) => t.x1)), y0: Math.min(...T.map((t) => t.y0)), y1: Math.max(...T.map((t) => t.y1)) }; return [grow(b, 0.35)]; });
    const slabs = full.slabs.filter((s) => s.top > lv - 3 && s.top < lv + 2.4 && (s.f || 1) <= f).map((s) => { const b = rectOf(full, s); return grow({ x0: Math.min(b.x0, b.x1), x1: Math.max(b.x0, b.x1), y0: Math.min(b.y0, b.y1), y1: Math.max(b.y0, b.y1) }, 0.1); });
    const sani = full.sanitary.equipment.filter((e) => (e.f || 1) === f && SANI.has(e.t)).map((e) => { const [x, y] = pt(full, e.at); return { x0: x - 0.3, x1: x + 0.3, y0: y - 0.35, y1: y + 0.35, t: e.t }; });
    const fixed = [...doors, ...stairs, ...slabs, ...sani];
    for (const k of c.rooms) {
      const kind = kindOf(k.r); if (!kind || (k.out && kind !== 'laundry')) continue;
      const mine = []; let n = 0;
      const ok = (it, reg = k) => {
        const b = box(it), T = it.tall || FURN[it.t].tall, H = FURN[it.t].h;
        if (b.x0 < reg.x0 + 0.02 || b.x1 > reg.x1 - 0.02 || b.y0 < reg.y0 + 0.02 || b.y1 > reg.y1 - 0.02) return false;
        for (const [x, y] of [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1], [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]]) if (!inPoly(x, y, k.p, 0.03)) return false;
        if (fixed.some((o) => hit(b, o)) || mine.some((o) => hit(b, box(o)))) return false;
        if (wins.some((w) => hit(b, w) && (T || H > w.sill - 0.05))) return false;
        return true;
      };
      const put = (it) => { const x = { id: '', t: it.t, f, at: it.at.map((v2) => Math.round(v2 * 100) / 100), rot: it.rot, ...(it.w ? { w: Math.round(it.w * 100) / 100 } : {}) }; mine.push(x); n++; return x; };
      // ชิดผนังด้าน s ของพื้นที่ reg · mode center = เริ่มจากกลางผนัง, corner = เริ่มจากมุม
      const ROT = { y1: 0, y0: 180, x0: 90, x1: 270 };
      const along = (t, s, reg, mode = 'center', extra) => {
        const [w, d] = [t.w || FURN[t.t].w, FURN[t.t].d], horiz = s[0] === 'y', a0 = horiz ? reg.x0 : reg.y0, a1 = horiz ? reg.x1 : reg.y1, len = a1 - a0;
        if (len < w + 0.1) return null;
        const pos = [], mid = (a0 + a1) / 2, step = 0.05, lim = (len - w) / 2 - 0.06;
        if (mode === 'corner') for (let u = a0 + 0.08 + w / 2; u <= a1 - 0.08 - w / 2; u += step) pos.push(u), pos.push(a0 + a1 - u);
        else for (let e = 0; e <= lim; e += step) pos.push(mid + e, mid - e);
        const side = { y1: reg.y1, y0: reg.y0, x1: reg.x1, x0: reg.x0 }[s], sg = s[1] === '1' ? -1 : 1, perp = side + sg * (GAP + d / 2);
        // หลังชิ้นต้องมีผนังจริงตลอดความกว้าง (ไม่ใช่ขอบห้องที่เปิดโล่งหรือเส้นแบ่งห้องรวม)
        const wall = (u) => [u - w / 2 + 0.06, u, u + w / 2 - 0.06].every((q) => c.walls.some((k) => !k.ob && k.v === !horiz && Math.abs(k.c - side) < 0.12 && q >= k.a - 0.02 && q <= k.b + 0.02));
        for (const u of pos) { const it = { ...t, at: horiz ? [u, perp] : [perp, u], rot: ROT[s] }; if (wall(u) && ok(it, reg) && (!extra || extra(it))) return it; }
        return null;
      };
      const sides = (reg, by = 'long') => ['y1', 'y0', 'x0', 'x1'].sort((a, b) => { const L = (s) => (s[0] === 'y' ? reg.x1 - reg.x0 : reg.y1 - reg.y0); const dl = (s) => doors.filter((o) => { const z = s === 'y1' ? reg.y1 : s === 'y0' ? reg.y0 : s === 'x1' ? reg.x1 : reg.x0; return s[0] === 'y' ? Math.abs((o.y0 + o.y1) / 2 - z) < 0.3 && o.x1 > reg.x0 && o.x0 < reg.x1 : Math.abs((o.x0 + o.x1) / 2 - z) < 0.3 && o.y1 > reg.y0 && o.y0 < reg.y1; }).length; return dl(a) - dl(b) || (by === 'long' ? L(b) - L(a) : L(a) - L(b)); });
      // พื้นที่ว่างด้านหน้า (ระยะเดิน) ต้องอยู่ในห้อง
      const front = (it, e) => { const a = ((it.rot || 0) * Math.PI) / 180, fx = Math.round(Math.sin(a)) * e, fy = -Math.round(Math.cos(a)) * e, b = box(it), q = { x0: b.x0 + Math.min(0, fx), x1: b.x1 + Math.max(0, fx), y0: b.y0 + Math.min(0, fy), y1: b.y1 + Math.max(0, fy) }; return q.x0 >= k.x0 && q.x1 <= k.x1 && q.y0 >= k.y0 && q.y1 <= k.y1 && !stairs.some((o) => hit(q, o)); };
      const reg = { x0: k.x0, x1: k.x1, y0: k.y0, y1: k.y1 }, W = k.x1 - k.x0, Dd = k.y1 - k.y0, small = Math.min(W, Dd);
      const first = (list) => { for (const f2 of list) { const r = f2(); if (r) return put(r); } return null; };
      const bedroom = (master) => {
        let bed = null;
        for (const t of small >= 3.6 ? ['bed6', 'bed5', 'bed35'] : small >= 3.0 ? ['bed5', 'bed35'] : ['bed35']) { for (const s of sides(reg)) { bed = along({ t }, s, reg, 'center', (it) => front(it, 0.6)); if (bed) break; } if (bed) break; }
        if (!bed) return;
        put(bed); const [bw] = sizeOf(bed), a = (bed.rot * Math.PI) / 180, ux = Math.cos(a), uy = Math.sin(a), [, bd] = sizeOf(bed), back = bd / 2 - 0.2;
        for (const sg of [-1, 1]) { const off = bw / 2 + 0.05 + 0.225, it = { t: 'night', rot: bed.rot, at: [bed.at[0] + ux * off * sg - Math.sin(a) * back, bed.at[1] + uy * off * sg + Math.cos(a) * back] }; if (ok(it)) put(it); }
        for (const s of sides(reg)) { const it = along({ t: 'wardrobe' }, s, reg, 'corner', (x) => front(x, 0.6)); if (it) { put(it); break; } }
        if (master && k.A >= 13) for (const s of sides(reg)) { const it = along({ t: 'dresser' }, s, reg, 'corner', (x) => front(x, 0.5)); if (it) { put(it); break; } }
        else if (k.A >= 11) for (const s of sides(reg)) { const it = along({ t: 'desk' }, s, reg, 'corner', (x) => front(x, 0.6)); if (it) { put(it); break; } }
      };
      const living = (R) => {
        let sofa = null, side = null;
        for (const t of ['sofa3', 'sofa2']) { for (const s of sides(R)) { sofa = along({ t }, s, R, 'center', (it) => front(it, 1.4)); if (sofa) { side = s; break; } } if (sofa) break; }
        if (!sofa) return;
        put(sofa); const opp = { y1: 'y0', y0: 'y1', x1: 'x0', x0: 'x1' }[side];
        const axis = side[0] === 'y' ? 0 : 1, want = sofa.at[axis];
        let tv = null; for (const s of [opp, ...sides(R).filter((x) => x !== opp && x !== side)]) { tv = along({ t: 'tv' }, s, R, 'center', (it) => s !== opp || Math.abs(it.at[axis] - want) < 0.8); if (tv) break; }
        if (tv) put(tv);
        const a = (sofa.rot * Math.PI) / 180, [, sd] = sizeOf(sofa), off = sd / 2 + 0.45 + FURN.coffee.d / 2, ct = { t: 'coffee', rot: sofa.rot, at: [sofa.at[0] + Math.sin(a) * off, sofa.at[1] - Math.cos(a) * off] };
        if (ok(ct, R)) put(ct);
      };
      const dining = (R) => {
        const rw = R.x1 - R.x0, rd = R.y1 - R.y0, t = Math.min(rw, rd) >= 3.2 && Math.max(rw, rd) >= 3.6 ? 'dining6' : 'dining4', rot = rw >= rd ? 90 : 0;
        const cx = (R.x0 + R.x1) / 2, cy = (R.y0 + R.y1) / 2;
        for (let e = 0; e < 1.6; e += 0.1) for (const [dx, dy] of [[0, 0], [e, 0], [-e, 0], [0, e], [0, -e], [e, e], [-e, -e], [e, -e], [-e, e]]) { for (const tt of [t, 'dining4']) { const it = { t: tt, rot, at: [cx + dx, cy + dy] }; if (ok(it, R)) return put(it); const it2 = { ...it, rot: 90 - rot }; if (ok(it2, R)) return put(it2); } }
      };
      const kitchenSet = () => {
        // ผนังที่ทำเคาน์เตอร์ได้ยาวที่สุด (เว้นประตู หน้าต่างที่ขอบล่างต่ำกว่าเคาน์เตอร์)
        let best = null;
        for (const s of ['y1', 'y0', 'x0', 'x1']) for (let L = Math.min(3.0, (s[0] === 'y' ? W : Dd) - 0.25); L >= 1.2; L -= 0.1) { const it = along({ t: 'counter', w: L }, s, reg, 'corner', (x) => front(x, 0.9)); if (it) { if (!best || L > best.w) best = it; break; } }
        if (best) put(best);
        for (const s of sides(reg)) { const it = along({ t: 'fridge' }, s, reg, 'corner', (x) => front(x, 0.7)); if (it) { put(it); break; } }
      };
      if (kind === 'bed') bedroom(k.A >= 13);
      else if (kind === 'dress') { for (let i = 0; i < 2; i++) for (const s of sides(reg)) { const it = along({ t: 'wardrobe' }, s, reg, 'corner', (x) => front(x, 0.6)); if (it) { put(it); break; } } for (const s of sides(reg)) { const it = along({ t: 'dresser' }, s, reg, 'center', (x) => front(x, 0.5)); if (it) { put(it); break; } } }
      else if (kind === 'bath') {
        if (!sani.some((o) => inPoly((o.x0 + o.x1) / 2, (o.y0 + o.y1) / 2, k.p, 0.05))) { // แบบไม่มีสุขภัณฑ์ในห้องนี้: วางให้เอง
          first(sides(reg).map((s) => () => along({ t: 'wc' }, s, reg, 'corner', (x) => front(x, 0.5))));
          first(sides(reg).map((s) => () => along({ t: 'lav' }, s, reg, 'center', (x) => front(x, 0.5))));
          first(sides(reg).map((s) => () => along({ t: 'shower' }, s, reg, 'corner')));
        }
      } else if (kind === 'kitchen') kitchenSet();
      else if (kind === 'living') living(reg);
      else if (kind === 'dining') dining(reg);
      else if (kind === 'livdin') { // ห้องรวม: ครึ่งที่ใกล้ครัวเป็นมุมทานอาหาร
        const wide = W >= Dd, mid = wide ? (k.x0 + k.x1) / 2 : (k.y0 + k.y1) / 2, A = wide ? { ...reg, x1: mid } : { ...reg, y1: mid }, B = wide ? { ...reg, x0: mid } : { ...reg, y0: mid };
        const kc = kitchen ? [(kitchen.x0 + kitchen.x1) / 2, (kitchen.y0 + kitchen.y1) / 2] : null, near = (R) => (kc ? Math.hypot((R.x0 + R.x1) / 2 - kc[0], (R.y0 + R.y1) / 2 - kc[1]) : 0);
        const [din, liv] = kc && near(A) < near(B) ? [A, B] : [B, A];
        living(liv); dining(din);
      } else if (kind === 'laundry') first(sides(reg).map((s) => () => along({ t: 'washer' }, s, reg, 'corner')));
      else if (kind === 'altar') first(sides(reg).map((s) => () => along({ t: 'altar' }, s, reg, 'center')));
      else if (kind === 'work') first(sides(reg).map((s) => () => along({ t: 'desk' }, s, reg, 'center', (x) => front(x, 0.6))));
      items.push(...mine);
    }
  }
  items.forEach((it, i) => { it.id = `i${i + 1}`; });
  return { items };
}

let memo = { key: '', v: null };
export function interiorOf(m0) {
  const m = m0.full || m0; if (m.interior) return m.interior;
  const key = JSON.stringify([m.houseId, m.rooms, m.walls, m.openings, m.grids, m.stairs, m.slabs, m.sanitary?.equipment]);
  if (memo.key !== key) memo = { key, v: makeInterior(m) };
  return memo.v;
}
// ราคาต่อชุด (เคาน์เตอร์คิดตามความยาว)
export const priceOf = (it) => { const F = FURN[it.t]; if (!F) return [0, 0]; const k = F.perM ? sizeOf(it)[0] : 1; return [F.price[0] * k, F.price[1] * k]; };
export function interiorQty(m) {
  const I = interiorOf(m), rows = {};
  for (const it of I.items) { const F = FURN[it.t]; if (!F) continue; const key = F.perM ? `${it.t}_${sizeOf(it)[0].toFixed(2)}` : it.t, r = (rows[key] ||= { t: it.t, n: 0, it }); r.n++; }
  return Object.values(rows);
}
// ชิ้นที่ออกนอกห้องหรือทับผนังหลังแก้แบบ
export function interiorIssues(m) {
  const out = [], I = interiorOf(m);
  for (const it of I.items) {
    const v = storeyView(m, it.f || 1), b = box(it), inside = v.rooms.filter((r) => !OUTDOOR.test(r.name) || /ซักล้าง/.test(r.name)).some((r) => { const p = r.poly.map((q) => pt(v, q)); return [[b.x0 + 0.05, b.y0 + 0.05], [b.x1 - 0.05, b.y0 + 0.05], [b.x1 - 0.05, b.y1 - 0.05], [b.x0 + 0.05, b.y1 - 0.05]].every(([x, y]) => inPoly(x, y, p, 0)); });
    if (!inside && FURN[it.t]) out.push([it, `${FURN[it.t].name} ที่ (${it.at.map((x) => x.toFixed(2)).join(', ')}) ไม่อยู่ในห้องเดียว อาจทับผนัง`]);
  }
  return out;
}
