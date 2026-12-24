// เลือกแผ่นที่จะส่งออกก่อนสร้างชุดแบบ PDF
import { listSheets } from './sheets.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const GROUPS = [['A', 'สถาปัตยกรรม'], ['S', 'โครงสร้าง'], ['E', 'ไฟฟ้า'], ['SN', 'สุขาภิบาล'], ['M', 'ปรับอากาศ'], ['I', 'ตกแต่งภายใน'], ['L', 'จัดสวน'], ['Q', 'ปริมาณและประวัติ']];
const groupOf = (no) => no.split('-')[0];
const PRESET = {
  all: ['ครบชุด', () => true],
  permit: ['ยื่นขออนุญาต', (n) => /^(A-0[1-8]|A-10|S-0[1-9]|E-0[1-3]|SN-0[12])/.test(n)],
  site: ['ใช้หน้างาน', (n) => /^(A-0[3-8]|A-1[01]|S-|E-|SN-|M-)/.test(n)],
  arch: ['เฉพาะสถาปัตย์', (n) => n.startsWith('A-')],
  struct: ['เฉพาะโครงสร้าง', (n) => n.startsWith('S-')],
  mep: ['เฉพาะงานระบบ', (n) => /^(E|SN|M)-/.test(n)],
  none: ['ไม่เลือกเลย', () => false],
};
const KEY = 'home_project.sheets';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };

export function setupExport({ dialog, model, log, print, toast }) {
  return () => {
    const list = listSheets(model(), log()), P = load(), off = new Set(P.off || []);
    dialog.className = 'dlg-x';
    dialog.innerHTML = `<div class="xh"><b>เลือกแบบที่จะส่งออก PDF</b><button data-x="close" aria-label="ปิด">✕</button></div>
      <div class="xp" role="group" aria-label="ชุดสำเร็จรูป">${Object.entries(PRESET).map(([k, [n]]) => `<button data-p="${k}">${n}</button>`).join('')}</div>
      <div class="xl">${GROUPS.map(([g, name]) => { const rows = list.filter((s) => groupOf(s.no) === g); return rows.length ? `<fieldset><legend><label><input type="checkbox" data-g="${g}"> ${name}</label></legend>${rows.map((s) => `<label class="xs"><input type="checkbox" value="${esc(s.no)}" ${off.has(s.no) ? '' : 'checked'}><b>${esc(s.no)}</b><span>${esc(s.title)}</span><i>${esc(s.scale)}</i></label>`).join('')}</fieldset>` : ''; }).join('')}</div>
      <div class="xf"><label>กระดาษ <select id="xPaper"><option value="A3">A3 (มาตราส่วนตามแบบ)</option><option value="A1">A1 (ขยาย 200%)</option><option value="A4">A4 (ย่อ ไว้ดูอย่างเดียว)</option></select></label>
      <label>สีเส้น <select id="xInk"><option value="mono">ขาวดำแบบ AutoCAD</option><option value="color">สีแยกงาน</option></select></label><span class="xn"></span><button class="primary" data-x="go">สร้าง PDF</button></div>`;
    const $ = (s) => dialog.querySelector(s), boxes = [...dialog.querySelectorAll('.xs input')];
    $('#xPaper').value = P.paper || 'A3'; $('#xInk').value = P.ink || 'mono';
    const sync = () => {
      const n = boxes.filter((b) => b.checked).length; $('.xn').textContent = `เลือก ${n} จาก ${boxes.length} แผ่น`; $('[data-x=go]').disabled = !n;
      for (const g of dialog.querySelectorAll('[data-g]')) { const mine = boxes.filter((b) => groupOf(b.value) === g.dataset.g), k = mine.filter((b) => b.checked).length; g.checked = k === mine.length; g.indeterminate = k > 0 && k < mine.length; }
      for (const b of dialog.querySelectorAll('[data-p]')) b.classList.toggle('on', boxes.every((x) => x.checked === PRESET[b.dataset.p][1](x.value)));
    };
    dialog.onchange = (e) => { if (e.target.dataset.g) for (const b of boxes) if (groupOf(b.value) === e.target.dataset.g) b.checked = e.target.checked; sync(); };
    dialog.onclick = (e) => {
      const p = e.target.closest('[data-p]')?.dataset.p, x = e.target.closest('[data-x]')?.dataset.x;
      if (p) { for (const b of boxes) b.checked = PRESET[p][1](b.value); sync(); }
      if (x === 'close') dialog.close();
      if (x === 'go') {
        const pick = new Set(boxes.filter((b) => b.checked).map((b) => b.value)), paper = $('#xPaper').value, ink = $('#xInk').value;
        try { localStorage.setItem(KEY, JSON.stringify({ off: [...new Set([...off].filter((n) => !boxes.some((b) => b.value === n)).concat(boxes.filter((b) => !b.checked).map((b) => b.value)))], paper, ink })); } catch { /* ไม่จำก็ส่งออกได้ */ }
        dialog.close(); print({ pick, paper, mono: ink === 'mono' }); toast(`กำลังสร้าง ${pick.size} แผ่น`);
      }
    };
    sync(); dialog.showModal();
  };
}
