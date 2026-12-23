// Mini BIM: หน้าออกแบบสไตล์ Revit อย่างง่าย · โหมดออกแบบ (ผนัง เสา ประตู หน้าต่าง พื้น) และโหมดตกแต่ง (สี ลาย คิ้ว บัว)
import { icon, paintIcons } from '../icons.js';
import { BimView } from './view.js';
import * as B from './model.js';
import { HOUSES, registerBuiltins, registerCustom, normalize } from '../catalog.js';

const $ = (id) => document.getElementById(id);
paintIcons();
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const f2 = (v) => (+v).toFixed(2);
const STORE = 'easyhome.bim.projects', CUR = 'easyhome.bim.current';

registerBuiltins();
try { for (const [id, text] of Object.entries(JSON.parse(localStorage.getItem('home_project.custom')) || {})) try { registerCustom(id, text); } catch { /* ข้ามแบบที่เสีย */ } } catch { /* ไม่มีแบบนำเข้า */ }

const S = {
  m: null, pid: null, sel: null, mode: 'design', tool: 'select', is2D: false, lv: 0, undo: [], redo: [], draw: null, drag: null,
  p: structuredClone(B.DEF),
  paint: { color: '#e9dcc4', pattern: 'plain', size: 0.3, grout: '#cfc9bf', scope: 'side' },
};
const view = new BimView($('vp'), $('labels'));

// ---------- โครงการ (เก็บในเบราว์เซอร์) ----------
const projects = () => { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; } };
function save() {
  const all = projects();
  all[S.pid] = { name: S.m.name, t: Date.now(), model: S.m };
  try { localStorage.setItem(STORE, JSON.stringify(all)); localStorage.setItem(CUR, S.pid); $('saved').textContent = 'บันทึกแล้ว ' + new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }); }
  catch { $('saved').textContent = '⚠ ที่เก็บในเบราว์เซอร์เต็ม ให้ส่งออกไฟล์ไว้'; }
}
function open(m, pid = 'p' + Date.now().toString(36)) {
  S.m = m; S.pid = pid; S.sel = null; S.undo = []; S.redo = []; S.draw = null; S.lv = 0;
  $('pname').value = m.name;
  levels(); refresh(true); view.fit(); save();
}
function snapshot() { S.undo.push(JSON.stringify(S.m)); if (S.undo.length > 100) S.undo.shift(); S.redo = []; }
function act(fn) { snapshot(); fn(); B.fitOpenings(S.m); save(); refresh(true); }
function undo(dir) {
  const [from, to] = dir < 0 ? [S.undo, S.redo] : [S.redo, S.undo];
  if (!from.length) return toast(dir < 0 ? 'ไม่มีอะไรให้เลิกทำ' : 'ไม่มีอะไรให้ทำซ้ำ');
  to.push(JSON.stringify(S.m)); S.m = JSON.parse(from.pop());
  if (S.sel && !B.byId(S.m, S.sel)) S.sel = null;
  save(); levels(); refresh(true);
}

// ---------- ชั้น ----------
const lvZ = () => S.m.levels[S.lv]?.z ?? 0;
const nextZ = () => S.m.levels.map((l) => l.z).filter((z) => z > lvZ() + 0.5).sort((a, b) => a - b)[0];
function levels() {
  S.m.levels.sort((a, b) => a.z - b.z);
  $('level').innerHTML = S.m.levels.map((l, i) => `<option value="${i}">${esc(l.name)} (+${f2(l.z)})</option>`).join('');
  $('level').value = S.lv;
}
$('level').onchange = () => { S.lv = +$('level').value; view.set2D(S.is2D, lvZ()); refresh(); };
$('addLevel').onclick = () => {
  const top = Math.max(...S.m.levels.map((l) => l.z)), h = Math.max(3, ...S.m.walls.filter((w) => Math.abs(w.z - top) < 0.5).map((w) => w.h));
  const z = +prompt('ระดับพื้นชั้นใหม่ (เมตร จาก ±0.00)', f2(top + h)); if (!Number.isFinite(z)) return;
  act(() => S.m.levels.push({ name: 'ชั้น ' + (S.m.levels.length + 1), z }));
  levels(); S.lv = S.m.levels.findIndex((l) => l.z === z); $('level').value = S.lv; view.set2D(S.is2D, lvZ()); refresh();
};

// ---------- แสดงผล ----------
function refresh(props = false) {
  view.build(S.m, { sel: S.sel, levelZ: lvZ(), nextZ: nextZ() });
  const w = S.sel && S.m.walls.find((q) => q.id === S.sel);
  view.setHandles(w && S.mode === 'design' ? [[1, w.x1, w.y1], [2, w.x2, w.y2]] : [], w?.z ?? 0);
  renderBoq();
  if (props) renderProps();
  $('undo').disabled = !S.undo.length; $('redo').disabled = !S.redo.length;
}
let rafPending = false;
const refreshSoon = () => { if (rafPending) return; rafPending = true; requestAnimationFrame(() => { rafPending = false; refresh(); }); };

function renderBoq() {
  const q = B.boq(S.m), n = (v, d = 2) => (+v).toLocaleString('th-TH', { minimumFractionDigits: d, maximumFractionDigits: d });
  const row = (a, b, u = '') => `<tr><td>${a}</td><td class="num">${b}</td><td>${u}</td></tr>`;
  const trimRows = [['บัวเชิงผนัง', q.trims.base], ['บัวฝ้า / คิ้วบน', q.trims.top], ['คิ้วคาดผนัง', q.trims.rail], ['คิ้วรอบช่องเปิด', q.trims.frame]].filter(([, v]) => v > 0);
  $('boq').innerHTML = `
    <table class="boq">
      <tr class="h"><th colspan="3">ผนัง (${S.m.walls.length} ผืน)</th></tr>
      ${row('ความยาวรวม', n(q.wallL), 'ม.')}
      ${row('พื้นที่ผนังเต็ม', n(q.gross), 'ตร.ม.')}
      ${row('หักช่องเปิด', '−' + n(q.open), 'ตร.ม.')}
      <tr class="key"><td>พื้นที่ผนังสุทธิ</td><td class="num">${n(q.net)}</td><td>ตร.ม.</td></tr>
      ${row('อิฐมวลเบา (8.33 ก้อน/ตร.ม. +5%)', n(q.blocks, 0), 'ก้อน')}
      <tr class="h"><th colspan="3">เสา คสล. (${q.columns.length} ต้น)</th></tr>
      <tr class="key"><td>ปริมาตรคอนกรีตเสา</td><td class="num">${n(q.colVol, 3)}</td><td>ลบ.ม.</td></tr>
      ${row('ไม้แบบเสา', n(q.colForm), 'ตร.ม.')}
      <tr class="h"><th colspan="3">ช่องเปิดและพื้น</th></tr>
      ${row('ประตู / หน้าต่าง', `${q.doors} / ${q.windows}`, 'ชุด')}
      ${row('พื้นที่ห้องรวม', n(q.floorArea), 'ตร.ม.')}
      ${q.floors.filter((f) => f.tiles).map((f) => row(`กระเบื้อง ${esc(f.name)}`, n(f.tiles, 0), 'แผ่น')).join('')}
      ${trimRows.length ? `<tr class="h"><th colspan="3">คิ้ว / บัว</th></tr>${trimRows.map(([a, v]) => row(a, n(v), 'ม.')).join('')}` : ''}
      ${q.fins.length ? `<tr class="h"><th colspan="3">วัสดุผิว (ตามด้านที่ตกแต่ง)</th></tr>${q.fins.map((e) => row(`<i class="sw" style="background:${e.f.color}"></i>${e.where}: ${esc(e.label.replace(/ #\w+$/, ''))}`, n(e.area), 'ตร.ม.')).join('')}` : ''}
    </table>
    ${S.sel && B.kindOf(S.m, S.sel) === 'wall' ? (() => { const r = q.walls.find((x) => x.id === S.sel); return `<p class="note">ผนัง ${esc(S.sel)}: ยาว ${n(r.L)} × สูง ${n(r.h)} = ${n(r.gross)} − ช่องเปิด ${n(r.open)} = <b>${n(r.net)} ตร.ม.</b></p>`; })() : ''}
    <p class="note">คิดตามแนวศูนย์กลางผนัง ใช้ประมาณการเบื้องต้น ก่อนสั่งของให้วัดหน้างานจริง</p>`;
}

// ---------- แผงคุณสมบัติ ----------
const num = (k, label, v, step = 0.05, min = 0) => `<label class="fld"><span>${label}</span><input type="number" data-k="${k}" value="${f2(v)}" step="${step}" min="${min}"></label>`;
function renderProps() {
  const el = $('props'), id = S.sel, k = id && B.kindOf(S.m, id), e = id && B.byId(S.m, id);
  if (!e) { el.innerHTML = `<h3>คุณสมบัติ</h3><p class="muted">คลิกชิ้นงานเพื่อดูและแก้ขนาด · ${S.m.walls.length} ผนัง · ${S.m.columns.length} เสา · ${S.m.openings.length} ช่องเปิด · ${S.m.floors.length} พื้น</p>${S.m.source ? `<p class="muted">ต้นแบบ: ${esc(S.m.source)}</p>` : ''}`; return; }
  let h = `<h3>${B.KIND[k]} <code>${esc(id)}</code></h3>`;
  if (k === 'wall') {
    h += num('len', 'ยาว (ม.)', B.wallLen(e), 0.05, 0.1) + num('t', 'หนา (ม.)', e.t, 0.01, 0.05) + num('h', 'สูง (ม.)', e.h, 0.05, 0.3) + num('z', 'ระดับฐาน (ม.)', e.z, 0.05, -5);
    h += `<div class="sub">คิ้ว / บัว ของผนังนี้</div><div class="chk">${[['base', 'บัวเชิงผนัง'], ['top', 'บัวฝ้า/คิ้วบน'], ['rail', 'คิ้วคาดผนัง 0.90 ม.']].map(([q, l]) => `<label><input type="checkbox" data-trim="${q}" ${e.trim?.[q] ? 'checked' : ''}> ${l}</label>`).join('')}</div>`;
    h += `<div class="sub">ผิวผนัง</div><p class="muted">ด้าน ก: ${finTxt(e.a)}<br>ด้าน ข: ${finTxt(e.b)}</p><button data-do="flip">สลับทิศผนัง</button> <button data-do="split">แบ่งครึ่งผนัง</button>`;
  } else if (k === 'column') {
    h += num('w', 'กว้าง (ม.)', e.w, 0.05, 0.1) + num('d', 'ลึก (ม.)', e.d, 0.05, 0.1) + num('h', 'สูง (ม.)', e.h, 0.05, 0.3) + num('x', 'ตำแหน่ง x', e.x, 0.05, -999) + num('y', 'ตำแหน่ง y', e.y, 0.05, -999) + num('z', 'ระดับฐาน', e.z, 0.05, -5);
    h += `<p class="muted">คอนกรีต ${(e.w * e.d * e.h).toFixed(3)} ลบ.ม.</p>`;
  } else if (k === 'opening') {
    h += `<label class="fld"><span>ชนิด</span><select data-k="kind"><option value="door" ${e.kind === 'door' ? 'selected' : ''}>ประตู</option><option value="window" ${e.kind !== 'door' ? 'selected' : ''}>หน้าต่าง</option></select></label>`;
    h += num('w', 'กว้าง (ม.)', e.w, 0.05, 0.3) + num('h', 'สูง (ม.)', e.h, 0.05, 0.2) + num('sill', 'ระดับธรณี (ม.)', e.sill) + num('at', 'ห่างต้นผนัง (ม.)', e.at);
    h += `<label class="fld"><span>สีวงกบ/บาน</span><input type="color" data-k="color" value="${e.color}"></label><div class="chk"><label><input type="checkbox" data-k="trim" ${e.trim ? 'checked' : ''}> คิ้วรอบช่องเปิด</label></div>`;
  } else if (k === 'floor') {
    h += `<label class="fld"><span>ชื่อห้อง</span><input data-k="name" value="${esc(e.name)}"></label>` + num('z', 'ระดับพื้น (ม.)', e.z, 0.05, -5);
    h += `<p class="muted">พื้นที่ ${B.boq({ ...B.blank(), floors: [e] }).floorArea.toFixed(2)} ตร.ม. · ผิว: ${finTxt(e.fin)}</p>`;
  }
  h += `<div class="row"><button data-do="dup">⧉ คัดลอก</button><button data-do="del" class="danger">🗑 ลบ</button></div>`;
  el.innerHTML = h;
}
const finTxt = (f) => `<i class="sw" style="background:${f.color}"></i>${B.PATTERNS[f.pattern]}${f.pattern === 'plain' ? '' : ' ' + Math.round(f.size * 100) + ' ซม.'}`;
let editing = false;
$('props').addEventListener('focusin', () => { editing = false; });
$('props').addEventListener('input', (ev) => {
  const t = ev.target, e = B.byId(S.m, S.sel); if (!e || !t.dataset.k) return;
  if (!editing) { snapshot(); editing = true; }
  const k = t.dataset.k, v = t.type === 'number' ? parseFloat(t.value) : t.type === 'checkbox' ? t.checked : t.value;
  if (t.type === 'number' && !Number.isFinite(v)) return;
  if (k === 'len') { const F = B.wallFrame(e); if (v < 0.1) return; e.x2 = B.r3(e.x1 + F.ux * v); e.y2 = B.r3(e.y1 + F.uy * v); }
  else e[k] = t.type === 'number' ? B.r3(v) : v;
  B.fitOpenings(S.m); save(); refreshSoon();
});
$('props').addEventListener('change', (ev) => {
  const t = ev.target, e = B.byId(S.m, S.sel); if (!e) return;
  if (t.dataset.trim) act(() => { e.trim = { ...e.trim, [t.dataset.trim]: t.checked }; });
  else { editing = false; renderProps(); }
});
$('props').addEventListener('click', (ev) => {
  const d = ev.target.closest('[data-do]')?.dataset.do, e = B.byId(S.m, S.sel); if (!d || !e) return;
  const k = B.kindOf(S.m, e.id);
  if (d === 'del') act(() => { B.removeEl(S.m, e.id); S.sel = null; });
  else if (d === 'dup') act(() => {
    const c = structuredClone(e); c.id = B.newId(S.m, e.id.replace(/[\d_]+$/, '') || 'x');
    if (k === 'wall') { for (const q of ['x1', 'x2']) c[q] += 1; for (const q of ['y1', 'y2']) c[q] -= 1; S.m.walls.push(c); }
    else if (k === 'column') { c.x += 1; S.m.columns.push(c); }
    else if (k === 'opening') { c.at = Math.min(c.at + c.w + 0.3, B.wallLen(S.m.walls.find((w) => w.id === c.wall)) - c.w); S.m.openings.push(c); }
    else { c.pts = c.pts.map(([x, y]) => [x + 1, y - 1]); S.m.floors.push(c); }
    S.sel = c.id;
  });
  else if (d === 'flip') act(() => { [e.x1, e.y1, e.x2, e.y2] = [e.x2, e.y2, e.x1, e.y1]; [e.a, e.b] = [e.b, e.a]; const L = B.wallLen(e); for (const o of S.m.openings) if (o.wall === e.id) o.at = B.r3(L - o.at - o.w); });
  else if (d === 'split') act(() => {
    const L = B.wallLen(e), mx = B.r3((e.x1 + e.x2) / 2), my = B.r3((e.y1 + e.y2) / 2), n = { ...structuredClone(e), id: B.newId(S.m, 'w'), x1: mx, y1: my };
    e.x2 = mx; e.y2 = my; S.m.walls.push(n);
    for (const o of S.m.openings) if (o.wall === e.id && o.at + o.w / 2 > L / 2) { o.wall = n.id; o.at = B.r3(o.at - L / 2); }
  });
});

// ---------- แถบเครื่องมือ ----------
const TOOLS = {
  design: [['select', 'select', 'เลือก/ลาก', 'V'], ['wall', 'wall', 'ผนัง', 'W'], ['column', 'column', 'เสา', 'C'], ['door', 'door', 'ประตู', 'D'], ['window', 'window', 'หน้าต่าง', 'N'], ['floor', 'floor', 'พื้นห้อง', 'F'], ['erase', 'cut', 'ลบ', 'X']],
  decor: [['paint', 'brush', 'ทาสี/ปูลาย', 'P'], ['eyedrop', 'dropper', 'ดูดผิว', 'I'], ['select', 'select', 'เลือก', 'V']],
};
const HINT = {
  select: 'คลิกชิ้นงานเพื่อเลือก ลากเพื่อย้าย · จุดส้มที่ปลายผนังลากเพื่อยืด · ลากพื้นที่ว่างเพื่อหมุน/เลื่อนมุมมอง',
  wall: 'คลิกจุดเริ่ม แล้วคลิกต่อไปเรื่อย ๆ · ดับเบิลคลิก หรือ Esc เพื่อจบ · กำหนด "ยาว" เพื่อล็อกความยาว · ใกล้แนวตั้ง/นอนจะดูดเข้าแนวให้',
  column: 'คลิกตำแหน่งที่จะลงเสา (ดูดเข้าปลายผนังและมุมห้อง)',
  door: 'คลิกบนผนังเพื่อใส่ประตู', window: 'คลิกบนผนังเพื่อใส่หน้าต่าง',
  floor: 'คลิกมุมแรก แล้วคลิกมุมตรงข้ามของพื้นห้อง',
  erase: 'คลิกชิ้นงานที่จะลบ (ลบผนัง ช่องเปิดบนผนังหายด้วย)',
  paint: 'คลิกผนัง (ด้านที่คลิก) พื้น เสา หรือคิ้ว เพื่อทาสี/ปูลายที่เลือก',
  eyedrop: 'คลิกผิวที่ต้องการ แล้วนำไปทาที่อื่น',
};
const PARAMS = {
  wall: [['t', 'หนา'], ['len', 'ยาว (0=ตามเมาส์)'], ['h', 'สูง']],
  column: [['w', 'กว้าง'], ['d', 'ลึก'], ['h', 'สูง']],
  door: [['w', 'กว้าง'], ['h', 'สูง'], ['sill', 'ธรณี']],
  window: [['w', 'กว้าง'], ['h', 'สูง'], ['sill', 'ธรณี']],
};
function renderTools() {
  $('tools').innerHTML = TOOLS[S.mode].map(([k, ic, l, key]) => `<button data-tool="${k}" class="${S.tool === k ? 'on' : ''}" title="${l} (${key})">${icon(ic)}${l}</button>`).join('');
  const P = PARAMS[S.tool];
  $('params').innerHTML = S.mode === 'design' && P ? P.map(([k, l]) => `<label>${l} <input type="number" step="0.05" min="0" data-p="${k}" value="${f2(S.p[S.tool][k])}"></label>`).join('<b>×</b>') : '';
  $('paramGrp').hidden = !$('params').innerHTML; $('toolsCap').textContent = S.mode === 'design' ? 'สร้าง' : 'ตกแต่ง';
  $('decor').hidden = S.mode !== 'decor';
  $('hint').textContent = HINT[S.tool] || '';
  view.dom.style.cursor = S.tool === 'select' ? 'default' : 'crosshair';
}
$('tools').onclick = (e) => { const b = e.target.closest('[data-tool]'); if (b) setTool(b.dataset.tool); };
$('params').oninput = (e) => { const k = e.target.dataset.p, v = parseFloat(e.target.value); if (k && Number.isFinite(v)) S.p[S.tool][k] = v; };
function fileTab(on) { $('filePanel').hidden = !on; $('toolPanel').hidden = on; $('tabFile').setAttribute('aria-expanded', on); }
$('tabFile').onclick = () => fileTab($('filePanel').hidden);
function setTool(t) { S.tool = t; S.draw = null; view.clearGhost(); renderTools(); }
for (const b of document.querySelectorAll('[data-mode]')) b.onclick = () => {
  fileTab(false); if (S.mode === b.dataset.mode) return;
  S.mode = b.dataset.mode; document.querySelectorAll('[data-mode]').forEach((q) => q.classList.toggle('on', q === b));
  setTool(S.mode === 'decor' ? 'paint' : 'select'); refresh(true);
};
for (const b of document.querySelectorAll('[data-view]')) b.onclick = () => set2D(b.dataset.view === '2d');
function set2D(on) {
  S.is2D = on; document.querySelectorAll('[data-view]').forEach((q) => q.classList.toggle('on', (q.dataset.view === '2d') === on));
  view.set2D(on, lvZ()); refresh(); view.fit();
}

// ---------- การดูดจุด ----------
function snapPt(p, from) {
  const tol = Math.max(0.08, 10 * view.mpp(p.x, p.y, lvZ()));
  let best = null, bd = tol;
  const cand = [...S.m.walls.filter((w) => Math.abs(w.z - lvZ()) < 0.5).flatMap((w) => [[w.x1, w.y1], [w.x2, w.y2]]), ...S.m.columns.map((c) => [c.x, c.y])];
  for (const [x, y] of cand) { const d = Math.hypot(x - p.x, y - p.y); if (d < bd) { bd = d; best = { x, y, snap: true }; } }
  if (best) return best;
  let q = { x: Math.round(p.x / 0.05) * 0.05, y: Math.round(p.y / 0.05) * 0.05 };
  if (from) { // ดูดเข้าแนวตั้งฉากเมื่อเอียงไม่เกิน 6 องศา
    const dx = q.x - from.x, dy = q.y - from.y, a = Math.abs(Math.atan2(dy, dx) * 180 / Math.PI) % 90;
    if (a < 6 || a > 84) { if (Math.abs(dx) > Math.abs(dy)) q.y = from.y; else q.x = from.x; }
    const L = S.p.wall.len;
    if (S.tool === 'wall' && L > 0) { const l = Math.hypot(q.x - from.x, q.y - from.y) || 1; q = { x: from.x + ((q.x - from.x) / l) * L, y: from.y + ((q.y - from.y) / l) * L }; }
  }
  return { x: B.r3(q.x), y: B.r3(q.y) };
}
function wallNear(p) {
  let best = null, bd = 0.6;
  for (const w of S.m.walls) {
    if (Math.abs(w.z - lvZ()) > 0.5) continue;
    const { u, d, F } = B.onWallAt(w, p.x, p.y);
    if (u < 0 || u > F.L) continue;
    if (Math.abs(d) - w.t / 2 < bd) { bd = Math.abs(d) - w.t / 2; best = { w, u }; }
  }
  return best;
}
const ground = (e) => view.groundAt(e, lvZ());
const hitWallOpening = (e) => { const h = view.pick(e); if (h?.object.userData.k === 'wall' || h?.object.userData.k === 'opening') { const w = S.m.walls.find((q) => q.id === (h.object.userData.k === 'wall' ? h.object.userData.id : S.m.openings.find((o) => o.id === h.object.userData.id)?.wall)); if (w) return { w, u: B.onWallAt(w, h.point.x, -h.point.z).u }; } return null; };

// ---------- เมาส์ ----------
view.onDown = (e) => {
  if (e.button !== 0) return;
  const p = ground(e), lift = () => view.setControlsEnabled(false);
  const T = S.tool, z = lvZ();
  if (T === 'select') {
    const hh = view.handles?.length && view.pick(e, view.handles);
    if (hh) { lift(); snapshot(); S.drag = { handle: hh.object.userData.handle, id: S.sel }; return; }
    const h = view.pick(e);
    if (!h) { if (S.sel) { S.sel = null; refresh(true); } return; }
    lift();
    const id = h.object.userData.id; if (S.sel !== id) { S.sel = id; refresh(true); }
    if (S.mode === 'design' && p) { snapshot(); S.drag = { id, p, orig: structuredClone(B.byId(S.m, id)), moved: false }; }
    return;
  }
  lift();
  if (T === 'wall') {
    if (!p) return;
    const q = snapPt(p, S.draw);
    if (!S.draw) { S.draw = q; return; }
    if (Math.hypot(q.x - S.draw.x, q.y - S.draw.y) < 0.05) return;
    const start = S.draw;
    act(() => { S.sel = B.addWall(S.m, start, q, S.p.wall, z).id; });
    const closed = S.m.walls.some((w) => w.id !== S.sel && Math.abs(w.z - z) < 0.5 && Math.hypot(w.x1 - q.x, w.y1 - q.y) < 0.01);
    S.draw = closed ? null : q; if (closed) { view.clearGhost(); toast('ปิดรูปผนังครบรอบแล้ว'); }
  } else if (T === 'column') {
    if (!p) return; const q = snapPt(p);
    act(() => { const c = { id: B.newId(S.m, 'c'), x: q.x, y: q.y, ...S.p.column, z, fin: B.COL_FIN() }; S.m.columns.push(c); S.sel = c.id; });
  } else if (T === 'door' || T === 'window') {
    const hit = hitWallOpening(e) || (p && wallNear(p));
    if (!hit) return toast('คลิกบนผนัง');
    act(() => { S.sel = B.addOpening(S.m, hit.w, T, hit.u, S.p[T]).id; });
  } else if (T === 'floor') {
    if (!p) return; const q = snapPt(p);
    if (!S.draw) { S.draw = q; return; }
    const a = S.draw; S.draw = null; view.clearGhost();
    if (Math.abs(q.x - a.x) < 0.2 || Math.abs(q.y - a.y) < 0.2) return;
    act(() => { const f = { id: B.newId(S.m, 'f'), name: 'ห้อง ' + (S.m.floors.length + 1), z, pts: [[a.x, a.y], [q.x, a.y], [q.x, q.y], [a.x, q.y]], fin: B.FLOOR_FIN() }; S.m.floors.push(f); S.sel = f.id; });
  } else if (T === 'erase') {
    const h = view.pick(e); if (!h) return;
    act(() => { B.removeEl(S.m, h.object.userData.id); if (!B.byId(S.m, S.sel)) S.sel = null; });
  } else if (T === 'paint') paint(e);
  else if (T === 'eyedrop') eyedrop(e);
};
view.dom.addEventListener('pointermove', (e) => {
  const p = ground(e); if (!p) return;
  $('coords').textContent = `x ${f2(p.x)} · y ${f2(p.y)} ม.`;
  const z = lvZ(), T = S.tool;
  if (S.drag) return dragMove(p);
  if (T === 'wall' && S.draw) { const q = snapPt(p, S.draw); view.ghostWall(S.draw, q, S.p.wall.t, S.p.wall.h, z); }
  else if (T === 'wall') { const q = snapPt(p); view.ghostBox(q.x, q.y, 0.18, 0.18, 0.05, z); }
  else if (T === 'column') { const q = snapPt(p); view.ghostBox(q.x, q.y, S.p.column.w, S.p.column.d, S.p.column.h, z); }
  else if (T === 'floor') { const q = snapPt(p); if (S.draw) view.ghostRect(S.draw, q, z); else view.ghostBox(q.x, q.y, 0.18, 0.18, 0.05, z, 0, '#1f6f5c'); }
  else if (T === 'door' || T === 'window') {
    const hit = wallNear(p); if (!hit) return view.clearGhost();
    const { w, u } = hit, F = B.wallFrame(w), P = S.p[T], W = Math.min(P.w, F.L), c = Math.max(W / 2, Math.min(F.L - W / 2, u));
    view.ghostBox(w.x1 + F.ux * c, w.y1 + F.uy * c, W, w.t + 0.06, P.h, w.z + P.sill, Math.atan2(F.uy, F.ux), T === 'door' ? '#b5651d' : '#2f9fd0');
  }
});
function dragMove(p) {
  const d = S.drag, e = B.byId(S.m, d.id); if (!e) return;
  if (d.handle) {
    const other = d.handle === 1 ? { x: e.x2, y: e.y2 } : { x: e.x1, y: e.y1 }, q = snapPt(p, other), [kx, ky] = d.handle === 1 ? ['x1', 'y1'] : ['x2', 'y2'];
    if (!d.join) d.join = S.m.walls.flatMap((w) => (w === e ? [] : [['x1', 'y1'], ['x2', 'y2']].filter(([a, b]) => Math.hypot(w[a] - e[kx], w[b] - e[ky]) < 0.01).map((k) => [w, ...k])));
    e[kx] = q.x; e[ky] = q.y;
    for (const [w, a, b] of d.join) { w[a] = q.x; w[b] = q.y; } // ผนังที่ต่อกันยืดตาม
  } else {
    const k = B.kindOf(S.m, d.id), o = d.orig;
    let dx = Math.round((p.x - d.p.x) / 0.05) * 0.05, dy = Math.round((p.y - d.p.y) / 0.05) * 0.05;
    if (!d.moved && Math.hypot(dx, dy) < 0.05) return;
    d.moved = true;
    if (k === 'wall') { e.x1 = B.r3(o.x1 + dx); e.y1 = B.r3(o.y1 + dy); e.x2 = B.r3(o.x2 + dx); e.y2 = B.r3(o.y2 + dy); }
    else if (k === 'column') { const q = snapPt({ x: o.x + dx, y: o.y + dy }); e.x = q.x; e.y = q.y; }
    else if (k === 'floor') e.pts = o.pts.map(([x, y]) => [B.r3(x + dx), B.r3(y + dy)]);
    else if (k === 'opening') { const w = S.m.walls.find((q) => q.id === e.wall), F = B.wallFrame(w); e.at = B.r3(Math.max(0, Math.min(F.L - e.w, o.at + Math.round((dx * F.ux + dy * F.uy) / 0.05) * 0.05))); }
  }
  refreshSoon();
}
addEventListener('pointerup', () => {
  if (S.drag) { if (S.drag.moved === false) S.undo.pop(); S.drag = null; B.fitOpenings(S.m); save(); refresh(true); }
  view.setControlsEnabled(true);
});
view.dom.addEventListener('dblclick', () => { if (S.tool === 'wall') { S.draw = null; view.clearGhost(); } });
addEventListener('keydown', (e) => {
  if (e.target.matches('input, select, textarea')) return;
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); undo(-1); }
  else if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); undo(1); }
  else if (k === 'escape') { if (S.draw) { S.draw = null; view.clearGhost(); } else if (S.tool !== 'select' && S.tool !== 'paint') setTool(S.mode === 'decor' ? 'paint' : 'select'); else { S.sel = null; refresh(true); } }
  else if ((k === 'delete' || k === 'backspace') && S.sel) act(() => { B.removeEl(S.m, S.sel); S.sel = null; });
  else if (!e.ctrlKey && !e.metaKey && !e.altKey) { const t = TOOLS[S.mode].find((q) => q[3].toLowerCase() === k); if (t) setTool(t[0]); }
});

// ---------- โหมดตกแต่ง ----------
const SWATCH = ['#ffffff', '#f3f0ea', '#e9dcc4', '#d8c3a5', '#c9a27e', '#a0522d', '#8a5a35', '#5b3a29', '#e6e2d3', '#cfd8dc', '#9fb7c9', '#5d7b93', '#2f4858', '#b5c99a', '#718355', '#f2c6b4', '#e07a5f', '#3d405b', '#9e9e9e', '#4a4a4a'];
function renderDecor() {
  const P = S.paint;
  $('swatches').innerHTML = SWATCH.map((c) => `<button class="swb ${c === P.color ? 'on' : ''}" data-c="${c}" style="background:${c}" title="${c}"></button>`).join('');
  $('pColor').value = P.color; $('pPattern').value = P.pattern; $('pSize').value = P.size; $('pGrout').value = P.grout; $('pScope').value = P.scope;
  $('pSize').disabled = $('pGrout').disabled = P.pattern === 'plain';
  $('pPrev').style.background = P.color;
  $('pPrev').textContent = B.PATTERNS[P.pattern] + (P.pattern === 'plain' ? '' : ` ${Math.round(P.size * 100)} ซม.`);
}
$('pPattern').innerHTML = Object.entries(B.PATTERNS).map(([k, l]) => `<option value="${k}">${l}</option>`).join('');
$('pSize').innerHTML = B.SIZES.map((s) => `<option value="${s}">${Math.round(s * 100)} ซม.</option>`).join('');
$('swatches').onclick = (e) => { const c = e.target.dataset.c; if (c) { S.paint.color = c; renderDecor(); if (S.tool !== 'paint') setTool('paint'); } };
for (const [id, k, f] of [['pColor', 'color', String], ['pPattern', 'pattern', String], ['pSize', 'size', Number], ['pGrout', 'grout', String], ['pScope', 'scope', String]]) $(id).oninput = () => { S.paint[k] = f($(id).value); renderDecor(); };
const curFin = () => B.fin(S.paint.color, S.paint.pattern, S.paint.size, S.paint.grout);
function paint(e) {
  const h = view.pick(e); if (!h) return;
  const ud = h.object.userData, el = B.byId(S.m, ud.id);
  act(() => {
    if (ud.trim) { S.m.trimColor = S.paint.color; return; }
    if (ud.k === 'opening') { el.color = S.paint.color; return; }
    if (ud.k === 'wall') {
      const W = S.paint.scope === 'room' ? wallsAround(el, h) : [el], side = h.face?.materialIndex === 4 ? 'b' : h.face?.materialIndex === 5 ? 'a' : null;
      for (const w of W) { if (S.paint.scope === 'both' || !side) { w.a = curFin(); w.b = curFin(); } else if (w === el) w[side] = curFin(); else w[sideToward(w, h.point)] = curFin(); }
      return;
    }
    if (ud.k === 'column' || ud.k === 'floor') el.fin = curFin();
  });
}
// ผนังทุกผืนรอบห้องที่คลิก: หาพื้นห้องที่จุดคลิกอยู่ แล้วทาด้านที่หันเข้าห้อง
function wallsAround(w, h) {
  const F = B.wallFrame(w), side = h.face?.materialIndex === 5 ? 1 : -1, px = -h.point.z, pxl = h.point.x;
  const probe = [pxl + F.nx * side * 0.3, px + F.ny * side * 0.3];
  const fl = S.m.floors.find((f) => Math.abs(f.z - w.z) < 1 && inPoly(probe, f.pts));
  if (!fl) { toast('ไม่พบพื้นห้องตรงนี้ ทาเฉพาะผนังที่คลิก'); return [w]; }
  return S.m.walls.filter((q) => Math.abs(q.z - w.z) < 0.5 && fl.pts.some((a, i) => { const b = fl.pts[(i + 1) % fl.pts.length]; return segOn(q, a, b); }));
}
function sideToward(w, point) { const F = B.wallFrame(w), mx = (w.x1 + w.x2) / 2, my = (w.y1 + w.y2) / 2, fl = S.m.floors.find((f) => inPoly([mx + F.nx * 0.3, my + F.ny * 0.3], f.pts)); return fl ? 'a' : 'b'; }
const segOn = (w, a, b) => { const d = (x, y) => Math.abs((x - a[0]) * (b[1] - a[1]) - (y - a[1]) * (b[0] - a[0])) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1); return d(w.x1, w.y1) < w.t && d(w.x2, w.y2) < w.t; };
function inPoly([x, y], pts) { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; }
function eyedrop(e) {
  const h = view.pick(e); if (!h) return;
  const ud = h.object.userData, el = B.byId(S.m, ud.id);
  const f = ud.k === 'wall' ? (h.face?.materialIndex === 4 ? el.b : el.a) : el?.fin || (el?.color && B.fin(el.color));
  if (!f) return;
  Object.assign(S.paint, { color: f.color, pattern: f.pattern || 'plain', size: f.size || 0.3, grout: f.grout || '#cfc9bf' });
  renderDecor(); setTool('paint'); toast('ได้ผิวแล้ว คลิกที่อื่นเพื่อทา');
}
// คิ้ว/บัวทั้งหลัง
$('trimApply').onclick = () => {
  const set = Object.fromEntries(['base', 'top', 'rail'].map((k) => [k, $('t_' + k).checked])), only = $('trimScope').value === 'sel', w = S.sel && S.m.walls.find((q) => q.id === S.sel);
  if (only && !w) return toast('เลือกผนังก่อน (เครื่องมือ "เลือก")');
  act(() => { for (const q of only ? [w] : S.m.walls.filter((q) => Math.abs(q.z - lvZ()) < 0.5)) q.trim = set; if ($('t_frame').checked || !only) for (const o of S.m.openings) if (!only || o.wall === w.id) o.trim = $('t_frame').checked; S.m.trimColor = $('trimColor').value; });
};
$('trimColor').oninput = () => { S.m.trimColor = $('trimColor').value; save(); refreshSoon(); };
const THEMES = {
  'โมเดิร์นขาว': { wall: B.fin('#f4f4f1'), floor: B.fin('#e9e6df', 'tile', 0.6, '#d3cec5'), wet: B.fin('#dfe5e8', 'tile', 0.3, '#ffffff'), col: B.fin('#f4f4f1'), trim: '#ffffff', door: '#d9d4cc', t: { base: true, top: true } },
  'ไทยร่วมสมัย': { wall: B.fin('#efe3cc'), floor: B.fin('#a8743f', 'wood', 0.15), wet: B.fin('#d9cbb3', 'tile', 0.3, '#f5efe5'), col: B.fin('#8a5a35', 'wood', 0.1), trim: '#6b4226', door: '#6b4226', t: { base: true, top: true, rail: true } },
  'ลอฟต์ อิฐเปลือย': { wall: B.fin('#a65d3f', 'brick', 0.2, '#d8cfc2'), floor: B.fin('#9a9a95'), wet: B.fin('#5f6b70', 'tile', 0.3, '#3a3a3a'), col: B.fin('#7b7b78'), trim: '#3a3a3a', door: '#2f2f2f', t: {} },
  'นอร์ดิก': { wall: B.fin('#f1ede6'), floor: B.fin('#d8bf98', 'wood', 0.18), wet: B.fin('#e8eef0', 'diamond', 0.2, '#ffffff'), col: B.fin('#f1ede6'), trim: '#ffffff', door: '#ffffff', t: { base: true } },
  'รีสอร์ตหินธรรมชาติ': { wall: B.fin('#c9b79c', 'stone', 0.4, '#8e8270'), floor: B.fin('#b98d5b', 'wood', 0.2), wet: B.fin('#9c9182', 'stone', 0.3, '#6d6457'), col: B.fin('#6e5a45', 'wood', 0.1), trim: '#4e3b2a', door: '#4e3b2a', t: { top: true } },
};
$('themes').innerHTML = Object.keys(THEMES).map((k) => `<button data-theme="${k}">${k}</button>`).join('');
$('themes').onclick = (e) => {
  const T = THEMES[e.target.dataset.theme]; if (!T) return;
  act(() => {
    for (const w of S.m.walls) { w.a = { ...T.wall }; w.b = { ...T.wall }; w.trim = { ...T.t }; }
    for (const f of S.m.floors) f.fin = { ...(/น้ำ|ส้วม|ซัก|wc/i.test(f.name) ? T.wet : T.floor) };
    for (const c of S.m.columns) c.fin = { ...T.col };
    for (const o of S.m.openings) if (o.kind === 'door') o.color = T.door;
    S.m.trimColor = T.trim; $('trimColor').value = T.trim;
  });
  toast('ใช้ชุดตกแต่ง ' + e.target.dataset.theme + ' แล้ว (เลิกทำได้ด้วย Ctrl+Z)');
};

// ---------- เริ่มงาน / เปิด / บันทึก ----------
function houseList() {
  const out = [];
  for (const [id, h] of Object.entries(HOUSES)) {
    out.push({ id, label: h.label || h.name || id, make: () => h.create() });
    try { const s = JSON.parse(localStorage.getItem(id === 'araya1' ? 'home_project.v1' : `home_project.v1.${id}`)); if (s?.model && s.log?.length) out.push({ id, label: (h.label || h.name || id) + ' — ฉบับที่ฉันแก้ในหน้าหลัก', make: () => normalize(s.model) }); } catch { /* ไม่มีงานที่แก้ */ }
  }
  const byName = new Intl.Collator('th', { numeric: true }).compare;
  return out.sort((a, b) => byName(a.label, b.label));
}
function startDialog() {
  const d = $('start'), P = Object.entries(projects()).sort((a, b) => b[1].t - a[1].t), H = houseList();
  d.innerHTML = `<form method="dialog" class="dlg">
    <h2>เริ่มงาน Mini BIM</h2>
    <div class="cards">
      <section><h3>① เริ่มใหม่</h3><button data-new="blank">⬜ หน้าว่าง</button><button data-new="sample">🏠 ห้องตัวอย่าง 4×5 ม.</button></section>
      <section><h3>② ต่อยอดจากแบบสำเร็จรูป</h3><p class="muted">คัดลอกแบบมาเป็นงานของคุณ แก้ได้อิสระ ไม่กระทบแบบต้นฉบับ</p><div class="list">${H.map((h, i) => `<button data-house="${i}">${esc(h.label)}</button>`).join('')}</div></section>
      <section><h3>③ โครงการของฉัน (${P.length})</h3><div class="list">${P.map(([id, p]) => `<div class="pj"><button data-open="${id}">${esc(p.name)}<small>${new Date(p.t).toLocaleString('th-TH')}</small></button><button data-dupp="${id}" title="ทำสำเนา">⧉</button><button data-delp="${id}" class="danger" title="ลบ">🗑</button></div>`).join('') || '<p class="muted">ยังไม่มี</p>'}</div><button data-import>📂 เปิดไฟล์ .bim.json</button></section>
    </div>
    ${S.m ? '<div class="row"><button value="close">ปิด</button></div>' : ''}
  </form>`;
  d.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.new) { open(b.dataset.new === 'sample' ? B.sample() : B.blank()); d.close(); if (b.dataset.new === 'blank') setTool('wall'); }
    else if (b.dataset.house) {
      const h = H[+b.dataset.house];
      try { open(B.fromHouse(h.make(), h.label)); d.close(); toast(`คัดลอก "${h.label}" มาเป็นงานของคุณแล้ว`); }
      catch (err) { console.error(err); toast('แปลงแบบนี้ไม่ได้: ' + err.message); }
    } else if (b.dataset.open) { const p = projects()[b.dataset.open]; open(B.clean(p.model), b.dataset.open); d.close(); }
    else if (b.dataset.dupp) { const p = projects()[b.dataset.dupp], m = B.clean(structuredClone(p.model)); m.name = p.name + ' (สำเนา)'; open(m); d.close(); }
    else if (b.dataset.delp) {
      const p = projects()[b.dataset.delp];
      if (confirm(`ลบโครงการ "${p.name}" ออกจากเบราว์เซอร์นี้? ลบแล้วกู้คืนไม่ได้ (ถ้าส่งออกไฟล์ไว้ เปิดไฟล์นั้นได้)`)) { const all = projects(); delete all[b.dataset.delp]; localStorage.setItem(STORE, JSON.stringify(all)); if (b.dataset.delp === S.pid) S.pid = 'p' + Date.now().toString(36); startDialog(); }
      e.preventDefault();
    } else if ('import' in b.dataset) { e.preventDefault(); $('fileIn').click(); }
  };
  if (!d.open) d.showModal();
}
$('startBtn').onclick = startDialog;
$('pname').oninput = () => { S.m.name = $('pname').value || 'ไม่มีชื่อ'; save(); };
$('saveAs').onclick = () => { const m = structuredClone(S.m); m.name = (prompt('ชื่อโครงการใหม่', S.m.name + ' (ของฉัน)') || '').trim(); if (!m.name) return; open(m); toast('บันทึกเป็นโครงการใหม่แล้ว'); };
$('exportJson').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(S.m, null, 1)], { type: 'application/json' }));
  a.download = (S.m.name || 'project').replace(/[\\/:*?"<>|]/g, '_') + '.bim.json'; a.click(); URL.revokeObjectURL(a.href);
};
$('exportPng').onclick = () => { const a = document.createElement('a'); a.href = view.dom.toDataURL('image/png'); a.download = (S.m.name || 'view') + (S.is2D ? '-plan' : '-3d') + '.png'; a.click(); };
$('fileIn').onchange = async () => {
  const f = $('fileIn').files[0]; $('fileIn').value = ''; if (!f) return;
  try { open(B.clean(JSON.parse(await f.text()))); $('start').close(); toast('เปิดไฟล์แล้ว'); } catch (err) { toast('เปิดไฟล์ไม่ได้: ' + err.message); }
};
$('undo').onclick = () => undo(-1); $('redo').onclick = () => undo(1); $('fit').onclick = () => view.fit();
$('sideToggle').onclick = () => document.body.classList.toggle('noside');

let tt;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => { t.hidden = true; }, 2600); }

// ---------- เริ่ม ----------
renderTools(); renderDecor();
{
  const all = projects(), id = new URLSearchParams(location.search).get('p') || localStorage.getItem(CUR);
  if (all[id]) { try { open(B.clean(all[id].model), id); } catch { open(B.sample()); } }
  else { open(B.sample()); startDialog(); }
}
