// เริ่มจากไอเดีย: ถามแบบมีตัวเลือก แล้วจัดผังห้องให้ 2–3 ทางเลือก
// ผลเป็นข้อความแบบบ้าน (=ARCH) รูปแบบเดียวกับที่ AI ถอดแบบ แล้วให้ autogen.js เติมหลังคา โครงสร้าง ไฟฟ้า สุขาภิบาลต่อ
// ผัง: ด้านหน้า (y น้อย) = ห้องนั่งเล่น ทานอาหาร · กลาง = โถงทางเดิน · ด้านหลัง = ห้องนอน ห้องน้ำ ครัว บันได
// บ้าน 2 ชั้นใช้โถงบันไดตำแหน่งเดียวกันทั้งสองชั้น ห้องอื่นจัดรอบบันได

export const IDEA_PAGES = [
  ['want', 'บ้านที่อยากได้'],
  ['build', 'การก่อสร้าง'],
];
export const IDEA_Q = [
  { id: 'floors', page: 'want', text: 'จำนวนชั้น', opts: [['1', 'ชั้นเดียว'], ['2', '2 ชั้น']] },
  { id: 'beds', page: 'want', text: 'ห้องนอน', opts: [['2', '2 ห้อง'], ['3', '3 ห้อง'], ['4', '4 ห้อง']] },
  { id: 'baths', page: 'want', text: 'ห้องน้ำ', opts: [['1', '1 ห้อง'], ['2', '2 ห้อง'], ['3', '3 ห้อง'], ['4', '4 ห้อง']] },
  { id: 'land', page: 'want', text: 'ขนาดที่ดิน', opts: [['50', 'ราว 50 ตร.วา (14×14 ม.)'], ['80', 'ราว 80 ตร.วา (16×20 ม.)'], ['100', 'ราว 100 ตร.วา (20×20 ม.)'], ['any', 'ที่ดินกว้าง ไม่จำกัด']] },
  { id: 'cars', page: 'want', text: 'ที่จอดรถ', opts: [['0', 'ไม่มี'], ['1', '1 คัน'], ['2', '2 คัน']] },
  { id: 'style', page: 'want', text: 'สไตล์บ้าน', opts: [['modern', 'โมเดิร์น หลังคาเพิงลาดต่ำ'], ['hip', 'ร่วมสมัย หลังคาปั้นหยา'], ['thai', 'ไทยประยุกต์ หลังคาจั่ว']] },
  { id: 'extra', page: 'want', multi: true, text: 'ห้องเพิ่มเติม', opts: [['altar', 'ห้องพระ'], ['study', 'ห้องทำงาน'], ['maid', 'ห้องแม่บ้าน'], ['thaik', 'ครัวไทยนอกบ้าน'], ['elder', 'ห้องนอนผู้สูงอายุชั้นล่าง (บ้าน 2 ชั้น)']] },
  { id: 'soil', page: 'build', text: 'สภาพดิน', opts: [['hard', 'ดินแข็ง: ฐานรากแผ่'], ['soft', 'ดินอ่อน กรุงเทพฯ ปริมณฑล: ตอกเข็ม'], ['water', 'ใกล้แหล่งน้ำ: ตอกเข็ม']] },
  { id: 'roofMat', page: 'build', text: 'วัสดุมุงหลังคา', opts: [['cpac', 'กระเบื้องคอนกรีต'], ['metal', 'เมทัลชีท PU'], ['lon', 'กระเบื้องลอนคู่']], note: 'หลังคาโมเดิร์นใช้เมทัลชีทเสมอ' },
  { id: 'brick', page: 'build', text: 'ผนัง', opts: [['aac', 'อิฐมวลเบา'], ['mon', 'อิฐมอญ'], ['block', 'อิฐบล็อก']] },
  { id: 'grade', page: 'build', text: 'ระดับวัสดุตกแต่ง', opts: [['std', 'ประหยัด'], ['mid', 'มาตรฐาน'], ['lux', 'หรูหรา']] },
  { id: 'garden', page: 'build', text: 'สวนรอบบ้าน', opts: [['lawn', 'สนามหญ้าและไม้ยืนต้น'], ['easy', 'ดูแลง่าย กรวดและทางเดิน']] },
];
export const IDEA_DEFAULTS = { floors: '2', beds: '3', baths: '2', land: '80', cars: '1', style: 'hip', extra: [], soil: 'hard', roofMat: 'cpac', brick: 'aac', grade: 'std', garden: 'lawn' };
export const LAND = { 50: [14, 14], 80: [16, 20], 100: [20, 20] };
// สีตั้งต้นตามสไตล์ (ใช้กับ m.look)
export const STYLE_LOOK = { modern: { wallExt: '#f4f2ec', wallInt: '#f7f7f5', roof: '#3d4a5c', trim: '#fbfbf8', soffit: '#b07a45', frame: '#1c1e20', door: '#8a5630', step: '#cfcac0', hood: 'none' }, hip: { wallExt: '#e8d8c3', wallInt: '#f4f0e8', roof: '#8a4b38' }, thai: { wallExt: '#efe6d6', wallInt: '#f3e2cf', roof: '#6b4a35' } };

// คำตอบเป็นคำตอบของ "ออกแบบ 13 หมวด" ด้วย จึงไม่ต้องถามซ้ำตอนเติมงาน
export function briefOf(A) {
  return { soil: A.soil, roofShape: A.style === 'modern' ? 'modern' : A.style === 'thai' ? 'gable' : 'hip', roofMat: A.style === 'modern' ? 'metal' : A.roofMat, brick: A.brick, grade: A.grade, garden: A.garden, cars: +A.cars >= 2 ? '2' : '1', power: ['wh', ...(+A.cars ? ['ev'] : [])] };
}

// ---------- ขนาดห้อง [กะทัดรัด, กว้างขวาง] ตามแนวหน้าบ้าน ----------
const K = {
  living: { name: 'ห้องนั่งเล่น', w: [4.0, 5.0], open: true, flex: 3 },
  dining: { name: 'ทานอาหาร', w: [3.0, 3.6], open: true, flex: 1 },
  family: { name: 'ห้องนั่งเล่นชั้นบน', w: [2.4, 3.0], open: true, flex: 2 },
  master: { name: 'ห้องนอนใหญ่', w: [3.8, 4.5], flex: 1 },
  bed: { name: 'ห้องนอน', w: [3.0, 3.5], flex: 1 },
  elder: { name: 'ห้องนอนผู้สูงอายุ', w: [3.3, 3.8], flex: 1 },
  bath: { name: 'ห้องน้ำ', w: [1.8, 2.0], wet: true, flex: 0.2 },
  ens: { name: 'ห้องน้ำ', w: [1.8, 2.0], wet: true, flex: 0.2 },
  kitchen: { name: 'ห้องครัว', w: [3.0, 3.5], flex: 1.5 },
  stair: { name: 'โถงบันได', w: [2.2, 2.2], open: true, flex: 0 },
  altar: { name: 'ห้องพระ', w: [1.8, 2.2], flex: 0.3 },
  study: { name: 'ห้องทำงาน', w: [2.8, 3.2], flex: 1 },
  maid: { name: 'ห้องนอนแม่บ้าน', w: [2.7, 2.9], flex: 0.5 },
  store: { name: 'ห้องเก็บของ', w: [1.2, 1.2], flex: 1 },
};
export const DEPTH = { front: [4.0, 4.8], back: [4.0, 4.4], corr: [1.1, 2.1] }; // โถง 1.10 ม. ใช้คานยื่นแทนเสาแถวที่สอง · 2.10 ม. ฐานรากไม่ชนกัน
const FL = 0.5, H2 = 3.0, r2 = (v) => Math.round(v * 100) / 100, f2 = (v) => r2(v).toFixed(2).replace(/\.?0+$/, '') || '0';

// ---------- รายการห้องของแต่ละชั้น ----------
function program(A) {
  const two = A.floors === '2', X = new Set(A.extra || []), nb = +A.beds;
  let baths = Math.max(1, +A.baths); const notes = [];
  if (two && baths < 2) { baths = 2; notes.push('บ้าน 2 ชั้นต้องมีห้องน้ำชั้นละ 1 ห้อง จึงเพิ่มเป็น 2 ห้อง'); }
  const item = (k, extra = {}) => ({ k, ...K[k], ...extra });
  const beds = Array.from({ length: nb }, (_, i) => (i ? item('bed', { name: `ห้องนอน ${i + 1}` }) : item('master')));
  // ห้องน้ำรวม 1 ห้อง (บ้าน 2 ชั้น: ชั้นละ 1 ห้อง) ที่เหลือเป็นห้องน้ำในห้องนอน เริ่มจากห้องนอนใหญ่
  let ens = baths - (two ? 2 : 1); const nEns = { n: 0 }, withEns = (b) => (ens-- > 0 ? [b, item('ens', { name: b.k === 'master' ? 'ห้องน้ำมาสเตอร์' : `ห้องน้ำในตัว ${++nEns.n}`, owner: b })] : [b]);
  if (!two) {
    const front = [...(X.has('study') ? [item('study')] : []), ...(X.has('altar') ? [item('altar')] : []), item('living'), item('dining')];
    const back = [...beds.flatMap(withEns), item('bath', { name: 'ห้องน้ำรวม' }), ...(X.has('maid') ? [item('maid')] : []), item('kitchen')];
    while (ens-- > 0) back.splice(back.length - 1, 0, item('bath', { name: 'ห้องน้ำรวม 2' }));
    // ด้านหลังยาวกว่าด้านหน้ามาก: ย้ายห้องนอนเล็กมาไว้ด้านหน้า
    const len = (l) => l.reduce((a, r) => a + r.w[0], 0);
    for (let guard = 0; guard < 4 && len(back) > len(front) + 3; guard++) {
      const i = back.findLastIndex((r) => r.k === 'bed'); if (i < 0) break;
      const take = back[i + 1]?.owner === back[i] ? back.splice(i, 2) : back.splice(i, 1); front.unshift(...take);
    }
    return { floors: [{ front, L: back, R: [] }], notes, two };
  }
  const elder = X.has('elder') && nb >= 3 ? beds.pop() : null; if (X.has('elder') && !elder) notes.push('ห้องนอนผู้สูงอายุชั้นล่างต้องมีห้องนอนอย่างน้อย 3 ห้อง จึงไม่ได้แยกลงชั้นล่าง'); if (elder) Object.assign(elder, K.elder, { k: 'elder' });
  const ground = { front: [...(X.has('study') ? [item('study')] : []), item('living'), item('dining')], L: [...(elder ? [elder] : []), item('bath', { name: 'ห้องน้ำชั้นล่าง' })], R: [...(X.has('maid') ? [item('maid')] : []), item('kitchen')] };
  const [m, b2, b3, ...more] = beds.map((b) => withEns(b));
  const upper = { front: [...m, ...more.flat()], L: b2 || [], R: [item('bath', { name: 'ห้องน้ำชั้นบน' }), ...(b3 || []), ...(X.has('altar') ? [item('altar')] : [])] };
  while (ens-- > 0) upper.R.splice(1, 0, item('bath', { name: 'ห้องน้ำชั้นบน 2' }));
  return { floors: [ground, upper], notes, two };
}

// ---------- กระจายความกว้างให้เต็มช่วง ----------
const ew = (r, s) => r.fix ?? r.w[s]; // ความกว้างที่ผู้ใช้กำหนดเอง หรือค่าตั้งต้น
function fill(list, target, s, filler) {
  const sum = list.reduce((a, r) => a + ew(r, s), 0), extra = target - sum;
  if (!list.length) return extra > 0.5 && filler ? [{ ...filler, width: target }] : [];
  if (filler?.k === 'store' && extra >= 2.6) filler = { ...filler, k: 'study', name: 'ห้องอเนกประสงค์', flex: 1 }; // ที่เหลือกว้างพอเป็นห้องใช้งาน
  if (extra >= (filler?.min ?? 2.4) && filler) { // ห้องเดิมขยายก่อนเล็กน้อย ที่เหลือเป็นห้องเสริม
    const grow = list.map((r) => (r.flex >= 1 && r.fix === undefined ? Math.min(0.8, extra * 0.25) : 0)), g = grow.reduce((a, b) => a + b, 0), rest = extra - g;
    return rest >= (filler.min ?? 2.4) ? [...list.map((r, i) => ({ ...r, width: ew(r, s) + grow[i] })), { ...filler, filler: true, width: rest }] : [...list.map((r) => ({ ...r, width: ew(r, s) })), { ...filler, filler: true, width: extra }];
  }
  const free = list.filter((r) => r.fix === undefined), fl = (r) => (r.fix !== undefined ? 0 : r.flex || 0), fx = free.reduce((a, r) => a + fl(r), 0);
  if (!free.length) { const l = list.map((r) => ({ ...r, width: ew(r, s) })); if (extra > 0.01 && l.length) l.at(-1).width += extra; return l; } // กำหนดเองทุกห้อง: ห้องท้ายรับส่วนที่เหลือ
  return list.map((r) => ({ ...r, width: ew(r, s) + (r.fix !== undefined ? 0 : fx ? (extra * fl(r)) / fx : extra / free.length) }));
}

// ---------- ผนังจากห้อง: ห้องปิดกับห้องอื่น = ผนังใน · ในบ้านกับนอกบ้าน = ผนังนอก · ห้องเปิดโล่งติดกัน = ไม่มีผนัง ----------
function wallsOf(rooms, pre) {
  const at = (x, y) => rooms.find((r) => x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1) || null, out = [];
  const kind = (a, b) => { if (a === b) return null; const ina = a && !a.out, inb = b && !b.out; if (!ina && !inb) return null; if (!ina || !inb) return 'ext'; return a.open && b.open ? null : 'int'; };
  for (const v of [false, true]) {
    const lines = [...new Set(rooms.flatMap((r) => (v ? [r.x0, r.x1] : [r.y0, r.y1]).map(r2)))].sort((a, b) => a - b);
    for (const c of lines) {
      const cut = [...new Set(rooms.filter((r) => (v ? r.x0 <= c + 0.001 && r.x1 >= c - 0.001 : r.y0 <= c + 0.001 && r.y1 >= c - 0.001)).flatMap((r) => (v ? [r.y0, r.y1] : [r.x0, r.x1]).map(r2)))].sort((a, b) => a - b);
      let cur = null;
      for (let i = 1; i < cut.length; i++) {
        const a = cut[i - 1], b = cut[i], u = (a + b) / 2, lo = v ? at(c - 0.01, u) : at(u, c - 0.01), hi = v ? at(c + 0.01, u) : at(u, c + 0.01), t = kind(lo, hi);
        const inside = (q) => q && !q.out, same = cur && cur.t === t && Math.abs(cur.b - a) < 0.001 && (t === 'ext' ? (inside(lo) ? lo : hi) === (inside(cur.lo) ? cur.lo : cur.hi) : cur.lo === lo && cur.hi === hi);
        if (t && same) { cur.b = b; cur.nb.add(inside(lo) ? hi : lo); continue; }
        cur = t ? { t, v, c, a, b, lo, hi, nb: new Set([lo, hi]) } : null; if (cur) out.push(cur);
      }
    }
  }
  out.forEach((w, i) => { w.id = `${pre}${i + 1}`; w.ops = []; });
  return out;
}
const between = (W, p, q) => W.filter((w) => w.nb.has(p) && w.nb.has(q)).sort((a, b) => b.b - b.a - (a.b - a.a))[0];
function free(w, width, margin = 0.2) { // ช่วงว่างบนผนังที่ใส่ช่องเปิดได้ (ไม่ชนช่องเปิดอื่น)
  let segs = [[w.a + margin, w.b - margin]];
  for (const o of w.ops) segs = segs.flatMap(([s, e]) => [[s, Math.min(e, o.p - 0.3)], [Math.max(s, o.p + o.w + 0.3), e]]).filter(([s, e]) => e - s > 0.01);
  return segs.filter(([s, e]) => e - s >= width - 0.001).sort((a, b) => b[1] - b[0] - (a[1] - a[0]));
}
function door(W, p, q, T, into, atEnd = true) {
  const w = between(W, p, q); if (!w) return false;
  const lim = q && q.out ? (w.v ? [q.y0, q.y1] : [q.x0, q.x1]) : null, s = free(w, T.w, 0.15).map(([a, b]) => (lim ? [Math.max(a, lim[0] + 0.1), Math.min(b, lim[1] - 0.1)] : [a, b])).filter(([a, b]) => b - a >= T.w - 0.001)[0]; if (!s) return false;
  const pos = atEnd ? s[0] : (s[0] + s[1] - T.w) / 2, side = (w.v ? (into.x0 + into.x1) / 2 > w.c : (into.y0 + into.y1) / 2 > w.c) ? '+' : '-';
  w.ops.push({ tag: T.tag, p: r2(pos), w: T.w, hinge: T.kind === 'door' ? `:l${side}` : '' });
  return true;
}
function windowOn(w, T) { const s = free(w, T.w, 0.25)[0]; if (s) w.ops.push({ tag: T.tag, p: r2((s[0] + s[1] - T.w) / 2), w: T.w, hinge: '' }); return !!s; }

const T = {
  DM: { tag: 'DM', kind: 'door', w: 1.0, h: 2.1, line: 'T DM door 1.00x2.10 wood "ประตูทางเข้าหลัก บานไม้"' },
  D1: { tag: 'D1', kind: 'door', w: 0.9, line: 'T D1 door 0.90x2.00 "ประตูห้อง บานไม้อัด"' },
  D2: { tag: 'D2', kind: 'door', w: 0.75, line: 'T D2 door 0.75x2.00 pvc "ประตูห้องน้ำ UPVC"' },
  D3: { tag: 'D3', kind: 'slide', w: 1.8, h: 2.05, line: 'T D3 slide 1.80x2.05 n=2 glass "ประตูบานเลื่อนกระจก อลูมิเนียม"' },
  W1: { tag: 'W1', kind: 'window', w: 1.6, h: 1.3, line: 'T W1 window 1.60x1.30 sill=0.80 n=2 "หน้าต่างบานเลื่อน อลูมิเนียม"' },
  W2: { tag: 'W2', kind: 'window', w: 2.0, h: 1.6, line: 'T W2 window 2.00x1.60 sill=0.50 n=4 "หน้าต่างบานเลื่อนสลับ อลูมิเนียม"' },
  W3: { tag: 'W3', kind: 'window', w: 1.2, h: 0.9, line: 'T W3 window 1.20x0.90 sill=1.30 n=2 "หน้าต่างบานเลื่อน กระจกฝ้า ห้องน้ำ"' },
  W6: { tag: 'W6', kind: 'window', w: 1.6, h: 1.0, line: 'T W6 window 1.60x1.00 sill=1.20 n=2 "หน้าต่างบานเลื่อน กระจกฝ้า ห้องน้ำใหญ่"' },
  W4: { tag: 'W4', kind: 'window', w: 1.2, h: 1.0, line: 'T W4 window 1.20x1.00 sill=1.10 n=2 "หน้าต่างครัว บานเลื่อน"' },
};
const WIN = { living: 'W2', dining: 'W2', family: 'W2', master: 'W1', bed: 'W1', elder: 'W1', study: 'W1', maid: 'W1', bath: 'W3', ens: 'W3', kitchen: 'W4', altar: 'W3', stair: 'W1', store: 'W3' };

// ---------- ผังหนึ่งทางเลือก ----------
// v: { s: 0 กะทัดรัด | 1 กว้างขวาง, garage: 'side' | 'front', mirror }
function plan(A, v) {
  const P = program(A), s = v.s, dep = v.dep || {}, Df = dep.front ?? DEPTH.front[s], C = dep.corr ?? DEPTH.corr[s], Db = dep.back ?? DEPTH.back[s], D = Df + C + Db, two = P.two;
  // ปรับเอง: สลับฝั่งครัว เรียงห้องใหม่ กำหนดความกว้างห้อง
  P.floors.forEach((f, i) => {
    if (v.swap && two) [f.L, f.R] = [f.R, f.L];
    for (const b of ['front', 'L', 'R']) {
      const o = v.order?.[`${i + 1}|${b}`]; if (o) f[b].sort((x, y) => (o.indexOf(x.name) + 1 || 99) - (o.indexOf(y.name) + 1 || 99));
      f[b] = f[b].map((r) => { const w = v.fix?.[`${i + 1}|${r.name}`]; return w ? { ...r, fix: w, band: b } : { ...r, band: b }; });
    }
  });
  const stairW = two ? K.stair.w[0] : 0, sum = (l) => l.reduce((a, r) => a + ew(r, s), 0);
  let Lw = Math.max(...P.floors.map((f) => sum(f.L))); const Rw0 = Math.max(...P.floors.map((f) => sum(f.R)));
  const W = r2(Math.max(...P.floors.map((f) => sum(f.front)), Lw + stairW + Rw0, two ? 8 : 6, v.width || 0)); if (!two) Lw = W; const Rw = W - Lw - stairW;
  const xL = v.stair === 'left' ? stairW : 0, xS = v.stair === 'left' ? 0 : v.stair === 'right' ? W - stairW : Lw, xR = v.stair === 'left' ? stairW + Lw : Lw + (v.stair === 'right' ? 0 : stairW);
  const store = { k: 'store', ...K.store, min: 1.0 }, fam = { k: 'family', ...K.family, min: 2.4 };
  const floors = P.floors.map((f, i) => {
    const lv = i ? FL + H2 : FL, rooms = [], add = (r, x0, y0, x1, y1) => rooms.push({ ...r, x0: r2(x0), y0: r2(y0), x1: r2(x1), y1: r2(y1), level: lv });
    let x = 0; for (const r of fill(f.front, W, s, i ? fam : null)) { add({ band: 'front', ...r }, x, 0, x + r.width, Df); x += r.width; }
    add({ k: 'corr', name: i ? 'โถงชั้นบน' : 'โถงทางเดิน', open: true }, 0, Df, W, Df + C);
    x = xL; for (const r of fill(f.L, Lw, s, store)) { add({ band: 'L', ...r }, x, Df + C, x + r.width, D); x += r.width; }
    if (two) add({ k: 'stair', ...K.stair }, xS, Df + C, xS + stairW, D);
    x = xR; for (const r of fill(f.R, Rw, s, i ? store : null)) { add({ band: 'R', ...r }, x, Df + C, x + r.width, D); x += r.width; }
    return { f: i + 1, lv, rooms };
  });
  // ---- ผนังกั้นห้องด้านหน้าให้ตรงแนวผนังด้านหลัง (ไม่เกิน 0.90 ม.) แนวเสาจะได้ต่อกันตลอด ----
  const backX = [...new Set(floors.flatMap((f) => f.rooms.filter((r) => r.y0 >= Df + C - 0.01).flatMap((r) => [r.x0, r.x1])))], minW = (r) => Math.max(r.k === 'bath' || r.k === 'ens' ? 1.8 : /bed|master|elder|maid/.test(r.k) ? 2.7 : 1.2, (r.w?.[0] ?? 1.2) * 0.85);
  for (const F of floors) {
    const fr = F.rooms.filter((r) => r.y1 <= Df + 0.01).sort((a, b) => a.x0 - b.x0);
    for (let i = 1; i < fr.length; i++) { const x = fr[i].x0, t = backX.filter((q) => Math.abs(q - x) < 0.9 && q - fr[i - 1].x0 >= minW(fr[i - 1]) && fr[i].x1 - q >= minW(fr[i])).sort((a, b) => Math.abs(a - x) - Math.abs(b - x))[0]; if (t !== undefined) fr[i - 1].x1 = fr[i].x0 = r2(t); }
  }
  // ---- นอกบ้าน: เฉลียง ที่จอดรถ ซักล้าง ครัวไทย ระเบียงชั้นบน ----
  const g = floors[0].rooms, find = (k, l = g) => l.find((r) => r.k === k), liv = find('living'), kit = find('kitchen'), cars = +A.cars, gw = cars === 2 ? 5.8 : 3.2;
  const outRoom = (o, l = g) => l.push({ out: true, level: FL - 0.05, ...o, x0: r2(o.x0), x1: r2(o.x1), y0: r2(o.y0), y1: r2(o.y1) });
  let garage = null;
  if (cars) garage = v.garage === 'front' ? { k: 'garage', name: 'ที่จอดรถ', level: 0.1, x0: W - gw, x1: W, y0: -5.5, y1: 0 } : { k: 'garage', name: 'ที่จอดรถ', level: 0.1, x0: -gw, x1: 0, y0: -2, y1: 3.5 };
  let px0 = liv.x0, px1 = liv.x1; if (garage && v.garage === 'front') px1 = Math.min(px1, garage.x0); if (px1 - px0 < 1.8) { px0 = Math.max(0, (garage ? garage.x0 : W) - 2.4); px1 = px0 + 2.4; }
  outRoom({ k: 'porch', name: 'เฉลียง', x0: px0, x1: px1, y0: -2, y1: 0 });
  if (garage) outRoom(garage);
  outRoom({ k: 'yard', name: 'ซักล้าง', level: FL - 0.1, x0: kit.x0, x1: kit.x1, y0: D, y1: D + 2 });
  if ((A.extra || []).includes('thaik')) outRoom({ k: 'thaik', name: 'ครัวไทย', level: FL - 0.1, x0: kit.x0 - 3, x1: kit.x0, y0: D, y1: D + 2.5 });
  if (two) outRoom({ k: 'balcony', name: 'ระเบียง', level: FL + H2 - 0.05, x0: px0, x1: px1, y0: -2, y1: 0 }, floors[1].rooms); // ระเบียงตรงเฉลียง ใช้เสาร่วมกัน
  // ---- กลับซ้ายขวา และเลื่อนให้พิกัดเริ่มที่ 0 ----
  const all = floors.flatMap((f) => f.rooms);
  if (v.mirror) for (const r of all) [r.x0, r.x1] = [r2(W - r.x1), r2(W - r.x0)];
  const dx = -Math.min(...all.map((r) => r.x0)), dy = -Math.min(...all.map((r) => r.y0));
  for (const r of all) { r.x0 = r2(r.x0 + dx); r.x1 = r2(r.x1 + dx); r.y0 = r2(r.y0 + dy); r.y1 = r2(r.y1 + dy); }
  const box = { x0: dx, x1: dx + W, y0: dy, y1: dy + D }, ext = { x0: 0, y0: 0, x1: Math.max(...all.map((r) => r.x1)), y1: Math.max(...all.map((r) => r.y1)) };
  const gar = all.find((r) => r.k === 'garage'), side = gar && v.garage === 'side' ? (gar.x0 <= 0.01 ? 'L' : 'R') : '';
  // ระยะร่นเบื้องต้น: ผนังมีช่องเปิดห่างเขตที่ดินเกิน 2 ม. (วัดจากผิวผนัง) ด้านที่จอดรถ (ไม่มีผนัง) 1 ม. หน้า 3 ม.
  const margin = [side === 'L' ? 1 : 2.2, side === 'R' ? 1 : 2.2, 3, 2.2];
  return { A, v, P, W, D, box, ext, floors, two, margin };
}

// ---------- ประตู หน้าต่าง บันได แล้วเขียนเป็นข้อความ ----------
function openings(L) {
  for (const F of L.floors) {
    const R = F.rooms, W = (F.W = wallsOf(R, F.f === 1 ? 'g' : 'u')), corr = R.find((r) => r.k === 'corr'), get = (k) => R.find((r) => r.k === k);
    for (const r of R) {
      if (r.out || r.open) continue;
      if (r.owner) { const o = R.find((q) => q.name === r.owner.name && q.k === r.owner.k); door(W, r, o, T.D2, r) || door(W, r, corr, T.D2, r); continue; }
      door(W, r, corr, r.wet || r.k === 'store' ? T.D2 : T.D1, r) || R.filter((q) => q.open && !q.out).some((q) => door(W, r, q, r.wet ? T.D2 : T.D1, r));
    }
    if (F.f === 1) {
      const liv = get('living'), porch = get('porch'), garage = get('garage'), kit = get('kitchen'), yard = get('yard');
      door(W, liv, porch, T.DM, liv, false) || (garage && door(W, liv, garage, T.DM, liv, false)) || door(W, liv, null, T.DM, liv, false);
      door(W, kit, yard, T.D1, kit);
    } else { const bal = get('balcony'); if (bal) R.filter((q) => !q.out && !q.wet && q.k !== 'corr').sort((a, b) => (b.k === 'master') - (a.k === 'master')).some((q) => door(W, q, bal, T.D3, q, false)); }
    // หน้าต่างของแต่ละห้อง: ใส่จนช่องแสงเกิน 12% ของพื้นที่ห้อง (เกณฑ์ 10%) หรือผนังนอกเต็ม
    for (const r of R) {
      if (r.out || r.k === 'corr' || (F.f === 1 && r.k === 'stair')) continue;
      const E = W.filter((w) => w.t === 'ext' && (w.lo === r || w.hi === r)).sort((a, b) => b.b - b.a - (a.b - a.a)), need = 0.12 * (r.x1 - r.x0) * (r.y1 - r.y0), Tw0 = T[WIN[r.k] || 'W1'], Tw = Tw0 === T.W3 && need > T.W3.w * T.W3.h ? T.W6 : Tw0;
      let got = E.reduce((a, w) => a + w.ops.filter((o) => T[o.tag].kind !== 'door').reduce((s, o) => s + T[o.tag].w * T[o.tag].h, 0), 0);
      for (let go = true; go && got < need;) { go = false; for (const w of E) { if (got >= need) break; if (windowOn(w, Tw)) { got += Tw.w * Tw.h; go = true; } else if (Tw !== T.W3 && windowOn(w, T.W3)) { got += T.W3.w * T.W3.h; go = true; } } }
    }
  }
}
export function houseText(L, name) {
  const { A, two, box, ext } = L, lv2 = FL + H2, ground = L.floors[0], all = L.floors.flatMap((f) => f.rooms), P = (x, y) => `${f2(x)},${f2(y)}`;
  const grid = (vals, names) => { const s = [...new Set(vals.map(r2))].sort((a, b) => a - b), keep = [s[0]]; for (const q of s.slice(1)) if (q - keep.at(-1) >= 1.5) keep.push(q); if (keep.at(-1) !== s.at(-1)) keep[keep.length - 1] = s.at(-1); return keep.map((q, i) => `${names(i)}=${f2(q)}`).join(' '); };
  const walls = L.floors.flatMap((f) => f.W), gx = grid(walls.filter((w) => w.v).flatMap((w) => [w.c]).concat([ext.x0]), (i) => i + 1), gy = grid(walls.filter((w) => !w.v).flatMap((w) => [w.c]).concat([ext.y0]), (i) => String.fromCharCode(65 + i));
  const [lw, ld] = LAND[A.land] || [0, 0], [mL, mR, mF, mB] = L.margin, gx0 = Math.max(0, lw - ext.x1 - mL - mR) / 2, gy0 = Math.max(0, ld - ext.y1 - mF - mB), sxL = mL + gx0, sxR = mR + gx0, sy0 = mF + Math.min(gy0, 2), sy1 = mB + gy0 - Math.min(gy0, 2);
  const fin = (r) => (r.wet ? 'wet' : r.k === 'garage' ? 'concrete' : r.k === 'porch' || r.k === 'balcony' ? 'porch' : r.out ? 'tile' : r.level > 1 && /bed|master|elder|study|family/.test(r.k) ? 'wood' : 'tile');
  const lines = (F) => [
    ...F.W.map((w) => `W ${w.id} ${w.t} ${w.v ? `${P(w.c, w.a)} ${P(w.c, w.b)}` : `${P(w.a, w.c)} ${P(w.b, w.c)}`}`),
    ...F.W.filter((w) => w.ops.length).map((w) => `O ${w.id} ${w.ops.sort((a, b) => a.p - b.p).map((o) => `${o.tag}@${f2(o.p)}${o.hinge}`).join(' ')}`),
    ...F.rooms.map((r) => `R "${r.name}" ${f2(r.wet ? r.level - 0.05 : r.level)} ${r.out ? '-' : r.wet ? '2.50' : '2.70'} ${fin(r)} ${P(r.x0, r.y0)} ${P(r.x1, r.y1)}${r.out ? ' out' : ''}`),
  ];
  const out = [`# ${name}`, '=ARCH', `H name="${name}" src="สร้างจากไอเดีย ${new Date().toLocaleDateString('th-TH')}" floor=${f2(FL)} wall=${two ? f2(lv2 + 3.0) : '3.30'}`, `GX ${gx}`, `GY ${gy}`, `SITE ${P(-sxL, -sy0)} ${P(ext.x1 + sxR, ext.y1 + sy1)} north=0`, ...Object.values(T).map((t) => t.line), ...lines(ground)];
  const st = ground.rooms.find((r) => r.k === 'stair');
  if (two && st) { // บันไดหักกลับ: ช่วงล่างขึ้นไปทางหลังบ้าน ชานพัก แล้วช่วงบนย้อนกลับมาที่โถง
    const x0 = st.x0 + 0.15, yL = r2(st.y1 - 1.05), yU = r2(yL - 2.0), mid = r2((lv2 + FL) / 2);
    out.push(`STAIR x0=${f2(x0)} x1=${f2(x0 + 0.9)} y=${f2(yL)} down=- n=9 going=0.25 top=${f2(mid)} bot=${f2(FL)} "บันไดช่วงล่าง"`, `STAIR x0=${f2(x0 + 1.0)} x1=${f2(x0 + 1.9)} y=${f2(yU)} down=+ n=9 going=0.25 top=${f2(lv2)} bot=${f2(mid)} "บันไดช่วงบน"`, `SB ${f2(mid)} ${P(st.x0 + 0.05, yL)} ${P(st.x1 - 0.05, st.y1 - 0.05)} t=0.15 "ชานพักบันได"`, `RL 0.90 ${P(x0 + 0.95, yU)} ${P(x0 + 0.95, yL)} steel slope=${f2(FL)},${f2(mid)}`);
  }
  if (two) {
    const up = L.floors[1], bal = up.rooms.find((r) => r.k === 'balcony');
    out.push(`FL 2 ${f2(lv2)}`, ...lines(up));
    if (bal) out.push(`RL 1.00 ${P(bal.x0, bal.y1)} ${P(bal.x0, bal.y0)} ${P(bal.x1, bal.y0)} ${P(bal.x1, bal.y1)} steel`);
  }
  out.push(`N arch ผังห้องจัดโดยโปรแกรมจากคำตอบ ${L.P.notes.join(' ')}`.trim(), 'N arch ผนังก่ออิฐฉาบปูนทาสี ความสูงและขนาดช่องเปิดใช้ค่ามาตรฐาน', 'N arch ผังจากไอเดีย ไม่ได้ถอดจากแบบจริง ตรวจขนาดห้องและระยะร่นกับสถาปนิกก่อนยื่นขออนุญาต');
  return out.join('\n');
}

// ---------- 2–3 ทางเลือก ----------
export const VARIANTS = [
  { key: 'compact', name: 'กะทัดรัด', note: 'ห้องขนาดพอดี ประหยัดค่าก่อสร้าง', s: 0, garage: 'side' },
  { key: 'roomy', name: 'กว้างขวาง', note: 'ห้องใหญ่ขึ้น โถงกว้าง', s: 1, garage: 'side' },
  { key: 'narrow', name: 'หน้าแคบ', note: 'ที่จอดรถอยู่หน้าบ้าน เหมาะกับที่ดินหน้าแคบ', s: 0, garage: 'front', cars: true },
  { key: 'stairEnd', name: 'บันไดชิดผนัง', note: 'บันไดอยู่ริมบ้าน ห้องด้านหลังต่อกันยาว', s: 0, garage: 'side', stair: 'right', two: true },
  { key: 'kitchenL', name: 'ครัวฝั่งซ้าย', note: 'สลับห้องครัวกับห้องน้ำ/ห้องนอนชั้นล่าง', s: 0, garage: 'side', swap: true, two: true },
  { key: 'deep', name: 'ห้องนั่งเล่นลึก', note: 'โซนหน้าลึก 5.5 ม. ห้องนั่งเล่นและทานอาหารโปร่ง', s: 0, garage: 'side', dep: { front: 5.5 } },
  { key: 'wideHall', name: 'โถงกว้าง', note: 'โถงกลาง 2.1 ม. วางของหรือมุมนั่งเล่นได้', s: 0, garage: 'side', dep: { corr: 2.1 } },
  { key: 'bigBack', name: 'ห้องนอนใหญ่', note: 'โซนหลังลึก 5.0 ม. ห้องนอนกว้างขึ้น', s: 1, garage: 'side', dep: { back: 5.0 } },
];
// adj = { [key]: { dep, width, stair, swap, fix, order } } การปรับเองของแต่ละแบบ
export function ideaOptions(A, mirror = false, adj = {}) {
  return VARIANTS.filter((v) => (!v.cars || +A.cars) && (!v.two || A.floors === '2')).map((v0) => {
    const a = adj[v0.key] || {}, v = { ...v0, ...a, dep: { ...(v0.dep || {}), ...(a.dep || {}) } }, L = plan(A, { ...v, mirror }); openings(L);
    const area = (f) => r2(f.rooms.filter((r) => !r.out).reduce((a, r) => a + (r.x1 - r.x0) * (r.y1 - r.y0), 0)), [lw, ld] = LAND[A.land] || [];
    const need = [r2(L.ext.x1 + L.margin[0] + L.margin[1]), r2(L.ext.y1 + L.margin[2] + L.margin[3])], fits = !lw || (need[0] <= lw + 0.01 && need[1] <= ld + 0.01);
    return { ...v0, L, size: [r2(L.W), r2(L.D)], areas: L.floors.map(area), total: r2(L.floors.reduce((a, f) => a + area(f), 0)), need, fits, notes: L.P.notes, adjusted: !!adj[v0.key] };
  });
}

// ---------- ภาพผังย่อ ----------
const FILL = { living: '#fff3dc', dining: '#fff3dc', family: '#fff3dc', corr: '#fbf7ef', stair: '#f1ece2', bath: '#dfeff6', ens: '#dfeff6', kitchen: '#f8e6d8', garage: '#eceff1', porch: '#eef2ea', balcony: '#eef2ea', yard: '#eef2ea', thaik: '#eef2ea' };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export function planSVG(L, f = 1, px = 260) {
  const F = L.floors[f - 1], e = L.ext, k = px / Math.max(e.x1, e.y1, 10), H = e.y1 * k, X = (x) => r2(x * k + 4), Y = (y) => r2(H - y * k + 4);
  const rooms = F.rooms.map((r) => { const w = (r.x1 - r.x0) * k, h = (r.y1 - r.y0) * k, small = w < 34 || h < 22; return `<rect x="${X(r.x0)}" y="${Y(r.y1)}" width="${r2(w)}" height="${r2(h)}" fill="${FILL[r.k] || '#eef4f8'}"${r.out ? ' stroke="#b7c0c7" stroke-dasharray="3 2"' : ''}/>${small ? '' : `<text x="${X((r.x0 + r.x1) / 2)}" y="${Y((r.y0 + r.y1) / 2)}" font-size="${w < 50 ? 7 : 8.5}" text-anchor="middle">${esc(r.name.replace(/^ห้อง(?!น้ำ|นอน)/, '').slice(0, 14))}</text><text x="${X((r.x0 + r.x1) / 2)}" y="${r2(Y((r.y0 + r.y1) / 2) + 9)}" font-size="6.5" fill="#5b6671" text-anchor="middle">${f2(r.x1 - r.x0)}×${f2(r.y1 - r.y0)}</text>`}`; }).join('');
  const walls = F.W.map((w) => { const [x1, y1, x2, y2] = w.v ? [w.c, w.a, w.c, w.b] : [w.a, w.c, w.b, w.c]; return `<line x1="${X(x1)}" y1="${Y(y1)}" x2="${X(x2)}" y2="${Y(y2)}" stroke="#2b3640" stroke-width="${w.t === 'ext' ? 2.4 : 1.3}"/>`; }).join('');
  const ops = F.W.flatMap((w) => w.ops.map((o) => { const [x1, y1, x2, y2] = w.v ? [w.c, o.p, w.c, o.p + o.w] : [o.p, w.c, o.p + o.w, w.c]; return `<line x1="${X(x1)}" y1="${Y(y1)}" x2="${X(x2)}" y2="${Y(y2)}" stroke="${o.tag[0] === 'W' ? '#5aa9d6' : '#fff'}" stroke-width="${o.tag[0] === 'W' ? 2.4 : 2.8}"/>`; })).join('');
  return `<svg viewBox="0 0 ${r2(e.x1 * k + 8)} ${r2(H + 8)}" width="${r2(e.x1 * k + 8)}" height="${r2(H + 8)}" font-family="Sarabun, Tahoma, sans-serif" role="img" aria-label="ผังชั้น ${f}">${rooms}${walls}${ops}</svg>`;
}
