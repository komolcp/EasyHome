// นำเข้าบ้านจากข้อความย่อ (บรรทัดละรายการ) ที่ AI ตัวใดก็ได้ช่วยถอดจากแบบ
// อ่านเป็นข้อมูลเท่านั้น ไม่รันโค้ดจากไฟล์ที่นำเข้า · รูปแบบข้อความอธิบายไว้ใน src/aiprompts.js
import { rx, ry, pt, rectOf, polyArea, inPoly, roofUnderside, roofPolys, roofEdges, wallInfo, wallSpot, clone } from './model.js';
import { stubTop, stubNote } from './colrole.js';

export const PART = { arch: 'สถาปัตย์', roof: 'หลังคา', struct: 'โครงสร้าง', elec: 'ไฟฟ้า', san: 'สุขาภิบาล' };
const KEY = {
  H: 'arch', GX: 'arch', GY: 'arch', SITE: 'arch', LOOK: 'arch', FL: 'arch', V: 'arch', T: 'arch', W: 'arch', O: 'arch', R: 'arch', SB: 'arch', PN: 'arch', FA: 'arch', STAIR: 'arch', RL: 'arch',
  RF: 'roof',
  FDN: 'struct', FT: 'struct', CT: 'struct', BT: 'struct', SL: 'struct', MT: 'struct', F: 'struct', C: 'struct', B: 'struct', S: 'struct', TI: 'struct', CP: 'struct', RS: 'struct', BQ: 'struct',
  DV: 'elec', AC: 'elec', EF: 'elec', CK: 'elec', MN: 'elec', E: 'elec', LK: 'elec',
  Q: 'san', P: 'san', DR: 'san',
};

// ---------- ค่าตั้งต้นที่บ้านทุกหลังใช้ร่วมกัน ----------
const DEVICES = {
  down: { name: 'ดาวน์ไลท์', sys: 'light', lm: 600, w: 7, unit: 'ดวง' }, batten: { name: 'โคมหลอดยาว', sys: 'light', lm: 1600, w: 20, unit: 'ดวง' },
  wall: { name: 'โคมติดผนัง', sys: 'light', lm: 600, w: 7, unit: 'ดวง' }, sw: { name: 'สวิตช์ไฟฟ้า', sys: 'light', unit: 'จุด' }, photo: { name: 'สวิตช์แสงแดด', sys: 'light', unit: 'จุด' },
  cu: { name: 'แผงสวิตช์อัตโนมัติ', sys: 'both', unit: 'ชุด' }, rb: { name: 'ตำแหน่ง ROUTER', sys: 'both', unit: 'จุด' },
  outlet: { name: 'เต้ารับไฟฟ้า', sys: 'power', unit: 'จุด' }, wp: { name: 'เต้ารับกันน้ำ', sys: 'power', unit: 'จุด' }, rj: { name: 'เต้ารับคอมพิวเตอร์', sys: 'power', unit: 'จุด' },
  tv: { name: 'เต้ารับทีวี', sys: 'power', unit: 'จุด' }, tvbox: { name: 'กล่อง TV BOX', sys: 'power', unit: 'กล่อง' }, wh: { name: 'กล่องต่อสายเครื่องทำน้ำอุ่น', sys: 'power', unit: 'จุด' },
};
const FIXTURE = {
  wc: 'โถส้วม (WC)', lav: 'อ่างล้างหน้า (LAV)', sink: 'อ่างล้างจาน (SINK)', sh: 'ฝักบัว (SH)', tap: 'ก๊อกน้ำ', fd: 'ช่องระบายน้ำพื้น (FD)', fco: 'ช่องล้างท่อ (FCO)',
  septic: 'ถังบำบัดน้ำเสีย', tank: 'ถังเก็บน้ำ', pump: 'เครื่องสูบน้ำ', box: 'ถังดักไขมัน', mh: 'บ่อพัก', meter: 'มาตรวัดน้ำ',
};
const FINISHES = { plank: 'พื้นสำเร็จรูป ผิวขัดมัน', porch: 'ค.ส.ล. ผิวขัดเรียบ', wet: 'เซรามิกผิวด้าน (ห้องน้ำ)', tile: 'กระเบื้องเซรามิก', vinyl: 'กระเบื้องยาง', wood: 'ไม้/ลามิเนต', concrete: 'ค.ส.ล. ขัดมัน' };
const pipes = (raised, fl) => {
  const h = (a, b) => (raised ? fl - a : b);
  return {
    CW: { name: 'ท่อน้ำดี (CW)', color: '#1769c2', dash: '8 3 2 3', h: h(0.3, 0.55), out: -0.3 }, S: { name: 'ท่อส้วม (S)', color: '#7a3b12', dash: '', h: h(0.4, -0.2), out: -0.2 },
    W: { name: 'ท่อน้ำทิ้ง (W)', color: '#1f8a4c', dash: '', h: h(0.35, -0.25), out: -0.25 }, K: { name: 'ท่อน้ำทิ้งครัว (K)', color: '#b8860b', dash: '', h: h(0.35, -0.15), out: -0.15 },
    V: { name: 'ท่ออากาศ (V)', color: '#8a4fbf', dash: '4 3', h: h(0.25, 2.9) }, R: { name: 'ท่อน้ำฝน (R)', color: '#0b8f9c', dash: '', h: -0.3 },
    D: { name: 'ท่อระบายน้ำรอบบ้าน', color: '#444', dash: '10 5', h: -0.6 },
  };
};

// ---------- จัดข้อความที่วางเข้ามา ----------
// ตัดกรอบโค้ด, ใช้บรรทัดแก้ "@12 ...", บล็อกหัวเดียวกันที่วางทีหลังแทนบล็อกเดิม
export function tidy(text) {
  let L = String(text).replace(/^﻿/, '').split(/\r?\n/).filter((s) => !/^\s*```/.test(s)).map((s) => s.trimEnd());
  const fix = L.map((s) => s.match(/^\s*@(\d+)(?:\s+(.*))?$/)), n0 = fix.findIndex(Boolean);
  if (n0 >= 0) {
    for (const f of fix) if (f && +f[1] >= 1 && +f[1] <= L.length && !fix[f[1] - 1]) L[f[1] - 1] = f[2] || '';
    L = L.filter((_, i) => !fix[i]);
  }
  const head = (s) => s.match(/^\s*=\s*([A-Za-z]+)/)?.[1].toUpperCase(), blocks = [{ h: '', l: [] }];
  for (const s of L) { const h = head(s); if (h) blocks.push({ h, l: [s] }); else blocks.at(-1).l.push(s); }
  return blocks.filter((b, i) => !b.h || !blocks.slice(i + 1).some((c) => c.h === b.h)).flatMap((b) => b.l).join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+/, '');
}

const num = (s) => (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(s ?? '') ? +s : NaN);
const clean = (s) => s.replace(/</g, '‹').replace(/>/g, '›');
class Bad extends Error {}
const bad = (s) => { throw new Bad(s); };

// แยกบรรทัดเป็น: ข้อความในเครื่องหมายคำพูด (txt), คู่ k=v (kv), คำอื่น (a)
function split(line) {
  const out = { a: [], kv: {}, txt: [] };
  for (const t of line.replace(/(\d),\s+(?=[-\d.])/g, '$1,').match(/[A-Za-z_]\w*="[^"]*"|"[^"]*"|\S+/g) || []) {
    const k = t.match(/^([A-Za-z_]\w*)=(.*)$/);
    if (t[0] === '"') out.txt.push(t.replace(/^"|"$/g, ''));
    else if (k) out.kv[k[1]] = k[2].replace(/^"|"$/g, '');
    else out.a.push(t);
  }
  return out;
}

export function parseHouse(text, id = 'custom') {
  const issues = [], say = (line, level, msg) => issues.push({ line, level, msg });
  const rows = [], ask = [], notes = {}, upper = []; let cf = 1; // cf = ชั้นที่กำลังอ่าน (FL 2) เริ่มใหม่ทุกบล็อก
  clean(tidy(text)).split('\n').forEach((raw, i) => {
    const s = raw.trim(), n = i + 1;
    if (s[0] === '=') cf = 1;
    if (!s || s[0] === '#' || s[0] === '=') return;
    if (s[0] === '?') { ask.push(s.slice(1).trim()); return; }
    const k = s.split(/\s/, 1)[0];
    if (k === 'N') { const m = s.match(/^N\s+(\w+)\s+(.*)$/); m && PART[m[1]] ? (notes[m[1]] ||= []).push(m[2].replace(/^"|"$/g, '')) : say(n, 'warn', 'หมายเหตุต้องเป็น N arch|roof|struct|elec|san ข้อความ'); return; }
    if (k === 'FL') {
      const q = s.match(/^FL\s+([123])(?:\s+([+-]?[\d.]+))?\s*(?:#.*)?$/); if (!q) { say(n, 'error', 'บรรทัดชั้นต้องเป็น FL 2 3.75 (เลขชั้น ระดับพื้น) หรือ FL 2 ในบล็อกงานอื่น'); return; }
      cf = +q[1]; if (cf > 1 && q[2] && !upper.some((u) => u.f === cf)) upper.push({ f: cf, level: +q[2] }); else if (cf > 1 && !upper.some((u) => u.f === cf)) say(n, 'warn', `ชั้น ${cf} ยังไม่ระบุระดับพื้น ใส่ในบล็อก =ARCH แบบ FL ${cf} 3.75`);
      return;
    }
    if (!KEY[k]) { say(n, 'warn', `ไม่รู้จักคำสั่ง "${k.slice(0, 20)}" ข้ามบรรทัดนี้`); return; }
    rows.push({ n, k, F: cf > 1 ? { f: cf } : {}, ...split(s.slice(k.length)) });
  });
  const of = (k) => rows.filter((r) => r.k === k);
  const each = (k, f) => of(k).forEach((r, i) => { try { f(r, i); } catch (e) { if (!(e instanceof Bad)) throw e; say(r.n, 'error', e.message); } });
  const need = (v, what) => (Number.isFinite(v) ? v : bad(`${what} ต้องเป็นตัวเลข`));
  const pos = (v, what) => (need(v, what) > 0 ? v : bad(`${what} ต้องมากกว่า 0`));
  const ident = (s, what) => (/^[\w.-]+$/.test(s || '') && !['__proto__', 'constructor', 'prototype'].includes(s) ? s : bad(`${what} "${s ?? ''}" ใช้ได้เฉพาะ A-Z 0-9 . _ -`));
  const size = (s, n) => { const v = (s || '').split(/[x×*]/).map(num); return v.length === n && v.every((x) => x > 0) ? v : bad(`ขนาด "${s ?? ''}" ต้องเป็นแบบ ${n === 3 ? '1.10x1.10x0.20' : '0.90x2.00'}`); };

  // ---------- กริดและจุด ----------
  const G = { x: [], y: [] };
  for (const [k, ax] of [['GX', 'x'], ['GY', 'y']]) each(k, (r) => { // ชื่อกริดอาจเป็นตัวเลข จึงแยกเอง
    for (const t of [...Object.entries(r.kv), ...r.a.map((s) => { const i = s.lastIndexOf('='); return [s.slice(0, i), s.slice(i + 1)]; })]) {
      if (!/^[^\s=,/|"]+$/.test(t[0])) bad(`กริด "${t[0]}" ต้องเขียนแบบ ชื่อ=ตำแหน่ง`);
      if (G[ax].some((g) => g.id === t[0])) bad(`ชื่อกริด ${t[0]} ซ้ำ`);
      G[ax].push({ id: t[0], pos: need(num(t[1]), `ตำแหน่งกริด ${t[0]}`) });
    }
  });
  for (const ax of ['x', 'y']) {
    G[ax].sort((a, b) => a.pos - b.pos);
    if (G[ax].length < 2) { say(0, 'error', `ต้องมีกริดแกน ${ax} อย่างน้อย 2 เส้น (บรรทัด G${ax.toUpperCase()})`); while (G[ax].length < 2) G[ax].push({ id: ax + (G[ax].length + 1), pos: (G[ax][0]?.pos ?? 0) + G[ax].length * 4 }); }
    if (Math.abs(G[ax][0].pos) > 0.01) say(of('G' + ax.toUpperCase())[0]?.n || 0, 'warn', `กริดแรกของแกน ${ax} ควรอยู่ที่ 0`);
  }
  const near = (ax, v) => { const g = G[ax].reduce((a, b) => (Math.abs(b.pos - v) < Math.abs(a.pos - v) ? b : a)); return { g: g.id, o: Math.round((v - g.pos) * 1000) / 1000 }; };
  const ref = (p) => [near('x', p[0]), near('y', p[1])];
  const xy = (s) => {
    const [a, b, c] = (s || '').split(','), v = [num(a), num(b)];
    if (c === undefined && v.every(Number.isFinite)) return v;
    const g = (s || '').split('/'), gx = G.x.find((q) => q.id === g[0]), gy = G.y.find((q) => q.id === g[1]);
    return g.length === 2 && gx && gy ? [gx.pos, gy.pos] : bad(`จุด "${s ?? ''}" ต้องเป็น x,y หรือ กริดแกนx/กริดแกนy ที่มีอยู่`);
  };
  const runs = (list) => list.join(' ').split('|').map((s) => s.trim().split(/\s+/).filter(Boolean).map(xy)).filter((l) => l.length); // กลุ่มจุดคั่นด้วย |
  const gname = (p) => { const [a, b] = ref(p), f = (r) => r.g + (r.o ? (r.o > 0 ? '+' : '') + r.o : ''); return `${f(a)}/${f(b)}`; };
  const boxOf = (a, b) => ({ x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), y0: Math.min(a[1], b[1]), y1: Math.max(a[1], b[1]) });

  // ---------- สถาปัตย์ ----------
  const h0 = of('H')[0], hk = h0?.kv || {}, fl = Number.isFinite(num(hk.floor)) ? +hk.floor : 0.4;
  if (!h0) say(0, 'warn', 'ไม่มีบรรทัด H (ชื่อบ้าน ระดับพื้น) ใช้ระดับพื้น +0.40 แทน');
  const m = {
    format: 'home_project/2', houseId: id, name: hk.name || 'บ้านนำเข้า', source: `นำเข้าจากข้อความที่ให้ AI ช่วยถอดแบบ${hk.src ? ` (แบบเลขที่ ${hk.src})` : ''} ต้องตรวจเทียบกับแบบต้นฉบับก่อนใช้`,
    raised: !!h0?.a.includes('raised') || fl >= 1, floorLevel: fl, defaultWallTop: num(hk.wall) || fl + 3, pad: 1.25, grids: G,
    walls: [], openings: [], rooms: [], slabs: [], stairs: [], ramps: [], columns: [], porchFrames: [], railings: [], roofs: [],
    structure: { foundation: 'pile', footings: [], posts: [], beams: [], ties: [], panels: [], rafters: [] }, elec: { devices: [], links: [] }, sanitary: { equipment: [], pipes: [], gutters: [] }, hvac: { units: [], lines: [] },
    project: Object.fromEntries(['owner', 'location', 'deed', 'architect', 'architectNo', 'engineer', 'engineerNo', 'electrical', 'electricalNo', 'sanitaryEng', 'sanitaryNo', 'drawn', 'soil'].map((k) => [k, ''])),
  };
  if (upper.length) m.upper = upper.sort((a, b) => a.f - b.f);
  const OPENING_TYPES = {};
  each('T', (r) => {
    const tag = ident(r.a[0], 'รหัสช่องเปิด'), kind = r.a[1], [w, h] = size(r.a[2], 2), f = r.a.slice(3), d = kind === 'door' || kind === 'slide';
    if (!['door', 'window', 'slide', 'vent'].includes(kind)) bad(`ชนิดช่องเปิด "${kind}" ต้องเป็น door, window, slide หรือ vent`);
    const T = { kind, w, h, sill: num(r.kv.sill) || 0, panels: parseInt(r.kv.n, 10) || (kind === 'door' ? 1 : kind === 'vent' ? Math.max(1, Math.round(w / 0.2)) : 2), glass: f.includes('glass') };
    if (!d && r.kv.sill === undefined) say(r.n, 'warn', `${tag}: ไม่ระบุ sill (ขอบล่างจากพื้นห้อง) ใช้ 0`);
    if (w > 6 || h > 4) say(r.n, 'warn', `${tag}: ขนาด ${w}×${h} ม. ใหญ่ผิดปกติ ตรวจหน่วย (ต้องเป็นเมตร)`);
    if (num(r.kv.fixtop)) T.fixTop = +r.kv.fixtop; if (num(r.kv.fixbot)) T.fix = +r.kv.fixbot; if (num(r.kv.peak)) T.peak = +r.kv.peak;
    for (const k of ['wood', 'pvc', 'louver']) if (f.includes(k)) T[k] = true;
    if (f.includes('round')) { if (kind !== 'window') bad(`${tag}: ช่องกลม (round) ใช้ได้กับ window เท่านั้น`); if (Math.abs(w - h) > 0.005) say(r.n, 'warn', `${tag}: ช่องกลมควรกว้างเท่าสูง (${w}×${h}) ใช้ ${Math.min(w, h)}`); T.w = T.h = Math.min(w, h); T.shape = 'round'; }
    else if (f.includes('arch')) { if (kind === 'vent' || kind === 'slide') bad(`${tag}: ยอดโค้ง (arch) ใช้ได้กับ door และ window`); if (h < w / 2 + 0.1) bad(`${tag}: ยอดโค้งต้องสูงกว่าครึ่งความกว้าง (${w}×${h})`); T.shape = 'arch'; }
    // ช่องเปิดแบบสมัยใหม่: top= ขอบบนเอียง/ยอดแหลม · grid= ตารางกระจก · trim บัวรอบช่อง · side= กระจกข้างประตู · oval ช่องกระจกมน
    if (r.kv.top) {
      const q = r.kv.top.split(',').map((s) => s.split('@').map(num)); if (q.length < 2 || q.some((p) => !(p[0] > 0.05))) bad(`${tag}: top=${r.kv.top} ต้องเป็นความสูงขอบบนซ้าย,ขวา หรือ ซ้าย,ยอด@ระยะ,ขวา`);
      if (kind !== 'window') bad(`${tag}: top= ใช้ได้กับ window เท่านั้น`);
      T.tops = q.map(([v, u], i) => [Number.isFinite(u) ? u : i === 0 ? 0 : i === q.length - 1 ? w : (w * i) / (q.length - 1), v]); if (T.tops.some((p, i) => i && p[0] <= T.tops[i - 1][0])) bad(`${tag}: ระยะใน top= ต้องเรียงจากซ้ายไปขวา`); T.h = Math.max(...T.tops.map((p) => p[1]));
    }
    if (r.kv.grid) { const q = r.kv.grid.match(/^(\d+)x(\d+)$/); if (!q || q[1] > 12 || q[2] > 12) bad(`${tag}: grid=${r.kv.grid} ต้องเป็น คอลัมน์xแถว เช่น 4x3`); T.grid = [+q[1], +q[2]]; }
    if (f.includes('trim')) T.trim = true; else if (/^#[0-9a-f]{6}$/i.test(r.kv.trim || '')) T.trim = r.kv.trim.toLowerCase();
    if (num(r.kv.side)) T.sideLight = +r.kv.side; if (f.includes('oval')) T.oval = true;
    if (r.txt[0]) T.spec = r.txt[0];
    if (OPENING_TYPES[tag]) say(r.n, 'warn', `${tag} ประกาศซ้ำ ใช้บรรทัดหลัง`);
    OPENING_TYPES[tag] = T;
  });
  const walls = {}, HEX = /^#[0-9a-f]{6}$/i, TONES = ['trim', 'case', 'accent', 'frame', 'wall', 'base', 'step', 'door', 'soffit'], hue = (r) => { const c = r.a.find((s) => HEX.test(s) || TONES.includes(s)); if (c) r.a = r.a.filter((s) => s !== c); return c ? { c: c.toLowerCase() } : {}; };
  each('W', (r) => {
    const wid = ident(r.a[0], 'รหัสผนัง'), kind = r.a[1]; if (walls[wid]) bad(`รหัสผนัง ${wid} ซ้ำ`);
    if (!['ext', 'int'].includes(kind)) bad('ผนังต้องระบุ ext หรือ int');
    const fin = r.a.includes('siding') ? 'siding' : 'brick', p = r.a.slice(2).filter((s) => !['siding', 'brick'].includes(s)).map(xy);
    if (p.length !== 2) bad('ผนังต้องมีจุดเริ่มและจุดปลาย 2 จุด');
    const v = Math.abs(p[0][0] - p[1][0]) < 0.005, hz = Math.abs(p[0][1] - p[1][1]) < 0.005;
    if (v && hz) bad('ผนังต้องยาวมากกว่า 0');
    const ob = !v && !hz; // ผนังเฉียง: พิกัดช่องเปิดเป็นระยะตามแนวผนังจากปลายด้าน x น้อย
    p.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const w = { id: wid, name: r.txt[0] || `ผนัง ${wid}`, a: ref(p[0]), b: ref(p[1]), t: num(r.kv.t) || 0.1, kind, fin };
    if (num(r.kv.top)) w.top = +r.kv.top;
    if (num(r.kv.base)) w.base = +r.kv.base; // ผนังที่ตั้งบนคานหรืออะเส เช่น จั่วเหนือที่จอดรถ
    walls[wid] = { w, p, v, n: r.n, s: ob ? 0 : v ? p[0][1] : p[0][0], L: Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]) }; Object.assign(w, r.F); m.walls.push(w);
  });
  each('O', (r) => {
    const W = walls[r.a[0]] || bad(`ไม่พบผนัง "${r.a[0]}"`);
    for (const t of r.a.slice(1)) {
      const q = t.match(/^([\w.-]+)@([+-]?[\d.]+)(?::([lh])?([+-])?)?$/); if (!q) { say(r.n, 'error', `ช่องเปิด "${t}" ต้องเขียนแบบ รหัส@พิกัดขอบ เช่น D1@2.45:l+`); continue; }
      const T = OPENING_TYPES[q[1]]; if (!T) { say(r.n, 'error', `ไม่พบชนิดช่องเปิด ${q[1]} (ต้องมีบรรทัด T)`); continue; }
      const at = Math.round((+q[2] - W.s) * 1000) / 1000;
      if (at < -0.02 || at + T.w > W.L + 0.02) { say(r.n, 'error', `${t}: ช่องกว้าง ${T.w} เริ่มที่ ${q[2]} อยู่นอกผนัง ${W.w.id} (ช่วง ${W.s.toFixed(2)} ถึง ${(W.s + W.L).toFixed(2)})`); continue; }
      const { spec, ...shape } = T, side = (q[4] === '-' ? -1 : 1) * (W.v ? -1 : 1);
      const o = { id: 'o' + (m.openings.length + 1), wall: W.w.id, tag: q[1], ...shape, at: Math.max(0, at), side, hinge: q[3] === 'h' ? 'end' : 'start' };
      const hit = m.openings.find((e) => e.wall === o.wall && e.at < o.at + o.w - 0.02 && o.at < e.at + e.w - 0.02 && e.sill < o.sill + o.h - 0.02 && o.sill < e.sill + e.h - 0.02);
      if (hit) say(r.n, 'warn', `${t} ทับกับ ${hit.tag} บนผนัง ${W.w.id}`);
      m.openings.push(o);
    }
  });
  each('PN', (r) => { // ผิวตกแต่งด้านนอกผนัง: PN ผนัง ชนิด [จาก ถึง ล่าง บน|roof] [สี]
    const W = walls[r.a[0]] || bad(`ไม่พบผนัง "${r.a[0]}"`), k = r.a[1]; r.a = r.a.slice(2); const c = hue(r), v = r.a; if (!['slat', 'lap', 'paint', 'wood', 'trim'].includes(k)) bad('ชนิดผิวต้องเป็น slat, lap, paint, wood หรือ trim');
    const S = { k, ...c }; if (num(r.kv.gap) >= 0.04) S.gap = +r.kv.gap;
    if (v.length) { if (v.length !== 4) bad('ผิวบางส่วนต้องระบุ จาก ถึง ระดับล่าง ระดับบน (หรือ roof)'); const [a, b] = v.map(num), r3 = (x) => Math.round(x * 1000) / 1000; if (!(b > a)) bad('ช่วงของผิวต้องเรียงจากน้อยไปมาก'); if (a < W.s - 0.3 || b > W.s + W.L + 0.3) bad(`ผิวช่วง ${a} ถึง ${b} อยู่นอกผนัง ${W.w.id}`); Object.assign(S, { u0: r3(a - W.s), u1: r3(b - W.s), h0: need(num(v[2]), 'ระดับล่าง'), h1: v[3] === 'roof' ? 'roof' : need(num(v[3]), 'ระดับบน') }); }
    (W.w.skin ||= []).push(S);
  });
  each('FA', (r, i) => { // ชิ้นตกแต่งลอย: FA ชนิด มุม มุม ล่าง บน|roof [สี]
    const t = r.a[0], c = hue(r), one = ['pot', 'lamp', 'down', 'post'].includes(t); if (!['box', 'post', 'fin', 'screen', 'planter', 'pot', 'lamp', 'down'].includes(t)) bad('ชนิดชิ้นตกแต่งต้องเป็น box, post, fin, screen, planter, pot, lamp หรือ down');
    const a = xy(r.a[1]), [bw, bh] = t === 'post' ? size(r.a[2], 2) : [0.3, 0.3], b = one ? [a[0] + bw / 2, a[1] + bh / 2] : xy(r.a[2]), q = one ? { x0: a[0] - bw / 2, x1: b[0], y0: a[1] - bh / 2, y1: b[1] } : boxOf(a, b), v = r.a.slice(t === 'post' ? 3 : one ? 2 : 3), H = (s) => (s === 'roof' ? 'roof' : need(num(s), 'ระดับ'));
    const o = { id: `fa${i + 1}`, t: t === 'post' ? 'box' : t, ...(t === 'post' ? { post: true } : {}), x0: near('x', q.x0), x1: near('x', q.x1), y0: near('y', q.y0), y1: near('y', q.y1), h0: v.length > 1 || t === 'pot' ? need(num(v[0]), 'ระดับล่าง') : 0, ...c };
    if (t !== 'pot') o.h1 = H(v.at(-1)); if (parseInt(r.kv.n, 10) > 0) o.n = Math.min(60, parseInt(r.kv.n, 10)); for (const k of ['b', 'gap', 'solid']) if (num(r.kv[k]) >= 0) o[k] = +r.kv[k]; if (o.gap < 0.08) o.gap = 0.08; if (HEX.test(r.kv.flower || '')) o.flower = r.kv.flower.toLowerCase(); if (r.txt[0]) o.name = r.txt[0];
    (m.facade ||= []).push(o);
  });
  each('V', (r) => { // V รหัสผนัง... "เหตุผล" = เทียบแบบแล้วว่าไม่มีคานใต้ผนังจริง · เก็บตำแหน่งไว้ด้วย ย้ายผนังแล้วข้อยืนยันหมดผล
    if (!r.txt[0]) bad('V ต้องมีเหตุผลและเลขหน้าในเครื่องหมายคำพูด');
    for (const q of r.a) { const w = (walls[q] || bad(`ไม่พบผนัง "${q}"`)).w; w.drawn = { note: r.txt[0], at: wallSpot(m, w) }; }
  });
  const scale = []; // อัตราส่วน ขนาดที่เขียนในห้อง / ขนาดในข้อมูล
  each('R', (r, i) => {
    const name = r.txt[0] || bad('ห้องต้องมีชื่อในเครื่องหมายคำพูด'), out = !!r.a.includes('out'), a = r.a.filter((s) => s !== 'out' && s !== 'float'), level = need(num(a[0]), 'ระดับพื้นห้อง');
    const c = num(a[1]), k = Number.isFinite(c) || a[1] === '-' ? 2 : 1, fin = FINISHES[a[k]] ? a[k] : null, p = a.slice(k + (fin ? 1 : 0)).map(xy);
    if (p.length < 2) bad('ห้องต้องมี 2 จุด (มุมตรงข้าม) หรือหลายจุดเรียงรอบห้อง');
    const b = boxOf(p[0], p[1]), poly = p.length === 2 ? [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]] : p;
    if (polyArea(poly) < 0.3) bad(`ห้อง ${name} มีพื้นที่ ${polyArea(poly).toFixed(2)} ตร.ม.`);
    const R = { id: 'r' + (i + 1), name, poly: poly.map(ref), level, finish: fin || 'tile' };
    if (r.a.includes('float')) R.float = true; // ระเบียงยื่นลอยจากพื้น
    if (Number.isFinite(c)) R.ceiling = c;
    if (Number.isFinite(c) && (c < 1.9 || c > 6)) say(r.n, 'warn', `${name}: ความสูงฝ้า ${c} ม. ผิดปกติ (วัดจากพื้นห้อง)`);
    const ar = num(r.kv.area), A = polyArea(poly);
    if (ar && Math.abs(A - ar) / ar > 0.08) say(r.n, 'warn', `${name}: พื้นที่คำนวณได้ ${A.toFixed(2)} แต่แบบระบุ ${ar} ตร.ม.`);
    // ขนาดห้องที่เขียนในแปลน (size=กว้างxยาว) ใช้เป็นมาตราส่วนของภาพแปลนที่ไม่มีเส้นบอกระยะ
    const sz = String(r.kv.size || '').match(/^([\d.]+)x([\d.]+)$/i), bw = b.x1 - b.x0, bd = b.y1 - b.y0;
    if (r.kv.size !== undefined && !sz) say(r.n, 'warn', `${name}: size=${r.kv.size} ต้องเขียนเป็น กว้างxยาว เช่น 3.00x4.00`);
    if (sz) {
      const [u, v] = [+sz[1], +sz[2]], off = Math.min(Math.max(Math.abs(bw - u), Math.abs(bd - v)), Math.max(Math.abs(bw - v), Math.abs(bd - u)));
      if (p.length === 2 && off > Math.max(0.15, 0.06 * Math.max(u, v))) say(r.n, 'warn', `${name}: ห้องในข้อมูลกว้าง ${bw.toFixed(2)}x${bd.toFixed(2)} ม. แต่แปลนเขียนไว้ ${u}x${v} ม.`);
      scale.push(Math.sqrt((u * v) / A));
    } else if (ar) scale.push(Math.sqrt(ar / A));
    if (out && !/เฉลียง|ซักล้าง|ระเบียง/.test(name)) R.name = `${name} (ระเบียง)`;
    Object.assign(R, r.F); m.rooms.push(R);
  });
  if (scale.length >= 2) { // ทั้งแปลนผิดมาตราส่วนเท่ากันทุกห้อง: บอกตัวคูณให้แก้ทีเดียว
    const q = [...scale].sort((x, y) => x - y), k = q[q.length >> 1];
    if (Math.abs(k - 1) > 0.06 && q.filter((x) => Math.abs(x / k - 1) < 0.08).length >= Math.max(2, q.length * 0.6)) { say(h0?.n || 0, 'warn', `ขนาดห้องที่เขียนในแปลนต่างจากข้อมูลราว ${k.toFixed(3)} เท่าเกือบทุกห้อง แปลนน่าจะผิดมาตราส่วน ให้คูณทุกพิกัด x,y ระยะกริด และตำแหน่งช่องเปิดด้วย ${k.toFixed(3)} (ไม่คูณระดับความสูงและขนาดประตูหน้าต่าง)`); issues.at(-1).scale = +k.toFixed(3); };
  }
  each('SB', (r, i) => { const [a, b] = r.a.slice(1).map(xy); if (!b) bad('แผ่นพื้นต้องมี 2 มุม'); const q = boxOf(a, b); m.slabs.push({ id: 's' + (i + 1), name: r.txt[0] || 'แผ่นพื้น', x0: near('x', q.x0), x1: near('x', q.x1), y0: near('y', q.y0), y1: near('y', q.y1), top: need(num(r.a[0]), 'ระดับ'), ...(num(r.kv.t) ? { t: +r.kv.t } : {}), ...r.F }); });
  each('STAIR', (r, i) => {
    const k = r.kv, ax = k.y0 !== undefined, x0 = ax ? 0 : need(num(k.x0), 'x0'), x1 = ax ? 0 : need(num(k.x1), 'x1'), n = parseInt(k.n, 10);
    if (!['+', '-'].includes(k.down)) bad('บันไดต้องระบุทิศลง down=+ หรือ down=- (ตามแกนที่บันไดวิ่ง)');
    if (!(n >= 2)) bad('จำนวนลูกตั้ง n ต้องตั้งแต่ 2');
    const run = ax ? { axis: 'x', y0: near('y', Math.min(need(num(k.y0), 'y0'), need(num(k.y1), 'y1'))), y1: near('y', Math.max(+k.y0, +k.y1)), xTop: near('x', need(num(k.x), 'x')) } : { x0: near('x', Math.min(x0, x1)), x1: near('x', Math.max(x0, x1)), yTop: near('y', need(num(k.y), 'y')) };
    const s = { id: 'st' + (i + 1), name: r.txt[0] || `บันได ${i + 1}`, ...run, ...r.F, dir: k.down === '-' ? -1 : 1, going: pos(num(k.going), 'going'), n, h1: need(num(k.top), 'top'), h0: need(num(k.bot), 'bot') };
    const rise = (s.h1 - s.h0) / n; if (rise < 0.1 || rise > 0.22) say(r.n, 'warn', `ลูกตั้งบันไดได้ ${rise.toFixed(3)} ม. ตรวจ top, bot, n`);
    m.stairs.push(s);
  });
  each('RL', (r, i) => { const h = pos(num(r.a[0]), 'ความสูงราว'), sl = (r.kv.slope || '').split(',').map(num); for (const [j, l] of runs(r.a.slice(1).filter((s) => !['wood', 'steel', 'glass', 'bars'].includes(s))).entries()) if (l.length > 1) m.railings.push({ id: `rl${i + 1}_${j}`, name: r.txt[0] || 'ราวกันตก', h, pts: l.map(ref), ...r.F, ...(r.a.includes('steel') ? {} : { fin: r.a.includes('glass') ? 'glass' : r.a.includes('bars') ? 'bars' : 'wood' }), ...(sl.length === 2 && sl.every(Number.isFinite) ? { slope: sl } : {}) }); });

  // ---------- หลังคา: แต่ละบรรทัดเป็นหลังคาหนึ่งชุด โปรแกรมต่อสันและตะเฆ่ให้ ----------
  const blocks = [];
  each('RF', (r, i) => {
    const type = r.a[0], pitch = need(num(r.a[1]), 'องศา'), eaveH = need(num(r.a[2]), 'ระดับหลังอะเส'), [a, b] = r.a.slice(3).filter((s) => /[,/]/.test(s)).map(xy);
    if (!['gable', 'hip', 'shed'].includes(type)) bad('หลังคาต้องเป็น gable (จั่ว), hip (ปั้นหยา) หรือ shed (เพิง)');
    if (!b) bad('หลังคาต้องมี 2 มุมของแนวอะเส'); if (pitch < 1 || pitch > 60) bad(`องศาหลังคา ${pitch} ไม่ถูกต้อง`);
    const q = boxOf(a, b), o = (r.kv.over || '').split(',').map(num), o1 = Number.isFinite(o[0]) ? o[0] : 0.8, o2 = Number.isFinite(o[1]) ? o[1] : o1;
    if (!r.kv.over) say(r.n, 'warn', 'ไม่ระบุ over (ระยะชายคา, ระยะยื่นปลายจั่ว) ใช้ 0.80');
    const B = { i, r, type, pitch, eaveH, q, o1, o2, name: r.txt[0] || `หลังคา ${i + 1}`, fin: r.a.includes('metal') ? undefined : 'tile', thick: num(r.kv.thick) || (r.a.includes('metal') ? 0.15 : 0.3), hip: new Set((r.kv.hip || '').split(',').filter(Boolean)) };
    if (type === 'shed') { B.rise = r.kv.rise; if (!['+x', '-x', '+y', '-y'].includes(B.rise)) bad('เพิงต้องระบุ rise=+x, -x, +y หรือ -y (ทิศที่หลังคาสูงขึ้น)'); const s = B.rise[1] === 'x' ? 'y' : 'x'; for (const e of B.hip) if (e[0] !== s || !'01'.includes(e[1])) bad(`hip=${e} ของเพิงต้องเป็นปลายด้านข้าง (${s}0 หรือ ${s}1)`); }
    else { B.ridge = r.kv.ridge || (q.x1 - q.x0 >= q.y1 - q.y0 ? 'x' : 'y'); if (!['x', 'y'].includes(B.ridge)) bad('ridge ต้องเป็น x หรือ y (แนวที่สันหลังคาวิ่งไป)'); if (type === 'hip') B.hip = new Set([B.ridge + '0', B.ridge + '1']); for (const e of B.hip) if (e[0] !== B.ridge || !'01'.includes(e[1])) bad(`hip=${e} ต้องเป็นปลายของแนวสัน (${B.ridge}0 หรือ ${B.ridge}1)`); }
    blocks.push(B);
  });
  for (const B of blocks) { // ปลายจั่วที่จบอยู่ในหลังคาชุดอื่น: ต่อไปถึงแนวสันของชุดนั้น
    const ov = (B.ov = { x0: B.o1, x1: B.o1, y0: B.o1, y1: B.o1 }), ax = B.type === 'shed' ? (B.rise[1] === 'x' ? 'y' : 'x') : B.ridge, c = ax === 'x' ? 'y' : 'x', mid = (B.q[c + '0'] + B.q[c + '1']) / 2;
    for (const e of ['0', '1']) {
      if (B.hip.has(ax + e)) continue;
      ov[ax + e] = B.o2;
      const T = blocks.find((t) => t !== B && B.type !== 'shed' && t.type !== 'shed' && mid > t.q[c + '0'] + 0.1 && mid < t.q[c + '1'] - 0.1 && B.q[ax + e] > t.q[ax + '0'] - 0.3 && B.q[ax + e] < t.q[ax + '1'] + 0.3 && !(B.q[ax + '0'] > t.q[ax + '0'] - 0.3 && B.q[ax + '1'] < t.q[ax + '1'] + 0.3));
      if (!T || T.ridge === ax) continue;
      const edge = Math.abs(B.q[ax + e] - T.q[ax + (e === '1' ? '1' : '0')]) < 0.3; if (edge) continue; // จั่วถึงด้านนอกอีกฝั่ง = ไม่ใช่รอยต่อ
      B.q[ax + e] = (T.q[ax + '0'] + T.q[ax + '1']) / 2; ov[ax + e] = 0;
    }
  }
  for (const B of blocks) {
    const { q, ov } = B, rect = { x0: near('x', q.x0 - ov.x0), x1: near('x', q.x1 + ov.x1), y0: near('y', q.y0 - ov.y0), y1: near('y', q.y1 + ov.y1) };
    const D = { '+x': ['x0', 'ด้านซ้าย'], '-x': ['x1', 'ด้านขวา'], '+y': ['y0', 'ด้านหน้า'], '-y': ['y1', 'ด้านหลัง'] };
    const c = B.ridge === 'x' ? 'y' : 'x', rises = B.type === 'shed' ? [B.rise, ...[...B.hip].map((e) => (e[1] === '0' ? '+' : '-') + e[0])] : ['+' + c, '-' + c, ...[...B.hip].map((e) => (e[1] === '0' ? '+' : '-') + e[0])];
    B.p = rises.map((rise, j) => ({ id: `rf${B.i + 1}${rises.length > 1 ? 'abcd'[j] : ''}`, name: rises.length > 1 ? `${B.name} ${D[rise][1]}` : B.name, ...clone(rect), pitch: B.pitch, eaveH: B.eaveH, thick: B.thick, ...(B.fin ? { fin: B.fin } : {}), rise, eaveRef: near(rise[1], q[D[rise][0]]) }));
    B.b = { x0: q.x0 - ov.x0, x1: q.x1 + ov.x1, y0: q.y0 - ov.y0, y1: q.y1 + ov.y1 };
    const t = Math.tan((B.pitch * Math.PI) / 180); B.low = B.eaveH - B.o1 * t;
  }
  const planes = { ...m, roofs: blocks.flatMap((B) => B.p) };
  for (const B of blocks) {
    const other = blocks.filter((t) => t !== B && Math.abs(t.eaveH - B.eaveH) < 1.5 /* กันสาดชั้นล่างกับหลังคาชั้นบนไม่ต่อกัน */ && B.b.x0 < t.b.x1 - 0.01 && B.b.x1 > t.b.x0 + 0.01 && B.b.y0 < t.b.y1 - 0.01 && B.b.y1 > t.b.y0 + 0.01);
    for (const P of B.p) {
      let pcs = [B.p.filter((x) => x !== P).map((x) => [P.id, x.id])];
      for (const T of other) {
        const r0 = T.p[0].id, e = T.i < B.i ? 1e-4 : 0, alt = [], inside = [];
        for (const s of ['x0', 'x1', 'y0', 'y1']) { // แยกส่วนที่พ้นขอบหลังคาชุดนั้น เฉพาะขอบที่จำเป็น
          const cut = s[1] === '0' ? T.b[s] > B.b[s] + 0.01 : T.b[s] < B.b[s] - 0.01, eave = T.p.some((x) => x.rise === (s[1] === '0' ? '+' : '-') + s[0]);
          if (!cut || (eave && T.low <= B.low + 0.001)) continue;
          alt.push([...inside, { e: s, r: r0, o: 1 }]); inside.push({ e: s, r: r0, o: 0 });
        }
        const win = [];
        for (const x of T.p) { alt.push([...inside, ...win, [x.id, P.id, e]]); win.push([P.id, x.id, -e]); } // ผืนของชุดอื่นต่ำกว่า = ชุดนี้อยู่บน
        pcs = pcs.flatMap((a) => alt.map((b) => [...a, ...b]));
        if (pcs.length > 64) pcs = pcs.filter((q) => roofPolys(planes, { ...P, pieces: [q] }).length); // หลังคาซ้อนกันหลายชุด: ตัดรูปย่อยที่ว่างทิ้งทันที ไม่ให้จำนวนคูณกันจนหน่วยความจำหมด
      }
      if (pcs.length !== 1 || pcs[0].length) P.pieces = pcs;
      if (other.length) P.split = true; // ผืนเดียวแบ่งเป็นหลายรูปย่อย: วาดเฉพาะขอบจริง
      m.roofs.push(P);
    }
  }
  if (m.walls.length) for (const B of blocks) { const X = Object.values(walls).flatMap((w) => w.p), d = Math.min(...X.map((p) => Math.hypot(Math.max(B.b.x0 - p[0], 0, p[0] - B.b.x1), Math.max(B.b.y0 - p[1], 0, p[1] - B.b.y1)))); if (d > 2 && !m.rooms.some((r) => r.poly.some((q) => inPoly(...pt(m, q), [[B.b.x0, B.b.y0], [B.b.x1, B.b.y0], [B.b.x1, B.b.y1], [B.b.x0, B.b.y1]])))) say(B.r.n, 'warn', `${B.name} อยู่ห่างตัวบ้าน ${d.toFixed(1)} ม. ตรวจพิกัด`); }
  if (!m.roofs.length) say(0, 'warn', 'ยังไม่มีข้อมูลหลังคา (RF)');
  for (const r of m.roofs) if (r.pieces) r.pieces = r.pieces.filter((p) => roofPolys(m, { ...r, pieces: [p] }).length || r.pieces.length < 9);

  // ---------- โครงสร้าง ----------
  const FOOTINGS = {}, COLUMNS = {}, BEAMS = {}, SLABS = {}, STEEL = {}, fd = of('FDN')[0]?.kv || {}, S = m.structure, bars = (s) => (s || '').split('+').map((t) => { const q = t.match(/^(\d+)(?:DB|RB)?[x-]?(\d+)$/i) || t.match(/^(\d+)(?:DB|RB)(\d+)$/i); return q ? [+q[1], +q[2]] : bad(`เหล็ก "${s ?? ''}" ต้องเขียนแบบ 2DB16 หรือ 2DB16+1DB12`); });
  const stir = (s) => { const q = (s || '').match(/^(?:RB|DB)?(\d+)@([\d.]+)$/i); if (!q) bad(`ปลอก/ตะแกรง "${s ?? ''}" ต้องเขียนแบบ RB6@0.15`); if (+q[2] > 1) bad(`ระยะเหล็ก ${q[2]} ต้องเป็นเมตร เช่น 0.15`); return [+q[1], +q[2]]; };
  const pile = (fd.pile || '').split(/[x×]/).map(num), PILE = { d: pile[0] || 0.15, L: pile[1] || 6, cap: num(fd.cap) || null, soil: num(fd.soil) || null };
  if (fd.type === 'spread') S.foundation = 'spread'; else if (fd.type && fd.type !== 'pile') say(of('FDN')[0].n, 'warn', 'ชนิดฐานรากต้องเป็น pile หรือ spread');
  each('FT', (r) => {
    const k = ident(r.a[0], 'รหัสฐานราก'), [w, d, t] = size(r.a[1], 3), F = { w, d, t, shape: [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]], piles: [], bars: 0, ref: r.kv.ref || '' }, list = (s) => s.split(';').map((p) => { const v = p.split(',').map(num); return v.length === 2 && v.every(Number.isFinite) ? v : bad(`จุด "${p}" ต้องเป็น x,y`); });
    if (r.kv.shape) F.shape = list(r.kv.shape);
    if (r.kv.piles) { const q = r.kv.piles.match(/^(\d+)x(\d+)@([\d.]+),([\d.]+)$/), l = (n, s) => Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * s); F.piles = q ? l(+q[1], +q[3]).flatMap((x) => l(+q[2], +q[4]).map((y) => [x, y])) : r.kv.piles === '1' ? [[0, 0]] : list(r.kv.piles); }
    if (F.piles.some(([x, y]) => Math.abs(x) > w / 2 || Math.abs(y) > d / 2)) say(r.n, 'warn', `${k}: มีเสาเข็มอยู่นอกฐานราก`);
    if (r.kv.mesh) F.mesh = [...stir(r.kv.mesh), num(r.kv.layers) || 1];
    else { const b = (r.kv.bars || '').split('/').map((s) => parseInt(s, 10)); if (!(b[0] > 0)) say(r.n, 'warn', `${k}: ไม่ระบุเหล็ก bars= หรือ mesh=`); F.bars = b[0] || 0; if (b[1]) F.barsY = b[1]; }
    if (num(r.kv.tie)) F.tie = +r.kv.tie;
    if (num(r.kv.bot)) F.bottom = +r.kv.bot;
    FOOTINGS[k] = F;
  });
  const stubs = {}; // เสาที่แบบระบุหน้าตัดตอม่อต่างจากเสา
  each('CT', (r) => { const k = ident(r.a[0], 'รหัสเสา'), [b, h] = size(r.a[1], 2), v = bars(r.a[2]); COLUMNS[k] = { b, h, bars: v[0], stir: stir(r.a[3]), ref: r.kv.ref || '' }; const n = stubNote(r.txt[0], COLUMNS[k]); if (n) stubs[k] = n; });
  each('BT', (r) => {
    const k = ident(r.a[0], 'รหัสคาน'), [b, h] = size(r.a[1], 2), B = { b, h, top: bars(r.kv.top), bot: bars(r.kv.bot), stir: stir(r.a[2]), ref: r.kv.ref || '' };
    const ex = (s, k2) => { const q = s.match(/^(\d+)DB(\d+)x([\d.]+)$/i); return q ? [+q[1], +q[2], +q[3]] : bad(`${k2}=${s} ต้องเขียนแบบ 2DB16x3.00 (จำนวน ขนาด ความยาวรวมต่อช่วง)`); };
    if (r.kv.mid) B.mid = ex(r.kv.mid, 'mid'); if (r.kv.over) B.supBars = r.kv.over.split('+').map((s) => ex(s, 'over'));
    if (r.txt[0]) B.sup = r.txt[0]; else if (B.supBars) B.sup = `เสริมบนหัวเสา ${r.kv.over}`; if (b > h + 0.2) say(r.n, 'warn', `${k}: กว้าง ${b} มากกว่าลึก ${h} ตรวจลำดับ กว้างxลึก`);
    BEAMS[k] = B;
  });
  each('SL', (r) => { const k = ident(r.a[0], 'รหัสพื้น'); SLABS[k] = { t: pos(num(r.a[1]), 'ความหนาพื้น'), bars: r.a.slice(2).filter((x) => x !== 'ground').map(stir), ...(r.a.includes('ground') ? { ground: true } : {}), text: r.txt[0] || r.a.slice(2).join(', '), ref: r.kv.ref || '' }; });
  each('MT', (r) => { const k = ident(r.a[0], 'รหัสเหล็ก'), [b, h] = size(r.a[2], 2); if (!['tie', 'post', 'main', 'purlin'].includes(r.a[1])) bad('หน้าที่เหล็กต้องเป็น tie, post, main หรือ purlin'); if (b > 1 || h > 1) bad('หน้าตัดเหล็กต้องเป็นเมตร เช่น 0.05x0.125'); STEEL[k] = { name: r.txt[0] || k, b, h, kg: pos(num(r.a[3]), 'น้ำหนัก กก./ม.'), draw: r.a[1], ref: r.kv.ref || '' }; });
  const type = (T, k, what) => (T[k] ? k : bad(`ไม่พบชนิด${what} "${k ?? ''}" (ต้องประกาศก่อน)`));
  each('F', (r) => { const t = type(FOOTINGS, r.a[0], 'ฐานราก'); for (const p of r.a.slice(1).map(xy)) S.footings.push({ id: 'f' + (S.footings.length + 1), type: t, at: ref(p) }); });
  each('C', (r) => { const t = type(COLUMNS, r.a[0], 'เสา'), top = need(num(r.a[1]), 'ระดับหัวเสา'); for (const p of r.a.slice(2).map(xy)) S.posts.push({ id: 'p' + (S.posts.length + 1), type: t, at: ref(p), top, ...(Number.isFinite(num(r.kv.from)) ? { base: +r.kv.from } : {}) }); });
  let n = 0;
  each('B', (r) => { const t = type(BEAMS, r.a[0], 'คาน'), top = need(num(r.a[1]), 'ระดับหลังคาน'), roof = r.a.includes('roof'); for (const l of runs(r.a.slice(2).filter((s) => s !== 'roof'))) { if (l.length < 2) bad('คานต้องมีอย่างน้อย 2 จุดต่อช่วง'); for (let i = 1; i < l.length; i++) S.beams.push({ id: 'b' + ++n, type: t, a: ref(l[i - 1]), b: ref(l[i]), top, level: roof ? 'roof' : 'floor', ...r.F }); } });
  for (const p of [...S.posts]) { // แยกช่วงตอม่อออกจากเสาตามหมายเหตุของแบบ
    const T = stubs[p.type]; if (!T || p.base !== undefined) continue; const g = stubTop(m, pt(m, p.at)).lv; if (p.top < g + 0.5) continue;
    const k = `${p.type}F`; if (!COLUMNS[k]) COLUMNS[k] = T; else if (COLUMNS[k] !== T) continue; S.posts.push({ id: `${p.id}F`, type: k, at: p.at, top: g }); p.base = g;
  }
  each('S', (r) => { const roof = r.a.includes('roof'); r.a = r.a.filter((x) => x !== 'roof'); const t = type(SLABS, r.a[0], 'พื้น'), top = need(num(r.a[1]), 'ระดับพื้น'), span = r.a[2]; if (!['x', 'y', 'xy'].includes(span)) bad('พื้นต้องระบุทิศพาด x, y หรือ xy'); for (const l of runs(r.a.slice(3))) { if (l.length !== 2) bad('พื้นแต่ละแผ่นต้องมี 2 มุม คั่นแผ่นด้วย |'); const q = boxOf(...l); S.panels.push({ id: 'sl' + (S.panels.length + 1), type: t, x0: near('x', q.x0), x1: near('x', q.x1), y0: near('y', q.y0), y1: near('y', q.y1), span, top, ...r.F, ...(roof ? { roof: true } : {}) }); } });
  each('TI', (r) => { const t = type(STEEL, r.a[0], 'เหล็ก'), top = need(num(r.a[1]), 'ระดับหลังอะเส'); for (const l of runs(r.a.slice(2))) for (let i = 1; i < l.length; i++) S.ties.push({ id: 'a' + ++n, type: t, a: ref(l[i - 1]), b: ref(l[i]), top }); });
  const kings = []; each('CP', (r) => { const t = type(STEEL, r.a[0], 'เหล็ก'), from = need(num(r.a[1]), 'ระดับโคนดั้ง'); for (const p of r.a.slice(2).map(xy)) kings.push({ type: t, at: ref(p), from }); });
  const rs = {}; each('RS', (r) => { for (const [k, v] of Object.entries(r.kv)) { if (!['raf', 'pur', 'ridge', 'hip'].includes(k)) bad(`RS ไม่รู้จัก ${k}`); const [t, sp] = v.split('@'); type(STEEL, t, 'เหล็ก'); rs[k] = { t, sp: sp === 'grid' || sp === 'gridonly' ? 'grid' : num(sp), ...(sp === 'gridonly' ? { only: true } : {}) }; if ((k === 'raf' || k === 'pur') && !(rs[k].sp === 'grid' || rs[k].sp >= 0.2)) { delete rs[k]; bad(`${k} ต้องระบุระยะ เช่น ${t}@1.00${k === 'raf' ? ` หรือ ${t}@grid` : ''}`); } } });
  const BOQ = {}; each('BQ', (r) => { for (const [k, v] of Object.entries(r.kv)) BOQ[ident(k, 'รายการ')] = need(num(v), k); });
  const at = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  for (const [k, F] of Object.entries(FOOTINGS)) { const f = S.footings.filter((o) => o.type === k); if (f.length && f.every((o) => !S.posts.some((p) => at(pt(m, p.at), pt(m, o.at)) < 0.3))) F.noCol = true; }
  if (S.posts.length) {
    const P = S.posts.map((o) => pt(m, o.at)), F = S.footings.map((o) => pt(m, o.at));
    const no = S.posts.filter((o) => o.base === undefined).map((o) => pt(m, o.at)).filter((p) => !F.some((f) => at(p, f) < 0.3)); if (no.length) say(0, 'warn', `เสา ${no.length} ต้นไม่มีฐานราก: ${no.slice(0, 5).map(gname).join(', ')}`);
  }

  // ---------- ไฟฟ้า ----------
  const DEV = clone(DEVICES), CIRCUITS = [], main = { meter: '', feed: '', breaker: '', panel: 'CU' }, lights = []; let light;
  each('DV', (r) => { const d = DEV[r.a[0]] || bad(`ไม่รู้จักอุปกรณ์ ${r.a[0]}`); if (r.txt[0]) d.name = r.txt[0]; for (const k of ['w', 'lm', 'h']) if (Number.isFinite(num(r.kv[k]))) d[k] = +r.kv[k]; });
  each('CK', (r) => { const c = ident(r.a[0], 'รหัสวงจร'); if (r.a.includes('light')) { light ??= c; lights.push(c); } CIRCUITS.push([c, r.txt[0] || '-', r.txt[1] || '-', r.txt[2] || '-']); });
  if (!light) light = (CIRCUITS.find((c) => /แสงสว่าง|light/i.test(c[1])) || CIRCUITS[0] || ['1'])[0];
  each('MN', (r) => Object.keys(main).forEach((k) => { if (r.kv[k]) main[k] = r.kv[k]; }));
  if (/^[\w-]{1,4}$/.test(main.panel)) DEV.cu.sym = main.panel;
  each('E', (r) => {
    const i = ident(r.a[0], 'รหัสอุปกรณ์'), t = r.a[1]; if (!DEV[t]) bad(`ไม่รู้จักอุปกรณ์ "${t}" ใช้ได้: ${Object.keys(DEV).join(' ')}`); if (m.elec.devices.some((d) => d.id === i)) bad(`รหัส ${i} ซ้ำ`);
    const p = xy(r.a[2]), d = { id: i, t, at: ref(p), ...r.F }, dir = { '+x': [1, 0], '-x': [-1, 0], '+y': [0, 1], '-y': [0, -1] }[r.kv.dir];
    if (r.kv.sw) d.sw = r.kv.sw; if (r.kv.ckt) d.ckt = r.kv.ckt; if (num(r.kv.rot)) d.rot = +r.kv.rot; if (num(r.kv.n)) d.n = Math.max(1, Math.min(8, Math.round(+r.kv.n))); if (Number.isFinite(num(r.kv.h))) d.h = +r.kv.h;
    if (t === 'wall') d.dir = dir || [0, 1];
    m.elec.devices.push(d);
  });
  each('LK', (r) => { const c = ident(r.a[0], 'วงจร'); for (const s of r.a.slice(1)) { const q = s.split('-'); for (const x of q) if (!m.elec.devices.some((d) => d.id === x)) bad(`สาย ${s}: ไม่พบอุปกรณ์ ${x}`); for (let i = 1; i < q.length; i++) m.elec.links.push([q[i - 1], q[i], c]); } });

  // แอร์และพัดลมดูดอากาศ
  const lv = (r) => upper.find((u) => u.f === r.F.f)?.level ?? fl;
  each('AC', (r, i) => {
    const u = ident(r.a[0], 'รหัสแอร์'), btu = pos(num((r.a[1] || '').replace(/,/g, '')), 'BTU'), p = xy(r.a[2]), name = r.txt[0] || `แอร์ ${i + 1}`;
    m.hvac.units.push({ id: u, t: 'wall', name, text: `${btu.toLocaleString('en-US')} BTU/ชม.`, at: ref(p), h: lv(r) + 2.3, ...r.F, ...(num(r.kv.rot) ? { rot: +r.kv.rot } : {}) });
    if (r.kv.cdu) { const q = xy(r.kv.cdu); m.hvac.units.push({ id: `${u}c`, t: 'cdu', name: `CU-${i + 1}`, text: '', at: ref(q), h: num(r.kv.ch) || (r.F.f ? lv(r) - 0.1 : 0.3), ...r.F }); m.hvac.lines.push({ id: `${u}r`, t: 'ref', pts: [ref(p), ref(q)], h: lv(r) + 2.45, ...r.F }); }
  });
  each('EF', (r, i) => m.hvac.units.push({ id: ident(r.a[0], 'รหัสพัดลม'), t: 'fan', name: r.txt[0] || `EF-${i + 1}`, text: '', at: ref(xy(r.a[1])), h: lv(r) + 2.4, ...r.F }));

  // ---------- สุขาภิบาล ----------
  const PIPES = pipes(m.raised, fl);
  each('Q', (r, i) => {
    const t = r.a[0]; if (!FIXTURE[t]) bad(`ไม่รู้จักสุขภัณฑ์/อุปกรณ์ "${t}" ใช้ได้: ${Object.keys(FIXTURE).join(' ')}`);
    const def = { septic: { d: 1.2, h: 1.6 }, tank: { d: 1.0, h: 1.6 }, pump: { w: 0.4, l: 0.6 }, box: { w: 0.4, l: 0.6 }, mh: { w: 0.4, l: 0.4 } }[t] || {};
    for (const p of r.a.slice(1).map(xy)) { const e = { id: `q${i + 1}_${m.sanitary.equipment.length}`, t, name: r.txt[0] || FIXTURE[t], at: ref(p), ...def, ...r.F }; for (const k of ['rot', 'd', 'h', 'w', 'l']) if (Number.isFinite(num(r.kv[k]))) e[k] = +r.kv[k]; m.sanitary.equipment.push(e); }
  });
  each('P', (r, i) => {
    const t = r.a[0]; if (!PIPES[t]) bad(`ชนิดท่อ "${t}" ต้องเป็น ${Object.keys(PIPES).join(' ')}`);
    const sz = (r.a[1] || '').replace(/(in|นิ้ว|'')$/i, '"').replace(/^(\d+)-(\d+\/\d+)/, '$1 $2'); if (!/^(Ø?[\d.]+|[\d ]*\d+\/\d+|\d+)"?$/.test(sz)) bad(`ขนาดท่อ "${r.a[1] ?? ''}" ต้องเป็นแบบ 3/4" หรือ 4"`);
    if (r.kv.up !== undefined) { const p = xy(r.a[2]), a = num(r.kv.from), b = need(num(r.kv.up), 'up'); m.sanitary.pipes.push({ id: `pi${i + 1}_v`, t, size: sz, pts: [ref(p), ref(p)], riser: [Number.isFinite(a) ? a : -0.2, b] }); return; } // ท่อดิ่งผ่านชั้น
    for (const [j, l] of runs(r.a.slice(2)).entries()) { if (l.length < 2) bad('ท่อต้องมีอย่างน้อย 2 จุด'); m.sanitary.pipes.push({ id: `pi${i + 1}_${j}`, t, size: sz, pts: l.map(ref), ...r.F }); }
  });
  const dr = of('DR')[0]?.a[0], drN = num(dr); if (Number.isFinite(drN)) PIPES.D.name += ` ลาด 1:${drN}`;

  // ---------- ผังบริเวณ ----------
  const R0 = [...m.roofs.map((r) => rectOf(m, r)), ...m.walls.map((w) => { const I = wallInfo(m, w); return boxOf([I.ax, I.ay], [I.bx, I.by]); })], ext = (f, k) => f(...R0.map((b) => b[k]), ...(R0.length ? [] : [0]));
  m.site = { x0: ext(Math.min, 'x0') - 2, x1: ext(Math.max, 'x1') + 2, y0: ext(Math.min, 'y0') - 3, y1: ext(Math.max, 'y1') + 2, north: 0, lat: 13.75, lon: 100.5 };
  each('SITE', (r) => { const [a, b] = r.a.map(xy); if (a && b) Object.assign(m.site, boxOf(a, b)); for (const k of ['north', 'lat', 'lon']) if (Number.isFinite(num(r.kv[k]))) m.site[k] = +r.kv[k]; if (r.kv.fence === 'open') m.site.fence = 'open'; });
  // สีจากภาพทัศนียภาพ: LOOK wall=#e8e2d6 int=#f4f0e8 roof=#3d4a5c
  each('LOOK', (r) => { const L = {}; for (const [k, f] of [['wall', 'wallExt'], ['int', 'wallInt'], ['roof', 'roof'], ...['trim', 'soffit', 'frame', 'door', 'accent', 'base', 'step', 'rail', 'canopy', 'under', 'case'].map((k) => [k, k])]) { const c = r.kv[k]; if (c === undefined) continue; if (/^#[0-9a-f]{6}$/i.test(c)) L[f] = c.toLowerCase(); else say(r.n, 'warn', `สี ${k}=${c} ต้องเป็นรหัสสี #rrggbb ข้ามสีนี้`); } if (r.kv.tile === 'flat') L.tile = 'flat'; if (r.kv.hood === 'none') L.hood = 'none'; if (Object.keys(L).length) m.look = { ...(m.look || {}), ...L }; });
  if (!of('SITE').some((r) => r.a.length > 1)) say(0, 'warn', 'ไม่มีแนวเขตที่ดิน (SITE) ใช้ขอบหลังคาบวก 2–3 ม. แทน');

  check(m, walls, say);
  const parts = Object.fromEntries(Object.keys(PART).map((p) => [p, rows.some((r) => KEY[r.k] === p)]));
  const skipped = issues.filter((x) => x.level === 'error').length;
  const fatal = !rows.some((r) => r.k === 'GX') || !rows.some((r) => r.k === 'GY') ? 'ต้องมีบรรทัด GX และ GY' : !m.walls.length ? 'ต้องมีผนัง (W) อย่างน้อย 1 บรรทัด' : '';
  const base = { lights, m, text, parts, notes, ask, issues, FOOTINGS, COLUMNS, BEAMS, SLABS, STEEL, PILE, BOQ, DEV, CIRCUITS, main, light, PIPES, OPENING_TYPES, rs, kings, fd, drN, hk, skipped };
  return { issues: issues.sort((a, b) => (a.level === b.level ? a.line - b.line : a.level === 'error' ? -1 : 1)), parts, ask, fatal, model: m, def: fatal ? null : definition(id, base) };
}

// ---------- ตรวจความสมเหตุสมผลของแปลน ----------
function check(m, walls, say) {
  const W = Object.values(walls), on = (p, w) => { const [a, b] = w.p, dx = b[0] - a[0], dy = b[1] - a[1], u = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy))); return Math.hypot(p[0] - a[0] - u * dx, p[1] - a[1] - u * dy) < 0.2; };
  for (const w of W) { const loose = w.p.filter((p) => !W.some((q) => q !== w && ((q.w.f || 1) === (w.w.f || 1) || q.w.top > 5) && on(p, q)) && !(m.upper && m.structure.posts.some((o) => { const c = pt(m, o.at); return Math.hypot(c[0] - p[0], c[1] - p[1]) < 0.3; }))); if (loose.length) say(w.n, 'warn', `ผนัง ${w.w.id} ปลาย ${loose.map((p) => p.map((v) => v.toFixed(2)).join(',')).join(' และ ')} ไม่ชนผนังอื่น`); }
  const R = m.rooms.map((r) => [r, r.poly.map((p) => pt(m, p))]);
  for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) {
    if ((R[i][0].f || 1) !== (R[j][0].f || 1)) continue;
    const [a, P] = R[i], [b, Q] = R[j], x0 = Math.max(Math.min(...P.map((p) => p[0])), Math.min(...Q.map((p) => p[0]))), x1 = Math.min(Math.max(...P.map((p) => p[0])), Math.max(...Q.map((p) => p[0]))), y0 = Math.max(Math.min(...P.map((p) => p[1])), Math.min(...Q.map((p) => p[1]))), y1 = Math.min(Math.max(...P.map((p) => p[1])), Math.max(...Q.map((p) => p[1])));
    if (x1 - x0 < 0.2 || y1 - y0 < 0.2) continue;
    let A = 0; const s = Math.max(0.1, Math.sqrt(((x1 - x0) * (y1 - y0)) / 2500)); for (let x = x0 + s / 2; x < x1; x += s) for (let y = y0 + s / 2; y < y1; y += s) if (inPoly(x, y, P, 0) && inPoly(x, y, Q, 0)) A += s * s;
    if (A > 0.4) say(0, 'warn', `${a.name} กับ ${b.name} ซ้อนกัน ${A.toFixed(1)} ตร.ม.`);
  }
  if (!m.rooms.length) say(0, 'warn', 'ยังไม่มีข้อมูลห้อง (R)');
  const gx = m.grids.x, gy = m.grids.y, sx = gx.at(-1).pos - gx[0].pos, sy = gy.at(-1).pos - gy[0].pos;
  if (sx > 60 || sy > 60) say(0, 'error', `บ้านกว้าง ${sx}×${sy} ม. ใหญ่ผิดปกติ ตรวจว่าใช้หน่วยเมตร`);
  else if (sx > 20 || sy > 18) say(0, 'warn', 'บ้านใหญ่กว่าราว 20×18 ม. แปลน 1:100 อาจล้นกระดาษ A3');
}

// ---------- โครงเหล็กหลังคาจากระนาบหลังคา ----------
function steelOf(m, { rs, kings, STEEL }) {
  const out = [], lift = (r, d) => d / Math.cos((r.pitch * Math.PI) / 180), z = (r, p, d = 0) => [...p, roofUnderside(m, r, ...p) + lift(r, d)];
  for (const t of m.structure.ties) { const h = t.top - STEEL[t.type].h / 2; out.push({ id: t.id, type: t.type, a: [...pt(m, t.a), h], b: [...pt(m, t.b), h] }); }
  const line = (type, r, ax, v, d) => { const i = ax === 'x' ? 0 : 1; for (const P of roofPolys(m, r)) { const u = []; P.forEach((a, k) => { const b = P[(k + 1) % P.length]; if ((a[i] > v) !== (b[i] > v)) u.push(a[1 - i] + ((b[1 - i] - a[1 - i]) * (v - a[i])) / (b[i] - a[i])); }); if (u.length < 2) continue; const lo = Math.min(...u), hi = Math.max(...u), q = (w) => (i ? [w, v] : [v, w]); if (hi - lo > 0.05) out.push({ type, roof: r.id, a: z(r, q(lo), d), b: z(r, q(hi), d) }); } };
  const step = (a, b, sp) => { const l = []; for (let v = a + 0.04; v < b - 0.1; v += sp) l.push(v); l.push(b - 0.04); return l; };
  for (const r of m.roofs) {
    const b = rectOf(m, r), al = r.rise[1], ac = al === 'x' ? 'y' : 'x'; // al = แกนที่ลาด
    const H = rs.raf ? STEEL[rs.raf.t].h : 0;
    if (rs.raf) for (const v of rs.raf.sp === 'grid' && rs.raf.only ? m.grids[ac].map((g) => g.pos).filter((p) => p > b[ac + 0] && p < b[ac + 1]) : rs.raf.sp === 'grid' ? [b[ac + 0] + 0.04, ...m.grids[ac].map((g) => g.pos).filter((p) => p > b[ac + 0] + 0.3 && p < b[ac + 1] - 0.3), b[ac + 1] - 0.04] : step(b[ac + 0], b[ac + 1], rs.raf.sp)) line(rs.raf.t, r, ac, v, H / 2);
    if (rs.pur && rs.pur.sp !== 'grid') { const up = r.rise[0] === '+', e = b[al + (up ? 0 : 1)], w = b[al + 1] - b[al + 0]; for (let d = 0.04; d < w; d += rs.pur.sp) line(rs.pur.t, r, al, e + (up ? d : -d), H + STEEL[rs.pur.t].h / 2); }
  }
  if (rs.ridge || rs.hip) for (const e of roofEdges(m)) {
    if (!e.to || e.r > e.to) continue;
    const r = m.roofs.find((q) => q.id === e.r), a = z(r, e.a), b = z(r, e.b), k = Math.abs(a[2] - b[2]) < 0.02 ? rs.ridge : rs.hip;
    if (k) { const d = STEEL[k.t].h / 2; out.push({ type: k.t, a: [a[0], a[1], a[2] + d], b: [b[0], b[1], b[2] + d] }); }
  }
  for (const k of kings) { const p = pt(m, k.at), hs = m.roofs.flatMap((r) => (roofPolys(m, r).some((P) => inPoly(...p, P)) ? [roofUnderside(m, r, ...p)] : [])); if (hs.length && Math.max(...hs) > k.from + 0.05) out.push({ type: k.type, a: [...p, k.from], b: [...p, Math.max(...hs)] }); }
  return out;
}

// ---------- ตารางของบ้านที่ส่วนอื่นของโปรแกรมใช้ ----------
function definition(id, b) {
  const { m, notes, ask, fd, PILE, SLABS, drN } = b, li = (p, none) => (notes[p]?.length ? notes[p].map((s) => `<li>${s}</li>`).join('') : none ? `<li>${none}</li>` : ''), NO = 'ไม่มีในข้อมูลที่นำเข้า ให้ดูแบบต้นฉบับ';
  const top = (q) => { const h = q.roofs.flatMap((r) => roofPolys(q, r).flat().map((p) => roofUnderside(q, r, ...p))); return h.length ? Math.max(...h) : undefined; };
  const free = (q, ax) => { // แนวตัดกลางบ้านที่ไม่ทับแนวผนัง
    const i = ax === 'x' ? 0 : 1, g = q.grids[ax], lo = g[0].pos, hi = g.at(-1).pos, W = q.walls.map((w) => [pt(q, w.a), pt(q, w.b)]).filter(([a, c]) => Math.abs(a[i] - c[i]) < 0.01).map(([a]) => a[i]);
    for (let d = 0; d < (hi - lo) / 2; d += 0.1) for (const s of [-1, 1]) { const v = (lo + hi) / 2 + s * d; if (W.every((w) => Math.abs(w - v) > 0.3)) return v; }
    return (lo + hi) / 2 + 0.01;
  };
  const eaves = (q) => [...new Set(q.roofs.map((r) => r.eaveH))].sort((a, c) => a - c), maxTop = top(m) ?? m.defaultWallTop;
  return {
    id, custom: true, text: b.text, parts: b.parts, ask: b.skipped ? [...ask, `มี ${b.skipped} รายการที่อ่านไม่ได้และไม่ได้ใส่ในโมเดล`] : ask, name: m.name, label: `${m.name} (${/^สร้างจากไอเดีย/.test(b.hk.src || '') ? 'จากไอเดีย' : 'นำเข้า'})`, structNo: b.hk.src || 'ที่นำเข้า',
    FOOTING_BOTTOM: num(fd.bottom) || -1, FOOTINGS: b.FOOTINGS, PILE, COLUMNS: b.COLUMNS, BEAMS: b.BEAMS, SLABS, STEEL: b.STEEL, ORIGINAL_BOQ: b.BOQ, DEVICES: b.DEV, CIRCUITS: b.CIRCUITS, PIPES: b.PIPES, OPENING_TYPES: b.OPENING_TYPES, FINISHES,
    lean: num(fd.lean) || 0.05, sand: num(fd.sand) || 0.05, lightCkt: b.light, lightCkts: b.lights.length ? b.lights : [b.light], outlets: b.CIRCUITS.map((c) => c[0]).filter((c) => c !== b.light && !b.lights.includes(c)), roofSteel: (q) => steelOf(q, b), noHvac: !m.hvac.units.length,
    drain: Number.isFinite(drN) ? { value: `1:${drN}`, ok: drN <= 200 } : null,
    cuts: (q) => ({ yA: free(q, 'y'), xB: free(q, 'x') }), viewTop: Math.max(5, maxTop + 0.9), views: { hero: [-0.7, 0.3, 0.9], back: [0.8, 0.34, -0.7], shade: [-0.6, 0.75, 0.75], frame: [-0.7, 0.28, 0.85] },
    levels: (q) => [['ระดับดินเดิม', 0], [q.upper ? 'ระดับพื้นชั้น 1' : 'ระดับพื้นภายใน', q.floorLevel], ...(q.upper || []).map((u) => [`ระดับพื้นชั้น ${u.f}`, u.level]), ...eaves(q).map((h, i, a) => [a.length > 1 ? `ระดับหลังอะเส ${i + 1}` : 'ระดับหลังอะเส', h]), ['ระดับหลังคาสูงสุด', top(q)]],
    main: b.main,
    notes: {
      materials: li('arch', NO), stair: '', roof: (a) => `<li>พื้นที่หลังคารวม ${a} ตร.ม.</li>${li('roof')}`, back: `กริด ${m.grids.y.at(-1).id}`, sRef: 'แบบขยายฐานรากในชุดแบบเดิม', steelPlan: 'แปลนเสา คาน และอะเส', levelsS04: (f) => `ภายใน +${f} · ส่วนอื่นตามข้อมูลที่นำเข้า`,
      struct: li('struct', NO), tie: Object.entries(b.STEEL).filter(([, s]) => s.draw === 'tie' || s.draw === 'post').map(([k, s]) => `<li>${k} = ${s.name}</li>`).join('') || `<li>${NO}</li>`, rafter: Object.entries(b.rs).map(([k, v]) => `<li>${{ raf: 'จันทัน', pur: 'แป', ridge: 'อกไก่', hip: 'ตะเฆ่' }[k]} ${v.t}${v.sp === 'grid' ? ' ทุกแนวกริด' : v.sp ? ` @${v.sp.toFixed(2)} ม.` : ''}</li>`).join('') || `<li>${NO}</li>`,
      elec: li('elec', NO), power: '', fixtures: [], sanAsk: '', san: li('san', NO), roofUnit: 'วัสดุมุงหลังคา', ask: '',
    },
    create: () => clone(m),
  };
}

// คูณพิกัดในแปลนทั้งหมดด้วย k (แปลนจากภาพที่ผิดมาตราส่วน) · ไม่แตะระดับ ความสูง ขนาดช่องเปิด และป้าย size=/area=
export function rescalePlan(text, k) {
  const f = (v) => String(+(+v * k).toFixed(2)), pt = /^(-?[\d.]+),(-?[\d.]+)$/, blk = { now: '' };
  return text.split('\n').map((line) => {
    const t = line.trim(); if (t.startsWith('=')) { blk.now = t.slice(1).trim().toUpperCase(); return line; }
    if (blk.now !== 'ARCH' && blk.now !== 'ROOF') return line;
    if (/^PN\s/.test(t)) return line.replace(/^(\s*PN\s+\S+\s+\S+\s+)(-?[\d.]+)(\s+)(-?[\d.]+)/, (_, p, a, s, b) => p + f(a) + s + f(b));
    const [body, ...c] = line.split('#'), q = body.split(/("[^"]*")/), key = body.trim().split(/\s+/)[0];
    const map = (s) => s.split(/(\s+)/).map((w) => {
      if (key === 'GX' || key === 'GY') return w.replace(/^([^=\s]+)=(-?[\d.]+)$/, (_, n, v) => `${n}=${f(v)}`);
      if (key === 'O') return w.replace(/@(-?[\d.]+)/, (_, v) => '@' + f(v));
      if (key === 'PN') return w; // แก้ทั้งบรรทัดด้านล่าง
      if (key === 'STAIR') return w.replace(/^(x0|x1|x|y|y0|y1)=(-?[\d.]+)$/, (_, n, v) => `${n}=${f(v)}`);
      if (/^(W|SITE|R|SB|RL|RF|FA)$/.test(key)) return w.replace(pt, (_, x, y) => `${f(x)},${f(y)}`);
      return w;
    }).join('');
    return [q.map((s, i) => (i % 2 ? s : map(s))).join(''), ...c].join('#');
  }).join('\n');
}
