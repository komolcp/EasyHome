// ลบแบบบ้านที่นำเข้า: ต้องพิมพ์ OK หรือ ยืนยัน ก่อนทุกครั้ง · เห็นบ้านที่ข้อมูลเสียจนเปิดไม่ได้ด้วย
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const isConfirm = (v) => /^(ok|ยืนยัน)$/i.test(v.trim());

// list() = [{ id, name, broken, edits }] · backup(ids) = บันทึกไฟล์สำรอง · remove(ids)
export function setupDelete({ dialog, list, current, backup, remove, toast }) {
  const $ = (s) => dialog.querySelector(s), picked = () => [...dialog.querySelectorAll('[name=del]:checked')].map((c) => c.value);
  const sync = () => { const n = picked().length; $('[data-x=go]').disabled = !n || !isConfirm($('#delWord').value); $('[data-x=go]').textContent = n > 1 ? `ลบ ${n} แบบ` : 'ลบแบบ'; $('[data-x=backup]').disabled = !n; };
  const go = () => { const ids = picked(); if (!ids.length || !isConfirm($('#delWord').value)) return; try { remove(ids); } catch (e) { alert('ลบไม่ได้: ' + e.message); return; } dialog.close(); toast(`ลบแล้ว ${ids.length} แบบ`); };
  dialog.oninput = sync;
  dialog.onkeydown = (e) => { if (e.key === 'Enter' && e.target.id === 'delWord' && !e.isComposing) { e.preventDefault(); go(); } };
  dialog.onclick = (e) => { const x = e.target.closest('[data-x]')?.dataset.x; if (x === 'close') dialog.close(); if (x === 'backup') backup(picked()); if (x === 'go') go(); };
  return (only) => {
    const L = list(), cur = only || current();
    dialog.innerHTML = `<div class="imp-head"><b>ลบแบบบ้าน</b><button data-x="close" title="ปิด" aria-label="ปิด">✕</button></div><div class="del-body">${L.length ? `
      <p>เลือกแบบที่ต้องการลบ</p>
      <div class="del-list">${L.map((h) => `<label><input type="checkbox" name="del" value="${esc(h.id)}" ${h.id === cur ? 'checked' : ''}> <span><b>${esc(h.name)}</b><small>${h.broken ? `<em>เปิดไม่ได้: ${esc(h.broken)}</em>` : h.edits ? `แก้ไว้ ${h.edits} รายการ` : 'ยังไม่มีการแก้ไข'}</small></span></label>`).join('')}</div>
      <p class="del-warn">จะลบข้อมูลแบบ งานที่แก้ไว้ และราคาที่ตั้งเองของแบบที่เลือก ออกจากเบราว์เซอร์นี้ <b>ย้อนกลับไม่ได้</b></p>
      <label class="del-word">พิมพ์ <b>OK</b> หรือ <b>ยืนยัน</b> เพื่อลบ <input id="delWord" autocomplete="off" spellcheck="false"></label>` : '<p>ยังไม่มีแบบที่นำเข้า แบบตัวอย่างที่มากับโปรแกรมลบไม่ได้ ถ้าแก้แล้วมีปัญหา ใช้ปุ่ม "กลับเป็นแบบเดิม"</p>'}</div>
      <div class="imp-foot">${L.length ? '<button data-x="backup">บันทึกไฟล์สำรอง</button>' : ''}<span class="grow"></span><button data-x="close">ยกเลิก</button>${L.length ? '<button data-x="go" class="danger solid">ลบแบบ</button>' : ''}</div>`;
    if (!dialog.open) dialog.showModal();
    if (L.length) { sync(); $('#delWord').focus(); }
  };
}
