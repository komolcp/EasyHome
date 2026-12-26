// สีบ้านตามหลัก 3 โทน: หลัก 60% (ผนัง) รอง 30% (หลังคา ขอบ วงกบ) เน้น 10% (ประตู ไม้ ระแนง ฝ้าชายคา)
// ทุกหลังในคลังได้ชุดสีและแผงระแนงหน้าบ้านจากที่นี่ เว้นหลังที่กำหนด LOOK มาในแบบเอง · ไม่แตะระยะและโครงสร้างในแบบ
import { wallInfo, wallTop, levelOf, inPoly, pt, onWall, OUTDOOR } from './model.js';

const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), hex = (v) => `#${v.map((x) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, '0')).join('')}`;
export const mix = (a, b, k) => { const p = rgb(a), q = rgb(b); return hex(p.map((x, i) => x + (q[i] - x) * k)); };
export const luma = (c) => { const [r, g, b] = rgb(c); return (r * 0.299 + g * 0.587 + b * 0.114) / 255; };

// ชื่อ, หลัก, รอง, เน้น
export const TONES = {
  teak: ['ขาวนวล เทาถ่าน ไม้สัก', '#f3f1ea', '#41464c', '#a9713f'],
  mono: ['ขาว ดำ ไม้อ่อน', '#f6f6f4', '#2b2e31', '#c69a66'],
  mustard: ['เทาอ่อน เทาเข้ม มัสตาร์ด', '#dfe1e1', '#4b5158', '#c29a50'],
  olive: ['ครีม น้ำตาลเข้ม เขียวมะกอก', '#efe7d8', '#5a4a40', '#7d8554'],
  navy: ['ขาว กรมท่า ส้มอิฐ', '#f5f4f0', '#2f3f55', '#bd6a45'],
  sand: ['ทราย น้ำตาลเทา ดินเผา', '#e8dfd0', '#6a5d53', '#a8664c'],
  sage: ['เขียวเสจ เทาเข้ม ไม้', '#d7ddd1', '#4a524e', '#b07a45'],
  teal: ['ขาว เทาฟ้า เขียวน้ำทะเล', '#f4f5f5', '#5b6b78', '#2f8583'],
};
const HERITAGE = /^smile0(6[2-9]|70)$/; // บ้านและตึกแถวอนุรักษ์: คงกระเบื้องลอนและไม่ติดระแนง
const LIGHT = /^(namjai|relief)/; // บ้านไม้และบ้านผู้ประสบภัย: เปลี่ยนเฉพาะสี

// สามสี → สีทุกส่วนของบ้าน
export function toneLook(main, second, accent, o = {}) {
  const [r, , b] = rgb(accent), warm = r - b > 45; // เน้นโทนไม้: ฝ้าชายคาเป็นไม้ด้วย · เน้นโทนอื่น: ฝ้าขาว
  const dark = luma(second) > 0.45 ? mix(second, '#1c1e20', 0.6) : second;
  return { wallExt: main, wallInt: mix(main, '#ffffff', 0.7), roof: second, trim: mix(dark, '#16181a', 0.25), soffit: warm ? mix(accent, '#ffffff', 0.12) : mix(main, '#ffffff', 0.5), frame: mix(dark, '#16181a', 0.45), door: accent, accent, rail: mix(dark, '#16181a', 0.45), canopy: mix(main, '#ffffff', 0.4), tile: 'flat', hood: 'none', ...o };
}
export const tonesOf = (L = {}) => [L.wallExt || '#e6dccb', L.roof || '#8a4b38', L.accent || L.door || '#a87443'];

// แผงระแนงหน้าบ้าน: ช่วงผนังทึบด้านหน้าที่อยู่หน้าสุดของแต่ละชั้น กว้าง 0.9–2.4 ม. ชิดประตูหรือหน้าต่าง
export function frontPanels(m) {
  const out = [];
  for (const f of [1, ...(m.upper || []).map((u) => u.f)]) {
    let best = null; const fl = levelOf(m, f), rooms = m.rooms.filter((r) => (r.f || 1) === f && !OUTDOOR.test(r.name)).map((r) => r.poly.map((p) => pt(m, p)));
    for (const w of m.walls) {
      if ((w.f || 1) !== f || w.kind !== 'ext' || w.base || w.fin === 'siding' || w.skin?.length) continue;
      const I = wallInfo(m, w); if (Math.abs(I.uy) > 0.05 || I.L < 0.9) continue;
      const cut = m.openings.filter((o) => o.wall === w.id).map((o) => [o.at - 0.12, o.at + o.w + 0.12]).sort((a, b) => a[0] - b[0]), free = []; let u = 0;
      for (const [a, b] of [...cut, [I.L, I.L]]) { if (a - u > 0.9) free.push([u, a, u > 0, b > a]); u = Math.max(u, b); }
      for (let [a, b, l, r] of free) {
        if (b - a > 2.4) { if (l) b = a + 1.8; else if (r) a = b - 1.8; else { const c = (a + b) / 2; a = c - 0.9; b = c + 0.9; } }
        const c = (a + b) / 2, side = [0.3, -0.3].map((n) => onWall(I, c, n)).sort((p, q) => p[1] - q[1]); // จุดหน้าและหลังผนัง
        if (rooms.some((P) => inPoly(...side[0], P, 0)) || !rooms.some((P) => inPoly(...side[1], P, 0)) || wallTop(m, w, I.ax + I.ux * c, I.ay) < fl + 2.1) continue;
        const s = -I.ay * 1.2 + Math.min(1.8, b - a) + (l || r ? 0.6 : 0); if (!best || s > best.s) best = { s, w, a, b };
      }
    }
    if (best) out.push({ w: best.w, skin: { u0: +best.a.toFixed(2), u1: +best.b.toFixed(2), ...(f === 1 && !m.raised ? { h0: 0.05 } : {}), k: 'slat', c: 'accent' } });
  }
  return out;
}
// ให้หน้าตาทันสมัยกับแบบที่ไม่ได้กำหนดสีเอง
export function modernize(m, id, ids, own) {
  if (m.look && Object.keys(m.look).length) return m;
  const k = Object.keys(TONES), n = Math.max(0, ids.indexOf(id)) % k.length, old = HERITAGE.test(id), t = old ? ['', '#efe6d6', '#5e4636', '#8a5630'] : TONES[k[n]];
  m.look = toneLook(t[1], t[2], t[3], old ? { tile: 'wave' } : {});
  if (!old && !own && !LIGHT.test(id)) for (const p of frontPanels(m)) p.w.skin = [p.skin];
  return m;
}
