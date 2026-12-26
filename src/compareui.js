// หน้าต่าง "เทียบแบบจริง": แผ่นแบบจริง (PDF ในเครื่องผู้ใช้) คู่กับแบบในโปรแกรม ซ้อนทับ วัดระยะ และจดผลตรวจทีละรายการ
import { eachStorey, storeys, levelOf, pt, polyArea, rectOf, fmt, KIND_LABEL } from './model.js';
import { cat } from './catalog.js';
import { planMarkup } from './plan2d.js';
import { drawViews, hatchDefs } from './sheets.js';
import { primsToSVG } from './systems2d.js';
import { refOf, findRef, canRemember, pickFolder, useFiles, saveRef, dropRef, openRef, pageImage } from './reffiles.js';
import { imagesToPDF } from './pdfimport.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const EDGE = 3400, keyOf = (id) => `home_project.compare.${id}`;
export const compareKey = keyOf;
const load = (id) => { try { return { pages: {}, rot: {}, align: {}, marks: {}, ...JSON.parse(localStorage.getItem(keyOf(id))) }; } catch { return { pages: {}, rot: {}, align: {}, marks: {} }; } };

// เปลี่ยนไฟล์แบบของบ้าน: หน้าและการจัดตำแหน่งเริ่มใหม่ ผลตรวจที่จดไว้ยังอยู่
export const keepPages = (id, ref) => localStorage.setItem(keyOf(id), JSON.stringify({ ...load(id), pages: {}, rot: {}, align: {}, ref }));

// หน้าตั้งต้นของแบบที่นำเข้าเอง: จากชื่อแผ่น ถ้าไม่มีชื่อใช้แผ่นแรกของงานนั้น
export function guessPages(titles, list) {
  const at = (re, no) => titles.flatMap((t, k) => (re.test(t) && !(no && no.test(t)) ? [k + 1] : [])), arch = list('arch'), st = list('struct'), or = (l, d) => (l.length ? l : d.slice(0, 1));
  return { p: or(at(/แปลน(พื้น|ชั้น)|ผังพื้น/, /คาน|โครงสร้าง|ฐานราก|ไฟฟ้า|สุขา/), arch), rf: or(at(/หลังคา/, /โครง|คาน/), list('roof'))[0], e: at(/รูปด้าน/), s: at(/รูปตัด/), f: or(at(/ฐานราก/, /ขยาย/), st)[0], b: or(at(/คาน/, /ขยาย|หลังคา/), st) };
}

// ---------- หัวข้อที่เทียบ: หน้าของแบบจริง ภาพจากโมเดล จุดอ้างอิง และรายการตรวจ ----------
const sorted = (m, a) => [...m.grids[a]].sort((p, q) => p.pos - q.pos);
const crossings = (m) => sorted(m, 'x').flatMap((x) => sorted(m, 'y').map((y) => ({ at: [x.pos, -y.pos], name: `กริด ${x.id} ตัดกับ ${y.id}` })));
const spans = (g) => g.slice(1).map((q, i) => `${g[i].id}–${q.id}: ${fmt(q.pos - g[i].pos)}`).join(' · ');
const group = (list) => { const n = new Map(); for (const k of list) n.set(k, (n.get(k) || 0) + 1); return [...n]; };
const cm = (v) => Math.round(v * 100);

function gridRows(m) {
  const X = sorted(m, 'x'), Y = sorted(m, 'y'), row = (n, g) => ({ id: n, name: n, val: `รวม ${fmt(g.at(-1).pos - g[0].pos)} ม. (${spans(g)})` });
  return [row('ระยะกริดแนวนอน', X), row('ระยะกริดแนวตั้ง', Y)];
}
function planRows(m, V) {
  const out = f1(V) ? gridRows(m) : [];
  if (V.upper === undefined && V.storey > 1 || m.raised) out.push({ id: 'level', name: 'ระดับพื้น', val: `+${fmt(V.floorLevel)}` });
  for (const r of V.rooms) { const P = r.poly.map((p) => pt(V, p)), xs = P.map((p) => p[0]), ys = P.map((p) => p[1]); out.push({ id: `room:${r.id}`, name: r.name, val: `${fmt(Math.max(...xs) - Math.min(...xs))} × ${fmt(Math.max(...ys) - Math.min(...ys))} ม. · ${polyArea(P).toFixed(2)} ตร.ม. · +${fmt(r.level)}`, pick: ['room', r.id] }); }
  for (const [tag, n] of group(V.openings.map((o) => o.tag || KIND_LABEL[o.kind] || o.kind))) { const o = V.openings.find((q) => (q.tag || KIND_LABEL[q.kind] || q.kind) === tag); out.push({ id: `op:${tag}`, name: `${KIND_LABEL[o.kind] || 'ช่องเปิด'} ${tag}`, val: `${fmt(o.w)} × ${fmt(o.h)} ม. จำนวน ${n} ชุด`, pick: ['opening', o.id] }); }
  return out;
}
const f1 = (V) => !V.storey || V.storey === 1;
const FIN = { tile: 'กระเบื้อง', metal: 'เมทัลชีท', slab: 'คอนกรีต' };
const roofRows = (m) => m.roofs.map((r) => { const b = rectOf(m, r); return { id: `roof:${r.id}`, name: r.name || 'หลังคา', val: `ลาด ${r.pitch}° · ชายคา +${fmt(r.eaveH)} · ${fmt(b.x1 - b.x0)} × ${fmt(b.y1 - b.y0)} ม.${FIN[r.fin] ? ` · ${FIN[r.fin]}` : ''}`, pick: ['roof', r.id] }; });
function heightRows(m) {
  const L = storeys(m), out = L.map((f) => ({ id: `lv${f}`, name: `ระดับพื้นชั้น ${f}`, val: `+${fmt(levelOf(m, f))}` }));
  L.slice(1).forEach((f, i) => out.push({ id: `h${f}`, name: `ความสูงชั้น ${L[i]} ถึงชั้น ${f}`, val: `${fmt(levelOf(m, f) - levelOf(m, L[i]))} ม.` }));
  for (const [e, n] of group(m.roofs.map((r) => `+${fmt(r.eaveH)}`))) out.push({ id: `eave${e}`, name: 'ระดับชายคา', val: `${e} (หลังคา ${n} ผืน)` });
  for (const [p, n] of group(m.roofs.map((r) => r.pitch))) out.push({ id: `pitch${p}`, name: 'ความลาดหลังคา', val: `${p}° (หลังคา ${n} ผืน)` });
  return out;
}
const typeRows = (list, table, word, size, pick) => group(list.map((q) => q.type)).map(([t, n]) => ({ id: `${word}:${t}`, name: `${word} ${table?.[t]?.alias || t}`, val: `${size(table?.[t] || {})} จำนวน ${n} ${word === 'คาน' ? 'ช่วง' : 'ต้น'}`.replace('ต้น', word === 'ฐานราก' ? 'ฐาน' : 'ต้น'), ...(pick ? { pick: [pick, list.find((q) => q.type === t).id] } : {}) }));

export function topics(m) {
  const C = cat(m), V = eachStorey(m), many = V.length > 1, s = m.structure, T = [], top = V.at(-1)[0], at = (k, n) => (P) => { const l = P[k]; return Array.isArray(l) ? l[Math.min(l.length - 1, Math.max(0, n + (k === 'p' || k === 'b' ? Math.max(0, l.length - V.length) : 0)))] : l; };
  const plan = (v, o) => () => { const { markup, G } = planMarkup(v, { dims: true, roof: false, ...o }), f = G.frame; return { markup, box: [f.x0, -f.y1, f.x1 - f.x0, f.y1 - f.y0], points: crossings(m) }; };
  V.forEach(([v, f], i) => T.push({ id: `p${f}`, name: many ? `แปลนชั้น ${f}` : 'แปลนพื้น', page: at('p', i), draw: plan(v), rows: () => planRows(m, v) }));
  if (m.roofs.length) T.push({ id: 'rf', name: 'หลังคา', page: at('rf'), draw: plan({ ...top, roofs: m.roofs }, { roof: true }), rows: () => roofRows(m) });
  const names = ['ด้านหน้า', 'ด้านซ้าย', 'ด้านหลัง', 'ด้านขวา'], order = ['x', 'y', 'x', 'y', 'x', 'y'], flip = [0, 1, 1, 0, 0, 0];
  const view = (i, three, cache) => { cache.views ||= drawViews(m, three); const w = cache.views[i], b = w.box; return { markup: (i > 3 ? hatchDefs : '') + primsToSVG(w.prims), box: [b.x0, -b.y1, b.x1 - b.x0, b.y1 - b.y0], points: sorted(m, order[i]).flatMap((g) => [0, ...storeys(m).map((f) => levelOf(m, f))].filter((h, k, l) => l.indexOf(h) === k).map((h) => ({ at: [(flip[i] ? -1 : 1) * g.pos, -h], name: `แนวกริด ${g.id} ที่ระดับ ${h ? `+${fmt(h)}` : '±0.00'}` }))) }; };
  names.forEach((n, i) => T.push({ id: `e${i}`, name: `รูป${n}`, page: (P) => P.e?.[P.e.length === 4 ? i : Math.min(P.e.length - 1, Math.floor((i * P.e.length) / 4))], draw: (t, c) => view(i, t, c), rows: () => heightRows(m), share: 'h' }));
  ['A-A', 'B-B'].forEach((n, i) => T.push({ id: `s${i}`, name: `รูปตัด ${n}`, page: at('s', i), draw: (t, c) => view(4 + i, t, c), rows: () => heightRows(m), share: 'h' }));
  if (s?.footings?.length) T.push({ id: 'f', name: 'ฐานราก', page: at('f'), draw: plan(V[0][0], { disc: 'found' }), rows: () => [...gridRows(m), ...typeRows(s.footings, C.FOOTINGS, 'ฐานราก', (F) => (F.w ? `${fmt(F.w)} × ${fmt(F.d)} × ${fmt(F.t)} ม.` : ''), 'footing')] });
  V.forEach(([v, f], i) => { const b = v.structure.beams.filter((q) => q.level !== 'roof'), p = v.structure.posts || []; if (b.length || p.length) T.push({ id: `b${f}`, name: many ? `คาน เสา ชั้น ${f}` : 'คาน เสา', page: at('b', i), draw: plan(v, { disc: 'floor' }), rows: () => [...typeRows(b, C.BEAMS, 'คาน', (B) => (B.b ? `${cm(B.b)} × ${cm(B.h)} ซม.` : ''), 'beam'), ...typeRows(p, C.COLUMNS, 'เสา', (c) => { const w = c.b || c.w, d = c.h || c.d || w; return w ? `${cm(w)} × ${cm(d)} ซม.` : ''; })] }); });
  return T;
}

// ---------- หน้าต่าง ----------
// model() แบบที่เปิดอยู่ · edits() จำนวนรายการที่แก้จากแบบตั้งต้น · pick(kind,id) ไปที่ชิ้นนั้นในแปลน
export function setupCompare({ dialog, three, toast, model, edits, pick }) {
  let m, D, T, cur, cache = {}, doc = null, docFor = '', state = null, img = null, tint = '', step = null, tool = '', meas = [], mode = 'side', fade = 0.6, busy = 0, vA = null, vB = null, art = null, moved0 = false; // moved0 = ผู้ใช้เลื่อนหรือซูมเอง จึงไม่จัดพอดีจอทับ
  const $ = (s) => dialog.querySelector(s), save = () => { try { localStorage.setItem(keyOf(m.houseId), JSON.stringify(D)); } catch { /* จำไม่ได้ก็ยังเทียบได้ */ } };
  const pagesOf = () => ({ ...(refOf(m.houseId)?.[1] || {}), ...(D.ref || {}) });
  const pageNo = (t = cur) => Math.min(doc?.numPages || 1, D.pages[t.id] || t.page(pagesOf()) || 1), rotNo = (t = cur) => D.rot[t.id] ?? pagesOf().rot ?? 0;
  const align = () => { const a = D.align[cur.id]; return !step && a && a.page === pageNo() && a.rot === rotNo() ? a : null; };
  // จุดบนแผ่นเก็บเป็นสัดส่วนของความกว้างแผ่น ภาพละเอียดเท่าใดก็ใช้ได้
  const mat = () => {
    const a = align(); if (!a || !img) return null; const w = img.w, [p, q] = a.from.map((v) => [v[0] * w, v[1] * w]), [r, s] = a.to, dx = q[0] - p[0], dy = q[1] - p[1], L = dx * dx + dy * dy, ux = s[0] - r[0], uy = s[1] - r[1];
    const re = (ux * dx + uy * dy) / L, im = (uy * dx - ux * dy) / L; return { re, im, tx: r[0] - re * p[0] + im * p[1], ty: r[1] - im * p[0] - re * p[1] };
  };

  // ----- ภาพสองฝั่ง: ฝั่งแบบจริงใช้พิกเซลจนกว่าจะจัดตรง จากนั้นใช้หน่วยเมตรร่วมกัน -----
  const paneA = () => $('#cmpA'), paneB = () => $('#cmpB');
  const fit = (el, b) => { const r = el.getBoundingClientRect(), k = Math.min(r.width / b[2], r.height / b[3]) * 0.97 || 1; return { x: b[0] + b[2] / 2, y: b[1] + b[3] / 2, k }; };
  const setBox = (el, v) => { const r = el.getBoundingClientRect(); if (r.width) el.setAttribute('viewBox', `${v.x - r.width / 2 / v.k} ${v.y - r.height / 2 / v.k} ${r.width / v.k} ${r.height / v.k}`); };
  const viewOf = (el) => (el === paneA() && !align() ? vA : vB);
  function views() { if (vB) { setBox(paneB(), vB); if (align()) setBox(paneA(), vB); } if (vA && !align()) setBox(paneA(), vA); marks(); }
  const refit = () => { moved0 = false; if (art) vB = fit(paneB().getBoundingClientRect().width ? paneB() : paneA(), art.box); if (img) vA = fit(paneA(), [0, 0, img.w, img.h]); views(); };
  function marks() {
    for (const el of [paneA(), paneB()]) {
      const g = el.querySelector('.cmp-mk'), v = viewOf(el); if (!g || !v) continue; const r = 1 / v.k; let s = '';
      const dot = (p, c, n, big) => `<circle cx="${p[0]}" cy="${p[1]}" r="${(big ? 9 : 4) * r}" fill="${c}" fill-opacity="${big ? 0.35 : 0.7}" stroke="${c}" stroke-width="${2 * r}"/>${big ? `<path d="M${p[0] - 15 * r},${p[1]}h${30 * r}M${p[0]},${p[1] - 15 * r}v${30 * r}" stroke="${c}" stroke-width="${1.5 * r}"/>` : ''}${n ? `<text x="${p[0] + 12 * r}" y="${p[1] - 12 * r}" font-size="${17 * r}" font-weight="700" fill="${c}" stroke="#fff" stroke-width="${4 * r}" paint-order="stroke">${n}</text>` : ''}`;
      if (step && el === paneB()) s += art.points.map((q) => dot(q.at, '#2f6fed')).join('') + step.to.map((p, i) => dot(p, i === step.from.length ? '#d9480f' : '#1f6f5c', i + 1, true)).join('');
      if (step && el === paneA()) s += step.from.map((p, i) => dot([p[0] * img.w, p[1] * img.w], '#1f6f5c', i + 1, true)).join('');
      if (meas.length && (align() || el === paneB())) { s += meas.map((p) => dot(p, '#d9480f')).join(''); if (meas.length > 1) { const [a, b] = meas; s += `<path d="M${a}L${b}" stroke="#d9480f" stroke-width="${2 * r}"/><text x="${(a[0] + b[0]) / 2}" y="${(a[1] + b[1]) / 2 - 8 * r}" font-size="${17 * r}" font-weight="700" text-anchor="middle" fill="#d9480f" stroke="#fff" stroke-width="${4 * r}" paint-order="stroke">${Math.hypot(b[0] - a[0], b[1] - a[1]).toFixed(2)} ม.</text>`; } }
      g.innerHTML = s;
    }
  }
  const layer = '<g class="cmp-mk"></g><path class="cmp-x" fill="none" vector-effect="non-scaling-stroke"/>';
  function paint() { // วางภาพลงสองฝั่งตามโหมด
    const M = mat(), tf = M ? `matrix(${M.re} ${M.im} ${-M.im} ${M.re} ${M.tx} ${M.ty})` : '', im = (u, o) => `<image href="${u}" width="${img.w}" height="${img.h}" ${tf ? `transform="${tf}"` : ''} opacity="${o}"/>`, over = mode === 'over' && M;
    $('.cmp-panes').classList.toggle('over', !!over); $('.cmp-panes').classList.toggle('noref', !img);
    paneA().innerHTML = (img ? im(img.url, 1) : '') + layer;
    paneB().innerHTML = (art ? art.markup : '') + (over && tint ? `<g pointer-events="none">${im(tint, fade)}</g>` : '') + layer;
  }
  async function makeTint() { // เส้นของแบบจริงเป็นสีแดง พื้นกระดาษใส
    if (tint || !img) return; const my = img, i = new Image(); i.src = my.url; await i.decode(); const c = document.createElement('canvas'); c.width = my.w; c.height = my.h;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, c.width, c.height), a = d.data;
    for (let k = 0; k < a.length; k += 4) { const l = Math.min(a[k], a[k + 1], a[k + 2]); a[k + 3] = l > 215 ? 0 : Math.min(255, (215 - l) * 1.7); a[k] = 214; a[k + 1] = 30; a[k + 2] = 30; }
    g.putImageData(d, 0, 0); const b = await new Promise((ok) => c.toBlob(ok)); c.width = 0; if (img === my) tint = URL.createObjectURL(b);
  }
  const drop = () => { if (img) URL.revokeObjectURL(img.url); if (tint) URL.revokeObjectURL(tint); img = null; tint = ''; };

  async function openFile(ask) {
    const id = m.houseId; if (docFor === id && doc) return; doc?.destroy(); doc = null; docFor = id; drop(); state = { wait: 'กำลังเปิดไฟล์แบบจริง' }; refStatus();
    try { state = await findRef(id, ask); if (id !== m.houseId) return; if (state.file) { const d = await openRef(state.file); if (id !== m.houseId) { d.destroy(); return; } doc = d; } } catch (e) { state = { error: e?.name === 'PasswordException' ? 'PDF นี้ตั้งรหัสผ่านไว้' : e?.message || 'เปิดไฟล์ไม่ได้' }; }
  }
  async function showTopic() {
    const my = ++busy; step = null; meas = []; tool = ''; drop(); bar(); list();
    try { art = cur.draw(three, cache); } catch (e) { console.error(e); art = { markup: '', box: [0, -10, 10, 10], points: [] }; toast('วาดแบบส่วนนี้จากโมเดลไม่ได้'); }
    if (doc) state = { ...state, wait: 'กำลังเปิดแผ่นแบบ' }; refStatus(); paint(); refit();
    if (!doc) return;
    try { const r = await pageImage(doc, pageNo(), rotNo(), EDGE); if (my !== busy) { URL.revokeObjectURL(r.url); return; } img = r; state = { ...state, wait: '' }; } catch (e) { if (my !== busy) return; console.error(e); state = { ...state, wait: '', error: 'เปิดแผ่นนี้ไม่ได้' }; }
    if (mode === 'over' && align()) await makeTint(); if (my !== busy) return;
    refStatus(); bar(); paint(); refit();
  }

  // ----- ข้อความและปุ่ม -----
  function refStatus() {
    const el = $('#cmpRef'), want = refOf(m.houseId)?.[0], s = state || {}; el.hidden = !!img; if (img) return;
    if (s.wait) { el.innerHTML = `<p role="status">${s.wait}…</p>`; return; }
    const open = '<button data-x="file">เปิดไฟล์แบบของบ้านนี้</button>', folder = `<button data-x="folder" class="primary">เลือกโฟลเดอร์แบบบ้าน</button>`;
    el.innerHTML = s.error ? `<p><b>${esc(s.error)}</b></p>${open}` : s.ask ? '<p><b>เบราว์เซอร์ขออนุญาตเปิดโฟลเดอร์แบบบ้านอีกครั้ง</b></p><button data-x="allow" class="primary">อนุญาตและเปิดแบบ</button>'
      : `<p><b>${s.missing ? 'ไม่พบไฟล์แบบของบ้านนี้ในโฟลเดอร์ที่เลือก' : want ? 'เลือกโฟลเดอร์ที่เก็บไฟล์แบบบ้านในเครื่อง' : 'บ้านหลังนี้ไม่มีไฟล์แบบต้นฉบับในรายการ'}</b></p>${want ? `<p class="note">ไฟล์ของบ้านนี้: ${esc(want)}</p>` : '<p class="note">ถ้ามีแบบ PDF หรือภาพของบ้านนี้ เปิดมาเทียบได้</p>'}<div class="row">${want ? folder : ''}${open}</div><p class="note">ไฟล์เปิดในเครื่องนี้เท่านั้น ไม่ถูกส่งออกไปที่ใด${canRemember() && want ? ' เลือกโฟลเดอร์ครั้งเดียว ใช้ได้ทุกหลัง' : ''}</p>`;
  }
  function bar() {
    const A = !!align(), n = doc?.numPages || 0;
    $('.cmp-tabs').innerHTML = T.map((t) => { const c = count(t); return `<button data-t="${t.id}" class="${t === cur ? 'on' : ''}" aria-pressed="${t === cur}">${t.name}${c.bad ? ` <b class="cmp-bad">${c.bad}</b>` : c.done && c.done === c.all ? ' <b class="cmp-ok">✓</b>' : ''}</button>`; }).join('');
    $('.cmp-bar').innerHTML = `<span class="cmp-seg"><button data-x="side" class="${mode === 'side' ? 'on' : ''}">วางคู่กัน</button><button data-x="over" class="${mode === 'over' ? 'on' : ''}" ${n ? '' : 'disabled'}>ซ้อนทับ</button></span>
      ${n ? `<span class="cmp-seg"><button data-x="prev" aria-label="แผ่นก่อนหน้า" ${pageNo() > 1 ? '' : 'disabled'}>◀</button><label>แผ่น <input id="cmpPage" type="number" min="1" max="${n}" value="${pageNo()}"> / ${n}</label><button data-x="next" aria-label="แผ่นถัดไป" ${pageNo() < n ? '' : 'disabled'}>▶</button></span><button data-x="rot">หมุนแผ่น</button>
      <button data-x="align" class="${step ? 'on' : A ? '' : 'primary'}" ${img ? '' : 'disabled'}>${step ? 'ยกเลิกการจัดตำแหน่ง' : A ? 'จัดตำแหน่งใหม่' : 'จัดให้ตรงกัน'}</button>` : ''}
      <button data-x="measure" class="${tool ? 'on' : ''}">วัดระยะ</button><button data-x="fit">พอดีจอ</button>${n ? `<button data-x="file">เปลี่ยนไฟล์แบบ</button>${state?.own && refOf(m.houseId) ? '<button data-x="own">ใช้ไฟล์จากโฟลเดอร์</button>' : ''}` : ''}
      ${mode === 'over' && A ? `<label>แบบจริงเข้ม <input id="cmpFade" type="range" min="0" max="1" step="0.05" value="${fade}"></label>` : ''}`; $('.cmp-say').innerHTML = say(); $('.cmp-say').hidden = !say();
  }
  const say = () => step ? `จุดที่ ${step.from.length + 1} จาก 2: คลิก <b>${esc(step.names[step.from.length])}</b> บนแบบจริง (หรือคลิกจุดอื่นบนแบบในโปรแกรมเพื่อเปลี่ยนจุด) ซูมเข้าก่อนคลิกจะแม่นขึ้น`
    : tool ? (align() ? 'คลิกสองจุดบนฝั่งใดก็ได้' : 'คลิกสองจุดบนแบบในโปรแกรม จัดให้ตรงกันก่อนจึงวัดบนแบบจริงได้') : img && !D.pages[cur.id] && !cur.page(pagesOf()) ? 'ยังไม่รู้ว่าหัวข้อนี้อยู่แผ่นไหนของชุดแบบ เลือกแผ่นด้วยปุ่ม ◀ ▶ ระบบจะจำไว้' : mode === 'over' && img && !align() ? 'จัดให้ตรงกันก่อน จึงซ้อนทับได้' : '';
  const val = (t, r) => D.marks[`${t.share || t.id}|${r.id}`];
  const count = (t) => { const R = t.rows(); let done = 0, bad = 0; for (const r of R) { const k = val(t, r); if (k?.v && k.was === r.val) { done++; if (k.v === 'bad') bad++; } } return { all: R.length, done, bad }; };
  const total = () => { const seen = new Set(), c = { all: 0, done: 0, bad: [] }; for (const t of T) { const g = t.share || t.id; if (seen.has(g)) continue; seen.add(g); for (const r of t.rows()) { const k = val(t, r); c.all++; if (k?.v && k.was === r.val) { c.done++; if (k.v === 'bad') c.bad.push([t, r, k]); } } } return c; };
  function list() {
    const R = cur.rows(), c = total();
    $('.cmp-list').innerHTML = `<h4>${cur.share ? 'ความสูงและระดับ' : esc(cur.name)}: ค่าในโปรแกรม</h4><p class="note">ดูค่าในแบบจริง แล้วกดว่าตรงหรือไม่ตรง</p>${R.map((r, i) => { const k = val(cur, r), old = k?.v && k.was !== r.val, v = old ? '' : k?.v; return `<div class="cmp-row ${v || ''}"><div><b>${esc(r.name)}</b><span>${esc(r.val)}</span>${old ? `<small>ค่าเปลี่ยนจากตอนตรวจ (${esc(k.was)}) ตรวจอีกครั้ง</small>` : ''}</div>
      <div class="cmp-act"><button data-v="ok" data-i="${i}" aria-pressed="${v === 'ok'}">ตรง</button><button data-v="bad" data-i="${i}" aria-pressed="${v === 'bad'}">ไม่ตรง</button>${r.pick && v === 'bad' ? `<button data-go="${i}">ไปแก้</button>` : ''}</div>${v === 'bad' ? `<input data-n="${i}" value="${esc(k.note || '')}" placeholder="ค่าในแบบจริง เช่น 3.50" aria-label="ค่าในแบบจริงของ${esc(r.name)}">` : ''}</div>`; }).join('') || '<p class="note">ไม่มีรายการในส่วนนี้</p>'}`;
    const left = c.all - c.done; $('.cmp-sum').innerHTML = `<b class="${c.bad.length ? 'cmp-bad' : left ? '' : 'cmp-ok'}">${c.bad.length ? `ไม่ตรง ${c.bad.length} รายการ ควรแก้ก่อนใช้แบบนี้` : left ? 'ยังตัดสินไม่ได้' : 'ตรงกับแบบจริงทุกรายการ'}</b> <span>ตรวจแล้ว ${c.done} จาก ${c.all}</span>${edits() ? `<span>· แบบนี้แก้จากต้นฉบับแล้ว ${edits()} รายการ</span>` : ''}<span class="xn"></span><button data-x="copy" ${c.done ? '' : 'disabled'}>คัดลอกผลตรวจ</button><button data-x="clear" ${c.done ? '' : 'disabled'}>ล้างผลตรวจ</button>`;
  }
  const report = () => { const c = total(); return [`ผลเทียบแบบจริง: ${m.name}`, `ตรวจแล้ว ${c.done} จาก ${c.all} รายการ ไม่ตรง ${c.bad.length}`, ...c.bad.map(([t, r, k]) => `- ${t.share ? 'ความสูง' : t.name} / ${r.name}: ในโปรแกรม ${r.val}${k.note ? ` · แบบจริง ${k.note}` : ''}`)].join('\n'); };

  // ----- เมาส์และนิ้ว: ลากเลื่อน ล้อหรือสองนิ้วซูม คลิกปักจุด -----
  const spot = (el, e) => { const r = el.getBoundingClientRect(), v = viewOf(el); return [v.x + (e.clientX - r.left - r.width / 2) / v.k, v.y + (e.clientY - r.top - r.height / 2) / v.k]; };
  const zoom = (el, e, f) => { const v = viewOf(el); if (!v) return; const p = spot(el, e), k = v.k * f; v.x = p[0] - ((p[0] - v.x) * v.k) / k; v.y = p[1] - ((p[1] - v.y) * v.k) / k; v.k = k; moved0 = true; views(); };
  const near = (p) => { let best = null, d = 14 / vB.k; for (const q of art.points) { const h = Math.hypot(q.at[0] - p[0], q.at[1] - p[1]); if (h < d) { d = h; best = q; } } return best; };
  function click(el, p) {
    if (step) {
      const i = step.from.length;
      if (el === paneB() && !$('.over')) { const q = near(p); if (q && !step.to.some((t, k) => k !== i && t[0] === q.at[0] && t[1] === q.at[1])) { step.to[i] = q.at; step.names[i] = q.name; bar(); marks(); } return; }
      step.from.push([p[0] / img.w, p[1] / img.w]);
      if (step.from.length < 2) { bar(); marks(); return; }
      const [a, b] = step.from; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.01) { step.from.pop(); toast('สองจุดใกล้กันเกินไป คลิกจุดที่ 2 ใหม่'); return; }
      D.align[cur.id] = { page: pageNo(), rot: rotNo(), from: step.from, to: step.to }; save(); step = null; done();
      const M = mat(), turn = Math.abs((Math.atan2(M.im, M.re) * 180) / Math.PI); toast(turn > 2 ? `แผ่นเอียงไป ${turn.toFixed(1)}° อาจคลิกคลาดจุด ลองซูมเข้าแล้วกด "จัดตำแหน่งใหม่"` : 'จัดตรงกันแล้ว เลื่อนและซูมไปพร้อมกันทั้งสองฝั่ง'); return;
    }
    if (tool && (el === paneB() || align())) { if (meas.length > 1) meas = []; const q = el === paneB() && near(p); meas.push(q ? q.at : p); marks(); }
  }
  const done = async () => { if (mode === 'over') await makeTint(); bar(); paint(); refit(); };
  function startAlign() {
    if (step) { step = null; done(); return; } if (!img) return; if (art.points.length < 2) { toast('ส่วนนี้ไม่มีจุดอ้างอิงให้จัด'); return; }
    const P = art.points, a = P.reduce((q, r) => (r.at[0] - r.at[1] < q.at[0] - q.at[1] ? r : q)), far = (q) => Math.hypot(q.at[0] - a.at[0], q.at[1] - a.at[1]), b = P.reduce((q, r) => (far(r) > far(q) ? r : q));
    tool = ''; meas = []; step = { from: [], to: [a.at, b.at], names: [a.name, b.name] }; const s = mode; mode = 'side'; bar(); paint(); refit(); mode = s; bar();
  }
  function wire(el) {
    const P = new Map(); let moved = 0, gap = 0;
    el.addEventListener('wheel', (e) => { e.preventDefault(); zoom(el, e, Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
    el.addEventListener('pointerdown', (e) => { if (!viewOf(el)) return; el.setPointerCapture(e.pointerId); P.set(e.pointerId, e); if (P.size === 1) moved = 0; gap = 0; });
    el.addEventListener('pointermove', (e) => {
      const v = viewOf(el); if (!v) return;
      if (P.has(e.pointerId)) {
        const o = P.get(e.pointerId); P.set(e.pointerId, e); moved += Math.abs(e.clientX - o.clientX) + Math.abs(e.clientY - o.clientY);
        if (P.size === 2) { const [a, b] = [...P.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); if (gap) zoom(el, { clientX: (a.clientX + b.clientX) / 2, clientY: (a.clientY + b.clientY) / 2 }, d / gap); gap = d; moved = 99; }
        else if (moved > 4) { moved0 = true; v.x -= (e.clientX - o.clientX) / v.k; v.y -= (e.clientY - o.clientY) / v.k; views(); }
      }
      cross(align() || el === paneB() ? spot(el, e) : null);
    });
    const up = (e) => { const one = P.size === 1; P.delete(e.pointerId); gap = 0; if (one && moved <= 4 && e.type === 'pointerup') click(el, spot(el, e)); };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('pointerleave', () => cross(null));
  }
  function cross(p) { for (const el of [paneA(), paneB()]) { const x = el.querySelector('.cmp-x'); if (x) x.setAttribute('d', p && align() ? `M${p[0] - 500},${p[1]}h1000M${p[0]},${p[1] - 500}v1000` : ''); } }

  function go(id) { cur = T.find((t) => t.id === id) || T[0]; D.last = cur.id; save(); showTopic(); }
  function turn(n) { D.pages[cur.id] = Math.max(1, Math.min(doc.numPages, n || 1)); save(); showTopic(); }
  async function reload(ask) { docFor = ''; await openFile(ask); showTopic(); }

  dialog.className = 'dlg-c'; dialog.innerHTML = `<div class="xh"><b id="cmpTitle"></b><span class="gn" id="cmpName"></span><button data-x="close" aria-label="ปิด">✕</button></div><div class="xp cmp-tabs"></div><div class="cmp-bar"></div>
    <div class="cmp-body"><div class="cmp-panes"><figure class="cmp-a"><figcaption>แบบจริง</figcaption><svg id="cmpA"></svg><div id="cmpRef"></div></figure><figure class="cmp-b"><figcaption><span>แบบในโปรแกรม</span></figcaption><svg id="cmpB"></svg></figure><div class="cmp-say" role="status" hidden></div></div><aside class="cmp-list"></aside></div><div class="xf cmp-sum"></div>
    <input type="file" id="cmpFile" accept="application/pdf,.pdf,image/jpeg,image/png,image/webp" multiple hidden><input type="file" id="cmpDir" webkitdirectory hidden>`;
  wire(paneA()); wire(paneB()); new ResizeObserver(() => { if (dialog.open) moved0 ? views() : refit(); }).observe($('.cmp-panes'));
  dialog.addEventListener('close', () => { busy++; drop(); });
  dialog.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape' && (step || tool)) { e.preventDefault(); if (step) startAlign(); tool = ''; meas = []; bar(); marks(); } });
  $('#cmpFile').onchange = async (e) => { const f = [...e.target.files]; e.target.value = ''; if (!f.length) return; try { const pdf = f.find((q) => /\.pdf$/i.test(q.name)), file = pdf || (await imagesToPDF(f)); await saveRef(m.houseId, file).catch(() => { throw new Error('เก็บไฟล์ในเบราว์เซอร์ไม่ได้ พื้นที่อาจเต็ม'); }); D.pages = {}; D.rot = {}; D.align = {}; save(); reload(); } catch (x) { toast(x.message); } };
  $('#cmpDir').onchange = (e) => { const n = useFiles(e.target.files); e.target.value = ''; if (!n) { toast('ไม่พบไฟล์ PDF ในโฟลเดอร์นี้'); return; } reload(); };
  dialog.addEventListener('input', (e) => {
    if (e.target.id === 'cmpFade') { fade = +e.target.value; const i = paneB().querySelector('image'); if (i) i.setAttribute('opacity', fade); }
    if (e.target.dataset.n) { const r = cur.rows()[+e.target.dataset.n], k = val(cur, r); if (k) { k.note = e.target.value.slice(0, 200); save(); } }
  });
  dialog.addEventListener('change', (e) => { if (e.target.id === 'cmpPage') turn(+e.target.value); });
  dialog.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return; const x = b.dataset.x;
    if (b.dataset.t) return go(b.dataset.t);
    if (b.dataset.v) { const r = cur.rows()[+b.dataset.i], k = `${cur.share || cur.id}|${r.id}`, o = D.marks[k]; if (o?.v === b.dataset.v && o.was === r.val) delete D.marks[k]; else D.marks[k] = { v: b.dataset.v, was: r.val, note: o?.note || '' }; save(); list(); bar(); if (b.dataset.v === 'bad') $(`[data-n="${b.dataset.i}"]`)?.focus(); return; }
    if (b.dataset.go) { const r = cur.rows()[+b.dataset.go]; dialog.close(); return pick(...r.pick); }
    if (x === 'close') dialog.close();
    if (x === 'side' || x === 'over') { mode = x; if (step) step = null; if (x === 'over' && !align()) { startAlign(); return; } done(); }
    if (x === 'prev') turn(pageNo() - 1); if (x === 'next') turn(pageNo() + 1);
    if (x === 'rot') { D.rot[cur.id] = (rotNo() + 90) % 360; save(); showTopic(); }
    if (x === 'align') startAlign(); if (x === 'fit') refit();
    if (x === 'measure') { tool = tool ? '' : 'm'; meas = []; if (step) { step = null; await done(); } bar(); marks(); }
    if (x === 'file') $('#cmpFile').click(); if (x === 'allow') reload(true); if (x === 'own') { await dropRef(m.houseId); D.pages = {}; D.rot = {}; D.align = {}; D.ref = undefined; save(); reload(); }
    if (x === 'folder') { if (!canRemember()) $('#cmpDir').click(); else try { await pickFolder(); reload(); } catch (y) { if (y?.name !== 'AbortError') toast('เปิดโฟลเดอร์ไม่ได้'); } }
    if (x === 'copy') { try { await navigator.clipboard.writeText(report()); toast('คัดลอกผลตรวจแล้ว'); } catch { toast('คัดลอกไม่ได้'); } }
    if (x === 'clear' && confirm('ล้างผลตรวจทั้งหมดของบ้านนี้?')) { D.marks = {}; save(); list(); bar(); }
  });
  return async () => {
    const old = m?.houseId; m = model(); D = load(m.houseId); cache = {}; T = topics(m); if (old !== m.houseId) { doc?.destroy(); doc = null; docFor = ''; }
    cur = T.find((t) => t.id === D.last) || T[0]; $('#cmpTitle').textContent = 'เทียบแบบจริง'; $('#cmpName').textContent = m.name; if (!dialog.open) dialog.showModal();
    bar(); list(); await openFile(); if (dialog.open) showTopic();
  };
}
