import { TONES, toneLook, tonesOf } from './tones.js';
import {
  clone, wallInfo, snap, fmt, pt, rx, ry, refNear, refsOnAxis, storeyView, storeys, levelOf, moveAlignment, nextId, KIND_LABEL, refAt, fmtL,
} from './model.js';
import { HOUSES, cat, defaultHouse, normalize, registerCustom, registerBuiltins, isCustomId } from './catalog.js';
import { setupImport } from './importui.js';
import { setupIdea } from './ideaui.js';
import { DEFAULTS } from './design.js';
import { setupCost, userCost } from './costui.js';
import { setupDelete } from './deleteui.js';
import { setupMaterials } from './matui.js';
import { setupDesign } from './designui.js';
import { PLANTS, makeGarden, gardenOf, gardenQty, ZONES } from './garden.js';
import { FURN, ROTS, makeInterior, interiorOf, interiorQty, priceOf, sizeOf } from './interior.js';
import { setWind } from './garden3d.js';
import { playTour, recordTour, recordClip, videoType } from './tour.js';
import { setupBuild } from './build4dui.js';
import { setupProcure } from './procure.js';
import { genRoof, genStruct, genElec, genSan, stripAuto, autoParts, dropAuto } from './autogen.js';
import { setupStrength } from './structui.js';
import { setupStructPlan, structState } from './structplanui.js';
import { setupCompare, compareKey, keepPages, guessPages } from './compareui.js';
import { saveRef, dropRef } from './reffiles.js';
import { parseHouse } from './importer.js';
import { fitStruct } from './strength.js';
import { remember, forget } from './knowledge.js';
import { allChecks, designReview } from './review.js';
import { SKINS } from './facade3d.js';
import { House3D } from './scene3d.js';
import { Plan2D } from './plan2d.js';
import { planGeometry } from './geometry2d.js';
import * as EX from './export.js';
import { structuralReview, permitChecks, quantities, deviceHeight } from './engineering.js';
import { DISCIPLINES } from './systems2d.js';
import { hhmm } from './sun.js';
import { openSheetSet, drawViews } from './sheets.js';
import { setupRibbon } from './ribbon.js';
import { setupExport } from './exportui.js';
import { setupGallery, renderThumb } from './galleryui.js';
import { reviewOriginal } from './confirmui.js';
import * as PR from './precise.js';
import { columnInfo, columnAdvice, editColumn, resetColumn, carryEdits, postAt, storeyOf } from './coledit.js';
import { columnPanel, columnPatch, patchText, columnDims, columnGuide, columnName } from './colui.js';

// งานที่แก้ไว้เก็บแยกตามบ้าน (บ้านอารยสถาปัตย์ 1 ใช้ชื่อเดิมเพื่อเปิดงานเก่าได้)
const keyOf = (id) => (id === 'araya1' ? 'home_project.v1' : `home_project.v1.${id}`), CURRENT = 'home_project.current';
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// บ้านที่นำเข้าเอง: เก็บเฉพาะข้อความย่อ
const CUSTOM = 'home_project.custom';
const customTexts = () => { try { return JSON.parse(localStorage.getItem(CUSTOM)) || {}; } catch { return {}; } };
registerBuiltins();
const broken = {}; // บ้านนำเข้าที่ข้อมูลเสีย: ยังลบได้จากหน้าลบแบบ
for (const [id, text] of Object.entries(customTexts())) try { registerCustom(id, text); } catch (e) { broken[id] = e.message; console.warn('เปิดบ้านนำเข้าไม่ได้', id, e.message); }

const S = { model: null, log: [], sel: null, undo: [], redo: [], edit: false, round: null, f: 1 };
const vw = (m = S.model) => storeyView(m, S.f); // แปลน 2 มิติแสดงทีละชั้น
function loadHouse(id) {
  S.edit = false; S.round = null; S.f = 1; S.model = null; S.log = []; S.old = false; S.sel = null; S.undo = []; S.redo = [];
  try {
    const saved = JSON.parse(localStorage.getItem(keyOf(id)));
    // งานที่ยังไม่เคยแก้จากรุ่นก่อน ใช้แบบตั้งต้นใหม่ที่ถอดละเอียดกว่า
    if (saved && saved.model && (saved.model.format === 'home_project/2' || saved.log?.length)) {
      S.old = saved.model.format !== 'home_project/2';
      S.model = normalize(saved.model);
      S.log = saved.log || [];
    }
  } catch { /* ใช้แบบตั้งต้น */ }
  if (!S.model) S.model = defaultHouse(id);
}
{
  const want = new URLSearchParams(location.search).get('house') || localStorage.getItem(CURRENT);
  loadHouse(HOUSES[want] ? want : 'araya1');
}

// บ้านที่นำเข้าเก็บข้อความต้นทางไว้ด้วย เพราะการเติมส่วนที่ขาดเปลี่ยนตารางของบ้าน
const textOf = (id) => (HOUSES[id]?.custom ? HOUSES[id].text : undefined);
const putText = (id, text) => { registerCustom(id, text); localStorage.setItem(CUSTOM, JSON.stringify({ ...customTexts(), [id]: text })); };
const state = () => ({ model: clone(S.model), log: [...S.log], text: textOf(S.model.houseId) });
const save = () => { localStorage.setItem(keyOf(S.model.houseId), JSON.stringify({ model: S.model, log: S.log })); localStorage.setItem(CURRENT, S.model.houseId); };

// ---------------- โหมดแก้ไข: ทุกการเปลี่ยนแบบผ่าน commit จึงล็อกที่นี่จุดเดียว ----------------
function needEdit() { if (S.edit) return true; toast('อยู่ในโหมดดู กด "แก้ไขแบบ" มุมขวาบนก่อนแก้'); $('#editOn').classList.add('nudge'); setTimeout(() => $('#editOn').classList.remove('nudge'), 1500); return false; }
function setEdit(on) {
  if (on === S.edit) return;
  if (!on) { setTool('select'); const n = S.log.length - (S.round?.log.length || 0); S.round = null; toast(n > 0 ? `จบการแก้ไข บันทึกแล้ว ${n} รายการ` : 'จบการแก้ไข'); } else { S.round = state(); toast('เปิดโหมดแก้ไขแล้ว'); }
  S.edit = on; refresh();
}
function commit(desc, before) {
  if (!S.edit) { S.model = before.model; S.log = before.log; if (!findSel()) S.sel = null; refresh(); needEdit(); return; }
  S.undo.push(before);
  if (S.undo.length > 200) S.undo.shift();
  S.redo = [];
  S.log.push({ t: Date.now(), desc });
  if (!isCustomId(S.model.houseId)) waiting(S.model.houseId, true);
  save();
  refresh();
  toast(desc);
}
function restore(s) {
  if (s.text && isCustomId(s.model.houseId) && s.text !== textOf(s.model.houseId)) putText(s.model.houseId, s.text);
  S.model = s.model;
  S.log = s.log;
  if (!findSel()) S.sel = null;
  save();
  refresh();
}
function undo() { if (S.undo.length && needEdit()) { S.redo.push(state()); restore(S.undo.pop()); toast('เลิกทำแล้ว'); } }
function redo() { if (S.redo.length && needEdit()) { S.undo.push(state()); restore(S.redo.pop()); toast('ทำซ้ำแล้ว'); } }

function findSel(sel = S.sel, m = S.model) {
  if (!sel) return null;
  if (sel.kind === 'grid') return m.grids[sel.axis]?.find((g) => g.id === sel.id) || null;
  if (sel.kind === 'post') return columnInfo(m, sel.id);
  const coll = { wall: m.walls, opening: m.openings, room: m.rooms, roof: m.roofs, footing: m.structure.footings, beam: m.structure.beams, device: m.elec.devices, plant: gardenOf(m).plants, furn: interiorOf(m).items }[sel.kind];
  return coll ? coll.find((o) => o.id === sel.id) || null : null;
}
const wallName = (id, m = S.model) => { const w = m.walls.find((w) => w.id === id); return w ? w.name || w.id : id; };
function selLabel(sel = S.sel, m = S.model) {
  const o = findSel(sel, m);
  if (!o) return '';
  return { grid: `กริด ${o.id}`, wall: `ผนัง "${o.name || o.id}"`, opening: `${KIND_LABEL[o.kind]} ${o.tag}`, room: o.name, roof: o.name, post: sel.kind === 'post' ? columnName(o) : '', plant: `ต้น${PLANTS[o.t]?.name || ''}`, furn: FURN[o.t]?.name || 'เฟอร์นิเจอร์', footing: `ฐานราก ${o.type}`, beam: `คาน ${o.type}`, device: (cat(m).DEVICES[o.t]?.name || '').split(' ')[0] + ' ' + o.id }[sel.kind];
}

// ---------------- 3D + 2D ----------------
const three = new House3D($('#view3d'));
let pending3D = false, tonePv = null; // tonePv = สีที่กำลังลองดู ยังไม่บันทึก
function schedule3D() {
  if (pending3D) return;
  pending3D = true;
  requestAnimationFrame(() => { pending3D = false; three.build(tonePv ? { ...S.model, look: tonePv.look } : S.model, S.sel); if (S.col) three.setGuide(columnGuide(S.col)); });
}

const hooks = {
  select(info) {
    S.sel = info;
    refresh();
  },
  snapPoint: (w, from) => PR.snapPoint(vw(), w, { step: step(), tol: 10 / plan.view.s, from }),
  hover(w) { $('#coords').textContent = `x ${w[0].toFixed(3)}  y ${w[1].toFixed(3)} ม.`; },
  // ระยะชั่วคราว ปลายผนัง จุดจับ และเส้นร่าง
  overlay({ k, tool, draft, at }) {
    const m = vw(); let s = '';
    if (tool === 'select') { if (S.col) return columnDims(S.col).map((d) => PR.dimMark(d, k, false)).join(''); if (['wall', 'opening', 'grid'].includes(S.sel?.kind) && plan.opts.disc === 'arch') s = (S.edit ? PR.wallHandles(m, S.sel, k) : '') + PR.tempDims(m, S.sel).map((d) => PR.dimMark(d, k, S.edit)).join(''); return s; }
    if (tool === 'align' || tool === 'trim') { if (pick1) { const G = m.grids[pick1.i ? 'x' : 'y'].map((g) => g.pos), a = Math.min(...G) - 2, b = Math.max(...G) + 2; s += PR.guide(pick1.i ? [a, pick1.v] : [pick1.v, a], pick1.i ? [b, pick1.v] : [pick1.v, b], 1.5, '8 4'); } return s; }
    if (tool === 'measure') {
      const show = (a, b) => PR.dimMark({ key: '', a, b, v: Math.hypot(a[0] - b[0], a[1] - b[1]), off: 0 }, k, false) + (Math.abs(a[0] - b[0]) > 0.001 && Math.abs(a[1] - b[1]) > 0.001 ? PR.label([b[0], b[1] + 24 * k], `Δx ${fmtL(Math.abs(a[0] - b[0]))}  Δy ${fmtL(Math.abs(a[1] - b[1]))}`, k) : '');
      if (ruler?.b) s += show(ruler.a, ruler.b);
      if (at) { const q = hooks.snapPoint(at); if (ruler && !ruler.b) s += show(ruler.a, q.p); s += PR.snapMark(q, k); }
      return s;
    }
    if (tool === 'wall' && at) { const q = hooks.snapPoint(at, draft?.a); if (draft) s += PR.guide(draft.a, q.p, 3, '6 4') + PR.dimMark({ key: '', a: draft.a, b: q.p, v: Math.hypot(q.p[0] - draft.a[0], q.p[1] - draft.a[1]), off: 0.05 }, k, false); s += PR.snapMark(q, k); }
    if (tool === 'beam' && draft && at) { const a = snapStruct(draft.a), b = snapStruct(at); if (Math.abs(b[0] - a[0]) < Math.abs(b[1] - a[1])) b[0] = a[0]; else b[1] = a[1]; s += PR.guide(a, b, 3, '6 4') + PR.dimMark({ key: '', a, b, v: Math.hypot(b[0] - a[0], b[1] - a[1]), off: 0.05 }, k, false); }
    return s;
  },
  // คลิกตัวเลขระยะแล้วพิมพ์ค่าจริง
  editDim(key, e) {
    if (!needEdit()) return; const sel = S.sel, d = PR.tempDims(vw(), sel).find((q) => q.key === key); if (!d) return;
    askLength(e.clientX, e.clientY, String(d.v), (v) => setDim(sel, key, d.v, v));
  },
  toolClick(tool, info, w) {
    if (tool === 'measure') { const p = hooks.snapPoint(w).p; ruler = ruler && !ruler.b ? { a: ruler.a, b: p } : { a: p }; if (ruler.b) $('#hint').textContent = `ระยะ ${Math.hypot(ruler.a[0] - p[0], ruler.a[1] - p[1]).toFixed(3)} ม. · คลิกเพื่อวัดใหม่ · Esc = เลิก`; return; }
    const m = S.model; if (info?.kind === 'opening') info = { kind: 'wall', id: m.openings.find((o) => o.id === info.id)?.wall }; // คลิกโดนประตูหน้าต่าง = ผนังที่มันอยู่
    const L = PR.pickLine(m, info, w);
    if (!L) { toast(tool === 'align' ? 'คลิกที่ผนังหรือเส้นกริด' : pick1 ? 'คลิกที่ผนังที่จะตัดหรือต่อ' : 'คลิกผนังหรือเส้นกริดที่เป็นขอบ'); return; }
    if (!pick1) { pick1 = L; $('#hint').textContent = tool === 'align' ? `เส้นอ้างอิง: ${L.name} · คลิกผนังที่จะย้ายมาให้ตรงแนว` : `ขอบ: ${L.name} · คลิกผนังที่จะตัด/ต่อ (คลิกฝั่งที่จะเก็บไว้)`; return; }
    if (!L.id || L.id === pick1.id) { toast('เลือกผนังอีกเส้นหนึ่ง'); return; }
    const before = state(), name = wallName(L.id);
    if (tool === 'align') {
      if (L.i !== pick1.i) { toast('ผนังต้องขนานกับเส้นอ้างอิง'); return; }
      const to = L.c + pick1.v - L.v; if (Math.abs(to - L.c) < 5e-4) { toast('ตรงแนวอยู่แล้ว'); return; }
      const ref = pick1; pick1 = null; PR.moveWall(m, L.id, to); S.sel = { kind: 'wall', id: L.id }; commit(`จัดแนวผนัง "${name}" ให้ตรงกับ${ref.name} (เลื่อน ${fmtL(Math.abs(to - L.c))} ม.)`, before);
    } else {
      const line = pick1, bad = PR.trimTo(m, L.id, line, w); if (bad) { S.model = before.model; toast(bad); refresh(); return; }
      pick1 = null; S.sel = { kind: 'wall', id: L.id }; commit(`ตัด/ต่อผนัง "${name}" ให้ชน${line.name.replace(/^(ผิว|แนวกลาง)/, '')}`, before);
    }
    setTool(tool);
  },
  addWall(a, b) {
    const m = S.model, before = state();
    const A = [refAt(m, 'x', a[0]), refAt(m, 'y', a[1])];
    const B = [refAt(m, 'x', b[0]), refAt(m, 'y', b[1])];
    const dx = Math.abs(rx(m, B[0]) - rx(m, A[0])), dy = Math.abs(ry(m, B[1]) - ry(m, A[1]));
    if (dx < dy) B[0] = { ...A[0] }; else B[1] = { ...A[1] };
    const L = Math.max(dx, dy);
    if (L < 0.1) return;
    const id = nextId(m.walls, 'w');
    m.walls.push({ id, name: `ผนังใหม่ ${id}`, a: A, b: B, t: 0.12, kind: 'int', ...(S.f > 1 ? { f: S.f } : {}) });
    S.sel = { kind: 'wall', id };
    commit(`เพิ่มผนัง ${id} ยาว ${fmtL(L)} ม.`, before);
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
    m.openings.push({ id, wall: wallId, side: 1, hinge: 'start', at: Math.max(0, Math.min(I.L - d.w, snap(u - d.w / 2, step()))), ...d, tag: d.tag + id.slice(1) });
    S.sel = { kind: 'opening', id };
    setTool('select');
    commit(`เพิ่ม${KIND_LABEL[kind]} ที่${wallName(wallId)}`, before);
  },
  dragStart(d) {
    if (!S.edit) { d.nodrag = d.locked = true; return; }
    d.before = state();
    if (d.info.kind === 'plant') ownGarden();
    if (d.info.kind === 'furn') ownInterior();
    d.base = clone(S.model);
    if (d.info.kind === 'wend') { const w = S.model.walls.find((q) => q.id === d.info.id), I = wallInfo(S.model, w); d.I = I; return; }
    const m = S.model, k = d.info.kind;
    if (k === 'grid') {
      const idx = d.info.axis === 'x' ? 0 : 1, g = findSel(d.info);
      d.old = g.pos;
      d.grab = d.start[idx] - g.pos;
    } else if (k === 'opening') {
      const o = findSel(d.info), I = wallInfo(m, m.walls.find((w) => w.id === o.wall));
      d.old = o.at;
      d.grab = (d.start[0] - I.ax) * I.ux + (d.start[1] - I.ay) * I.uy - o.at;
    } else if (k === 'plant' || k === 'furn') {
      d.old = [...findSel(d.info).at];
    } else if (k === 'device') {
      const p = findSel(d.info).at;
      d.old = [rx(m, p[0]), ry(m, p[1])];
    } else if (k === 'wall') {
      const w = findSel(d.info), I = wallInfo(m, w);
      d.idx = Math.abs(I.uy) < 1e-6 ? 1 : Math.abs(I.ux) < 1e-6 ? 0 : -1;
      if (d.idx < 0 || w.a[d.idx].g !== w.b[d.idx].g || Math.abs(w.a[d.idx].o - w.b[d.idx].o) > 1e-6) { d.nodrag = true; return; }
      d.axis = d.idx === 0 ? 'x' : 'y';
      d.ref = { ...w.a[d.idx] };
    }
  },
  dragMove(d, w) {
    if (d.locked && !d.told) { d.told = true; needEdit(); }
    if (d.nodrag) return;
    const m = clone(d.base), k = d.info.kind;
    const q5 = (v) => (d.exact ? Math.round(v * 1000) / 1000 : snap(v, step())), fmt = fmtL;
    if (k === 'wend') { // ลากปลายผนัง: จับจุดของผนังอื่นและกริด
      const e = d.info.axis, I = d.I, from = e === 'b' ? [I.ax, I.ay] : [I.bx, I.by], s = e === 'b' ? 1 : -1, tol = 10 * d.k, base = storeyView(d.base, S.f);
      const p = PR.snapPoint({ ...base, walls: base.walls.filter((q) => q.id !== d.info.id) }, w, { step: step(), tol, from }).p, L = ((p[0] - from[0]) * I.ux + (p[1] - from[1]) * I.uy) * s;
      const got = PR.setEnd(m, d.info.id, e, L); d.desc = `ปรับความยาวผนัง "${wallName(d.info.id, m)}": ${fmt(I.L)} → ${fmt(got)} ม.`;
    } else if (k === 'wall' && (d.exact || d.alt)) {
      const c = (d.axis === 'x' ? rx : ry)(d.base, d.ref), v = d.exact ? q5(c + w[d.idx] - d.start[d.idx]) : PR.snapPoint({ ...m, walls: m.walls.filter((q) => q.id !== d.info.id && (q.f || 1) === S.f) }, d.idx ? [1e6, c + w[1] - d.start[1]] : [c + w[0] - d.start[0], 1e6], { step: step(), tol: 6 * d.k }).p[d.idx];
      PR.moveWall(m, d.info.id, v); d.desc = `ย้ายผนัง "${wallName(d.info.id, m)}" (${d.axis}) ${fmt(c)} → ${fmt(v)} ม. ปลายผนังที่ชนกันตามไปด้วย`;
    } else if (k === 'grid' || (k === 'wall' && Math.abs(d.ref.o) < 0.06)) {
      const axis = k === 'grid' ? d.info.axis : d.axis, id = k === 'grid' ? d.info.id : d.ref.g, idx = axis === 'x' ? 0 : 1;
      const g = m.grids[axis].find((x) => x.id === id), old = d.base.grids[axis].find((x) => x.id === id).pos;
      const others = m.grids[axis].filter((x) => x.id !== id).map((x) => x.pos);
      const lo = Math.max(-Infinity, ...others.filter((p) => p < old)) + 0.3, hi = Math.min(Infinity, ...others.filter((p) => p > old)) - 0.3;
      const raw = k === 'grid' ? w[idx] - d.grab : old + (w[idx] - d.start[idx]);
      g.pos = Math.max(lo, Math.min(hi, q5(raw)));
      d.desc = k === 'grid'
        ? `ย้ายกริด ${id}: ${fmt(old)} → ${fmt(g.pos)} ม. (ทุกอย่างที่ผูกกับกริดนี้เลื่อนตาม)`
        : `ย้ายผนัง "${wallName(d.info.id, m)}" ไปกับกริด ${id}: ${fmt(old)} → ${fmt(g.pos)} ม.`;
    } else if (k === 'opening') {
      const o = findSel(d.info, m), I = wallInfo(m, m.walls.find((x) => x.id === o.wall));
      const u = (w[0] - I.ax) * I.ux + (w[1] - I.ay) * I.uy;
      o.at = Math.max(0, Math.min(Math.max(0, I.L - o.w), q5(u - d.grab)));
      d.desc = `เลื่อน${KIND_LABEL[o.kind]} ${o.tag} บน${wallName(o.wall, m)}: ${fmt(d.old)} → ${fmt(o.at)} ม. จากต้นผนัง`;
    } else if (k === 'plant' || k === 'furn') {
      const o = findSel(d.info, m), q = [0, 1].map((i) => q5(d.old[i] + w[i] - d.start[i])); o.at = q;
      d.desc = `ย้าย${selLabel(d.info, m)}: (${fmt(d.old[0])}, ${fmt(d.old[1])}) → (${fmt(q[0])}, ${fmt(q[1])}) ม.`;
    } else if (k === 'device') {
      const o = findSel(d.info, m), q = [0, 1].map((i) => q5(d.old[i] + w[i] - d.start[i]));
      o.at = [refNear(m, 'x', q[0]), refNear(m, 'y', q[1])].map((r, i) => ({ g: r.g, o: Math.round((q[i] - m.grids[i ? 'y' : 'x'].find((g) => g.id === r.g).pos) * 1000) / 1000 }));
      d.desc = `ย้าย${selLabel(d.info, m)}: (${fmt(d.old[0])}, ${fmt(d.old[1])}) → (${fmt(q[0])}, ${fmt(q[1])}) ม.`;
    } else if (k === 'wall') {
      const newO = q5(d.ref.o + (w[d.idx] - d.start[d.idx]));
      const wall = findSel(d.info, m);
      moveAlignment(m, d.axis, d.ref.g, d.ref.o, newO);
      const from = (d.axis === 'x' ? rx : ry)(d.base, d.ref), to = from + (newO - d.ref.o);
      d.desc = `ย้ายแนวผนัง "${wall.name || wall.id}" (${d.axis}) ${fmt(from)} → ${fmt(to)} ม.` + ' พร้อมผนัง/ห้องที่อยู่แนวเดียวกัน';
    }
    S.model = m;
    plan.render(vw(m), S.sel);
    schedule3D();
  },
  dragEnd(d) {
    if (!d.moved || d.nodrag || !d.desc) return;
    if (JSON.stringify(S.model) === JSON.stringify(d.base)) return;
    commit(d.desc, d.before);
  },
};

// ---------------- ความแม่นยำ: ขั้นระยะ พิมพ์ค่าจริง ขยับด้วยลูกศร ----------------
let pick1 = null, ruler = null, nudged = null;
const step = () => +$('#snapStep').value || 0.01;
{ const v = localStorage.getItem('home_project.step'); if ([...$('#snapStep').options].some((o) => o.value === v)) $('#snapStep').value = v; $('#snapStep').onchange = (e) => { try { localStorage.setItem('home_project.step', e.target.value); } catch { /* ไม่จำก็ใช้ได้ */ } }; }
function askLength(x, y, value, done) {
  document.querySelector('.lenbox')?.remove();
  const el = document.createElement('input'); el.className = 'lenbox'; el.inputMode = 'decimal'; el.value = value; el.setAttribute('aria-label', 'ระยะ (เมตร)');
  el.style.left = `${Math.max(4, Math.min(innerWidth - 100, x - 44))}px`; el.style.top = `${Math.max(4, Math.min(innerHeight - 40, y - 15))}px`; document.body.append(el);
  let shut = false; const close = () => { if (!shut) { shut = true; el.remove(); } };
  el.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Escape') close(); if (e.key === 'Enter') { const v = parseFloat(el.value.replace(',', '.')); close(); if (v > 0 && v < 200) done(Math.round(v * 1000) / 1000); else toast('ใส่ระยะเป็นเมตร เช่น 3.25'); } };
  el.onblur = close; setTimeout(() => { el.focus(); if (value.length > 1) el.select(); });
}
// ย้ายชิ้นที่เลือกตามระยะจริง โดยใช้ทางเดียวกับการลาก
function shiftSel(info, dx, dy, before) {
  const d = { info, start: [0, 0], exact: true, k: 1 / plan.view.s }; hooks.dragStart(d); if (d.nodrag) return false; if (before) d.before = before;
  d.moved = true; hooks.dragMove(d, [dx, dy]); hooks.dragEnd(d); return true;
}
function setDim(sel, key, old, v) {
  if (Math.abs(v - old) < 5e-4) return; const m = S.model, before = state();
  if (sel.kind === 'wall' && key === 'len') { const got = PR.setEnd(m, sel.id, 'b', v); commit(`ปรับความยาวผนัง "${wallName(sel.id)}": ${fmtL(old)} → ${fmtL(got)} ม.`, before); if (Math.abs(got - v) > 5e-4) toast(`สั้นได้แค่ ${fmtL(got)} ม. เพราะมีประตูหรือหน้าต่างบนผนัง`); return; }
  if (sel.kind === 'opening') {
    const o = findSel(sel), I = wallInfo(m, m.walls.find((w) => w.id === o.wall));
    if (key === 'w') { const w = Math.min(v, I.L - o.at); o.w = Math.round(w * 1000) / 1000; commit(`${selLabel(sel)}: กว้าง ${fmtL(old)} → ${fmtL(o.w)} ม.`, before); return; }
    const s = key === 'before' ? v - old : old - v; shiftSel(sel, I.ux * s, I.uy * s); return;
  }
  const s = key === 'neg' ? v - old : old - v, x = sel.kind === 'grid' ? sel.axis === 'x' : Math.abs(wallInfo(m, findSel(sel)).ux) < 1e-3; shiftSel(sel, x ? s : 0, x ? 0 : s);
}
function nudge(dx, dy) { // กดติดกันนับเป็นการแก้ครั้งเดียว
  const key = JSON.stringify(S.sel), now = Date.now(), n = nudged && nudged.key === key && now - nudged.t < 1500 && S.undo.at(-1) === nudged.before ? nudged : null, sel = S.sel;
  if (n) { S.undo.pop(); S.model = clone(n.before.model); S.log = [...n.before.log]; }
  const x = (n?.x || 0) + dx, y = (n?.y || 0) + dy, len = S.undo.length; shiftSel(sel, x, y); nudged = S.undo.length > len ? { key, t: now, x, y, before: S.undo.at(-1) } : null; if (n && !nudged) { save(); refresh(); }
}

const plan = new Plan2D($('#plan'), hooks);

function setTool(t) {
  if (t !== 'select' && t !== 'measure' && !needEdit()) return;
  pick1 = null; if (t !== 'measure') ruler = null;
  plan.setTool(t);
  document.querySelectorAll('[data-tool]').forEach((b) => b.classList.toggle('on', b.dataset.tool === t));
  $('#hint').textContent = {
    select: 'คลิกเลือก · คลิกตัวเลขสีน้ำเงินเพื่อพิมพ์ระยะจริง · ลาก หรือกดลูกศร (Shift = 10 เท่า) เพื่อย้าย · Alt+ลากผนัง = ย้ายผนังเดียว ไม่ย้ายกริด · ลากพื้นที่ว่าง/คลิกขวา = เลื่อนจอ · ล้อเมาส์ = ซูม',
    wall: 'คลิกจุดเริ่ม แล้วคลิกจุดปลาย หรือพิมพ์ความยาวแล้วกด Enter · จับปลาย กึ่งกลาง จุดตัด และกริดให้เอง · Esc = เลิก',
    align: 'จัดแนว: คลิกเส้นอ้างอิง (ผนังหรือกริด) แล้วคลิกผนังที่จะย้ายมาให้ตรงแนว', trim: 'ตัด/ต่อ: คลิกผนังหรือกริดที่เป็นขอบ แล้วคลิกผนังที่จะตัดหรือต่อให้ชน', measure: 'วัดระยะ: คลิกสองจุด · Esc = เลิก',
    col: 'คลิกตำแหน่งที่ต้องการลงเสา (ผูกกับกริดใกล้ที่สุด) โปรแกรมจะจัดคานและฐานรากใหม่ให้', beam: 'คลิกจุดเริ่ม แล้วคลิกจุดปลายของคาน (แนวตั้งฉากเสมอ) · Esc = เลิก', cut: 'คลิกที่เสาหรือคานที่ต้องการเอาออก โปรแกรมจะจัดช่วงคานและขนาดใหม่ให้',
    window: 'คลิกที่ผนังเพื่อใส่หน้าต่าง', door: 'คลิกที่ผนังเพื่อใส่ประตูบานเปิด', slide: 'คลิกที่ผนังเพื่อใส่ประตูบานเลื่อน',
  }[t];
}

// ---------------- แผงคุณสมบัติ ----------------
const SIDE = { 1: 'ด้านซ้ายของทิศผนัง', '-1': 'ด้านขวาของทิศผนัง' };
const RISE = { '+x': 'ลาดขึ้นไปทางขวา (x+)', '-x': 'ลาดขึ้นไปทางซ้าย (x−)', '+y': 'ลาดขึ้นไปด้านหลัง (y+)', '-y': 'ลาดขึ้นไปด้านหน้า (y−)' };

function fieldsFor(kind, o) {
  const { FINISHES, FOOTINGS, BEAMS, outlets } = cat(S.model);
  if (kind === 'grid') return [['id', 'ชื่อกริด', 'text'], ['pos', 'ตำแหน่ง (ม.)', 'num', 0.01]];
  if (kind === 'wall') return [['name', 'ชื่อ', 'text'], ['a', 'จุดเริ่ม', 'pt'], ['b', 'จุดปลาย', 'pt'], ['t', 'ความหนา (ม.)', 'num', 0.01], ['kind', 'ชนิด', 'select', { ext: 'ผนังภายนอก', int: 'ผนังภายใน' }], ...(S.model.walls.some((w) => w.fin === 'siding') ? [['fin', 'วัสดุผนัง', 'select', { brick: 'ก่ออิฐฉาบปูน', siding: 'ไม้ฝาตีซ้อนเกล็ด' }]] : [])];
  if (kind === 'room') return [['name', 'ชื่อห้อง', 'text'], ['level', 'ระดับพื้น (ม.)', 'num', 0.01], ['ceiling', 'ความสูงฝ้า (ม.)', 'num', 0.05], ['finish', 'วัสดุพื้น', 'select', FINISHES]];
  if (kind === 'roof') return [['name', 'ชื่อ', 'text'], ['pitch', 'ความลาด (องศา)', 'num', 1], ['eaveH', 'ระดับหลังอะเส (ม.)', 'num', 0.05], ...(o.pieces ? [] : [['rise', 'ทิศลาด', 'select', RISE]]),
    ['eaveRef', 'แนวหลังอะเส', 'ref', o.rise.endsWith('x') ? 'x' : 'y'], ['x0', 'ขอบซ้าย', 'ref', 'x'], ['x1', 'ขอบขวา', 'ref', 'x'], ['y0', 'ขอบหน้า', 'ref', 'y'], ['y1', 'ขอบหลัง', 'ref', 'y'], ['thick', 'ความหนา (ม.)', 'num', 0.01]];
  if (kind === 'opening') {
    const f = [['tag', 'รหัส', 'text'], ['kind', 'ชนิด', 'select', KIND_LABEL], ['at', 'ระยะจากต้นผนัง (ม.)', 'num', 0.01], ['w', 'กว้าง (ม.)', 'num', 0.01], ['h', 'สูง (ม.)', 'num', 0.01], ['sill', 'ขอบล่างสูงจากพื้น (ม.)', 'num', 0.05]];
    if (o.kind !== 'door') f.push(['panels', 'จำนวนบาน', 'int', 1]);
    if (o.kind === 'slide') f.push(['glass', 'บานกระจก', 'check']);
    if (o.kind === 'door') f.push(['side', 'เปิดไปทาง', 'select', SIDE], ['hinge', 'บานพับ', 'select', { start: 'ฝั่งต้นผนัง', end: 'ฝั่งปลายผนัง' }]);
    return f;
  }
  const types = (T) => Object.fromEntries(Object.keys(T).map((k) => [k, k]));
  if (kind === 'footing') return [['type', 'ชนิดฐานราก', 'select', types(FOOTINGS)]];
  if (kind === 'beam') return [['type', 'ชนิดคาน', 'select', types(BEAMS)]];
  if (kind === 'plant') return [['t', 'พรรณไม้', 'select', Object.fromEntries(Object.entries(PLANTS).map(([k, p]) => [k, `${p.name} (${p.sci})`]))]];
  if (kind === 'furn') return [['t', 'ชนิด', 'select', Object.fromEntries(Object.entries(FURN).map(([k, f]) => [k, f.name]))], ['rot', 'การหัน', 'select', ROTS], ...(FURN[o.t]?.perM ? [['w', 'ความยาว (ม.)', 'num', 0.1]] : [])];
  if (kind === 'device') return [['at', 'ตำแหน่ง', 'pt'], ...(o.sw ? [['sw', 'รหัสสวิตช์', 'text']] : []), ...(o.ckt ? [['ckt', 'วงจร', 'select', Object.fromEntries(outlets.map((k) => [k, k]))]] : [])];
  return [];
}

function refInputs(path, ref, axis) {
  const opts = S.model.grids[axis].map((g) => `<option ${g.id === ref.g ? 'selected' : ''}>${esc(g.id)}</option>`).join('');
  return `<span class="ref">กริด <select data-f="${path}.g" data-t="text">${opts}</select> + <input type="number" step="0.01" data-f="${path}.o" data-t="num" value="${+(ref.o || 0).toFixed(3)}"> ม.</span>`;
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

const PROJECT = { owner: 'เจ้าของอาคาร', location: 'สถานที่ก่อสร้าง', deed: 'โฉนด/น.ส.3 เลขที่', architect: 'สถาปนิก', architectNo: 'เลขใบอนุญาต (สถาปนิก)', engineer: 'วิศวกรโครงสร้าง', engineerNo: 'เลขใบอนุญาต (วิศวกร)', electrical: 'วิศวกรไฟฟ้า', electricalNo: 'เลขใบอนุญาต (ไฟฟ้า)', sanitaryEng: 'วิศวกรสุขาภิบาล', sanitaryNo: 'เลขใบอนุญาต (สุขาภิบาล)', drawn: 'ผู้เขียนแบบ', soil: 'ผลทดสอบดิน' };
const open = new Set();
function reviewHTML(m) {
  const rev = structuralReview(m), chk = permitChecks(m), bad = chk.filter((c) => !c.ok), q = quantities(m), S0 = m.site, { ORIGINAL_BOQ, structNo, steelGroups, STEEL } = cat(m);
  const steel0 = steelGroups ? steelGroups.reduce((a, g) => a + g[2], 0) : Object.keys(STEEL).reduce((a, k) => a + (ORIGINAL_BOQ[k] || 0), 0) || undefined;
  const sec = (id, title, body) => `<details data-sec="${id}" ${open.has(id) ? 'open' : ''}><summary>${title}</summary>${body}</details>`;
  const badge = (n) => `<span class="badge ${n ? 'bad' : ''}">${n || '✓'}</span>`;
  const num = (path, label, v, step) => `<label class="f"><span>${label}</span><input data-root="1" data-f="${path}" data-t="num" type="number" step="${step}" value="${v}"></label>`;
  const cmp = (n, v, o, u) => `<tr><td>${n}</td><td>${v}</td><td>${o === undefined ? '-' : `${o} ${u}`}</td></tr>`;
  const C = cat(m), noStruct = C.custom && !C.parts.struct;
  const err = designReview(m), nb = err.filter((c) => c.level === 'bad').length;
  return sec('err', `ตรวจความผิดพลาดของแบบ <span class="badge ${nb ? 'bad' : ''}">${err.length ? `ผิด ${nb} · ควรตรวจ ${err.length - nb}` : '✓'}</span>`, (err.length ? err.map((c) => `<div class="chk ${c.level}" ${c.kind ? `data-pick="${c.kind}:${c.id}"` : ''}>${c.level === 'bad' ? '✗' : '⚠'} <small>${c.cat}</small> ${esc(c.text)}</div>`).join('') : '<p class="chk ok">✓ ไม่พบข้อผิดพลาดตามเกณฑ์ที่โปรแกรมตรวจได้</p>') + '<p class="note">กดรายการเพื่อดูจุดในแบบ เป็นเกณฑ์เบื้องต้น ไม่แทนการตรวจของวิศวกรหรือสถาปนิก</p>')
    + (C.ask?.length ? sec('ask', `AI อ่านไม่แน่ใจ ${badge(C.ask.length)}`, C.ask.map((s) => `<div class="chk bad">${esc(s)}</div>`).join('')) : '') + sec('rev', `ต้องให้วิศวกรตรวจ ${badge(rev.length)}`, rev.length ? rev.map((r) => `<div class="chk bad" ${r.kind ? `data-pick="${r.kind}:${r.id}"` : ''}>${esc(r.text)}</div>`).join('') : `<p class="note">${noStruct ? 'ยังไม่ได้นำเข้าข้อมูลโครงสร้าง จึงตรวจไม่ได้' : `โครงสร้างตรงกับแบบต้นฉบับ ${esc(structNo)} ยังไม่มีส่วนที่เปลี่ยน`}</p>`)
    + sec('chk', `เกณฑ์ขออนุญาตเบื้องต้น ${badge(bad.length)}`, chk.map((c) => `<div class="chk ${c.ok ? 'ok' : 'bad'}">${c.ok ? '✓' : '✗'} ${esc(c.name)}: ${esc(c.value)} <span class="note">(เกณฑ์ ${esc(c.rule)})</span></div>`).join('') + '<p class="note">ใช้ตรวจเบื้องต้น ต้องยืนยันกับกฎหมายฉบับปัจจุบันและข้อบัญญัติท้องถิ่น</p>')
    + sec('site', 'ที่ดิน ทิศ และฐานราก', `<label class="f"><span>ชนิดฐานราก</span><select data-root="1" data-f="structure.foundation" data-t="text"><option value="pile" ${m.structure.foundation === 'pile' ? 'selected' : ''}>เสาเข็ม (ดินรับได้ ≤ 6 ตัน/ตร.ม.)</option><option value="spread" ${m.structure.foundation === 'spread' ? 'selected' : ''}>ฐานแผ่ (ดินรับได้ > 6 ตัน/ตร.ม.)</option></select></label>`
      + num('site.north', 'แกนหลังบ้านหันไปทาง (องศา, 0=เหนือ)', S0.north, 5) + num('site.lat', 'ละติจูด', S0.lat, 0.01) + num('site.lon', 'ลองจิจูด', S0.lon, 0.01)
      + num('site.x0', 'เขตที่ดินซ้าย', S0.x0, 0.1) + num('site.x1', 'เขตที่ดินขวา', S0.x1, 0.1) + num('site.y0', 'เขตที่ดินหน้า', S0.y0, 0.1) + num('site.y1', 'เขตที่ดินหลัง', S0.y1, 0.1))
    + gardenHTML(m) + interiorHTML(m) + lookHTML(m)
    + sec('proj', 'ข้อมูลโครงการ (ลงหัวกระดาษ)', Object.entries(PROJECT).map(([k, l]) => `<label class="f"><span>${l}</span><input data-root="1" data-f="project.${k}" data-t="text" value="${esc(m.project[k])}"></label>`).join(''))
    + sec('qty', 'ปริมาณวัสดุหลัก', `<table><tr><th>รายการ</th><th>แบบนี้</th><th>ปร.4 เดิม</th></tr>${cmp('เสาเข็ม', q.piles, ORIGINAL_BOQ.piles, 'ต้น')}${cmp('คอนกรีต', q.concrete.toFixed(1), ORIGINAL_BOQ.concrete, 'ลบ.ม.')}${['RB6', 'RB9', 'DB12', 'DB16', 'DB20'].filter((k) => ORIGINAL_BOQ[k]).map((k) => cmp(k, q.rebar[k].toFixed(0), ORIGINAL_BOQ[k], 'กก.')).join('')}${cmp('เหล็กหลังคา', Object.values(q.steel).reduce((a, b) => a + b, 0).toFixed(0), steel0, 'กก.')}${cmp('แผ่นหลังคา', q.roofArea.toFixed(0), ORIGINAL_BOQ.roof, 'ตร.ม.')}</table><p class="note">คิดสุทธิจากแบบ ปร.4 เดิมรวมเผื่อเสียหาย/ทาบเหล็ก</p>`);
}
function gardenHTML(m) {
  const { g, count, area } = gardenQty(m), opt = Object.entries(PLANTS).map(([k, p]) => `<option value="${k}">${esc(p.name)}</option>`).join('');
  return `<details data-sec="garden" ${open.has('garden') ? 'open' : ''}><summary>จัดสวนรอบบ้าน <span class="badge">${g.plants.length} ต้น</span></summary>
    <table>${Object.entries(count).map(([k, n]) => `<tr><td>${esc(PLANTS[k].name)}</td><td>${n} ต้น</td></tr>`).join('')}${Object.entries(ZONES).filter(([k]) => area[k]).map(([k, z]) => `<tr><td>${esc(z[0])}</td><td>${area[k].toFixed(1)} ตร.ม.</td></tr>`).join('')}</table>
    <label class="f"><span>แนวสวน</span><select id="gStyle"><option value="lawn" ${g.style !== 'easy' ? 'selected' : ''}>สนามหญ้าและไม้ยืนต้น</option><option value="easy" ${g.style === 'easy' ? 'selected' : ''}>ดูแลง่าย กรวดและไม้ทนแล้ง</option></select></label>
    <div class="row"><button data-act="regarden">จัดสวนใหม่</button></div><label class="f"><span>เพิ่มต้นไม้</span><select id="gAdd">${opt}</select></label><div class="row"><button data-act="addPlant">+ เพิ่ม</button></div>
    <p class="note">${m.garden ? 'สวนที่จัดเอง' : 'จัดให้อัตโนมัติจากแบบ'} · เลือกงาน "จัดสวน" เหนือแปลนเพื่อลากย้ายต้นไม้ · ราคาต้นไม้เป็นราคาประเมิน</p></details>`;
}
// สวนที่ยังจัดอัตโนมัติ: เก็บลงแบบก่อนแก้ครั้งแรก
function ownGarden() { if (!S.model.garden) S.model.garden = clone(gardenOf(S.model)); }
// เฟอร์นิเจอร์: จัดอัตโนมัติจนกว่าจะแก้เอง
function ownInterior() { if (!S.model.interior) S.model.interior = clone(interiorOf(S.model)); }
const baht = (v) => Math.round(v).toLocaleString('th-TH');
function interiorHTML(m) {
  const I = interiorOf(m), rows = interiorQty(m), total = I.items.reduce((a, it) => { const p = priceOf(it); return a + p[0] + p[1]; }, 0), opt = Object.entries(FURN).map(([k, f]) => `<option value="${k}">${esc(f.name)}</option>`).join('');
  return `<details data-sec="interior" ${open.has('interior') ? 'open' : ''}><summary>ตกแต่งภายใน <span class="badge">${I.items.length} ชิ้น</span></summary>
    <table>${rows.map((r) => `<tr><td>${esc(FURN[r.t].name)}${FURN[r.t].perM ? ` ยาว ${fmt(sizeOf(r.it)[0])} ม.` : ''}</td><td>${r.n}</td></tr>`).join('')}<tr><th>ราคาประเมินรวม</th><th>${baht(total)} บาท</th></tr></table>
    <div class="row"><button data-act="refurn">จัดเฟอร์นิเจอร์ใหม่</button></div><label class="f"><span>เพิ่ม</span><select id="fAdd">${opt}</select></label><div class="row"><button data-act="addFurn">+ เพิ่ม</button></div>
    <p class="note">${m.interior ? 'จัดเอง' : 'จัดให้อัตโนมัติตามชนิดห้อง เว้นประตู หน้าต่าง และบันได'} · เลือกงาน "ตกแต่งภายใน" เหนือแปลนเพื่อลากย้าย · กด R หมุนชิ้นที่เลือก · ราคาเป็นราคาประเมิน</p></details>`;
}
// สีทาและสีหลังคา (ใช้ทั้งโหมดปกติและโหมดสมจริง)
const PALETTE = { wallExt: ['#e6dccb', '#f2efe6', '#d9c7a6', '#c8d3cf', '#b9b2a6', '#e8d8c3'], wallInt: ['#f4f0e8', '#ffffff', '#efe6d6', '#e3ece6', '#eae3f0', '#f3e2cf'], roof: ['#8a4b38', '#5b5f66', '#3d4a5c', '#6b4a35', '#2f5d4a', '#a0522d'] };
// ส่วนตกแต่งแบบสมัยใหม่: ไม่เลือก = ของเดิม · ชุดสีกดครั้งเดียวได้ทั้งหลัง
const LOOK_LABEL = { wallExt: 'สีทาภายนอก', wallInt: 'สีทาภายใน', roof: 'สีหลังคา', trim: 'ขอบหลังคา/เชิงชาย', soffit: 'ฝ้าชายคา', frame: 'วงกบ/กรอบหน้าต่าง', door: 'บานประตูหน้า', accent: 'ผิวตกแต่ง', base: 'แถบฐานผนัง', step: 'ขั้นบันได/เฉลียง' };
const LOOK_BASE = { trim: '#4a3a30', soffit: '#b98250', frame: '#202326', door: '#a56c3d', accent: '#a87443', base: '#9a9ca0', step: '#bdb6a9' };
const THEMES = {
  nordic: ['นอร์ดิก ขาว–ไม้–ดำ', { wallExt: '#f4f2ec', wallInt: '#f7f7f5', roof: '#5b6672', trim: '#fbfbf8', soffit: '#b07a45', frame: '#1c1e20', door: '#7a5230', accent: '#b07a45', step: '#a9793f', tile: 'flat', hood: 'none' }],
  muji: ['มูจิ ขาว–ไม้อ่อน', { wallExt: '#f5f6f8', wallInt: '#f7f7f5', roof: '#8d868a', trim: '#dcc49a', case: '#f7f7f8', canopy: '#fbfbfb', soffit: '#f4f4f4', under: '#a87443', frame: '#a87443', door: '#8a4c2a', accent: '#a87443', step: '#ddd3c6', tile: 'flat', hood: 'none' }],
  minimal: ['มินิมอล ขาว–เทาเข้ม', { wallExt: '#f3f4f5', wallInt: '#f7f7f5', roof: '#4a4a52', trim: '#fafafa', soffit: '#f6f6f6', frame: '#a8693a', door: '#a8693a', accent: '#a8693a', step: '#cdb898', tile: 'flat', hood: 'none' }],
  pastel: ['พาสเทล เขียวนวล', { wallExt: '#f4f3ef', wallInt: '#f7f7f5', roof: '#8b91a3', trim: '#fbfbf9', soffit: '#f5f5f2', under: '#a9785a', frame: '#b98256', door: '#c08a58', accent: '#b4cfc4', step: '#dcdcd8', tile: 'flat', hood: 'none' }],
  cottage: ['คอทเทจ ขาว–มินต์', { wallExt: '#f7f8f3', wallInt: '#f7f7f5', roof: '#e4e6e8', trim: '#ffffff', soffit: '#fafafa', frame: '#ffffff', door: '#f4f4f0', accent: '#b5d6c6', base: '#c5d2bf', step: '#eceae6', tile: 'flat', hood: 'none' }],
  orange: ['โมเดิร์น ส้ม–ขาว–กรม', { wallExt: '#f3efe8', wallInt: '#f7f7f5', roof: '#3c4150', trim: '#ee6f2b', case: '#f6f3ee', soffit: '#f2ece4', frame: '#17181a', door: '#8a5630', accent: '#ee6a24', base: '#8d9097', step: '#d9794a', rail: '#17181a', tile: 'flat', hood: 'none' }],
};
// แถบสี 3 โทนเหนือภาพ 3 มิติ: เลือกแล้วเห็นทันที · โหมดดู = ลองดูก่อน โหมดแก้ไข = บันทึกลงแบบ
function renderTones() {
  if (tonePv && tonePv.id !== S.model.houseId) tonePv = null;
  const L = tonePv?.look || S.model.look || {}, t = tonesOf(L), el = $('#toneBar');
  if (!el.children.length) {
    el.innerHTML = `<b>สีบ้าน</b>${[['หลัก 60%', 'ผนัง'], ['รอง 30%', 'หลังคา ขอบ วงกบ'], ['เน้น 10%', 'ประตู ไม้ ระแนง ฝ้าชายคา']].map(([n, d], i) => `<label title="${d}"><input type="color" data-tone="${i}" aria-label="สี${n} ${d}">${n}</label>`).join('')}<div class="tones">${Object.entries(TONES).map(([k, [n, ...c]]) => `<button data-tones="${k}" title="${n}" aria-label="ชุดสี ${n}">${c.map((x) => `<i style="background:${x}"></i>`).join('')}</button>`).join('')}</div><button id="toneKeep" class="primary" hidden>ใช้สีนี้</button>`;
    const pick = (c, name, done) => { const old = tonePv?.look || S.model.look || {}, look = toneLook(...c, { ...(old.tile ? { tile: old.tile } : {}), ...(old.hood ? { hood: old.hood } : {}) }); if (done && S.edit) { tonePv = null; const before = state(); S.model.look = look; commit(`สีบ้าน: ${name}`, before); } else { tonePv = { id: S.model.houseId, look, name }; schedule3D(); renderTones(); } };
    const cur = () => [...el.querySelectorAll('[data-tone]')].map((x) => x.value);
    el.addEventListener('input', (e) => { if (e.target.dataset.tone) pick(cur(), 'เลือกเอง', false); });
    el.addEventListener('change', (e) => { if (e.target.dataset.tone && S.edit) pick(cur(), `เลือกเอง ${cur().join(' ')}`, true); });
    el.addEventListener('click', (e) => { const b = e.target.closest('[data-tones]'); if (b) { const [n, ...c] = TONES[b.dataset.tones]; pick(c, n, true); } if (e.target.id === 'toneKeep' && tonePv && needEdit()) { const { look, name } = tonePv, before = state(); tonePv = null; S.model.look = look; commit(`สีบ้าน: ${name}`, before); } });
  }
  el.querySelectorAll('[data-tone]').forEach((x, i) => { if (document.activeElement !== x || x.value !== t[i]) x.value = t[i]; });
  el.querySelectorAll('[data-tones]').forEach((b) => b.classList.toggle('on', TONES[b.dataset.tones].slice(1).join() === t.join())); $('#toneKeep').hidden = !tonePv;
}
function lookHTML(m) {
  const L = m.look || {}, base = { wallExt: '#e6dccb', wallInt: '#f4f0e8', roof: '#8a4b38' }, lab = { wallExt: 'สีทาภายนอก', wallInt: 'สีทาภายใน', roof: 'สีหลังคา' };
  return `<details data-sec="look" ${open.has('look') ? 'open' : ''}><summary>สี วัสดุ และสไตล์สมัยใหม่</summary><p class="note">เลือกชุดสีทั้งหลังในครั้งเดียว แล้วปรับทีละส่วนได้</p><div class="themes">${Object.entries(THEMES).map(([k, [n, t]]) => `<button data-theme="${k}"><i>${[t.wallExt, t.accent, t.frame, t.roof].map((c) => `<b style="background:${c}"></b>`).join('')}</i>${n}</button>`).join('')}<button data-theme="">คืนชุดสีตั้งต้นของแบบ</button></div>${Object.keys(lab).map((k) => `<label class="f"><span>${lab[k]}</span><input type="color" data-root="1" data-f="look.${k}" data-t="text" value="${esc(L[k] || base[k])}"></label><div class="swatch">${PALETTE[k].map((c) => `<button data-look="${k}:${c}" style="background:${c}" title="${c}"></button>`).join('')}</div>`).join('')}
    ${Object.keys(LOOK_BASE).map((k) => `<label class="f"><span>${LOOK_LABEL[k]}${L[k] ? `<button class="link sm" data-look="${k}:">ใช้ค่าเดิม</button>` : ''}</span><input type="color" data-root="1" data-f="look.${k}" data-t="text" value="${esc(L[k] || LOOK_BASE[k])}"></label>`).join('')}
    <label class="f"><span>แบบกระเบื้อง</span><select data-root="1" data-f="look.tile" data-t="text"><option value="wave" ${L.tile !== 'flat' ? 'selected' : ''}>ลอนโค้ง</option><option value="flat" ${L.tile === 'flat' ? 'selected' : ''}>แผ่นเรียบสมัยใหม่</option></select></label>
    <label class="f"><span>คิ้วปูนเหนือช่องเปิด</span><select data-root="1" data-f="look.hood" data-t="text"><option value="on" ${L.hood !== 'none' ? 'selected' : ''}>มี</option><option value="none" ${L.hood === 'none' ? 'selected' : ''}>ไม่มี (เรียบแบบสมัยใหม่)</option></select></label>
    <p class="note">สีสินค้าจริงที่เลือกไว้ใช้ก่อนสีนี้ · เปิด "สมจริง" ในภาพ 3 มิติเพื่อดูลายกระเบื้อง ผิวปูน ลอนหลังคา ฝ้า และดวงโคม</p></details>`;
}
$('#props').addEventListener('toggle', (e) => { const k = e.target.dataset?.sec; if (k) e.target.open ? open.add(k) : open.delete(k); }, true);

function renderPanel() {
  if (S.col) { S.advice = columnAdvice(S.model, S.col); $('#props').innerHTML = columnPanel(S.col, S.advice, S.colScope); return; }
  const el = $('#props'), m = S.model, o = findSel(), { FOOTINGS, BEAMS, DEVICES } = cat(m);
  if (!o) {
    const G = planGeometry(m);
    const total = G.rooms.reduce((a, r) => a + r.area, 0);
    el.innerHTML = `<h3>ทั้งหลัง</h3>
      <label class="f"><span>ชื่อแบบ</span><input data-root="1" data-f="name" data-t="text" value="${esc(m.name)}"></label>
      <label class="f"><span>ระดับพื้นภายใน (ม.)</span><input data-root="1" data-f="floorLevel" data-t="num" type="number" step="0.01" value="${m.floorLevel}"></label>
      <h4>เส้นกริด (ลากวงกลมในแปลนได้)</h4>
      <div class="grids">${['x', 'y'].map((ax) => m.grids[ax].map((g, i) => `<label class="f sm"><span>กริด ${esc(g.id)}</span><input data-root="1" data-f="grids.${ax}.${i}.pos" data-t="num" type="number" step="0.01" value="${g.pos}"></label>`).join('')).join('')}</div>
      <h4>หลังคา</h4>${m.roofs.map((r) => `<button class="link" data-pick="roof:${r.id}">${esc(r.name)} · ${r.pitch}° · หลังอะเส +${fmt(r.eaveH)}</button>`).join('')}
      <h4>พื้นที่ห้อง</h4><table>${G.rooms.map((r, i) => `${m.upper && (m.rooms[i].f || 1) !== (i ? m.rooms[i - 1].f || 1 : 0) ? `<tr><th colspan="2">ชั้น ${m.rooms[i].f || 1}</th></tr>` : ''}<tr data-pick="room:${r.id}"><td>${esc(r.name)}</td><td>${r.area.toFixed(2)} ตร.ม.</td></tr>`).join('')}
      <tr><th>รวม</th><th>${total.toFixed(2)} ตร.ม.</th></tr></table>
      ${reviewHTML(m)}
      <p class="note">${esc(m.source || '')}</p>`;
    return;
  }
  const kindName = { grid: 'เส้นกริด', wall: 'ผนัง', opening: KIND_LABEL[o.kind], room: 'ห้อง', roof: 'หลังคา', plant: 'ต้นไม้', furn: 'เฟอร์นิเจอร์และครุภัณฑ์', footing: 'ฐานราก', beam: 'คาน', device: 'อุปกรณ์ไฟฟ้า' }[S.sel.kind];
  let html = `<h3>${kindName} <small>${esc(S.sel.kind === 'furn' ? FURN[o.t]?.name || o.id : o.tag || o.name || o.type || o.id)}</small></h3>`;
  html += fieldsFor(S.sel.kind, o).map((f) => fieldHTML(o, f)).join('');
  if (S.sel.kind === 'wall') {
    const I = wallInfo(m, o), ops = m.openings.filter((x) => x.wall === o.id);
    html += `<p class="note">ยาว ${fmt(I.L)} ม. · ลากผนังในแปลนเพื่อย้าย (ห้องและผนังแนวเดียวกันขยับตาม)</p>`;
    if (o.kind === 'ext') html += `<h4>ผิวตกแต่งด้านนอก</h4>${(o.skin || []).map((s, i) => `<div class="row"><span class="note">${esc(SKINS[s.k])}${s.u0 === undefined ? ' ทั้งผนัง' : ` ช่วง ${fmt(s.u0)}–${fmt(s.u1)} ม.`}</span><button data-skindel="${i}">ลบ</button></div>`).join('')}<div class="row">${['slat', 'lap', 'paint', 'wood'].map((k) => `<button data-skin="${k}">+ ${SKINS[k]}</button>`).join('')}</div><p class="note">ปูทั้งผนังจากระดับพื้นถึงหลังคา เว้นช่องเปิดให้เอง สีตาม "ผิวตกแต่ง" ในเมนูสี</p>`;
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
  if (S.sel.kind === 'footing') { const F = FOOTINGS[o.type]; html += `<p class="note">${F.w.toFixed(2)}×${F.d.toFixed(2)} ม. หนา ${F.t.toFixed(2)} ม. · ${F.mesh ? `RB${F.mesh[0]}@${F.mesh[1]} # สองชั้น` : `${F.bars}+${F.barsY ?? F.bars} DB12 #`} · เสาเข็ม ${F.piles.length} ต้น (${F.ref})</p><p class="chk bad">เปลี่ยนชนิดฐานรากต้องให้วิศวกรรับรอง</p>`; }
  if (S.sel.kind === 'beam') { const B = BEAMS[o.type], f = (l) => l.map(([n, d]) => `${n}DB${d}`).join('+'); html += `<p class="note">${B.b.toFixed(2)}×${B.h.toFixed(2)} ม. · บน ${f(B.top)} · ล่าง ${f(B.bot)} · ปลอก RB${B.stir[0]} @${B.stir[1]} (${B.ref})${B.sup ? '<br>' + B.sup : ''}</p><p class="chk bad">เปลี่ยนชนิดคานต้องให้วิศวกรรับรอง</p>`; }
  if (S.sel.kind === 'plant') { const P = PLANTS[o.t]; html += `<p class="note">${esc(P.note)} · ขนาดปลูก ${esc(P.size)} · โตเต็มที่สูงราว ${P.h} ม. ทรงพุ่ม ${P.d} ม. · ลากในผังจัดสวนเพื่อย้าย</p><p class="note">ใบ: ${esc(P.leafNote || '-')}${P.flowerNote ? `<br>ดอก: ${esc(P.flowerNote)}` : ''}<br>ช่วงออกดอก: ${esc(P.bloom || '-')} · ไหวตามลม ${P.flex >= 0.6 ? 'มาก' : P.flex >= 0.35 ? 'ปานกลาง' : 'น้อย'}</p><div class="row"><button data-act="del" class="danger">ลบต้นนี้</button></div>`; }
  if (S.sel.kind === 'furn') { const F = FURN[o.t], [fw, fd, fh] = sizeOf(o), pr = priceOf(o); html += `<p class="note">กว้าง ${fmt(fw)} × ลึก ${fmt(fd)} × สูง ${fmt(fh)} ม. · ชั้น ${o.f || 1} · ราคาประเมิน ${baht(pr[0] + pr[1])} บาท · ลากในแปลน "ตกแต่งภายใน" เพื่อย้าย</p><div class="row"><button data-act="rotFurn">หมุน 90° (R)</button><button data-act="del" class="danger">ลบ</button></div>`; }
  if (S.sel.kind === 'device') html += `<p class="note">${esc(DEVICES[o.t].name)} · ระดับติดตั้ง +${fmt(deviceHeight(m, o))} ม. · ลากในแบบเพื่อย้าย สายไฟตามไปด้วย</p>`;
  html += `<div class="row"><button data-act="desel">ยกเลิกการเลือก</button></div>`;
  el.innerHTML = html;
}

// ---------------- เสารายต้น: แก้ความสูง ขนาด เหล็ก ----------------
S.colScope = 'one';
function changeColumn(patch) {
  const I = S.col; if (!I || !patch || !needEdit()) return refresh();
  const before = state(), r = editColumn(S.model, I.id, patch, S.colScope); if (r.error) { S.model = before.model; toast(r.error); return refresh(); }
  if (JSON.stringify(before.model.structure) === JSON.stringify(S.model.structure)) return refresh();
  commit(`${columnName(I)} ที่ ${P2([I.x, I.y])}${r.n > 1 ? ` และต้นที่เหมือนกัน รวม ${r.n} ต้น` : ''}: ${patchText(I, patch)}${r.beams ? ` · คานเลื่อนตาม ${r.beams} เส้น` : ''}`, before);
}
$('#props').addEventListener('change', (e) => { const k = e.target.dataset?.col; if (!k || !S.col) return; if (k === 'scope') { S.colScope = e.target.value; return; } changeColumn(columnPatch(S.col, k, e.target.value)); });
$('#props').addEventListener('click', (e) => {
  const f = e.target.closest('[data-colfix]'); if (f && S.col) return changeColumn(S.advice.list[+f.dataset.colfix].fix.patch);
  if (e.target.closest('[data-act=colReset]') && S.col && needEdit()) { const before = state(), name = columnName(S.col), r = resetColumn(S.model, S.col.id); if (r.error) { S.model = before.model; toast(r.error); return refresh(); } commit(`คืนค่าเดิมของ${name} ที่ ${P2([S.col.x, S.col.y])}`, before); }
});
// คลิกใน 3 มิติ (ไม่ใช่ลากหมุน): เลือกเสา คาน หรือฐานรากที่จุดนั้น
{
  const el = three.renderer.domElement; let at = null;
  el.addEventListener('pointerdown', (e) => { at = e.button === 0 && e.isPrimary ? [e.clientX, e.clientY] : null; });
  el.addEventListener('pointerup', (e) => {
    const a = at; at = null; if (!a || Math.hypot(e.clientX - a[0], e.clientY - a[1]) > 5 || three.drive || tour || three.model?.houseId !== S.model.houseId) return;
    let hit = null, id = null; for (const dx of [0, -4, 4]) { const h = three.pick(e.clientX + dx, e.clientY); hit ||= h; if (h) id = postAt(S.model, ...h.point); if (id || hit?.pick) break; } // เสาเล็กเมื่อมองจากไกล: เผื่อข้างละ 4 พิกเซล
    if (!hit) return; const I = id && !hit.pick ? columnInfo(S.model, id) : null;
    if (I) { S.sel = { kind: 'post', id }; showStorey(storeyOf(S.model, I)); refresh(); } else if (hit.pick) hooks.select(hit.pick);
  });
}
$('#props').addEventListener('change', (e) => {
  const el = e.target.closest('[data-f]');
  if (!el) return;
  if (!el.dataset.root && S.sel?.kind === 'plant') ownGarden();
  if (!el.dataset.root && S.sel?.kind === 'furn') ownInterior();
  if (el.dataset.root && el.dataset.f.startsWith('look.')) S.model.look ||= {};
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
  if (el.dataset.root && key === 'floorLevel') m.rooms.forEach((r) => { if (!(r.f > 1) && Math.abs(r.level - old) < 1e-6) r.level = v; });
  tgt[key] = v;
  if (!el.dataset.root && S.sel.kind === 'opening' && key === 'tag' && cat(m).OPENING_TYPES[v]) Object.assign(tgt, { fix: undefined, fixTop: undefined, peak: undefined, tops: undefined, grid: undefined, trim: undefined, sideLight: undefined, oval: undefined, shape: undefined, louver: undefined, wood: undefined, pvc: undefined }, cat(m).OPENING_TYPES[v]); // เปลี่ยนรหัส = ใช้ขนาดตามตาราง
  const show = (x) => (x === undefined || x === '' ? 'ค่าตั้งต้น' : typeof x === 'number' ? fmtL(x) : x);
  const desc = el.dataset.root && path[0] === 'grids'
    ? `ย้ายกริด ${m.grids[path[1]][path[2]].id}: ${fmt(old)} → ${fmt(v)} ม. (ทุกอย่างที่ผูกกับกริดนี้เลื่อนตาม)`
    : `${el.dataset.root ? 'ทั้งหลัง' : selLabel()}: ${label} ${show(old)} → ${show(v)}`;
  commit(desc, before);
});

function pickItem(kind, id) {
    // สลับแปลนไปงานที่แสดงของชิ้นนั้น
    const o = findSel({ kind, id }), d = !o ? null : kind === 'footing' ? 'found' : kind === 'beam' ? (o.level === 'roof' ? 'roofbeam' : 'floor') : kind === 'plant' ? 'garden' : kind === 'furn' ? 'interior' : kind === 'device' ? (['down', 'batten', 'wall', 'sw', 'photo'].includes(o.t) ? 'light' : 'power') : ['wall', 'opening', 'room', 'roof'].includes(kind) ? 'arch' : null;
    if (d && plan.opts.disc !== d) { $('#disc').value = d; $('#disc').onchange({ target: $('#disc') }); }
    S.sel = { kind, id };
    if (kind === 'post') { if (o) showStorey(storeyOf(S.model, o)); return refresh(); }
    const k = kind === 'opening' ? S.model.walls.find((w) => w.id === o?.wall) : o; if (k && kind !== 'roof' && !((k.f || 1) < S.f && k.top > levelOf(S.model, S.f))) showStorey(k.f || 1);
  refresh();
}
$('#props').addEventListener('click', (e) => {
  const pick = e.target.closest('[data-pick]');
  if (pick) { const [kind, id] = pick.dataset.pick.split(':'); return pickItem(kind, id); }
  const th = e.target.closest('[data-theme]');
  if (th) { if (!needEdit()) return; const before = state(), t = THEMES[th.dataset.theme]; if (t) S.model.look = { ...t[1] }; else S.model.look = defaultHouse(S.model.houseId).look; tonePv = null; commit(t ? `ชุดสี: ${t[0]}` : 'คืนชุดสีตั้งต้นของแบบ', before); return; }
  const lk = e.target.closest('[data-look]');
  if (lk) { if (!needEdit()) return; const [k, c] = lk.dataset.look.split(':'), before = state(), old = S.model.look?.[k]; S.model.look = { ...(S.model.look || {}), [k]: c }; if (!c) delete S.model.look[k]; e.preventDefault(); commit(`${LOOK_LABEL[k]}: ${old || 'ค่าตั้งต้น'} → ${c || 'ค่าตั้งต้น'}`, before); return; }
  const sk = e.target.closest('[data-skin]')?.dataset.skin, sd = e.target.closest('[data-skindel]')?.dataset.skindel, wl = S.sel?.kind === 'wall' && findSel();
  if (wl && (sk || sd !== undefined)) { if (!needEdit()) return; const before = state(); if (sk) wl.skin = [...(wl.skin || []).filter((s) => s.u0 !== undefined), { k: sk, c: 'accent' }]; else { wl.skin.splice(+sd, 1); if (!wl.skin.length) delete wl.skin; } commit(`${wl.name}: ${sk ? `ตกแต่งด้วย${SKINS[sk]}` : 'ลบผิวตกแต่ง'}`, before); return; }
  const act = e.target.closest('[data-act]')?.dataset.act;
  if (act === 'desel') { S.sel = null; refresh(); }
  if (act === 'regarden' && needEdit()) { const before = state(), st = $('#gStyle').value; S.model.garden = makeGarden(S.model, st); S.sel = null; commit(`จัดสวนใหม่แบบ${st === 'easy' ? 'ดูแลง่าย' : 'สนามหญ้าและไม้ยืนต้น'} ${S.model.garden.plants.length} ต้น`, before); }
  if (act === 'addPlant' && needEdit()) {
    const before = state(), t = $('#gAdd').value, S0 = S.model.site; ownGarden(); const g = S.model.garden, n = g.plants.length, id = `p${Math.max(0, ...g.plants.map((p) => +p.id.slice(1) || 0)) + 1}`;
    g.plants.push({ id, t, at: [Math.round((S0.x0 + 1.5 + (n % 5) * 0.6) * 100) / 100, Math.round((S0.y0 + 1.5) * 100) / 100] }); S.sel = { kind: 'plant', id }; commit(`เพิ่มต้น${PLANTS[t].name}`, before);
  }
  if (act === 'del') deleteSel();
  if (act === 'refurn' && needEdit()) { const before = state(); S.model.interior = makeInterior(S.model); S.sel = null; commit(`จัดเฟอร์นิเจอร์ใหม่ ${S.model.interior.items.length} ชิ้น`, before); }
  if (act === 'addFurn' && needEdit()) {
    const before = state(), t = $('#fAdd').value; ownInterior(); const I = S.model.interior, id = `i${Math.max(0, ...I.items.map((p) => +p.id.slice(1) || 0)) + 1}`, v = vw(), r = v.rooms.find((q) => !/เฉลียง|ระเบียง|จอดรถ/.test(q.name)) || v.rooms[0];
    const P = r ? r.poly.map((q) => [rx(v, q[0]), ry(v, q[1])]) : [[0, 0]], at = [0, 1].map((i) => Math.round((P.reduce((a, q) => a + q[i], 0) / P.length) * 20) / 20);
    I.items.push({ id, t, f: S.f, at, rot: 0 }); S.sel = { kind: 'furn', id }; commit(`เพิ่ม${FURN[t].name}`, before);
  }
  if (act === 'rotFurn') rotateFurn();
  if (act === 'addWin' || act === 'addDoor') {
    const I = wallInfo(S.model, findSel());
    hooks.addOpening(S.sel.id, [I.ax + I.ux * I.L / 2, I.ay + I.uy * I.L / 2], act === 'addWin' ? 'window' : 'door');
  }
});

function rotateFurn() {
  const o = findSel(); if (!o || S.sel.kind !== 'furn' || !needEdit()) return;
  const before = state(); ownInterior(); const it = S.model.interior.items.find((x) => x.id === o.id), old = it.rot || 0; it.rot = (old + 90) % 360;
  commit(`หมุน${FURN[it.t].name} ${old}° → ${it.rot}°`, before);
}
function deleteSel() {
  const o = findSel();
  if (o && (S.sel.kind === 'beam' || S.sel.kind === 'footing')) { // ลบคาน/ฐานรากที่เลือก = เอาคาน/เสาตรงนั้นออก
    const m = S.model, p = S.sel.kind === 'footing' ? pt(m, o.at) : ((a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2])(pt(m, o.a), pt(m, o.b));
    if (needEdit() && hooks.structClick('cut', p)) S.sel = null;
    return;
  }
  if (!o || !['wall', 'opening', 'room', 'plant', 'furn'].includes(S.sel.kind) || !needEdit()) return;
  const before = state(), m = S.model, label = selLabel();
  if (S.sel.kind === 'plant') { ownGarden(); m.garden.plants = m.garden.plants.filter((p) => p.id !== o.id); }
  if (S.sel.kind === 'furn') { ownInterior(); m.interior.items = m.interior.items.filter((p) => p.id !== o.id); }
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

let syncRibbon = null; // แถบเครื่องมือและรายการมุมมอง
function refresh() {
  S.col = S.sel?.kind === 'post' ? columnInfo(S.model, S.sel.id) : null; if (S.sel?.kind === 'post' && !S.col) S.sel = null;
  plan.render(vw(), S.sel);
  renderTones(); schedule3D();
  renderPanel();
  document.body.classList.toggle('editing', S.edit);
  $('#editOn').hidden = S.edit; $('#editDone').hidden = $('#editCancel').hidden = !S.edit; $('#modeText').textContent = S.edit ? `โหมดแก้ไข · แก้แล้ว ${Math.max(0, S.log.length - (S.round?.log.length || 0))} รายการ` : 'โหมดดู';
  if (!S.edit) $('#props').querySelectorAll('[data-f], [data-col], [data-colfix], [data-act]:not([data-act=desel])').forEach((x) => { x.disabled = true; });
  renderLog();
  $('#house').value = S.model.houseId;
  $('#storey').hidden = !S.model.upper?.length; $('#storey').innerHTML = storeys(S.model).map((f) => `<option value="${f}">ชั้น ${f} (+${fmt(levelOf(S.model, f))})</option>`).join(''); $('#storey').value = S.f;
  $('#aiEdit').hidden = !isCustomId(S.model.houseId);
  const noHvac = cat(S.model).noHvac;
  $('#disc option[value="hvac"]').hidden = $('[data-ly="hvac"]').parentElement.hidden = !!noHvac;
  $('#docName').textContent = S.model.name === cat(S.model).name ? '' : S.model.name;
  { const n = allChecks(S.model), bad = n.some((c) => c.level === 'bad'); $('#checkN').textContent = n.length || '✓'; $('#checkN').className = `badge ${bad ? 'bad' : ''}`; }
  $('#undo').disabled = !S.edit || !S.undo.length;
  $('#redo').disabled = !S.edit || !S.redo.length;
  $('#reset').disabled = $('#aiEdit').disabled = !S.edit;
  document.querySelectorAll('[data-tool]:not([data-tool=select], [data-tool=measure])').forEach((b) => { b.disabled = !S.edit; });
  syncRibbon?.();
}

$('#disc').innerHTML = Object.entries(DISCIPLINES).map(([k, l]) => `<option value="${k}">${l}</option>`).join('');
// ---------------- เลือกบ้าน ----------------
// เปลี่ยนชั้นที่แสดงในแปลน และชั้นที่ตัดดูในภาพ 3 มิติ
function showStorey(f) { if (!storeys(S.model).includes(f) || f === S.f) return; S.f = f; three.opts.storey = f; plan.fit(vw()); }
$('#storey').onchange = (e) => { S.sel = null; showStorey(+e.target.value); refresh(); };
const byName = new Intl.Collator('th', { numeric: true }).compare; // เรียงตามชื่อบ้าน เลขในชื่อเรียงแบบตัวเลข (2 ก่อน 10)
const listHouses = () => { $('#house').innerHTML = Object.values(HOUSES).sort((a, b) => byName(a.label, b.label)).map((h) => `<option value="${h.id}">${esc(h.label)}</option>`).join(''); };
listHouses();
const openHouse = (id) => {
  setTool('select');
  loadHouse(id);
  localStorage.setItem(CURRENT, S.model.houseId);
  three.opts.storey = S.f;
  if (cat(S.model).noHvac && plan.opts.disc === 'hvac') { $('#disc').value = 'arch'; $('#disc').onchange({ target: $('#disc') }); }
  three.framed = false;
  plan.fit(vw());
  refresh();
  toast(`เปิด${S.model.name}${S.log.length ? ` (มีงานที่แก้ไว้ ${S.log.length} รายการ)` : ''}`);
};

// แก้แบบหลักในคลัง: ก่อนจบการแก้หรือออกจากบ้านหลังนี้ แสดงต้นฉบับให้ยืนยันอีกครั้ง
const waiting = (id, on) => { const k = 'home_project.unconfirmed'; let l = []; try { l = JSON.parse(localStorage.getItem(k)) || []; } catch { /* เริ่มใหม่ */ } if (on !== undefined) localStorage.setItem(k, JSON.stringify(on ? [...new Set([...l, id])] : l.filter((x) => x !== id))); return l.includes(id); }; // แบบหลักที่แก้แล้วยังไม่ได้ยืนยัน (เช่น ปิดหน้าไปก่อน)
async function confirmOriginal() {
  const r = S.round, id = S.model.houseId;
  if (!S.edit || isCustomId(id) || !r || (JSON.stringify(r.model) === JSON.stringify(S.model) && !(waiting(id) && S.log.length))) return true;
  if ($('#confirmDlg').open) return false;
  const ans = await reviewOriginal({ dialog: $('#confirmDlg'), orig: defaultHouse(id), now: S.model, log: S.log, canCopy: !!cat(S.model).text, structural: structuralReview(S.model).length });
  if (!ans) return false;
  waiting(id, false);
  if (ans === 'revert') { restore(r); S.undo = []; S.redo = []; if (!S.log.length) localStorage.removeItem(keyOf(id)); }
  if (ans === 'copy') { // แบบหลักกลับเป็นอย่างเดิม งานที่แก้ไปอยู่ในแบบใหม่ของผู้ใช้
    const mine = clone(S.model), log = [...S.log], C = cat(S.model), name = `${C.name} (แก้ไข)`;
    if (r.log.length) localStorage.setItem(keyOf(id), JSON.stringify({ model: r.model, log: r.log })); else localStorage.removeItem(keyOf(id));
    if (!createHouse(C.text.replace(/^(\s*H\s[^\n]*?name=")([^"]*)"/m, (_, a) => `${a}${name}"`))) { save(); return false; }
    S.model = { ...mine, houseId: S.model.houseId, name: S.model.name }; S.log = log; save(); refresh(); toast(`บันทึกเป็น "${S.model.name}" แล้ว แบบหลักไม่เปลี่ยน`);
  }
  return true;
}
const switchHouse = async (id) => { if (await confirmOriginal()) openHouse(id); else $('#house').value = S.model.houseId; };
$('#house').onchange = (e) => switchHouse(e.target.value);
const openGallery = setupGallery({ dialog: $('#galleryDlg'), three, current: () => S.model.houseId, edited: (id) => (id === S.model.houseId ? S.log : savedOf(id).log || []).length, open: switchHouse });
$('#gallery').onclick = $('#gallery2').onclick = () => openGallery();

// ---------------- นำเข้าบ้านด้วย AI ----------------
const openImport = setupImport({
  dialog: $('#imp'), toast, current: () => cat(S.model),
  build(text, id, pages) {
    if (id && S.log.length && !confirm(`บ้านนี้มีงานที่แก้ในโปรแกรม ${S.log.length} รายการ ซึ่งจะหายไปเมื่อใช้ข้อมูลใหม่ ทำต่อหรือไม่?`)) return false;
    if (!createHouse(text, id)) return false;
    remember(S.model); keepRef(S.model.houseId, pages);
    if (missingParts().length) openDesign('ask'); else if (structState(S.model, cat(S.model)) === 'part') openStructPlan(); // แบบมีโครงสร้างไม่ครบ: เสนอชุดใหม่ให้เลือก
    return true;
  },
  remove: (id) => openDelete(id),
});
// เก็บไฟล์แบบที่ใช้นำเข้าไว้ในเบราว์เซอร์ เพื่อเปิดเทียบกับบ้านที่สร้าง
function keepRef(id, pages) {
  if (!pages?.file) return;
  saveRef(id, pages.file).then(() => keepPages(id, guessPages(pages.titles, pages.list))).catch((e) => console.warn('เก็บไฟล์แบบไว้เทียบไม่ได้', e));
}
function createHouse(text, id) {
  const nid = id || 'u' + Date.now().toString(36);
  try {
    localStorage.setItem(CUSTOM, JSON.stringify({ ...customTexts(), [nid]: text }));
    registerCustom(nid, text);
  } catch (e) { alert('สร้างบ้านไม่ได้: ' + e.message); return false; }
  localStorage.removeItem(keyOf(nid));
  listHouses();
  openHouse(nid);
  return true;
}
// ---------------- เริ่มจากไอเดีย: ผังจากคำตอบ แล้วเติมทุกหมวดด้วยคำตอบเดียวกัน ----------------
const openIdea = setupIdea({
  dialog: $('#idea'), toast: (t) => toast(t),
  create(text, brief, look) {
    if (!createHouse(text)) return false;
    setEdit(true); S.model.look = { ...look }; // ไม่เก็บเข้าคลังความรู้ เพราะไม่ได้มาจากแบบจริง
    return fillBrief({ ...DEFAULTS, ...brief });
  },
});
$('#ideaNew').onclick = () => openIdea();
// ---------------- ลบแบบที่นำเข้า ----------------
const savedOf = (id) => { try { return JSON.parse(localStorage.getItem(keyOf(id))) || {}; } catch { return {}; } };
const openDelete = setupDelete({
  dialog: $('#del'), toast: (t) => toast(t), current: () => S.model.houseId,
  list: () => Object.entries(customTexts()).map(([id, text]) => ({ id, broken: HOUSES[id] ? '' : broken[id] || 'ข้อมูลไม่ครบ', edits: (id === S.model.houseId ? S.log : savedOf(id).log || []).length, name: HOUSES[id]?.name || String(text).match(/name="([^"]+)"/)?.[1] || `แบบ ${id}` })),
  backup(ids) {
    for (const id of ids) {
      const text = String(customTexts()[id] ?? ''); if (!HOUSES[id]) { EX.download(new Blob([text], { type: 'text/plain;charset=utf-8' }), `${id}.txt`); continue; }
      const s = id === S.model.houseId ? { model: S.model, log: S.log } : savedOf(id); EX.exportJSON(s.model || defaultHouse(id), s.log || []);
    }
  },
  remove(ids) {
    const all = customTexts(), now = S.model.houseId; for (const id of ids) delete all[id];
    localStorage.setItem(CUSTOM, JSON.stringify(all));
    for (const id of ids) { localStorage.removeItem(keyOf(id)); localStorage.removeItem(`home_project.cost.${id}`); localStorage.removeItem(compareKey(id)); dropRef(id); delete HOUSES[id]; delete broken[id]; forget(id); }
    listHouses();
    if (ids.includes(now)) openHouse('araya1'); else refresh();
  },
});
$('#delHouse').onclick = () => openDelete();
$('#aiImport').onclick = () => openImport(false);
$('#aiEdit').onclick = () => openImport(true);

// ---------------- เลือกวัสดุจริงจากร้าน ----------------
const openMaterials = setupMaterials({
  dialog: $('#mat'), toast: (t) => toast(t), model: () => S.model, user: () => userCost(S.model.houseId),
  choose(slot, p, name, ids) {
    if (!needEdit()) return;
    const before = state(), all = { ...S.model.products }; if (p) all[slot] = p; else delete all[slot];
    const u = userCost(S.model.houseId); // ราคาวัสดุที่เคยแก้เองของรายการนี้ ให้ราคาสินค้าใช้แทน
    if (p && ids.some((id) => u.prices?.[id]?.[0] != null)) { for (const id of ids) if (u.prices[id]) { u.prices[id][0] = null; if (u.prices[id][1] == null) delete u.prices[id]; } localStorage.setItem(`home_project.cost.${S.model.houseId}`, JSON.stringify(u)); }
    S.model.products = all;
    commit(p ? `ใช้สินค้าจริงกับ ${name}: ${p.name}` : `เลิกใช้สินค้าจริงกับ ${name}`, before);
  },
});
$('#pickMat').onclick = () => openMaterials();

// ---------------- ออกแบบ 13 หมวด ----------------
// ส่วนที่เติมสร้างจากแบบตั้งต้นของบ้าน แล้วนำมาใส่ในงานที่แก้อยู่ พิกัดผูกกับกริดจึงเลื่อนตามที่แก้ไว้
const GEN = [['roof', genRoof], ['struct', genStruct], ['elec', genElec], ['san', genSan]];
const missingParts = () => { const C = cat(S.model); return C.custom ? GEN.map(([k]) => k).filter((k) => !C.parts[k]) : []; };
function putParts(text, parts, keepCols) { // ใส่เฉพาะงานที่สร้างใหม่ ไม่แตะผนัง ห้อง และงานที่อ่านจากแบบ
  const id = S.model.houseId, was = S.model.structure; putText(id, text); const d = defaultHouse(id);
  if (parts.includes('roof')) { S.model.roofs = d.roofs; S.model.slabs = d.slabs; } if (parts.includes('struct')) { S.model.structure = d.structure; if (keepCols) carryEdits(S.model, was, keepCols === 'grow'); } if (parts.includes('san')) S.model.sanitary = d.sanitary;
  if (parts.includes('elec')) { S.model.elec = d.elec; S.model.hvac = d.hvac; }
}
const openDesign = setupDesign({
  dialog: $('#design'), toast: (t) => toast(t), model: () => S.model, user: () => userCost(S.model.houseId), editing: () => S.edit, startEdit: () => setEdit(true), missing: missingParts,
  apply(brief) { const had = structState(S.model, cat(S.model)), ok = fillBrief(brief); if (ok && ['none', 'part'].includes(had)) openStructPlan({ onlyOpen: true }); return ok; }, // โครงสร้างที่เพิ่งเติม: เปิดให้ยืนยันจุดที่มีปัญหา
  clearAuto() { const before = state(), C = cat(S.model), old = autoParts(C.text); putParts(stripAuto(C.text), old); delete S.model.brief; commit('เอางานที่โปรแกรมเติมให้ออก', before); },
});
function fillBrief(brief) {
    const before = state(), C = cat(S.model); let n = [];
    if (C.custom) {
      const old = autoParts(C.text); let text = stripAuto(C.text), raw = C.text; const have = parseHouse(text, S.model.houseId).parts; n = GEN.filter(([k]) => !have[k]).map(([k]) => k);
      try { for (const [k, gen] of GEN) if (n.includes(k)) { const b = gen(parseHouse(text, S.model.houseId).model, brief); if (b) text += `\n\n${b}`; } if (n.includes('struct')) text = fitStruct(text, S.model.houseId, brief).text; if (text !== raw) putParts(text, [...new Set([...n, ...old])]); } catch (e) { console.error(e); if (isCustomId(S.model.houseId)) putText(S.model.houseId, before.text); S.model = before.model; refresh(); alert('เติมส่วนที่ขาดไม่ได้: ' + e.message); return false; }
    }
    S.model.brief = brief; commit(n.length ? `ออกแบบ 13 หมวด: เติมงาน${n.map((k) => ({ roof: 'หลังคา', struct: 'โครงสร้าง', elec: 'ไฟฟ้าและแอร์', san: 'สุขาภิบาล' })[k]).join(' ')}ด้วยค่ามาตรฐาน` : 'ใช้คำตอบออกแบบ 13 หมวด', before); return true;
}
$('#design13').onclick = () => openDesign();

// ---------------- โครงสร้างและหลังคา: เพิ่ม/เอาเสาและคานออก ระยะหลังคา ปรับขนาดตามผลวิเคราะห์ ----------------
// แก้ได้เฉพาะแบบที่มีข้อความแบบบ้าน แบบในคลังต้องสร้างสำเนาเป็นแบบของผู้ใช้ก่อน
function ownCopy(what) {
  const C = cat(S.model);
  if (!C.text) { toast(`แบบนี้ไม่มีข้อมูลแบบบ้านที่จะ${what}ได้ ลองใช้แบบที่นำเข้าหรือสร้างจากไอเดีย`); return null; }
  if (isCustomId(S.model.houseId)) return C;
  if (!confirm(`"${C.name}" เป็นแบบในคลัง ต้องสร้างสำเนาเป็นแบบของคุณก่อน${what} (งานที่แก้ไว้กับแบบในคลังจะไม่ตามไป)\n\nสร้างสำเนาหรือไม่?`)) return null;
  const brief = S.model.brief, look = S.model.look;
  if (!createHouse(C.text.replace(/^(\s*H\s[^\n]*?name=")([^"]*)"/m, (_, a, n) => `${a}${n} (สำเนา)"`))) return null;
  setEdit(true); if (brief) S.model.brief = brief; if (look) S.model.look = look;
  return cat(S.model);
}
const autoStruct = () => { const C = cat(S.model); return !!C.text && autoParts(C.text).includes('struct'); };
// สร้างโครงสร้าง (และหลังคา) ใหม่จากคำตอบ แล้วปรับขนาดชิ้นที่ไม่ผ่าน
function regen(desc, change, parts = ['struct'], grow = false) {
  if (!needEdit()) return false;
  if (parts.includes('struct') && !autoStruct()) { toast('โครงสร้างของแบบนี้อ่านมาจากแบบจริง เพิ่มหรือเอาเสา/คานออกได้เฉพาะโครงสร้างที่โปรแกรมเติมให้'); return false; }
  const C = ownCopy('แก้โครงสร้าง'); if (!C) return false;
  const before = state(), id = S.model.houseId, brief = { ...DEFAULTS, ...(S.model.brief || {}) }; change(brief);
  let text = C.text; for (const k of parts) text = dropAuto(text, k);
  try {
    for (const k of parts) { const b = (k === 'roof' ? genRoof : genStruct)(parseHouse(text, id).model, brief); if (b) text += `\n\n${b}`; }
    if (parts.includes('struct')) text = fitStruct(text, id, brief).text;
    if (!parseHouse(text, id).def) throw new Error('ข้อมูลที่สร้างใหม่ไม่ถูกต้อง');
  } catch (e) { console.error(e); toast(`ทำไม่สำเร็จ: ${e.message}`); return false; }
  putParts(text, parts, grow ? 'grow' : 'keep'); S.model.brief = brief; commit(desc, before);
  return true;
}
const P2 = (p) => `(${fmt(p[0])}, ${fmt(p[1])})`, near = (a, b, d) => Math.hypot(a[0] - b[0], a[1] - b[1]) < d;
const snapStruct = (w) => [rx(S.model, refNear(S.model, 'x', w[0])), ry(S.model, refNear(S.model, 'y', w[1]))].map((v) => Math.round(v * 20) / 20);
const structFloor = () => (plan.opts.disc === 'roofbeam' ? storeys(S.model).at(-1) : plan.opts.disc === 'found' ? 1 : S.f);
hooks.structClick = (tool, w) => {
  const f = structFloor(), m = S.model;
  if (tool === 'col') {
    const p = snapStruct(w);
    return regen(`เพิ่มเสาที่ ${P2(p)}${m.upper?.length ? ` ชั้น ${f}` : ''}`, (b) => { b.cols = [...(b.cols || []), [...p, f]]; b.noCols = (b.noCols || []).filter((q) => !(near(q, p, 0.3) && (q[2] || 1) === f)); });
  }
  // ลบ: เสาที่ใกล้ที่สุดก่อน ถ้าไม่มีจึงเป็นคาน
  const lv = levelOf(m, f), posts = m.structure.posts.map((q) => ({ q, p: pt(m, q.at) })).filter(({ q, p }) => near(p, w, 0.5) && (q.base ?? -1) < lv + 0.3 && q.top > lv + 0.3);
  if (posts.length) {
    const p = posts.sort((a, b) => Math.hypot(a.p[0] - w[0], a.p[1] - w[1]) - Math.hypot(b.p[0] - w[0], b.p[1] - w[1]))[0].p;
    return regen(`เอาเสาที่ ${P2(p)} ออก`, (b) => { const mine = (b.cols || []).filter((q) => near(q, p, 0.3) && (q[2] || 1) === f); if (mine.length) b.cols = b.cols.filter((q) => !mine.includes(q)); else b.noCols = [...(b.noCols || []), [...p, f]]; });
  }
  const top = plan.opts.disc === 'roofbeam' ? null : lv, seg = m.structure.beams.filter((b) => (plan.opts.disc === 'roofbeam' ? b.level === 'roof' : b.level !== 'roof' && Math.abs(b.top - top) < 0.6)).map((b) => {
    const a = pt(m, b.a), c = pt(m, b.b), L = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, t = Math.max(0, Math.min(1, ((w[0] - a[0]) * (c[0] - a[0]) + (w[1] - a[1]) * (c[1] - a[1])) / L / L)), q = [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t];
    return { b, q, d: Math.hypot(q[0] - w[0], q[1] - w[1]), t };
  }).filter((x) => x.d < 0.4 && x.t > 0.02 && x.t < 0.98).sort((a, b) => a.d - b.d)[0];
  if (!seg) { toast('คลิกให้ใกล้เสาหรือคานที่ต้องการเอาออก'); return false; }
  const q = seg.q.map((v) => Math.round(v * 100) / 100);
  return regen(`เอาคาน ${seg.b.type} ช่วงที่ ${P2(q)} ออก`, (b) => {
    const mine = (b.beams || []).filter((l) => (l[4] || 1) === f && Math.abs((q[0] - l[0]) * (l[3] - l[1]) - (q[1] - l[1]) * (l[2] - l[0])) / (Math.hypot(l[2] - l[0], l[3] - l[1]) || 1) < 0.2);
    if (mine.length) b.beams = b.beams.filter((l) => !mine.includes(l)); else b.noBeams = [...(b.noBeams || []), [...q, f]];
  });
};
hooks.addBeam = (a, c) => {
  const f = structFloor(), A = snapStruct(a), B = snapStruct(c);
  if (Math.abs(B[0] - A[0]) < Math.abs(B[1] - A[1])) B[0] = A[0]; else B[1] = A[1];
  const L = Math.hypot(B[0] - A[0], B[1] - A[1]); if (L < 0.5) { toast('คานสั้นเกินไป'); return; }
  regen(`เพิ่มคานยาว ${fmt(L)} ม. จาก ${P2(A)} ถึง ${P2(B)}`, (b) => { b.beams = [...(b.beams || []), [...A, ...B, f]]; b.noBeams = (b.noBeams || []).filter((q) => !((q[2] || 1) === f && Math.abs((q[0] - A[0]) * (B[1] - A[1]) - (q[1] - A[1]) * (B[0] - A[0])) / L < 0.2)); });
};
// ระยะหลังคา: หลังคาที่โปรแกรมเติมสร้างใหม่จากคำตอบ หลังคาจากแบบแก้บรรทัด RF ทุกบรรทัด
function roofNow() {
  const C = cat(S.model); if (!C.text) return null;
  const l = C.text.split('\n').find((x) => /^\s*RF\s/.test(x)); if (!l) return null;
  const pitch = +l.trim().split(/\s+/)[2], o = (l.match(/\sover=([\d.]+)(?:,([\d.]+))?/) || []);
  return { pitch, over: o[1] ? +o[1] : 0.8, gable: o[2] ? +o[2] : o[1] ? +o[1] : 0.8, auto: autoParts(C.text).includes('roof') };
}
function setRoof({ over, gable, pitch }) {
  const r = roofNow(); if (!r || !needEdit()) return false;
  if ([over, gable].some((v) => v !== undefined && !(v >= 0 && v <= 2.5)) || (pitch !== undefined && !(pitch >= 3 && pitch <= 45))) { toast('ชายคายื่นได้ 0–2.5 ม. ความลาด 3–45 องศา'); return false; }
  const o = over ?? r.over, g = gable ?? r.gable, p = pitch ?? r.pitch, desc = `ปรับหลังคา: ชายคา ${fmt(o)} ม. ปลายจั่ว ${fmt(g)} ม. ลาด ${p}°`;
  const C = ownCopy('ปรับหลังคา'); if (!C) return false;
  const before = state(), id = S.model.houseId, n2 = (v) => String(Math.round(v * 100) / 100), RF = /^\s*RF\s/, metal = (l) => /\smetal(\s|$)/.test(l);
  const main = metal(C.text.split('\n').find((l) => RF.test(l)) || ''); // ความลาดใช้กับหลังคาวัสดุเดียวกับหลังคาหลัก
  let text = C.text.split('\n').map((l) => {
    if (!RF.test(l)) return l;
    let k = metal(l) === main ? l.replace(/^(\s*RF\s+\S+\s+)\S+/, `$1${n2(p)}`) : l;
    k = / over=\S+/.test(k) ? k.replace(/ over=\S+/, ` over=${n2(o)},${n2(g)}`) : k.replace(/(\s*(?:"|#|$))/, ` over=${n2(o)},${n2(g)}$1`);
    return k;
  }).join('\n');
  const parts = ['roof'], brief = S.model.brief || autoStruct() ? { ...DEFAULTS, ...(S.model.brief || {}), roofOver: o, roofGable: g, roofPitch: p } : null; // โครงสร้างที่โปรแกรมเติม: วิเคราะห์ด้วยคำตอบชุดเดียวกับที่ใช้สร้าง
  try {
    if (autoStruct()) { text = dropAuto(text, 'struct'); const A = { ...DEFAULTS, ...(brief || {}) }, b = genStruct(parseHouse(text, id).model, A); if (b) text += `\n\n${b}`; text = fitStruct(text, id, A).text; parts.push('struct'); }
    if (!parseHouse(text, id).def) throw new Error('ข้อมูลหลังคาไม่ถูกต้อง');
  } catch (e) { console.error(e); toast(`ปรับหลังคาไม่ได้: ${e.message}`); return false; }
  putParts(text, parts, 'keep'); if (brief) S.model.brief = brief; commit(desc, before); return true;
}
const openStrength = setupStrength({
  dialog: $('#strengthDlg'), model: () => S.model, roof: roofNow, auto: autoStruct, setRoof,
  fit: () => regen('ปรับขนาดคาน เสา ฐานรากตามผลวิเคราะห์', () => {}, ['struct'], true),
  pick(kind, id, x) {
    if (kind === 'beam' || kind === 'footing') return pickItem(kind, id);
    if (kind === 'post') { const d = x.role === 'stub' ? 'found' : 'floor'; if (plan.opts.disc !== d) { $('#disc').value = d; $('#disc').onchange({ target: $('#disc') }); } return pickItem('post', id); }
    const d = 'floor'; if (plan.opts.disc !== d) { $('#disc').value = d; $('#disc').onchange({ target: $('#disc') }); }
    if (S.model.upper?.length && x.name.includes('+')) { const lv = +x.name.match(/\+(-?[\d.]+)/)?.[1]; const f = storeys(S.model).filter((k) => levelOf(S.model, k) <= lv + 0.3).at(-1); if (f) showStorey(f); }
    toast(x.name); refresh();
  },
});
$('#strength').onclick = () => openStrength();
// ---------------- เสนอโครงสร้างจากแบบสถาปัตย์ ให้ยืนยันก่อนใช้ ----------------
const openStructPlan = setupStructPlan({
  dialog: $('#structDlg'), toast: (t) => toast(t), source: () => ({ text: cat(S.model).text, model: S.model, C: cat(S.model) }),
  apply({ text, parts, brief }) {
    if (isCustomId(S.model.houseId)) setEdit(true); // แบบในคลัง: ownCopy ถามก่อนแล้วสร้างสำเนา
    const own = isCustomId(S.model.houseId), C = ownCopy('ใส่โครงสร้าง'); if (!C) return false;
    const before = state(), name = C.text.match(/^\s*H\s[^\n]*?name="([^"]*)"/m)?.[1]; if (!own && name) text = text.replace(/^(\s*H\s[^\n]*?name=")([^"]*)"/m, (_, a) => `${a}${name}"`);
    try { putParts(text, parts); } catch (e) { console.error(e); putText(S.model.houseId, before.text); S.model = before.model; refresh(); toast(`ใส่โครงสร้างไม่ได้: ${e.message}`); return false; }
    S.model.brief = brief; commit(`ใส่โครงสร้างที่เสนอ (ยืนยันแล้ว)${parts.includes('roof') ? ' พร้อมหลังคา' : ''}`, before); toast('ใส่โครงสร้างในแบบแล้ว กดเลิกทำเพื่อย้อนกลับได้'); return true;
  },
  clip: (m) => playClip(m),
});
$('#structPlan').onclick = () => { if (structState(S.model, cat(S.model)) === 'drawn') { toast('โครงสร้างของแบบนี้มาจากแบบจริง เปิดผลตรวจความแข็งแรงให้แทน'); openStrength(); } else openStructPlan(); };
const openCompare = setupCompare({ dialog: $('#cmpDlg'), three, toast: (t) => toast(t), model: () => S.model, edits: () => S.log.length, pick: pickItem });
$('#compare').onclick = () => openCompare();
// สินค้าที่ส่งมาจากปุ่มเก็บวัสดุบนหน้าเว็บร้าน: แสดงให้ตรวจก่อน ยังไม่เก็บ
function takeProduct() {
  if (!location.hash.startsWith('#mat=')) return;
  const h = location.hash.slice(5); history.replaceState(null, '', location.pathname + location.search);
  try { if (h.length > 12000) throw 0; const raw = JSON.parse(decodeURIComponent(h)); if (!raw || typeof raw !== 'object') throw 0; openMaterials(raw); } catch { toast('อ่านข้อมูลสินค้าที่ส่งมาไม่ได้'); }
}
window.addEventListener('hashchange', takeProduct);

$('#exCost').onclick = setupCost({ dialog: $('#cost'), toast: (t) => toast(t), model: () => S.model, materials: () => openMaterials() });
$('#check').onclick = () => { for (const k of ['err', 'ask', 'rev', 'chk']) open.add(k); S.sel = null; refresh(); document.querySelector('[data-sec="err"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };

let toastTimer;
// มือถือ: กดค้างที่ปุ่มสัญลักษณ์เพื่อดูชื่อปุ่ม
{
  let hold = null;
  const name = (el) => (el.matches('label') ? el.textContent : el.textContent || el.title).replace(/\s+/g, ' ').trim() || el.title;
  document.addEventListener('pointerdown', (e) => { const el = e.target.closest('[data-i]'); clearTimeout(hold); if (el && e.pointerType !== 'mouse') hold = setTimeout(() => toast(name(el)), 450); });
  for (const t of ['pointerup', 'pointercancel', 'pointermove']) document.addEventListener(t, (e) => { if (t !== 'pointermove' || Math.abs(e.movementX) + Math.abs(e.movementY) > 6) clearTimeout(hold); });
  document.addEventListener('contextmenu', (e) => { if (e.target.closest('[data-i]') && matchMedia('(pointer: coarse)').matches) e.preventDefault(); });
}
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  if (t.showPopover) { if (t.matches(':popover-open')) t.hidePopover(); t.showPopover(); } // อยู่เหนือหน้าต่างนำเข้า
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}

// ---------------- ปุ่มต่าง ๆ ----------------
$('#undo').onclick = undo;
$('#redo').onclick = redo;
document.querySelectorAll('[data-tool]').forEach((b) => (b.onclick = () => setTool(b.dataset.tool)));
$('#optUnderlay').onchange = (e) => { plan.opts.underlay = e.target.checked; refresh(); };
$('#optOpacity').oninput = (e) => { plan.opts.underlayOpacity = +e.target.value; plan.render(vw(), S.sel); };
$('#optRoofLine').onchange = (e) => { plan.opts.roof = e.target.checked; plan.render(vw(), S.sel); };
$('#optDims').onchange = (e) => { plan.opts.dims = e.target.checked; plan.render(vw(), S.sel); };
$('#fit').onclick = () => plan.fit(vw());
$('#optRoof').onchange = (e) => { three.opts.showRoof = !e.target.checked; if (e.target.checked) three.lift(); schedule3D(); };
$('#optCut').onchange = (e) => { three.opts.cut = e.target.checked; if (e.target.checked) three.lift(); schedule3D(); };
$('#view3dReset').onclick = () => { three.framed = false; three.frame(); };

$('#saveJson').onclick = () => EX.exportJSON(S.model, S.log);
$('#openJson').onclick = () => $('#fileIn').click();
$('#fileIn').onchange = async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    if (data.houseText && isCustomId(data.houseId)) { // บ้านที่นำเข้าจากเครื่องอื่น หรือข้อมูลนำเข้าไม่ตรงกัน
      if (HOUSES[data.houseId] && HOUSES[data.houseId].text !== data.houseText) data.houseId = 'u' + Date.now().toString(36);
      if (!HOUSES[data.houseId]) { registerCustom(data.houseId, String(data.houseText)); localStorage.setItem(CUSTOM, JSON.stringify({ ...customTexts(), [data.houseId]: String(data.houseText) })); listHouses(); }
    }
    // ไฟล์ของบ้านอีกหลัง: สลับไปบ้านนั้นก่อน งานที่แก้ไว้เดิมของบ้านนั้นจึงย้อนกลับได้ด้วยเลิกทำ
    if (HOUSES[data.houseId || 'araya1'] && (data.houseId || 'araya1') !== S.model.houseId) loadHouse(data.houseId || 'araya1');
    const before = state();
    const log = data.revisions || [];
    delete data.revisions;
    S.model = normalize(data);
    S.sel = null;
    S.undo.push(before);
    S.log = [...log, { t: Date.now(), desc: `เปิดไฟล์ ${f.name}` }];
    save();
    plan.fit(vw());
    three.framed = false;
    refresh();
    toast(`เปิดไฟล์ ${f.name} แล้ว`);
  } catch (err) {
    alert('เปิดไฟล์ไม่ได้: ' + err.message);
  }
};
$('#exDXF').onclick = () => { EX.download(EX.makeDXF(S.model, S.log, drawViews(S.model, three)), `${EX.fileBase(S.model)}_plan.dxf`); toast('ส่งออก DXF แล้ว (หน่วยมิลลิเมตร)'); };
$('#exSVG').onclick = () => EX.exportSVG(vw());
$('#exGLB').onclick = () => EX.exportGLB(S.model, three).then(() => toast('ส่งออกโมเดล 3 มิติ (.glb) แล้ว'));
$('#exBuy').onclick = setupProcure({ dialog: $('#buyDlg'), toast: (t) => toast(t), model: () => S.model });
$('#exSet').onclick = setupExport({ dialog: $('#exportDlg'), toast: (t) => toast(t), model: () => S.model, log: () => S.log, print: (o) => openSheetSet(S.model, S.log, three, () => refresh(), o) });
$('#exPDF').onclick = () => EX.printSheet(vw(), S.log, three.snapshot());
$('#editOn').onclick = () => setEdit(true);
$('#editDone').onclick = async () => { if (await confirmOriginal()) setEdit(false); };
$('#editCancel').onclick = () => {
  const r = S.round; if (r && JSON.stringify(r.model) !== JSON.stringify(S.model)) { if (!confirm('ทิ้งการแก้ไขทั้งหมดของรอบนี้ แล้วกลับไปเป็นแบบก่อนเริ่มแก้?')) return; restore(r); S.undo = []; S.redo = []; }
  setEdit(false);
};
$('#reset').onclick = () => {
  if (!needEdit()) return;
  if (!confirm('กลับไปใช้แบบเดิมจาก PDF? (กด "เลิกทำ" ย้อนกลับได้)')) return;
  const before = state();
  S.model = defaultHouse(S.model.houseId);
  S.sel = null;
  S.undo.push(before);
  S.log = [];
  save();
  refresh();
  toast('กลับเป็นแบบเดิมแล้ว');
};

let keys = { k: '', t: 0 };
document.addEventListener('keydown', (e) => {
  if (e.target.closest('input, select, textarea, dialog')) return;
  const k = e.key.toLowerCase();
  if (!e.ctrlKey && !e.metaKey && !e.altKey) {
    if (/^[0-9.]$/.test(k) && plan.tool === 'wall' && plan.draft && plan.at) { // พิมพ์ความยาวผนังตามทิศที่ชี้อยู่
      e.preventDefault(); const a = plan.draft.a, q = hooks.snapPoint(plan.at, a).p, L = Math.hypot(q[0] - a[0], q[1] - a[1]), i = Math.abs(plan.at[0] - a[0]) >= Math.abs(plan.at[1] - a[1]) ? 0 : 1, u = L ? [(q[0] - a[0]) / L, (q[1] - a[1]) / L] : i ? [0, Math.sign(plan.at[1] - a[1]) || 1] : [Math.sign(plan.at[0] - a[0]) || 1, 0], [x, y] = plan.last;
      return askLength(x, y + 34, k, (v) => { const b = [a[0] + u[0] * v, a[1] + u[1] * v]; hooks.addWall(a, b); plan.draft = { a: b }; plan.overlay(); });
    }
    const arrow = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, 1], arrowdown: [0, -1] }[k];
    if (arrow && S.sel && plan.tool === 'select' && ['wall', 'opening', 'grid', 'device', 'plant', 'furn'].includes(S.sel.kind)) { e.preventDefault(); if (needEdit()) nudge(...arrow.map((v) => v * step() * (e.shiftKey ? 10 : 1))); return; }
    if (/^[a-z]$/.test(k)) { // ปุ่มลัดสองตัวอักษรแบบ Revit
      const now = Date.now(), t = { wa: 'wall', dr: 'door', sl: 'slide', wn: 'window', al: 'align', tr: 'trim', di: 'measure', be: 'beam' }[now - keys.t < 900 ? keys.k + k : '']; keys = { k, t: now };
      if (t) { keys.k = ''; const b = [...document.querySelectorAll(`[data-tool=${t}]`)].some((x) => !x.hidden && x.closest('.rg')?.style.display !== 'none'); if (b) setTool(t); return; }
    }
  }
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
  else if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); redo(); }
  else if (k === 'delete' || k === 'backspace') deleteSel();
  else if (k === 'r' && S.sel?.kind === 'furn') rotateFurn();
  else if (k === 'escape') { if (plan.tool !== 'select') setTool('select'); else { S.sel = null; refresh(); } }
});

// ---------------- งานที่แสดง / ชั้นข้อมูล 3 มิติ ----------------
const LAYER_FOR = { garden: [], interior: [], found: ['struct'], floor: ['struct'], roofbeam: ['struct', 'steel'], rafter: ['steel'], light: ['elec'], power: ['elec'], san: ['san'], hvac: ['hvac'] };
function setLayers(arch, list) {
  three.opts.arch = arch;
  $('#lyArch').value = arch;
  document.querySelectorAll('[data-ly]').forEach((c) => { c.checked = list.includes(c.dataset.ly); three.opts[c.dataset.ly] = c.checked; });
  schedule3D();
}
$('#disc').onchange = (e) => {
  const d = e.target.value;
  plan.opts.disc = d;
  setTool('select');
  $('#archTools').style.display = d === 'arch' ? '' : 'none';
  for (const t of ['align', 'trim']) $(`#modTools [data-tool=${t}]`).hidden = d !== 'arch';
  $('#structTools').style.display = ['found', 'floor', 'roofbeam'].includes(d) ? '' : 'none';
  S.sel = null;
  if (d === 'interior') { three.opts.furn = true; $('#lyFurn').checked = true; }
  setLayers(d === 'arch' || d === 'garden' || d === 'interior' ? 'solid' : 'xray', LAYER_FOR[d] || []);
  plan.fit(vw());
  refresh();
};
$('#lyGarden').onchange = (e) => { three.opts.garden = e.target.checked; schedule3D(); };
$('#lyFurn').onchange = (e) => { three.opts.furn = e.target.checked; schedule3D(); };
$('#optReal').onchange = (e) => { three.opts.real = e.target.checked; schedule3D(); };
$('#optScene').onchange = (e) => { three.opts.nature = e.target.value === 'nature'; three.framed = false; schedule3D(); };
$('#optWind').onchange = (e) => setWind(+e.target.value);

// ---------------- ทัวร์ชมบ้าน ----------------
let tour = null;
function tourUI(on) {
  $('#tourBox').hidden = !on; $('#tourGo').disabled = $('#tourRec').disabled = on; document.body.classList.toggle('touring', on);
  if (!on) { tour = null; three.opts.openDoors = false; three.opts.cut = $('#optCut').checked; schedule3D(); }
}
function startTour(record) {
  if (tour) return;
  const keep = { ...three.opts };
  Object.assign(three.opts, { openDoors: true, cut: false, showRoof: true, arch: 'solid', struct: false, steel: false, elec: false, san: false, hvac: false, real: true, furn: true }); // ชมบ้านแบบสมจริงพร้อมเฟอร์นิเจอร์
  three.build(S.model, null);
  const show = (l) => { $('#tourRoom').textContent = l.end ? l.name : l.name || ''; $('#tourInfo').textContent = l.end ? 'จบการชม' : l.area ? `${l.area.toFixed(1)} ตร.ม.${S.model.upper ? ` · ชั้น ${l.f}` : ''}` : ''; };
  const prog = (u, t, T) => { $('#tourBar').style.width = `${u * 100}%`; $('#tourTime').textContent = `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')} / ${Math.floor(T / 60)}:${String(Math.floor(T % 60)).padStart(2, '0')}`; };
  const fade = (v) => { $('#tourFade').style.opacity = v; };
  const back = () => { fade(0); Object.assign(three.opts, keep, { openDoors: false }); tourUI(false); };
  tourUI(true); $('#view3d').scrollIntoView({ block: 'center' });
  if (!record) {
    tour = playTour(three, S.model, { onLabel: show, onProgress: prog, onFade: fade, onEnd: back, speed: +$('#tourSpeed').value });
    if (!tour) { toast('ไม่พบห้องที่เดินถึงในแบบนี้'); back(); return; }
    toast(`ทัวร์ ${tour.rooms} ห้อง ราว ${Math.round(tour.total / 60) || 1} นาที`);
    return;
  }
  $('#tourRecOn').hidden = false;
  const p = recordTour(three, S.model, { onLabel: show, onProgress: prog, onFade: fade, title: S.model.name, speed: +$('#tourSpeed').value });
  tour = recordClip.current?.tour; tour.stop = recordClip.current.stop;
  p.then(({ blob, ext }) => { $('#tourRecOn').hidden = true; EX.download(blob, `${EX.fileBase(S.model)}_ทัวร์ชมบ้าน.${ext}`); toast(`บันทึกคลิปแล้ว (${(blob.size / 1e6).toFixed(1)} MB)`); back(); })
    .catch((e) => { $('#tourRecOn').hidden = true; toast(e.message); back(); });
}
$('#tourGo').onclick = () => startTour(false);
$('#tourRec').onclick = () => { if (!videoType()) { toast('เบราว์เซอร์นี้บันทึกวิดีโอไม่ได้ ลองใช้ Chrome หรือ Edge'); return; } startTour(true); };
$('#tourStop').onclick = () => { if (!tour) return; tour.stop(); if (!recordClip.current || recordClip.current.tour !== tour) tourUI(false); };
const playClip = setupBuild({ three, model: () => S.model, busy: () => !!tour, toast: (t) => toast(t), done: () => schedule3D(), need: () => openStructPlan({ clip: true }) });
$('#tourPause').onclick = () => { if (tour?.pause) { const on = tour.pause(); $('#tourPause').textContent = on ? '▶ เล่นต่อ' : '⏸ หยุดชั่วคราว'; } };
$('#lyArch').onchange = (e) => { three.opts.arch = e.target.value; schedule3D(); };
document.querySelectorAll('[data-ly]').forEach((c) => (c.onchange = () => { three.opts[c.dataset.ly] = c.checked; if (c.checked && three.opts.arch === 'solid') { three.opts.arch = 'xray'; $('#lyArch').value = 'xray'; } schedule3D(); }));

// ---------------- แสงแดด ----------------
function sun(patch = {}) {
  Object.assign(three.sunTime, patch);
  const i = three.updateSun();
  $('#sunDate').value = three.sunTime.date;
  $('#sunHour').value = three.sunTime.hour;
  if (i) $('#sunText').textContent = `${hhmm(three.sunTime.hour)} น. ${i.alt > 0 ? `สูง ${i.alt.toFixed(0)}° ทิศ ${i.az.toFixed(0)}°` : `กลางคืน (ขึ้น ${hhmm(i.rise)} ตก ${hhmm(i.set)})`}`;
}
three.onBuilt = () => sun();
$('#sunDate').onchange = (e) => e.target.value && sun({ date: e.target.value });
$('#sunHour').oninput = (e) => sun({ hour: +e.target.value });
document.querySelectorAll('[data-sun]').forEach((b) => (b.onclick = () => sun({ date: `${three.sunTime.date.slice(0, 4)}-${b.dataset.sun}` })));
$('#optLamps').onchange = (e) => { three.opts.lamps = e.target.checked; sun(); };
let play = null;
$('#sunPlay').onclick = () => {
  if (play) { clearInterval(play); play = null; $('#sunPlay').textContent = '▶ ทั้งวัน'; return; }
  $('#sunPlay').textContent = '■ หยุด';
  let h = 6;
  play = setInterval(() => { h += 0.1; if (h > 18.5) h = 6; sun({ hour: Math.round(h * 100) / 100 }); }, 60);
};
if (S.old) toast('เปิดงานที่แก้ไว้จากรุ่นก่อน: กด "กลับเป็นแบบเดิม" เพื่อใช้แบบที่ถอดละเอียดรุ่นใหม่');

const makeThumbs = async (all) => { // ใช้กับ tools/thumbs.py เท่านั้น
  const done = []; for (const id of Object.keys(HOUSES)) if (!isCustomId(id) && (all || !(await fetch(`assets/thumbs/${id}.jpg`, { method: 'HEAD' })).ok)) { const b = await (await fetch(renderThumb(three, defaultHouse(id)))).blob(); if ((await fetch(`/thumbs/${id}.jpg`, { method: 'POST', body: b })).ok) done.push(id); }
  return done;
};
window.homeProject = { S, three, plan, openSheetSet, HOUSES, makeThumbs }; // สำหรับตรวจสอบใน DevTools
for (const id of Object.keys(HOUSES)) if (!HOUSES[id].generated) try { remember(defaultHouse(id)); } catch (e) { console.warn('เก็บความรู้จากแบบไม่ได้', id, e.message); } // คลังความรู้จากแบบ
// ---------------- แจ้งเมื่อมีรุ่นใหม่ ----------------
// เทียบเลขรุ่นของหน้าที่เปิดอยู่กับบนเว็บ (tools/stamp.py เป็นผู้ใส่) ตอนเปิดและเมื่อกลับมาที่แท็บ
async function checkBuild() {
  try {
    const r = await fetch(location.pathname, { cache: 'no-store' }); if (!r.ok) return;
    const now = (await r.text()).match(/<meta name="build" content="([^"]+)"/)?.[1], mine = $('meta[name=build]')?.content;
    if (now && mine && now !== mine) $('#newBuild').hidden = false;
  } catch { /* ออฟไลน์: ใช้รุ่นที่เปิดอยู่ต่อ */ }
}
$('#reloadNow').onclick = () => location.reload();
let checked = 0;
document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - checked > 3e5) { checked = Date.now(); checkBuild(); } });

setTool('select');
refresh();
syncRibbon = setupRibbon();
takeProduct();
checked = Date.now();
checkBuild();
