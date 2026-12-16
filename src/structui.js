// หน้าต่าง "โครงสร้างและหลังคา": ระยะชายคา ความลาด และผลวิเคราะห์ความแข็งแรงเบื้องต้น
import { analyse } from './strength.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const KIND = { beam: 'คาน', post: 'เสา', footing: 'ฐานราก', slab: 'พื้น' };
const LEVEL = { ok: 'ผ่าน', warn: 'ใกล้เต็มกำลัง', bad: 'ไม่ผ่าน' };

// model() แบบที่เปิดอยู่ · roof() ค่าหลังคาปัจจุบัน {over, gable, pitch, auto} · auto() โครงสร้างเป็นของที่โปรแกรมเติมหรือไม่
// setRoof({over,gable,pitch}) · fit() ปรับขนาดให้ผ่าน · pick(kind,id) ไปที่ชิ้นนั้นบนแปลน
export function setupStrength({ dialog, model, roof, auto, setRoof, fit, pick }) {
  let res = null, filter = 'need';
  const $ = (s) => dialog.querySelector(s);
  function render() {
    const m = model(), r = roof(), c = { ok: 0, warn: 0, bad: 0 };
    try { res = analyse(m); } catch (e) { console.error(e); res = { rows: [], notes: [`วิเคราะห์ไม่ได้: ${e.message}`] }; }
    for (const x of res.rows) c[x.level]++;
    const rows = res.rows.filter((x) => filter === 'all' || (filter === 'need' ? x.level !== 'ok' : x.level === filter));
    const num = (k, v, step, min, max) => `<input type="number" data-r="${k}" value="${v ?? ''}" step="${step}" min="${min}" max="${max}" placeholder="เดิม">`;
    dialog.innerHTML = `<div class="imp-head"><b>🏗️ โครงสร้างและหลังคา</b><button data-x="close" aria-label="ปิด">✕</button></div>
    <div class="st-body">
      <section class="st-roof"><h4>ระยะหลังคา</h4>
        ${r ? `<div class="st-row"><label>ชายคายื่น (ม.) ${num('over', r.over, 0.05, 0, 2.5)}</label><label>ปลายจั่วยื่น (ม.) ${num('gable', r.gable, 0.05, 0, 2.5)}</label><label>ความลาด (องศา) ${num('pitch', r.pitch, 1, 3, 45)}</label>
        <button class="primary" data-x="roof">ใช้ค่านี้</button></div>
        <p class="st-note">ระยะยื่นใช้กับหลังคาทุกชุด ความลาดใช้กับหลังคาวัสดุเดียวกับหลังคาหลัก${r.auto ? ' แล้วจัดโครงสร้างใหม่ตามหลังคา' : ''} · กระเบื้องควรลาดไม่น้อยกว่า 17° เมทัลชีทไม่น้อยกว่า 5°</p>` : '<p class="st-note">แบบนี้ไม่มีหลังคาที่ปรับได้</p>'}
      </section>
      <section><h4>ความแข็งแรงของโครงสร้าง</h4>
        <div class="st-sum">${['bad', 'warn', 'ok'].map((k) => `<button class="st-chip ${k}${filter === k ? ' on' : ''}" data-f="${k}">${LEVEL[k]} <b>${c[k]}</b></button>`).join('')}
          <button class="st-chip${filter === 'need' ? ' on' : ''}" data-f="need">ต้องดู</button><button class="st-chip${filter === 'all' ? ' on' : ''}" data-f="all">ทั้งหมด</button>
          ${auto() && c.bad ? '<button class="primary" data-x="fit">ปรับขนาดให้ผ่าน</button>' : ''}</div>
        ${res.notes.length ? `<ul class="st-notes">${res.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
        ${!auto() && c.bad ? '<p class="st-note">โครงสร้างของแบบนี้อ่านมาจากแบบจริง จึงไม่ปรับขนาดให้อัตโนมัติ ให้วิศวกรตรวจรายการที่ไม่ผ่าน</p>' : ''}
        <div class="st-list">${rows.length ? rows.map((x, i) => `<button class="st-item ${x.level}" data-i="${res.rows.indexOf(x)}">
          <span class="st-bar"><i style="width:${Math.min(100, x.ratio * 100).toFixed(0)}%"></i></span><b>${(x.ratio * 100).toFixed(0)}%</b>
          <span class="st-txt"><b>${esc(x.name)}</b><small>${esc(x.text)}${x.load ? ` · ${esc(x.load)}` : ''}</small></span></button>`).join('') : '<p class="st-note">ไม่มีรายการในกลุ่มนี้</p>'}</div>
      </section>
      <p class="st-note">ผลนี้เป็นการคำนวณเบื้องต้น (คอนกรีต 210 ksc เหล็ก SD40 น้ำหนัก 1.4D+1.7L คิดคานต่อเนื่องแบบสัมประสิทธิ์) ใช้ประกอบการออกแบบ ไม่ใช้แทนรายการคำนวณของวิศวกรสำหรับยื่นขออนุญาต</p>
    </div>`;
  }
  dialog.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.f) { filter = b.dataset.f; return render(); }
    if (b.dataset.i) { const x = res.rows[+b.dataset.i]; dialog.close(); return pick(x.kind, x.id, x); }
    const k = b.dataset.x;
    if (k === 'close') dialog.close();
    if (k === 'fit') { if (fit()) render(); }
    if (k === 'roof') {
      const v = (n) => { const t = $(`[data-r="${n}"]`)?.value; return t === '' || t == null ? undefined : +t; };
      if (setRoof({ over: v('over'), gable: v('gable'), pitch: v('pitch') })) render();
    }
  });
  return () => { filter = 'need'; render(); if (!dialog.open) dialog.showModal(); };
}
