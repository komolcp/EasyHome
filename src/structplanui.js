// หน้าต่าง "เสนอโครงสร้าง": แปลนโครงสร้างที่โปรแกรมจัด ประเด็นที่ต้องยืนยัน ตารางเทียบเกณฑ์ และรายการชิ้นส่วน
import { eachStorey } from './model.js';
import { planMarkup } from './plan2d.js';
import { propose, startBrief, structState, isOpen } from './structplan.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const ST = { ok: 'ผ่าน', bad: 'ไม่ผ่าน', see: 'ต่างจากแบบจริง', no: 'ยังไม่คำนวณ' };

// source() -> { text, model, C } · apply(ผล) -> true เมื่อใส่ในแบบแล้ว · clip(โมเดล) เล่นคลิปสร้างบ้าน
export function setupStructPlan({ dialog, toast, source, apply, clip }) {
  let src = null, R = null, brief = null, past = [], tried = new Set(), log = [], f = 1, disc = 'floor', cur = null, tab = 'ask', want = false, held = null; // held = คำยืนยันที่ค้างไว้ตอนปิดหน้าต่างหรือไปดูคลิป เปิดใหม่ไม่ต้องตอบซ้ำ
  const $ = (s) => dialog.querySelector(s), open = () => R.issues.filter((q) => isOpen(q, brief));
  const options = (q) => q.opts.filter((o) => !tried.has(`${q.sig}|${o[0]}`));
  const calc = (b) => { const r = propose(src.text, src.model, b); R = r; brief = b; };
  const keep = () => past.push({ brief: structuredClone(brief), log: [...log], tried: new Set(tried) });

  function choose(q, v) { // ใช้คำตอบหนึ่งข้อ คืน false เมื่อคำนวณไม่ได้
    const o = q.opts.find((x) => x[0] === v), b = structuredClone(brief); if (!o) return false;
    if (o[2]) { o[2](b); const old = R, was = brief; try { calc(b); } catch (e) { console.error(e); R = old; brief = was; toast(`จัดตามนี้ไม่ได้: ${e.message}`); return false; } const same = R.issues.find((x) => x.sig === q.sig); if (same) { tried.add(`${q.sig}|${v}`); toast('วิธีนี้ยังไม่แก้จุดเดิม เลือกอีกวิธี'); return true; } }
    const now = R.issues.find((x) => x.key === q.key); if (now && (!o[2] || ['soil', 'span', 'offset', 'roof'].includes(q.key))) brief.ok = { ...brief.ok, [q.key]: [v, now.sig] };
    log = [...log.filter((l) => l.key !== q.key || o[2]), { key: q.key, text: `${q.title}: ${o[1]}` }]; return true;
  }
  function plan() {
    const V = eachStorey(R.m); if (!V.some((x) => x[1] === f)) f = 1; const v = V.find((x) => x[1] === f)[0], { markup, G } = planMarkup(v, { dims: true, roof: false, disc }), b = G.frame, q = R.issues.find((x) => x.key === cur);
    const mk = R.issues.filter((x) => isOpen(x, brief) || x === q).flatMap((x) => x.at.filter((p) => p[2] === f).map(([x0, y0]) => { const on = x === q, no = R.issues.indexOf(x) + 1; return `<g data-q="${x.key}" class="sg-mk ${on ? 'on' : ''}"><circle cx="${x0}" cy="${-y0}" r="${on ? 0.34 : 0.26}"/><text x="${x0}" y="${-y0 + 0.11}">${no}</text></g>`; })).join('');
    $('.sg-plan').innerHTML = `<svg viewBox="${b.x0} ${-b.y1} ${b.x1 - b.x0} ${b.y1 - b.y0}">${markup}${mk}</svg>`;
    $('.sg-view').innerHTML = `${V.length > 1 && disc !== 'found' ? V.map(([, k]) => `<button data-f="${k}" class="${k === f ? 'on' : ''}">ชั้น ${k}</button>`).join('') : ''}<button data-d="floor" class="${disc === 'floor' ? 'on' : ''}">เสา คาน พื้น</button><button data-d="found" class="${disc === 'found' ? 'on' : ''}">ฐานราก</button>`;
  }
  const card = (q, i) => { const op = isOpen(q, brief), v = brief.ok?.[q.key]?.[0], O = options(q); return `<section class="sg-q ${op ? 'open' : 'done'} ${q.key === cur ? 'on' : ''}" data-q="${q.key}"><h4><i>${i + 1}</i>${esc(q.title)}</h4><p>${esc(q.why)}</p><div>${O.map((o, k) => `<button data-v="${o[0]}" aria-pressed="${!op && v === o[0]}" class="${op && k === 0 ? 'rec' : ''}">${esc(o[1])}${k === 0 && op ? ' <small>แนะนำ</small>' : ''}</button>`).join('')}</div></section>`; };
  function render() {
    const L = open(), n = L.length, bad = R.std.filter((s) => s.st === 'bad').length, top = $('.sg-side')?.scrollTop || 0; dialog.className = 'dlg-c';
    dialog.innerHTML = `<div class="xh"><b>เสนอโครงสร้างจากแบบสถาปัตย์</b><span class="gn">${esc(R.m.name)}</span><button data-x="close" aria-label="ปิด">✕</button></div>
    <div class="sg-body"><div class="sg-left"><div class="xp sg-view"></div><div class="sg-plan"></div></div><aside class="sg-side"><div class="xp" role="tablist">${[['ask', `ต้องยืนยัน ${n || '✓'}`], ['std', `เทียบเกณฑ์${bad ? ` ${bad}` : ''}`], ['list', 'รายการชิ้นส่วน']].map(([k, l]) => `<button role="tab" data-t="${k}" aria-selected="${tab === k}" class="${tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>${tab === 'ask' ? askHTML() : tab === 'std' ? stdHTML() : listHTML()}</aside></div>
    <div class="xf"><span>${n ? `เหลือให้ยืนยัน <b>${n}</b> ข้อ` : '<b class="cmp-ok">ยืนยันครบแล้ว</b>'} · ร่างเบื้องต้น ต้องให้วิศวกรคำนวณและลงนามก่อนก่อสร้าง</span><span class="xn"></span><button data-x="clip" ${n ? 'disabled' : ''}>ดูคลิปก่อน ยังไม่บันทึก</button><button data-x="apply" class="primary" ${n ? 'disabled' : ''}>${want ? 'ใช้โครงสร้างนี้ แล้วเล่นคลิป' : 'ใช้โครงสร้างนี้'}</button></div>`;
    plan(); $('.sg-side').scrollTop = top;
  }
  const shown = () => { const rest = new Set(open().slice(7)); return R.issues.filter((q) => !rest.has(q)); }; // ถามพร้อมกันไม่เกิน 7 ข้อ
  const askHTML = () => `<div class="sg-top"><button data-x="all" ${open().length ? '' : 'disabled'}>ยืนยันตามที่แนะนำทุกข้อ</button><button data-x="undo" ${past.length ? '' : 'disabled'}>ย้อนกลับ</button></div>${shown().map((q) => card(q, R.issues.indexOf(q))).join('')}${open().length > 7 ? `<p class="note">อีก ${open().length - 7} ข้อจะแสดงเมื่อยืนยันชุดนี้แล้ว</p>` : ''}${log.length ? `<h4>ตัดสินใจแล้ว</h4><ul class="sg-log">${log.map((l) => `<li>${esc(l.text)}</li>`).join('')}</ul>` : ''}`;
  const stdHTML = () => `<table class="sg-t"><thead><tr><th>รายการ</th><th>ค่าที่เสนอ</th><th>เกณฑ์</th><th>ผล</th></tr></thead>${R.std.map((s) => `<tr><td>${esc(s.name)}<small>${esc(s.src)}</small></td><td>${esc(s.got)}</td><td>${esc(s.need)}</td><td class="sg-${s.st}">${ST[s.st]}</td></tr>`).join('')}</table>`;
  const listHTML = () => `${R.list.map(([h, l]) => `<h4>${h}</h4><ul class="sg-log">${l.map((t) => `<li>${esc(t)}</li>`).join('') || '<li>ไม่มี</li>'}</ul>`).join('')}<p class="note">คอนกรีต 210 กก./ตร.ซม. เหล็กยืน SD40 เหล็กปลอก SR24</p>`;
  const focus = (k) => { cur = k; const q = R.issues.find((x) => x.key === k); if (q?.at.length && !q.at.some((p) => p[2] === f)) f = q.at[0][2]; disc = ['member', 'edge'].includes(k) ? 'found' : 'floor'; if (disc === 'found') f = 1; };
  const next = () => focus(open()[0]?.key || null);

  const mark = () => JSON.stringify([src.model.houseId, src.text, src.model.walls, src.model.openings, src.model.rooms, src.model.grids, src.model.roofs]);
  dialog.addEventListener('close', () => { if (R) held = { mark: mark(), brief, log, tried }; });
  dialog.addEventListener('click', (e) => {
    const b = e.target.closest('button'), c = e.target.closest('[data-q]');
    if (!b) { if (c && c.dataset.q !== cur) { focus(c.dataset.q); tab = 'ask'; render(); $(`section[data-q="${cur}"]`)?.scrollIntoView({ block: 'nearest' }); } return; }
    const x = b.dataset.x;
    if (b.dataset.v) { keep(); if (choose(R.issues.find((q) => q.key === c.dataset.q), b.dataset.v)) { next(); render(); } else past.pop(); return; }
    if (b.dataset.f) { f = +b.dataset.f; return plan(); } if (b.dataset.d) { disc = b.dataset.d; if (disc === 'found') f = 1; return plan(); } if (b.dataset.t) { tab = b.dataset.t; return render(); }
    if (x === 'close') dialog.close();
    if (x === 'undo') { const p = past.pop(); if (p) { calc(p.brief); log = p.log; tried = p.tried; next(); render(); } }
    if (x === 'all') { keep(); for (let i = 0; i < 20 && open().length; i++) { const q = open()[0], o = options(q)[0]; if (!o || !choose(q, o[0])) break; } next(); render(); }
    if (x === 'clip') { dialog.close(); clip(R.m); }
    if (x === 'apply' && !open().length) { const go = want, r = apply({ text: R.text, parts: R.parts, brief: structuredClone(brief) }); if (r) { dialog.close(); held = null; if (go) clip(null); } }
  });
  // o.clip = เปิดมาจากปุ่มสร้างบ้าน · คืน false เมื่อไม่มีอะไรให้ยืนยันหรือจัดไม่ได้
  return (o = {}) => {
    src = source(); if (!src?.text) { toast('แบบนี้ไม่มีข้อมูลแปลนให้จัดโครงสร้าง'); return false; }
    past = []; log = []; tried = new Set(); f = 1; disc = 'floor'; tab = 'ask'; want = !!o.clip;
    const h = held?.mark === mark() ? held : null; if (h) { log = h.log; tried = h.tried; }
    try { calc(h?.brief || startBrief(src.model, src.C)); } catch (e) { console.error(e); toast(`จัดโครงสร้างจากแบบนี้ไม่ได้: ${e.message}`); return false; }
    if (o.onlyOpen && !open().some((q) => q.key !== 'soil')) return false;
    next(); render(); if (!dialog.open) dialog.showModal(); return true;
  };
}
export { structState };
