// แผงข้อมูลเสาที่เลือก เส้นบอกระยะรอบต้นในแปลน และข้อมูลเส้นบอกระยะใน 3 มิติ
import { fmt } from './model.js';
import { LIMIT, sizeText } from './coledit.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const lv = (v) => `${v < 0 ? '−' : '+'}${fmt(Math.abs(v))}`, NAME = { stub: 'ตอม่อ', under: 'เสาใต้ถุน', col: 'เสา', plant: 'เสาตั้งบนคาน' };
export const columnName = (I) => (I.p ? `${NAME[I.role]} ${I.p.type}` : I.kind === 'wood' ? 'เสาไม้' : 'เสาเหล็ก');

export function columnPanel(I, A, scope) {
  const T = I.T, num = (k, label, v, step, min, max) => `<label class="f"><span>${label}</span><input type="number" data-col="${k}" value="${+(+v).toFixed(3)}" step="${step}" min="${min}" max="${max}"></label>`;
  const opt = (l, v, f = (x) => x) => [...new Set([...l, v])].sort((a, b) => a - b).map((x) => `<option value="${x}" ${x === v ? 'selected' : ''}>${f(x)}</option>`).join('');
  const L = A.load, pct = L ? Math.round(L.ratio * 100) : 0, side = (d) => `<tr><th>${d.label}</th><td>${d.col ? `<button class="link" data-pick="post:${d.col.id}">${esc(d.col.type)}</button><b>${fmt(d.col.cc)}</b> <small>ช่องว่าง ${fmt(d.col.clear)}</small>` : '–'}</td><td>${d.wall ? `<b>${fmt(d.wall.clear)}</b>` : '–'}</td><td>${d.col?.beam ? `${esc(d.col.beam.type)} <small>ลึก ${fmt(d.col.beam.h)}</small>` : '–'}</td></tr>`;
  const V = [['หัวเสา', I.top], ...I.beams.filter((b) => b.top > I.floor + 0.5 && b.top <= I.top + 0.6).slice(0, 2).map((b) => [`ท้องคาน ${esc(b.type)}`, b.top - b.h]), [`พื้นชั้น ${I.f}`, I.floor], [I.p && I.p.base === undefined ? 'ใต้ฐานราก' : 'โคนเสา', I.base]].filter((a, i, l) => l.findIndex((q) => q[0] === a[0] && Math.abs(q[1] - a[1]) < 0.005) === i).sort((a, b) => b[1] - a[1]);
  return `<h3>${esc(columnName(I))} <small>x ${fmt(I.x)}, y ${fmt(I.y)} ม.${I.own ? ' · แก้แล้ว' : ''}</small></h3>
  ${I.stack.length > 1 ? `<div class="col-stack" role="group" aria-label="ช่วงเสาในแนวเดียวกัน">${I.stack.map((s) => `<button data-pick="post:${s.id}" ${s.id === I.id ? 'class="on" aria-pressed="true"' : ''}>${esc(s.name)} <small>${lv(s.base)} ถึง ${lv(s.top)}</small></button>`).join('')}</div>` : ''}
  ${num('height', 'ความสูง (ม.)', I.height, 0.05, ...LIMIT.height)}
  ${num('top', 'ระดับหัวเสา (ม.)', I.top, 0.05, -2, 20)}
  ${I.p?.base !== undefined ? num('base', 'ระดับโคนเสา (ม.)', I.p.base, 0.05, -2, 20) : ''}
  ${num('b', 'กว้าง แกน x (ม.)', I.b, 0.05, ...LIMIT.size)}
  ${num('h', 'ลึก แกน y (ม.)', I.h, 0.05, ...LIMIT.size)}
  ${T ? `<label class="f"><span>เหล็กยืน</span><span class="col-2"><select data-col="n" aria-label="จำนวนเหล็กยืน">${opt([4, 6, 8, 10, 12, 16], T.bars[0])}</select><select data-col="d" aria-label="ขนาดเหล็กยืน">${opt([12, 16, 20, 25], T.bars[1], (x) => `DB${x}`)}</select></span></label>
  <label class="f"><span>ปลอก, ระยะ (ม.)</span><span class="col-2"><select data-col="sd" aria-label="ขนาดเหล็กปลอก">${opt([6, 9], T.stir[0], (x) => `RB${x}`)}</select><input type="number" data-col="ss" aria-label="ระยะปลอก (ม.)" value="${T.stir[1]}" step="0.025" min="0.05" max="0.4"></span></label>` : ''}
  <label class="f"><span>ใช้การแก้กับ</span><select data-col="scope"><option value="one">เฉพาะต้นนี้</option>${I.same.length > 1 ? `<option value="type" ${scope === 'type' ? 'selected' : ''}>ทุกต้นที่เหมือนกัน (${I.same.length} ต้น)</option>` : ''}</select></label>
  <p class="note">ความสูงวัดจาก${I.p && I.p.base === undefined ? (I.role === 'stub' ? 'ใต้ฐานราก' : 'หลังตอม่อ') : 'โคนเสา'} ${lv(I.lo)} ม.${I.clear !== null ? ` · พื้นถึงใต้คาน ${fmt(I.clear)} ม.` : ''}</p>
  ${L ? `<div class="col-load ${L.level}"><span><i style="width:${Math.min(100, pct)}%"></i></span><b>${pct}%</b><small>รับ ${(L.N / 1000).toFixed(1)} จาก ${(L.seg.cap.P / 1000).toFixed(1)} ตัน</small></div>` : ''}
  <h4>คำแนะนำ</h4>${A.list.length ? A.list.map((q, i) => `<div class="chk ${q.level === 'info' ? '' : q.level}">${esc(q.text)}${q.fix ? `<button class="col-fix" data-colfix="${i}">${esc(q.fix.label)}</button>` : ''}</div>`).join('') : '<p class="chk ok">ขนาดและระยะอยู่ในเกณฑ์เบื้องต้น</p>'}
  <h4>ระยะรอบต้น (ม.)</h4><table class="col-t"><tr><th></th><th>เสาถัดไป ศูนย์ถึงศูนย์</th><th>ถึงผิวผนัง</th><th>คาน</th></tr>${I.dirs.map(side).join('')}</table>
  <p class="note">ห่างกริด ${I.grid.map((g) => `${esc(g.id)} ${g.d > 0 ? '+' : g.d < 0 ? '−' : ''}${fmt(Math.abs(g.d))}`).join(' · ')}${I.host?.op ? ` · ช่องเปิดใกล้สุด ${esc(I.host.op.tag)} ${fmt(I.host.op.d)}` : ''}${I.foot ? ` · ฐานราก ${esc(I.foot.f.type)} ${fmt(I.foot.F.w)}×${fmt(I.foot.F.d)}` : ''}</p>
  <h4>ระดับ (ม.)</h4><table class="col-t">${V.map(([n, v]) => `<tr><th>${n}</th><td>${lv(v)}</td></tr>`).join('')}</table>
  ${I.p ? '<p class="note">กำลังคิดแรงอัดตามแกนเบื้องต้น ไม่รวมลมและแผ่นดินไหว ขนาดที่แก้ต้องให้วิศวกรรับรอง</p>' : ''}
  <div class="row">${I.own ? '<button data-act="colReset">คืนค่าเดิมของต้นนี้</button>' : ''}<button data-act="desel">ยกเลิกการเลือก</button></div>`;
}
// ค่าจากช่องที่แก้ -> patch ของ editColumn
export function columnPatch(I, key, value) {
  const v = parseFloat(value); if (!Number.isFinite(v)) return null; const T = I.T;
  if (key === 'n') return { bars: [v, T.bars[1]] }; if (key === 'd') return { bars: [T.bars[0], v] };
  if (key === 'sd') return { stir: [v, T.stir[1]] }; if (key === 'ss') return { stir: [T.stir[0], v] };
  return ['height', 'top', 'base', 'b', 'h'].includes(key) ? { [key]: v } : null;
}
export function patchText(I, q) {
  const l = []; if (q.height !== undefined) l.push(`ความสูง ${fmt(I.height)} → ${fmt(q.height)} ม.`); if (q.top !== undefined) l.push(`หัวเสา ${lv(I.top)} → ${lv(q.top)}`); if (q.base !== undefined) l.push(`โคนเสา ${lv(I.base)} → ${lv(q.base)}`);
  if (I.T && ['b', 'h', 'bars', 'stir'].some((k) => q[k] !== undefined)) l.push(`${sizeText(I.T)} → ${sizeText({ ...I.T, ...q })}`); else if (q.b !== undefined || q.h !== undefined) l.push(`ขนาด ${fmt(I.b)}×${fmt(I.h)} → ${fmt(q.b ?? I.b)}×${fmt(q.h ?? I.h)} ม.`);
  return l.join(' · ');
}
// ระยะในแปลน: เสาถัดไปวัดศูนย์ถึงศูนย์ ผนังวัดจากผิวเสาถึงผิวผนัง
export function columnDims(I) {
  const D = [], P = (d, r) => (d.ax === 'x' ? [I.x + d.s * r, I.y] : [I.x, I.y + d.s * r]), half = (d) => (d.ax === 'x' ? I.b : I.h) / 2;
  for (const d of I.dirs) { if (d.col) D.push({ key: '', a: P(d, 0), b: P(d, d.col.cc), v: d.col.cc, off: 0 }); if (d.wall && !(d.col && d.col.clear < d.wall.clear)) D.push({ key: '', a: P(d, half(d)), b: P(d, half(d) + d.wall.clear), v: d.wall.clear, off: d.col ? 0.2 : 0 }); }
  return D;
}
export function columnGuide(I) {
  const z = Math.min(I.top - 0.1, Math.max(I.floor + 1.1, I.lo + 0.3)), L = [], P = (d, r, h) => (d.ax === 'x' ? [I.x + d.s * r, I.y, h] : [I.x, I.y + d.s * r, h]), half = (d) => (d.ax === 'x' ? I.b : I.h) / 2;
  for (const d of I.dirs) { if (d.col) L.push({ a: P(d, half(d), z), b: P(d, d.col.cc, z), text: fmt(d.col.cc) }); if (d.wall && !(d.col && d.col.clear < d.wall.clear)) L.push({ a: P(d, half(d), z - 0.45), b: P(d, half(d) + d.wall.clear, z - 0.45), text: `ผนัง ${fmt(d.wall.clear)}`, soft: true }); }
  const x = I.x + I.b / 2 + 0.18; L.push({ a: [x, I.y, I.lo], b: [x, I.y, I.top], text: `สูง ${fmt(I.height)}`, tick: true });
  return { box: { x: I.x, y: I.y, b: I.b, h: I.h, lo: I.base, hi: I.top }, lines: L };
}
