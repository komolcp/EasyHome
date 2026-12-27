// หน้าต่าง "โครงสร้างและหลังคา": ระยะชายคา ความลาด และผลวิเคราะห์ความแข็งแรงเบื้องต้น
import { analyse } from './strength.js';
import { roleChecks, ROLE } from './colrole.js';
import { cat } from './catalog.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const KIND = { beam: 'คาน', post: 'เสา', footing: 'ฐานราก', slab: 'พื้น' };
const LEVEL = { ok: 'ผ่าน', warn: 'ใกล้เต็มกำลัง', bad: 'ไม่ผ่าน' };

// ภาพตัดอธิบายหน้าที่: เสาอยู่เหนือพื้น ตอม่ออยู่ในดิน
const FIG = `<svg viewBox="0 0 250 214" role="img" aria-label="ภาพตัด เสาอยู่เหนือคานคอดิน ตอม่ออยู่ใต้คานคอดินถึงฐานราก"><rect y="128" width="250" height="86" fill="#efe6d2"/><path d="M0 128H250" stroke="#8a7a55"/>
<rect x="30" y="18" width="120" height="14" class="b"/><rect x="82" y="32" width="16" height="78" class="c"/><rect x="30" y="110" width="120" height="16" class="b"/><rect x="80" y="126" width="20" height="52" class="s"/><rect x="50" y="178" width="80" height="16" class="b"/>
<g class="a"><path d="M90 2v12m-4-5 4 5 4-5"/><path d="M42 94v12m-4-5 4 5 4-5"/><path d="M138 94v12m-4-5 4 5 4-5"/><path d="M66 212v-13m-4 5 4-5 4 5"/><path d="M90 212v-13m-4 5 4-5 4 5"/><path d="M114 212v-13m-4 5 4-5 4 5"/></g>
<text x="158" y="29">คานหลังคา</text><text x="106" y="74" class="k">เสา</text><text x="158" y="122">คานคอดิน</text><text x="106" y="156" class="k">ตอม่อ</text><text x="138" y="191">ฐานราก</text></svg>`;
const COMPARE = [['ตำแหน่ง', 'เหนือคานคอดินขึ้นไป', 'ในดิน จากคานคอดินถึงฐานราก'], ['รับแรง', 'หลังคาและคานที่อยู่เหนือช่วงนั้น', 'แรงจากเสา รวมคานคอดิน ผนัง และพื้นชั้นล่าง'], ['จุดที่ต้องระวัง', 'ความชะลูด ถ้าสูงและไม่มีคานยึด กำลังลดลง', 'ความชื้นในดิน และการเยื้องศูนย์กับเสา'], ['ระยะหุ้มเหล็กทั่วไป', '3.5 ซม.', '4 ซม. (เหล็กใหญ่กว่า 16 มม. ใช้ 5 ซม.)'], ['หน้าตัดและเหล็ก', 'เล็กลงได้ในชั้นบน', 'ไม่เล็กกว่าเสา และเหล็กเสาต้องต่อถึงฐานรากครบ']];

// model() แบบที่เปิดอยู่ · roof() ค่าหลังคาปัจจุบัน {over, gable, pitch, auto} · auto() โครงสร้างเป็นของที่โปรแกรมเติมหรือไม่
// setRoof({over,gable,pitch}) · fit() ปรับขนาดให้ผ่าน · pick(kind,id) ไปที่ชิ้นนั้นบนแปลน
export function setupStrength({ dialog, model, roof, auto, setRoof, fit, pick }) {
  let res = null, filter = 'need';
  const $ = (s) => dialog.querySelector(s);
  // ตารางแรงของแต่ละแนวเสา: เสาแต่ละช่วงคู่กับตอม่อที่รับ
  function roles(m) {
    const P = res.rows.filter((x) => x.kind === 'post'), G = []; if (!P.length) return '';
    for (const x of P) { const g = G.find((q) => Math.hypot(q.at[0] - x.at[0], q.at[1] - x.at[1]) < 0.3); if (g) g.l.push(x); else G.push({ at: x.at, l: [x] }); }
    const cell = (x) => `<button class="st-r ${x.level}" data-i="${res.rows.indexOf(x)}">${x.role === 'stub' || x.role === 'col' ? '' : `${ROLE[x.role]} `}${esc(x.type)} ${x.T.b.toFixed(2)}×${x.T.h.toFixed(2)} สูง ${(x.seg.hi - x.seg.lo).toFixed(2)} ม. <b>${(x.N / 1000).toFixed(1)} ตัน · ${(x.ratio * 100).toFixed(0)}%</b></button>`, issues = roleChecks(m, cat(m)), n = (r) => P.filter((x) => (x.role === 'stub') === r).length;
    return `<section><h4>เสากับตอม่อ</h4><div class="st-role">${FIG}<table class="sg-t"><thead><tr><th></th><th>เสา (${n(false)} ช่วง)</th><th>ตอม่อ (${n(true)} ต้น)</th></tr></thead>${COMPARE.map((r) => `<tr><th>${r[0]}</th><td>${r[1]}</td><td>${r[2]}</td></tr>`).join('')}</table></div>
      ${issues.length ? `<ul class="st-notes">${issues.map((q) => `<li>${esc(q.text)}</li>`).join('')}</ul>` : '<p class="st-note">ไม่พบตอม่อที่เล็กกว่าเสา เหล็กน้อยกว่าเสา หรือเยื้องศูนย์</p>'}
      <details><summary>แรงของแต่ละแนวเสา (${G.length} จุด)</summary><div class="st-tw"><table class="sg-t"><thead><tr><th>ตำแหน่ง x, y</th><th>เสา บนลงล่าง</th><th>ตอม่อ</th><th>แรงเพิ่มที่ตอม่อ</th></tr></thead>${G.map((g) => { const c = g.l.filter((x) => x.role !== 'stub').sort((a, b) => b.seg.lo - a.seg.lo), s = g.l.filter((x) => x.role === 'stub'); return `<tr><td>${g.at.map((v) => v.toFixed(2)).join(', ')}</td><td>${c.map(cell).join('') || 'ไม่มีเสาคอนกรีตต่อขึ้นไป'}</td><td>${s.map(cell).join('') || 'ไม่มี ตั้งบนคาน'}</td><td>${s.map((x) => `${(x.add / 1000).toFixed(1)} ตัน${x.seg.tied ? '' : '<small>ไม่มีคานคอดินยึดหัวตอม่อ</small>'}`).join('')}</td></tr>`; }).join('')}</table></div></details></section>`;
  }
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
      ${roles(m)}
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
