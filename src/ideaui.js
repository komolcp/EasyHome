// หน้าต่าง "เริ่มจากไอเดีย": ตอบคำถามแบบมีตัวเลือก 2 หน้า (หน้าละไม่เกิน 7 ข้อ) แล้วเลือกผังจาก 2–3 ทางเลือก
import { IDEA_Q, IDEA_PAGES, IDEA_DEFAULTS, ideaOptions, houseText, planSVG, briefOf, STYLE_LOOK, LAND } from './idea.js';
import { parseHouse } from './importer.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const nf = (v) => (+v).toLocaleString('th-TH', { maximumFractionDigits: 1 });

// create(ข้อความแบบบ้าน, คำตอบ 13 หมวด, สี) -> true เมื่อสร้างแล้ว
export function setupIdea({ dialog, toast, create }) {
  let step = 0, ans = structuredClone(IDEA_DEFAULTS), pick = 0, mirror = false, name = '', opts = null;
  const $ = (s) => dialog.querySelector(s), STEPS = [...IDEA_PAGES, ['pick', 'เลือกผัง']];
  const autoName = () => `บ้าน${ans.floors === '2' ? ' 2 ชั้น' : 'ชั้นเดียว'} ${ans.beds} ห้องนอน ${ans.baths} ห้องน้ำ`;

  const qHTML = (q) => `<fieldset class="dq"><legend>${esc(q.text)}${q.note ? ` <small>${esc(q.note)}</small>` : ''}</legend>${q.opts.map(([v, l]) => {
    const on = q.multi ? ans[q.id].includes(v) : ans[q.id] === v, off = q.id === 'roofMat' && ans.style === 'modern' && v !== 'metal';
    return `<label${off ? ' class="off"' : ''}><input type="${q.multi ? 'checkbox' : 'radio'}" name="i_${q.id}" data-q="${q.id}" value="${v}" ${on ? 'checked' : ''}${off ? ' disabled' : ''}> ${esc(l)}${[].concat(IDEA_DEFAULTS[q.id]).includes(v) ? ' <small>(แนะนำ)</small>' : ''}</label>`;
  }).join('')}</fieldset>`;
  function pickHTML() {
    opts = ideaOptions(ans, mirror); if (pick >= opts.length) pick = 0;
    const [lw, ld] = LAND[ans.land] || [];
    return `<p class="note">โปรแกรมจัดผังให้ ${opts.length} แบบจากคำตอบ ด้านล่างของภาพคือหน้าบ้าน (ติดถนน) เลือกแบบที่ชอบ แล้วกดสร้างบ้าน โปรแกรมจะเติมฐานราก เสา คาน พื้น หลังคา ไฟฟ้า ประปา แอร์ เฟอร์นิเจอร์ และสวนให้ครบ แก้ไขต่อได้ทุกส่วน</p>
      <div class="idea-opts">${opts.map((o, i) => `<label class="idea-opt${i === pick ? ' on' : ''}"><input type="radio" name="i_pick" data-pick="${i}" ${i === pick ? 'checked' : ''}><b>${esc(o.name)}</b> <small>${esc(o.note)}</small>
        <div class="idea-svg">${o.L.floors.map((f) => `<figure>${planSVG(o.L, f.f, o.L.floors.length > 1 ? 190 : 260)}<figcaption>${o.L.floors.length > 1 ? `ชั้น ${f.f} · ` : ''}${nf(o.areas[f.f - 1])} ตร.ม.</figcaption></figure>`).join('')}</div>
        <span class="note">ตัวบ้าน ${nf(o.size[0])} × ${nf(o.size[1])} ม. · พื้นที่ใช้สอยในบ้าน ${nf(o.total)} ตร.ม. · ต้องใช้ที่ดินราว ${nf(o.need[0])} × ${nf(o.need[1])} ม.</span>
        ${o.fits ? '' : `<span class="cost-warn">ใหญ่กว่าที่ดิน ${lw}×${ld} ม. เมื่อเว้นระยะร่นเบื้องต้น</span>`}</label>`).join('')}</div>
      ${opts[0]?.notes.length ? `<p class="cost-warn">${opts[0].notes.map(esc).join(' ')}</p>` : ''}
      <div class="row"><label><input type="checkbox" id="iMirror" ${mirror ? 'checked' : ''}> สลับซ้าย–ขวา</label><label class="f grow"><span>ชื่อบ้าน</span><input id="iName" value="${esc(name || autoName())}" maxlength="60"></label></div>`;
  }
  function render() {
    const [k, title] = STEPS[step], body = k === 'pick' ? pickHTML() : `<p class="note">เลือกไว้ให้แล้วตามที่บ้านส่วนใหญ่ใช้ ถ้าไม่แน่ใจกดถัดไปได้เลย</p>${IDEA_Q.filter((q) => q.page === k).map(qHTML).join('')}`;
    dialog.innerHTML = `<div class="imp-head"><b>เริ่มจากไอเดีย</b><button data-x="close" title="ปิด" aria-label="ปิด">✕</button></div>
      <div class="imp-tabs" role="tablist">${STEPS.map(([, l], i) => `<button role="tab" data-step="${i}" aria-selected="${i === step}">${i + 1}. ${l}</button>`).join('')}</div>
      <div class="d-body">${body}</div>
      <div class="imp-foot"><span class="note">${esc(title)} · ผังเบื้องต้น ต้องให้สถาปนิกและวิศวกรตรวจก่อนขออนุญาตก่อสร้าง</span><span class="grow"></span>${step ? '<button data-x="back">ย้อนกลับ</button>' : ''}${k === 'pick' ? '<button data-x="make" class="primary">สร้างบ้านหลังนี้</button>' : '<button data-x="next" class="primary">ถัดไป</button>'}</div>`;
  }
  dialog.onchange = (e) => {
    const t = e.target, q = t.dataset.q;
    if (q) { ans[q] = IDEA_Q.find((x) => x.id === q).multi ? [...dialog.querySelectorAll(`[data-q="${q}"]:checked`)].map((x) => x.value) : t.value; if (q === 'beds' && +ans.baths > +ans.beds + 1) ans.baths = String(+ans.beds + 1); if (q === 'style') render(); return; }
    if (t.dataset.pick) { pick = +t.dataset.pick; dialog.querySelectorAll('.idea-opt').forEach((l, i) => l.classList.toggle('on', i === pick)); }
    if (t.id === 'iMirror') { mirror = t.checked; const top = $('.d-body').scrollTop; render(); $('.d-body').scrollTop = top; }
    if (t.id === 'iName') name = t.value.trim();
  };
  dialog.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return; const x = b.dataset.x;
    if (b.dataset.step) { step = +b.dataset.step; render(); return; }
    if (x === 'close') dialog.close();
    if (x === 'next') { step++; render(); }
    if (x === 'back') { step--; render(); }
    if (x === 'make') {
      const o = opts[pick], nm = (name || autoName()).replace(/"/g, '”'), text = houseText(o.L, nm), r = parseHouse(text);
      const errs = r.issues.filter((i) => i.level === 'error'); if (r.fatal || errs.length) { console.error(errs, text); alert('สร้างผังนี้ไม่ได้: ' + (errs[0]?.msg || 'ข้อมูลไม่ครบ')); return; }
      if (create(text, briefOf(ans), STYLE_LOOK[ans.style])) { dialog.close(); toast(`สร้าง${nm}แล้ว`); }
    }
  };
  return () => { step = 0; render(); dialog.showModal(); };
}
