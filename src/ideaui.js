// หน้าต่าง "เริ่มจากไอเดีย": ตอบคำถามแบบมีตัวเลือก 2 หน้า (หน้าละไม่เกิน 7 ข้อ) แล้วเลือกผังจาก 2–3 ทางเลือก
import { IDEA_Q, IDEA_PAGES, IDEA_DEFAULTS, ideaOptions, houseText, planSVG, briefOf, STYLE_LOOK, LAND, DEPTH } from './idea.js';
import { parseHouse } from './importer.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const nf = (v) => (+v).toLocaleString('th-TH', { maximumFractionDigits: 1 });

// create(ข้อความแบบบ้าน, คำตอบ 13 หมวด, สี) -> true เมื่อสร้างแล้ว
export function setupIdea({ dialog, toast, create }) {
  let step = 0, ans = structuredClone(IDEA_DEFAULTS), pick = 0, mirror = false, name = '', opts = null, adj = {};
  const BAND = { front: 'โซนหน้า', L: 'โซนหลัง ฝั่งซ้าย', R: 'โซนหลัง ฝั่งขวา' };
  const $ = (s) => dialog.querySelector(s), STEPS = [...IDEA_PAGES, ['pick', 'เลือกผัง']];
  const autoName = () => `บ้าน${ans.floors === '2' ? ' 2 ชั้น' : 'ชั้นเดียว'} ${ans.beds} ห้องนอน ${ans.baths} ห้องน้ำ`;

  const qHTML = (q) => `<fieldset class="dq"><legend>${esc(q.text)}${q.note ? ` <small>${esc(q.note)}</small>` : ''}</legend>${q.opts.map(([v, l]) => {
    const on = q.multi ? ans[q.id].includes(v) : ans[q.id] === v, off = q.id === 'roofMat' && ans.style === 'modern' && v !== 'metal';
    return `<label${off ? ' class="off"' : ''}><input type="${q.multi ? 'checkbox' : 'radio'}" name="i_${q.id}" data-q="${q.id}" value="${v}" ${on ? 'checked' : ''}${off ? ' disabled' : ''}> ${esc(l)}${[].concat(IDEA_DEFAULTS[q.id]).includes(v) ? ' <small>(แนะนำ)</small>' : ''}</label>`;
  }).join('')}</fieldset>`;
  function pickHTML() {
    opts = ideaOptions(ans, mirror, adj); if (pick >= opts.length) pick = 0;
    const [lw, ld] = LAND[ans.land] || [], two = ans.floors === '2', small = two ? 120 : 170;
    return `<p class="note">โปรแกรมจัดผังให้ ${opts.length} แบบจากคำตอบ ด้านล่างของภาพคือหน้าบ้าน (ติดถนน) เลือกแบบที่ชอบ แล้วปรับขนาดและลำดับห้องได้ด้านล่าง โปรแกรมจะเติมฐานราก เสา คาน พื้น หลังคา ไฟฟ้า ประปา แอร์ เฟอร์นิเจอร์ และสวนให้ครบ</p>
      <div class="idea-opts">${opts.map((o, i) => `<label class="idea-opt${i === pick ? ' on' : ''}"><input type="radio" name="i_pick" data-pick="${i}" ${i === pick ? 'checked' : ''}><b>${esc(o.name)}</b>${o.adjusted ? ' <small class="tag">ปรับแล้ว</small>' : ''}<br><small>${esc(o.note)}</small>
        <div class="idea-svg">${o.L.floors.map((f) => `<figure>${planSVG(o.L, f.f, small)}<figcaption>${two ? `ชั้น ${f.f} · ` : ''}${nf(o.areas[f.f - 1])} ตร.ม.</figcaption></figure>`).join('')}</div>
        <span class="note">${nf(o.size[0])} × ${nf(o.size[1])} ม. · ${nf(o.total)} ตร.ม.</span>
        ${o.fits ? '' : `<span class="cost-warn">ใหญ่กว่าที่ดิน ${lw}×${ld} ม.</span>`}</label>`).join('')}</div>
      ${opts[0]?.notes.length ? `<p class="cost-warn">${opts[0].notes.map(esc).join(' ')}</p>` : ''}
      ${adjHTML(opts[pick])}
      <div class="row"><label><input type="checkbox" id="iMirror" ${mirror ? 'checked' : ''}> สลับซ้าย–ขวา</label><label class="f grow"><span>ชื่อบ้าน</span><input id="iName" value="${esc(name || autoName())}" maxlength="60"></label></div>`;
  }
  // ---- ปรับผังของแบบที่เลือก: ความลึกโซน ความกว้างบ้าน ตำแหน่งบันได ฝั่งครัว ความกว้างและลำดับห้อง ----
  function adjHTML(o) {
    const two = ans.floors === '2', s = o.s, d = { front: DEPTH.front[s], corr: DEPTH.corr[s], back: DEPTH.back[s], ...(o.dep || {}), ...(adj[o.key]?.dep || {}) }, a = adj[o.key] || {};
    const num = (k, label, v, min, max) => `<label class="f"><span>${label}</span><input type="number" step="0.1" min="${min}" max="${max}" value="${(+v).toFixed(2)}" data-adj="${k}"></label>`;
    const floors = o.L.floors.map((F) => {
      const bands = ['front', 'L', 'R'].map((b) => { const R = F.rooms.filter((r) => r.band === b && !r.out); return R.length ? `<div class="adj-band"><span class="adj-bn">${two || b === 'front' ? BAND[b] : 'โซนหลัง'}</span>${R.map((r, i) => `<span class="adj-room${r.filler ? ' fill' : ''}"><span>${esc(r.name)}</span>${r.filler ? `<i>${nf(r.x1 - r.x0)} ม. (ที่เหลือ)</i>` : `<input type="number" step="0.1" min="1" max="12" value="${(r.x1 - r.x0).toFixed(2)}" data-fix="${F.f}|${esc(r.name)}" title="ความกว้างตามแนวหน้าบ้าน (ม.)"${a.fix?.[`${F.f}|${r.name}`] ? ' class="on"' : ''}><button data-mv="-1" data-band="${F.f}|${b}" data-name="${esc(r.name)}" title="ย้ายไปทางซ้าย"${i ? '' : ' disabled'}>◀</button><button data-mv="1" data-band="${F.f}|${b}" data-name="${esc(r.name)}" title="ย้ายไปทางขวา"${R[i + 1] && !R[i + 1].filler ? '' : ' disabled'}>▶</button>`}</span>`).join('')}</div>` : ''; }).join('');
      return `<div class="adj-floor"><b>${two ? `ชั้น ${F.f}` : 'ห้องต่าง ๆ'}</b>${bands}</div>`;
    }).join('');
    return `<div class="idea-adj"><div class="adj-head"><b>ปรับผัง "${esc(o.name)}"</b><span class="note">ตัวเลขคือความกว้างห้องตามแนวหน้าบ้าน ห้องที่ไม่ได้แก้จะยืดหดให้เต็มแนวเอง</span><span class="grow"></span>${o.adjusted ? '<button data-x="reset">ล้างการปรับแบบนี้</button>' : ''}</div>
      <div class="idea-big">${o.L.floors.map((f) => `<figure>${planSVG(o.L, f.f, two ? 300 : 380)}<figcaption>${two ? `ชั้น ${f.f} · ` : ''}${nf(o.areas[f.f - 1])} ตร.ม.</figcaption></figure>`).join('')}</div>
      <div class="row adj-dims">${num('dep.front', 'ความลึกโซนหน้า (ม.)', d.front, 3, 8)}${num('dep.corr', 'ความกว้างโถงกลาง (ม.)', d.corr, 1, 3.5)}${num('dep.back', 'ความลึกโซนหลัง (ม.)', d.back, 3, 7)}${num('width', 'ความกว้างบ้าน (ม.)', o.size[0], 6, 30)}
        ${two ? `<label class="f"><span>บันได</span><select data-adj="stair">${[['', 'กลางโซนหลัง'], ['left', 'ชิดผนังซ้าย'], ['right', 'ชิดผนังขวา']].map(([v, l]) => `<option value="${v}" ${(a.stair ?? o.stair ?? '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label><label><input type="checkbox" data-adj="swap" ${(a.swap ?? o.swap) ? 'checked' : ''}> สลับฝั่งห้องครัว</label>` : ''}</div>
      ${floors}<p class="note">ตัวบ้าน ${nf(o.size[0])} × ${nf(o.size[1])} ม. · พื้นที่ใช้สอยในบ้าน ${nf(o.total)} ตร.ม. · ต้องใช้ที่ดินราว ${nf(o.need[0])} × ${nf(o.need[1])} ม. · หลังสร้างแล้วยังลากผนัง ประตู หน้าต่างได้ในโหมดแก้ไข</p></div>`;
  }
  const keep = (f) => { const top = $('.d-body')?.scrollTop || 0; f(); render(); $('.d-body').scrollTop = top; };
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
    if (t.dataset.pick) keep(() => { pick = +t.dataset.pick; });
    if (t.id === 'iMirror') keep(() => { mirror = t.checked; });
    const o = opts?.[pick];
    if (o && t.dataset.adj) keep(() => {
      const a = (adj[o.key] ||= {}), k = t.dataset.adj;
      if (k.startsWith('dep.')) { const v = Math.min(+t.max, Math.max(+t.min, +t.value || 0)); a.dep = { ...(a.dep || {}), [k.slice(4)]: v }; }
      else if (k === 'width') a.width = Math.min(30, Math.max(6, +t.value || 0));
      else if (k === 'stair') a.stair = t.value || 'mid';
      else if (k === 'swap') a.swap = t.checked;
    });
    if (o && t.dataset.fix) keep(() => { const a = (adj[o.key] ||= {}), v = +t.value; a.fix = { ...(a.fix || {}) }; if (v >= 1) a.fix[t.dataset.fix] = Math.round(v * 100) / 100; else delete a.fix[t.dataset.fix]; });
    if (t.id === 'iName') name = t.value.trim();
  };
  dialog.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return; const x = b.dataset.x;
    if (b.dataset.step) { step = +b.dataset.step; render(); return; }
    if (b.dataset.mv) { // ย้ายห้องในแนวเดียวกัน
      const o = opts[pick], a = (adj[o.key] ||= {}), [f, band] = b.dataset.band.split('|'), list = o.L.floors[f - 1].rooms.filter((r) => r.band === band && !r.out && !r.filler).map((r) => r.name), i = list.indexOf(b.dataset.name), j = i + +b.dataset.mv;
      if (i < 0 || j < 0 || j >= list.length) return; [list[i], list[j]] = [list[j], list[i]]; keep(() => { a.order = { ...(a.order || {}), [b.dataset.band]: list }; }); return;
    }
    if (x === 'reset') { keep(() => { delete adj[opts[pick].key]; }); return; }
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
