// เขียนไฟล์ Excel 97–2003 (.xls, BIFF8) พร้อมสูตร รูปแบบเซลล์ และการตั้งหน้ากระดาษ โดยไม่ใช้ไลบรารี
// makeXLS([{ name, cols:[ความกว้างตัวอักษร], rows:[[เซลล์...]], heights:{แถว:พอยต์}, merges:[[r0,c0,r1,c1]], freeze:แถว, landscape }]) → Blob
// เซลล์ = ข้อความ | ตัวเลข | null | { v: ค่า, f: 'สูตร', s: 'ชื่อรูปแบบ' } · สูตรรองรับ + - * / ( ) SUM ROUND และอ้างข้ามแผ่น 'ชื่อ'!A1

const FONT = 'TH Sarabun New';
// ---------- รูปแบบเซลล์ ----------
const STYLES = {
  text: {}, wrap: { wrap: 1 }, title: { bold: 1, size: 18, al: 2 }, bold: { bold: 1 }, note: { size: 13, color: 23 }, notewrap: { size: 13, color: 23, wrap: 1 },
  head: { bold: 1, al: 2, fill: 31, box: 1, wrap: 1 }, cell: { box: 1, wrap: 1 }, center: { box: 1, al: 2 }, num: { box: 1, fmt: 4 }, qty: { box: 1, fmt: 4 },
  input: { box: 1, fmt: 4, fill: 26 }, est: { box: 1, fmt: 4, fill: 47 }, f4: { box: 1, fmt: 164, fill: 26 }, group: { bold: 1, box: 1, fill: 41 }, groupnum: { bold: 1, box: 1, fill: 41, fmt: 4 },
  total: { bold: 1, box: 1, fill: 43 }, totalnum: { bold: 1, box: 1, fill: 43, fmt: 4 }, bad: { box: 1, wrap: 1, color: 10 }, warn: { box: 1, wrap: 1, color: 53 }, good: { box: 1, wrap: 1, color: 17 },
};
const NAMES = Object.keys(STYLES);

// ---------- ตัวเขียนไบต์ ----------
class Buf {
  constructor() { this.a = []; }
  u8(...v) { for (const x of v) this.a.push(x & 255); return this; }
  u16(...v) { for (const x of v) this.a.push(x & 255, (x >> 8) & 255); return this; }
  u32(...v) { for (const x of v) this.a.push(x & 255, (x >>> 8) & 255, (x >>> 16) & 255, (x >>> 24) & 255); return this; }
  f64(v) { this.a.push(...new Uint8Array(new Float64Array([v]).buffer)); return this; }
  bytes(b) { for (const x of b) this.a.push(x); return this; }
  // ข้อความ UTF-16: จำนวนตัวอักษร (1 หรือ 2 ไบต์) + ธง 1
  str(s, n = 2) { n === 1 ? this.u8(s.length) : this.u16(s.length); this.u8(1); for (let i = 0; i < s.length; i++) this.u16(s.charCodeAt(i)); return this; }
  rec(id, body) { const b = body instanceof Buf ? body.a : body || []; if (b.length > 8224) throw new Error('ข้อความในเซลล์ยาวเกินไป'); return this.u16(id, b.length).bytes(b); }
}
const B = () => new Buf();

// ---------- สูตร ----------
const colNo = (s) => [...s].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1;
export const colName = (c) => (c > 25 ? String.fromCharCode(64 + Math.floor(c / 26)) : '') + String.fromCharCode(65 + (c % 26));
function parse(src) {
  const T = src.match(/'[^']+'!|\$?[A-Z]{1,2}\$?\d+|[A-Z]+(?=\()|\d+\.?\d*|[-+*/(),:]/g) || []; let i = 0;
  if (T.join('') !== src.replace(/\s+/g, '')) throw new Error('สูตรไม่รองรับ: ' + src);
  const ref = (s) => { const m = s.match(/^\$?([A-Z]+)\$?(\d+)$/); return m && { c: colNo(m[1]), r: m[2] - 1 }; };
  const need = (t) => { if (T[i++] !== t) throw new Error('สูตรผิด: ' + src); };
  function atom() {
    const t = T[i++];
    if (t === '(') { const e = sum(); need(')'); return { t: 'par', a: e }; }
    if (t === '-') return { t: 'neg', a: atom() };
    if (/^\d/.test(t)) return { t: 'num', v: +t };
    if (/^[A-Z]+$/.test(t) && T[i] === '(') { i++; const args = [sum()]; while (T[i] === ',') { i++; args.push(sum()); } need(')'); return { t: 'fn', n: t, args }; }
    let sh = null, u = t; if (t?.endsWith('!')) { sh = t.slice(1, -2); u = T[i++]; }
    const a = ref(u || ''); if (!a) throw new Error('สูตรผิด: ' + src);
    if (T[i] === ':') { i++; return { t: 'area', sh, a, b: ref(T[i++]) }; }
    return { t: 'ref', sh, a };
  }
  const bin = (sub, ops) => () => { let l = sub(); while (ops.includes(T[i])) { const o = T[i++]; l = { t: 'bin', o, l, r: sub() }; } return l; };
  const mul = bin(atom, ['*', '/']), sum = bin(mul, ['+', '-']);
  const e = sum(); if (i !== T.length) throw new Error('สูตรผิด: ' + src);
  return e;
}
function tokens(e, sheetNo, out, cls = 'v') {
  if (e.t === 'num') Number.isInteger(e.v) && e.v < 65536 ? out.u8(0x1e).u16(e.v) : out.u8(0x1f).f64(e.v);
  else if (e.t === 'ref') e.sh ? out.u8(cls === 'r' ? 0x3a : 0x5a).u16(sheetNo(e.sh), e.a.r, e.a.c | 0xc000) : out.u8(cls === 'r' ? 0x24 : 0x44).u16(e.a.r, e.a.c | 0xc000);
  else if (e.t === 'area') e.sh ? out.u8(0x3b).u16(sheetNo(e.sh), e.a.r, e.b.r, e.a.c | 0xc000, e.b.c | 0xc000) : out.u8(0x25).u16(e.a.r, e.b.r, e.a.c | 0xc000, e.b.c | 0xc000);
  else if (e.t === 'par') { tokens(e.a, sheetNo, out); out.u8(0x15); }
  else if (e.t === 'neg') { tokens(e.a, sheetNo, out); out.u8(0x13); }
  else if (e.t === 'bin') { tokens(e.l, sheetNo, out); tokens(e.r, sheetNo, out); out.u8({ '+': 3, '-': 4, '*': 5, '/': 6 }[e.o]); }
  else if (e.n === 'SUM') { e.args.forEach((a) => tokens(a, sheetNo, out, 'r')); out.u8(0x42, e.args.length).u16(4); }
  else if (e.n === 'ROUND') { e.args.forEach((a) => tokens(a, sheetNo, out)); out.u8(0x41).u16(27); }
  else throw new Error('ฟังก์ชันไม่รองรับ: ' + e.n);
  return out;
}

// ---------- สมุดงาน ----------
function workbook(sheets) {
  const no = (n) => { const i = sheets.findIndex((s) => s.name === n); if (i < 0) throw new Error('ไม่พบแผ่น ' + n); return i; };
  // คำนวณผลของสูตรไว้ในไฟล์ โปรแกรมที่ไม่คำนวณใหม่จะเห็นค่าด้วย
  const cellAt = (si, r, c) => sheets[si].rows[r]?.[c];
  const value = (si, r, c, seen = 0) => { const x = cellAt(si, r, c); if (x && typeof x === 'object') { if (!x.f) return x.v; if (seen > 60) throw new Error('สูตรวนซ้ำ'); return (x.v ??= run(x.ast ??= parse(x.f), si, seen + 1)); } return x; };
  const N = (v) => (typeof v === 'number' ? v : 0);
  function run(e, si, k) {
    if (e.t === 'num') return e.v;
    if (e.t === 'ref') return N(value(e.sh ? no(e.sh) : si, e.a.r, e.a.c, k));
    if (e.t === 'par') return run(e.a, si, k);
    if (e.t === 'neg') return -run(e.a, si, k);
    if (e.t === 'bin') { const a = run(e.l, si, k), b = run(e.r, si, k); return e.o === '+' ? a + b : e.o === '-' ? a - b : e.o === '*' ? a * b : a / b; }
    if (e.n === 'ROUND') { const p = 10 ** run(e.args[1], si, k), v = run(e.args[0], si, k) * p; return (Math.sign(v) * Math.round(Math.abs(v) + 1e-9)) / p; }
    let s = 0; for (const a of e.args) { if (a.t !== 'area') { s += run(a, si, k); continue; } const q = a.sh ? no(a.sh) : si; for (let r = a.a.r; r <= a.b.r; r++) for (let c = a.a.c; c <= a.b.c; c++) s += N(value(q, r, c, k)); } return s;
  }
  const bof = (t) => B().u16(0x0600, t, 0x0dbb, 0x07cc).u32(0x41, 6);
  const subs = sheets.map((S, si) => {
    const o = B().rec(0x809, bof(0x10)), nr = S.rows.length, nc = Math.max(1, ...S.rows.map((r) => r.length));
    o.rec(0x225, B().u16(0, 420)).rec(0x81, B().u16(0x05c1)); // แถวสูง 21 พอยต์ · ย่อให้พอดีความกว้างกระดาษ
    o.rec(0x14, []).rec(0x15, B().str(`&L${S.name}&Rหน้า &P / &N`)).rec(0x83, B().u16(1)).rec(0x84, B().u16(0));
    for (const [id, v] of [[0x26, 0.5], [0x27, 0.4], [0x28, 0.5], [0x29, 0.6]]) o.rec(id, B().f64(v));
    o.rec(0xa1, B().u16(9, 100, 1, 1, 0, S.landscape ? 0 : 2, 300, 300).f64(0.3).f64(0.3).u16(1)).rec(0x55, B().u16(9));
    (S.cols || []).forEach((w, c) => o.rec(0x7d, B().u16(c, c, Math.round(w * 256), 15, 0, 0)));
    o.rec(0x200, B().u32(0, nr).u16(0, nc, 0));
    S.rows.forEach((row, r) => { const h = S.heights?.[r]; if (h) o.rec(0x208, B().u16(r, 0, row.length, Math.round(h * 20), 0, 0).u32(0x00000140 | (15 << 16))); });
    S.rows.forEach((row, r) => row.forEach((x, c) => {
      if (x === null || x === undefined) return;
      const cell = typeof x === 'object' ? x : { v: x }, xf = 15 + Math.max(0, NAMES.indexOf(cell.s || 'text')), h = B().u16(r, c, xf), v = value(si, r, c);
      if (cell.f) { const t = tokens(cell.ast, no, B()).a; o.rec(0x06, h.f64(Number.isFinite(v) ? v : 0).u16(0).u32(0).u16(t.length).bytes(t)); }
      else if (typeof v === 'number' && Number.isFinite(v)) o.rec(0x203, h.f64(v));
      else if (v === undefined || v === null || v === '') o.rec(0x201, h);
      else o.rec(0x204, h.str(String(v).slice(0, 4000)));
    }));
    o.rec(0x23e, B().u16(0x00b6 | (S.freeze ? 0x108 : 0) | (si ? 0 : 0x600), 0, 0, 64, 0, 0, 0).u32(0)); // เฉพาะแผ่นแรกที่ถูกเลือก
    if (S.freeze) o.rec(0x41, B().u16(0, S.freeze, S.freeze, 0).u8(2, 0));
    const M = S.merges || []; for (let i = 0; i < M.length; i += 1000) { const g = M.slice(i, i + 1000), b = B().u16(g.length); g.forEach(([r0, c0, r1, c1]) => b.u16(r0, r1, c0, c1)); o.rec(0xe5, b); }
    return o.rec(0x0a, []).a;
  });
  const styles = Object.values(STYLES), fonts = [{}, {}, {}, {}], fontOf = styles.map((s) => { fonts.push(s); return fonts.length; }); // ดัชนีฟอนต์ 4 ไม่มีจริง
  const globals = (pos) => {
    const o = B().rec(0x809, bof(5)).rec(0x42, B().u16(1200)).rec(0x3d, B().u16(0, 0, 24000, 12000, 0x38, 0, 0, 1, 600)).rec(0x22, B().u16(0));
    for (const f of fonts) o.rec(0x31, B().u16((f.size || 15) * 20, 0, f.color || 0x7fff, f.bold ? 700 : 400, 0).u8(0, 0, 222, 0).str(FONT, 1));
    o.rec(0x41e, B().u16(164).str('0.0000'));
    for (let i = 0; i < 15; i++) o.rec(0xe0, B().u16(0, 0, 0xfff5).u8(0x20, 0, 0, 0).u32(0, 0).u16(0x20c0));
    styles.forEach((s, i) => { const l = s.box ? 1 : 0; o.rec(0xe0, B().u16(fontOf[i], s.fmt || 0, 1).u8((s.al || 0) | (s.wrap ? 8 : 0) | (1 << 4), 0, 0, 0xfc).u32(l * 0x1111 | (l ? (23 << 16) | (23 << 23) : 0), (l ? 23 | (23 << 7) : 0) | (s.fill ? 1 << 26 : 0)).u16(s.fill ? s.fill | (65 << 7) : 0x20c0)); });
    o.rec(0x293, B().u16(0x8000).u8(0, 255));
    sheets.forEach((s, i) => o.rec(0x85, B().u32(pos[i]).u8(0, 0).str(s.name, 1)));
    o.rec(0x1ae, B().u16(sheets.length, 0x0401));
    const ex = B().u16(sheets.length); sheets.forEach((_, i) => ex.u16(0, i, i)); o.rec(0x17, ex);
    return o.rec(0x0a, []).a;
  };
  let at = globals(sheets.map(() => 0)).length; const pos = subs.map((s) => { const p = at; at += s.length; return p; });
  return Uint8Array.from([globals(pos), ...subs].flatMap((a) => a));
}

// ---------- กล่องไฟล์ OLE2 ----------
function container(stream) {
  const S = 512, n = Math.max(8, Math.ceil(stream.length / S)); let fat = 1; while (Math.ceil((n + 1 + fat) / 128) > fat) fat++;
  if (fat > 109) throw new Error('ไฟล์ใหญ่เกินไป');
  const out = new Uint8Array(S * (1 + n + 1 + fat)), V = new DataView(out.buffer), w16 = (p, v) => V.setUint16(p, v, true), w32 = (p, v) => V.setUint32(p, v >>> 0, true);
  out.set([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
  w16(24, 0x3e); w16(26, 3); w16(28, 0xfffe); w16(30, 9); w16(32, 6); w32(44, fat); w32(48, n); w32(56, 4096); w32(60, -2); w32(64, 0); w32(68, -2); w32(72, 0);
  for (let i = 0; i < 109; i++) w32(76 + i * 4, i < fat ? n + 1 + i : -1);
  out.set(stream, S);
  const dir = S * (1 + n);
  const entry = (i, name, type, child, start, size) => { const p = dir + i * 128; [...name].forEach((c, k) => w16(p + k * 2, c.charCodeAt(0))); w16(p + 64, name ? (name.length + 1) * 2 : 0); out[p + 66] = type; out[p + 67] = 1; w32(p + 68, -1); w32(p + 72, -1); w32(p + 76, child); w32(p + 116, start); w32(p + 120, size); };
  entry(0, 'Root Entry', 5, 1, -2, 0); entry(1, 'Workbook', 2, -1, 0, n * S); entry(2, '', 0, -1, 0, 0); entry(3, '', 0, -1, 0, 0);
  const F = S * (n + 2); for (let i = 0; i < fat * 128; i++) w32(F + i * 4, i < n - 1 ? i + 1 : i === n - 1 || i === n ? -2 : i <= n + fat ? -3 : -1);
  return out;
}
export const makeXLS = (sheets) => new Blob([container(workbook(sheets))], { type: 'application/vnd.ms-excel' });
