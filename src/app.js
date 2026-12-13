import {
  defaultHouse, clone, normalize, wallInfo, snap, fmt, rx, ry, refNear, refsOnAxis, moveAlignment, nextId, KIND_LABEL, FINISHES,
} from './model.js';
import { House3D } from './scene3d.js';
import { Plan2D } from './plan2d.js';
import { planGeometry } from './geometry2d.js';
import * as EX from './export.js';

const KEY = 'home_project.v1';
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const S = { model: null, log: [], sel: null, undo: [], redo: [] };
try {
  const saved = JSON.parse(localStorage.getItem(KEY));
  if (saved && saved.model) { S.model = normalize(saved.model); S.log = saved.log || []; }
} catch { /* ใช้แบบตั้งต้น */ }
if (!S.model) S.model = defaultHouse();

const state = () => ({ model: clone(S.model), log: [...S.log] });
const save = () => localStorage.setItem(KEY, JSON.stringify({ model: S.model, log: S.log }));

function commit(desc, before) {
  S.undo.push(before);
  if (S.undo.length > 200) S.undo.shift();
  S.redo = [];
  S.log.push({ t: Date.now(), desc });
  save();
  refresh();
  toast(desc);
}
function restore(s) {
  S.model = s.model;
  S.log = s.log;
  if (!findSel()) S.sel = null;
  save();
  refresh();
}
function undo() { if (S.undo.length) { S.redo.push(state()); restore(S.undo.pop()); toast('เลิกทำแล้ว'); } }
function redo() { if (S.redo.length) { S.undo.push(state()); restore(S.redo.pop()); toast('ทำซ้ำแล้ว'); } }

function findSel(sel = S.sel, m = S.model) {
  if (!sel) return null;
  if (sel.kind === 'grid') return m.grids[sel.axis]?.find((g) => g.id === sel.id) || null;
  const coll = { wall: m.walls, opening: m.openings, room: m.rooms, roof: m.roofs }[sel.kind];
  return coll ? coll.find((o) => o.id === sel.id) || null : null;
}
const wallName = (id, m = S.model) => { const w = m.walls.find((w) => w.id === id); return w ? w.name || w.id : id; };
function selLabel(sel = S.sel, m = S.model) {
  const o = findSel(sel, m);
  if (!o) return '';
  return { grid: `กริด ${o.id}`, wall: `ผนัง "${o.name || o.id}"`, opening: `${KIND_LABEL[o.kind]} ${o.tag}`, room: o.name, roof: o.name }[sel.kind];
}

// ---------------- 3D + 2D ----------------
const three = new House3D($('#view3d'));
let pending3D = false;
function schedule3D() {
  if (pending3D) return;
  pending3D = true;
  requestAnimationFrame(() => { pending3D = false; three.build(S.model, S.sel); });
}

const hooks = {
  select(info) {
    S.sel = info;
    refresh();
  },
  snapPoint(w) {
    return [rx(S.model, refNear(S.model, 'x', w[0])), ry(S.model, refNear(S.model, 'y', w[1]))];
  },
  hover(w) { $('#coords').textContent = `x ${w[0].toFixed(2)}  y ${w[1].toFixed(2)} ม.`; },
  addWall(a, b) {
    const m = S.model, before = state();
    const A = [refNear(m, 'x', a[0]), refNear(m, 'y', a[1])];
    const B = [refNear(m, 'x', b[0]), refNear(m, 'y', b[1])];
    const dx = Math.abs(rx(m, B[0]) - rx(m, A[0])), dy = Math.abs(ry(m, B[1]) - ry(m, A[1]));
    if (dx < dy) B[0] = { ...A[0] }; else B[1] = { ...A[1] };
    const L = Math.max(dx, dy);
    if (L < 0.2) return;
    const id = nextId(m.walls, 'w');
    m.walls.push({ id, name: `ผนังใหม่ ${id}`, a: A, b: B, t: 0.12, kind: 'int' });
    S.sel = { kind: 'wall', id };
    commit(`เพิ่มผนัง ${id} ยาว ${fmt(L)} ม.`, before);
  },
  addOpening(wallId, w, kind) {
    const m = S.model, before = state();
    const wall = m.walls.find((x) => x.id === wallId);
    const I = wallInfo(m, wall);
    const d = kind === 'window'
      ? { tag: 'W', kind, w: 1.2, h: 1.2, sill: 0.9, panels: 2, glass: false }
      : { tag: 'D', kind, w: 0.9, h: 2.1, sill: 0, panels: 2, glass: false };
    d.w = Math.min(d.w, Math.max(0.3, I.L - 0.1));
    const u = (w[0] - I.ax) * I.ux + (w[1] - I.ay) * I.uy;
    const id = nextId(m.openings, 'o');
    m.openings.push({ id, wall: wallId, side: 1, hinge: 'start', at: Math.max(0, Math.min(I.L - d.w, snap(u - d.w / 2))), ...d, tag: d.tag + id.slice(1) });
    S.sel = { kind: 'opening', id };
    setTool('select');
    commit(`เพิ่ม${KIND_LABEL[kind]} ที่${wallName(wallId)}`, before);
  },
  dragStart(d) {
    d.before = state();
    d.base = clone(S.model);
    const m = S.model, k = d.info.kind;
    if (k === 'grid') {
      const idx = d.info.axis === 'x' ? 0 : 1, g = findSel(d.info);
      d.old = g.pos;
      d.grab = d.start[idx] - g.pos;
    } else if (k === 'opening') {
      const o = findSel(d.info), I = wallInfo(m, m.walls.find((w) => w.id === o.wall));
      d.old = o.at;
      d.grab = (d.start[0] - I.ax) * I.ux + (d.start[1] - I.ay) * I.uy - o.at;
    } else if (k === 'wall') {
      const w = findSel(d.info), I = wallInfo(m, w);
      d.idx = Math.abs(I.uy) < 1e-6 ? 1 : Math.abs(I.ux) < 1e-6 ? 0 : -1;
      if (d.idx < 0 || w.a[d.idx].g !== w.b[d.idx].g || Math.abs(w.a[d.idx].o - w.b[d.idx].o) > 1e-6) { d.nodrag = true; return; }
      d.axis = d.idx === 0 ? 'x' : 'y';
      d.ref = { ...w.a[d.idx] };
    }
  },
  dragMove(d, w) {
    if (d.nodrag) return;
    const m = clone(d.base), k = d.info.kind;
    if (k === 'grid' || (k === 'wall' && d.ref.o === 0 && !d.alt)) {
      const axis = k === 'grid' ? d.info.axis : d.axis, id = k === 'grid' ? d.info.id : d.ref.g, idx = axis === 'x' ? 0 : 1;
      const g = m.grids[axis].find((x) => x.id === id), old = d.base.grids[axis].find((x) => x.id === id).pos;
      const others = m.grids[axis].filter((x) => x.id !== id).map((x) => x.pos);
      const lo = Math.max(-Infinity, ...others.filter((p) => p < old)) + 0.3, hi = Math.min(Infinity, ...others.filter((p) => p > old)) - 0.3;
      const raw = k === 'grid' ? w[idx] - d.grab : old + (w[idx] - d.start[idx]);
      g.pos = Math.max(lo, Math.min(hi, snap(raw)));
      d.desc = k === 'grid'
        ? `ย้ายกริด ${id}: ${fmt(old)} → ${fmt(g.pos)} ม. (ทุกอย่างที่ผูกกับกริดนี้เลื่อนตาม)`
        : `ย้ายผนัง "${wallName(d.info.id, m)}" ไปกับกริด ${id}: ${fmt(old)} → ${fmt(g.pos)} ม.`;
    } else if (k === 'opening') {
      const o = findSel(d.info, m), I = wallInfo(m, m.walls.find((x) => x.id === o.wall));
      const u = (w[0] - I.ax) * I.ux + (w[1] - I.ay) * I.uy;
      o.at = Math.max(0, Math.min(Math.max(0, I.L - o.w), snap(u - d.grab)));
      d.desc = `เลื่อน${KIND_LABEL[o.kind]} ${o.tag} บน${wallName(o.wall, m)}: ${fmt(d.old)} → ${fmt(o.at)} ม. จากต้นผนัง`;
    } else if (k === 'wall') {
      const newO = snap(d.ref.o + (w[d.idx] - d.start[d.idx]));
      const wall = findSel(d.info, m);
      if (d.alt) { wall.a[d.idx].o = newO; wall.b[d.idx].o = newO; } else moveAlignment(m, d.axis, d.ref.g, d.ref.o, newO);
      const from = (d.axis === 'x' ? rx : ry)(d.base, d.ref), to = from + (newO - d.ref.o);
      d.desc = `ย้ายแนวผนัง "${wall.name || wall.id}" (${d.axis}) ${fmt(from)} → ${fmt(to)} ม.` + (d.alt ? ' เฉพาะผนังนี้' : ' พร้อมผนัง/ห้องที่อยู่แนวเดียวกัน');
    }
    S.model = m;
    plan.render(m, S.sel);
    schedule3D();
  },
  dragEnd(d) {
    if (!d.moved || d.nodrag || !d.desc) return;
    if (JSON.stringify(S.model) === JSON.stringify(d.base)) return;
    commit(d.desc, d.before);
  },
};

const plan = new Plan2D($('#plan'), hooks);

function setTool(t) {
  plan.setTool(t);
  document.querySelectorAll('[data-tool]').forEach((b) => b.classList.toggle('on', b.dataset.tool === t));
  $('#hint').textContent = {
    select: 'คลิกเลือก · ลากวงกลมกริด/ผนัง/ประตูหน้าต่างเพื่อย้าย (Alt+ลากผนัง = ย้ายผนังเดียว) · ลากพื้นที่ว่าง/คลิกขวา = เลื่อนจอ · ล้อเมาส์ = ซูม',
    wall: 'คลิกจุดเริ่ม แล้วคลิกจุดปลาย (ผนังตั้งฉากเสมอ ผูกกับกริดที่ใกล้ที่สุด) · Esc = เลิก',
    window: 'คลิกที่ผนังเพื่อใส่หน้าต่าง', door: 'คลิกที่ผนังเพื่อใส่ประตูบานเปิด', slide: 'คลิกที่ผนังเพื่อใส่ประตูบานเลื่อน',
  }[t];
}

// ---------------- แผงคุณสมบัติ ----------------
const SIDE = { 1: 'ด้านซ้ายของทิศผนัง', '-1': 'ด้านขวาของทิศผนัง' };
const RISE = { '+x': 'ลาดขึ้นไปทางขวา (x+)', '-x': 'ลาดขึ้นไปทางซ้าย (x−)', '+y': 'ลาดขึ้นไปด้านหลัง (y+)', '-y': 'ลาดขึ้นไปด้านหน้า (y−)' };

function fieldsFor(kind, o) {
  if (kind === 'grid') return [['id', 'ชื่อกริด', 'text'], ['pos', 'ตำแหน่ง (ม.)', 'num', 0.05]];
  if (kind === 'wall') return [['name', 'ชื่อ', 'text'], ['a', 'จุดเริ่ม', 'pt'], ['b', 'จุดปลาย', 'pt'], ['t', 'ความหนา (ม.)', 'num', 0.01], ['kind', 'ชนิด', 'select', { ext: 'ผนังภายนอก', int: 'ผนังภายใน' }]];
  if (kind === 'room') return [['name', 'ชื่อห้อง', 'text'], ['level', 'ระดับพื้น (ม.)', 'num', 0.01], ['finish', 'วัสดุพื้น', 'select', FINISHES]];
  if (kind === 'roof') return [['name', 'ชื่อ', 'text'], ['pitch', 'ความลาด (องศา)', 'num', 1], ['eaveH', 'ระดับหลังอะเส (ม.)', 'num', 0.05], ['rise', 'ทิศลาด', 'select', RISE],
    ['eaveRef', 'แนวหลังอะเส', 'ref', o.rise.endsWith('x') ? 'x' : 'y'], ['x0', 'ขอบซ้าย', 'ref', 'x'], ['x1', 'ขอบขวา', 'ref', 'x'], ['y0', 'ขอบหน้า', 'ref', 'y'], ['y1', 'ขอบหลัง', 'ref', 'y'], ['thick', 'ความหนา (ม.)', 'num', 0.01]];
  if (kind === 'opening') {
    const f = [['tag', 'รหัส', 'text'], ['kind', 'ชนิด', 'select', KIND_LABEL], ['at', 'ระยะจากต้นผนัง (ม.)', 'num', 0.05], ['w', 'กว้าง (ม.)', 'num', 0.05], ['h', 'สูง (ม.)', 'num', 0.05], ['sill', 'ขอบล่างสูงจากพื้น (ม.)', 'num', 0.05]];
    if (o.kind !== 'door') f.push(['panels', 'จำนวนบาน', 'int', 1]);
    if (o.kind === 'slide') f.push(['glass', 'บานกระจก', 'check']);
    if (o.kind === 'door') f.push(['side', 'เปิดไปทาง', 'select', SIDE], ['hinge', 'บานพับ', 'select', { start: 'ฝั่งต้นผนัง', end: 'ฝั่งปลายผนัง' }]);
    return f;
  }
  return [];
}

function refInputs(path, ref, axis) {
  const opts = S.model.grids[axis].map((g) => `<option ${g.id === ref.g ? 'selected' : ''}>${esc(g.id)}</option>`).join('');
  return `<span class="ref">กริด <select data-f="${path}.g" data-t="text">${opts}</select> + <input type="number" step="0.05" data-f="${path}.o" data-t="num" value="${+(ref.o || 0).toFixed(3)}"> ม.</span>`;
}

function fieldHTML(obj, [key, label, type, arg]) {
  const v = obj[key];
  let input;
  if (type === 'text') input = `<input data-f="${key}" data-t="text" value="${esc(v)}">`;
  else if (type === 'num' || type === 'int') input = `<input type="number" step="${arg}" data-f="${key}" data-t="${type}" value="${+(+v).toFixed(3)}">`;
  else if (type === 'check') input = `<input type="checkbox" data-f="${key}" data-t="check" ${v ? 'checked' : ''}>`;
  else if (type === 'select') input = `<select data-f="${key}" data-t="${key === 'side' ? 'num' : 'text'}">${Object.entries(arg).map(([k, l]) => `<option value="${k}" ${String(v) === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  else if (type === 'ref') input = refInputs(key, v, arg);
  else if (type === 'pt') input = `<div class="pt">x: ${refInputs(key + '.0', v[0], 'x')}<br>y: ${refInputs(key + '.1', v[1], 'y')}</div>`;
  return `<label class="f"><span>${label}</span>${input}</label>`;
}

function renderPanel() {
  const el = $('#props'), m = S.model, o = findSel();
  if (!o) {
    const G = planGeometry(m);
    const total = G.rooms.reduce((a, r) => a + r.area, 0);
    el.innerHTML = `<h3>ทั้งหลัง</h3>
      <label class="f"><span>ชื่อแบบ</span><input data-root="1" data-f="name" data-t="text" value="${esc(m.name)}"></label>
      <label class="f"><span>ระดับพื้นภายใน (ม.)</span><input data-root="1" data-f="floorLevel" data-t="num" type="number" step="0.01" value="${m.floorLevel}"></label>
      <h4>เส้นกริด (ลากวงกลมในแปลนได้)</h4>
      <div class="grids">${['x', 'y'].map((ax) => m.grids[ax].map((g, i) => `<label class="f sm"><span>กริด ${esc(g.id)}</span><input data-root="1" data-f="grids.${ax}.${i}.pos" data-t="num" type="number" step="0.05" value="${g.pos}"></label>`).join('')).join('')}</div>
      <h4>หลังคา</h4>${m.roofs.map((r) => `<button class="link" data-pick="roof:${r.id}">${esc(r.name)} · ${r.pitch}° · หลังอะเส +${fmt(r.eaveH)}</button>`).join('')}
      <h4>พื้นที่ห้อง</h4><table>${G.rooms.map((r) => `<tr data-pick="room:${r.id}"><td>${esc(r.name)}</td><td>${r.area.toFixed(2)} ตร.ม.</td></tr>`).join('')}
      <tr><th>รวม</th><th>${total.toFixed(2)} ตร.ม.</th></tr></table>
      <p class="note">${esc(m.source || '')}</p>`;
    return;
  }
  const kindName = { grid: 'เส้นกริด', wall: 'ผนัง', opening: KIND_LABEL[o.kind], room: 'ห้อง', roof: 'หลังคา' }[S.sel.kind];
  let html = `<h3>${kindName} <small>${esc(o.tag || o.name || o.id)}</small></h3>`;
  html += fieldsFor(S.sel.kind, o).map((f) => fieldHTML(o, f)).join('');
  if (S.sel.kind === 'wall') {
    const I = wallInfo(m, o), ops = m.openings.filter((x) => x.wall === o.id);
    html += `<p class="note">ยาว ${fmt(I.L)} ม. · ลากผนังในแปลนเพื่อย้าย (ห้องและผนังแนวเดียวกันขยับตาม)</p>`;
    html += `<h4>ช่องเปิดบนผนังนี้</h4>${ops.map((x) => `<button class="link" data-pick="opening:${x.id}">${esc(x.tag)} · ${KIND_LABEL[x.kind]} กว้าง ${fmt(x.w)}</button>`).join('') || '<p class="note">ไม่มี</p>'}
      <div class="row"><button data-act="addWin">+ หน้าต่าง</button><button data-act="addDoor">+ ประตู</button><button data-act="del" class="danger">ลบผนัง</button></div>`;
  } else if (S.sel.kind === 'opening') {
    html += `<p class="note">อยู่บน${esc(wallName(o.wall))} · ลากในแปลนเพื่อเลื่อนตามแนวผนัง</p><div class="row"><button data-act="del" class="danger">ลบ</button></div>`;
  } else if (S.sel.kind === 'room') {
    const r = planGeometry(m).rooms.find((x) => x.id === o.id);
    html += `<p class="note">พื้นที่ ${r.area.toFixed(2)} ตร.ม. (คิดจากแนวกึ่งกลางผนัง) · ขอบห้องผูกกับกริด ย้ายกริดหรือผนังแล้วห้องเปลี่ยนตาม</p>`;
  } else if (S.sel.kind === 'grid') {
    const n = refsOnAxis(m, S.sel.axis).filter((r) => r.g === o.id).length;
    html += `<p class="note">มี ${n} จุดที่ผูกกับกริดนี้ (ผนัง ห้อง หลังคา บันได ฯลฯ) จะเลื่อนตามทั้งหมด</p>`;
  }
  html += `<div class="row"><button data-act="desel">ยกเลิกการเลือก</button></div>`;
  el.innerHTML = html;
}

$('#props').addEventListener('change', (e) => {
  const el = e.target.closest('[data-f]');
  if (!el) return;
  const root = el.dataset.root ? S.model : findSel();
  if (!root) return;
  const before = state();
  const path = el.dataset.f.split('.');
  let tgt = root;
  for (const k of path.slice(0, -1)) tgt = tgt[k];
  const key = path[path.length - 1];
  let v = el.dataset.t === 'check' ? el.checked : el.value;
  if (el.dataset.t === 'num' || el.dataset.t === 'int') {
    v = el.dataset.t === 'int' ? parseInt(v, 10) : parseFloat(v);
    if (!Number.isFinite(v)) return refresh();
  }
  const old = tgt[key];
  if (old === v) return;
  const label = el.closest('.f')?.querySelector('span')?.textContent || key;
  const m = S.model;
  if (!el.dataset.root && S.sel.kind === 'grid' && key === 'id') {
    if (!v || m.grids[S.sel.axis].some((g) => g.id === v)) { toast('ชื่อกริดซ้ำหรือว่าง'); return refresh(); }
    refsOnAxis(m, S.sel.axis).forEach((r) => { if (r.g === old) r.g = v; });
    S.sel = { ...S.sel, id: v };
  }
  if (el.dataset.root && key === 'floorLevel') m.rooms.forEach((r) => { if (Math.abs(r.level - old) < 1e-6) r.level = v; });
  tgt[key] = v;
  const show = (x) => (typeof x === 'number' ? fmt(x) : x);
  const desc = el.dataset.root && path[0] === 'grids'
    ? `ย้ายกริด ${m.grids[path[1]][path[2]].id}: ${fmt(old)} → ${fmt(v)} ม. (ทุกอย่างที่ผูกกับกริดนี้เลื่อนตาม)`
    : `${el.dataset.root ? 'ทั้งหลัง' : selLabel()}: ${label} ${show(old)} → ${show(v)}`;
  commit(desc, before);
});

$('#props').addEventListener('click', (e) => {
  const pick = e.target.closest('[data-pick]');
  if (pick) {
    const [kind, id] = pick.dataset.pick.split(':');
    S.sel = { kind, id };
    return refresh();
  }
  const act = e.target.closest('[data-act]')?.dataset.act;
  if (act === 'desel') { S.sel = null; refresh(); }
  if (act === 'del') deleteSel();
  if (act === 'addWin' || act === 'addDoor') {
    const I = wallInfo(S.model, findSel());
    hooks.addOpening(S.sel.id, [I.ax + I.ux * I.L / 2, I.ay + I.uy * I.L / 2], act === 'addWin' ? 'window' : 'door');
  }
});

function deleteSel() {
  const o = findSel();
  if (!o || !['wall', 'opening', 'room'].includes(S.sel.kind)) return;
  const before = state(), m = S.model, label = selLabel();
  if (S.sel.kind === 'wall') { m.walls = m.walls.filter((w) => w.id !== o.id); m.openings = m.openings.filter((x) => x.wall !== o.id); }
  if (S.sel.kind === 'opening') m.openings = m.openings.filter((x) => x.id !== o.id);
  if (S.sel.kind === 'room') m.rooms = m.rooms.filter((x) => x.id !== o.id);
  S.sel = null;
  commit(`ลบ${label}`, before);
}

// ---------------- ประวัติการแก้ไข ----------------
function renderLog() {
  const el = $('#log');
  $('#logCount').textContent = S.log.length;
  el.innerHTML = S.log.length
    ? [...S.log].reverse().map((l, i) => `<li><b>${S.log.length - i}.</b> ${esc(l.desc)}<time>${new Date(l.t).toLocaleString('th-TH', { dateStyle: 'short', timeStyle: 'short' })}</time></li>`).join('')
    : '<li class="note">ยังไม่มีการแก้ไขจากแบบเดิม</li>';
}

function refresh() {
  plan.render(S.model, S.sel);
  schedule3D();
  renderPanel();
  renderLog();
  $('#docName').textContent = S.model.name;
  $('#undo').disabled = !S.undo.length;
  $('#redo').disabled = !S.redo.length;
}

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}

// ---------------- ปุ่มต่าง ๆ ----------------
$('#undo').onclick = undo;
$('#redo').onclick = redo;
document.querySelectorAll('[data-tool]').forEach((b) => (b.onclick = () => setTool(b.dataset.tool)));
$('#optUnderlay').onchange = (e) => { plan.opts.underlay = e.target.checked; refresh(); };
$('#optOpacity').oninput = (e) => { plan.opts.underlayOpacity = +e.target.value; plan.render(S.model, S.sel); };
$('#optRoofLine').onchange = (e) => { plan.opts.roof = e.target.checked; plan.render(S.model, S.sel); };
$('#optDims').onchange = (e) => { plan.opts.dims = e.target.checked; plan.render(S.model, S.sel); };
$('#fit').onclick = () => plan.fit(S.model);
$('#optRoof').onchange = (e) => { three.opts.showRoof = !e.target.checked; schedule3D(); };
$('#optCut').onchange = (e) => { three.opts.cut = e.target.checked; schedule3D(); };
$('#view3dReset').onclick = () => { three.framed = false; three.frame(); };

$('#saveJson').onclick = () => EX.exportJSON(S.model, S.log);
$('#openJson').onclick = () => $('#fileIn').click();
$('#fileIn').onchange = async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    const before = state();
    const log = data.revisions || [];
    delete data.revisions;
    S.model = normalize(data);
    S.sel = null;
    S.undo.push(before);
    S.log = [...log, { t: Date.now(), desc: `เปิดไฟล์ ${f.name}` }];
    save();
    plan.fit(S.model);
    three.framed = false;
    refresh();
    toast(`เปิดไฟล์ ${f.name} แล้ว`);
  } catch (err) {
    alert('เปิดไฟล์ไม่ได้: ' + err.message);
  }
};
$('#exDXF').onclick = () => { EX.download(EX.makeDXF(S.model, S.log), `${EX.fileBase(S.model)}_plan.dxf`); toast('ส่งออก DXF แล้ว (หน่วยมิลลิเมตร)'); };
$('#exSVG').onclick = () => EX.exportSVG(S.model);
$('#exGLB').onclick = () => EX.exportGLB(S.model, three).then(() => toast('ส่งออกโมเดล 3 มิติ (.glb) แล้ว'));
$('#exPDF').onclick = () => EX.printSheet(S.model, S.log, three.snapshot());
$('#reset').onclick = () => {
  if (!confirm('กลับไปใช้แบบเดิมจาก PDF? (กด "เลิกทำ" ย้อนกลับได้)')) return;
  const before = state();
  S.model = defaultHouse();
  S.sel = null;
  S.undo.push(before);
  S.log = [];
  save();
  refresh();
  toast('กลับเป็นแบบเดิมแล้ว');
};

document.addEventListener('keydown', (e) => {
  if (e.target.closest('input, select, textarea')) return;
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
  else if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); redo(); }
  else if (k === 'delete' || k === 'backspace') deleteSel();
  else if (k === 'escape') { if (plan.tool !== 'select') setTool('select'); else { S.sel = null; refresh(); } }
});

window.homeProject = { S, three, plan }; // สำหรับตรวจสอบใน DevTools
setTool('select');
refresh();
