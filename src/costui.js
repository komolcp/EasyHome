// หน้าต่างประมาณราคา: แก้จำนวน ราคา และ Factor F ได้ แล้วส่งออก .xls · ค่าที่แก้เก็บแยกตามบ้าน
import { estimate, costXLS, EXCLUDED } from './cost.js';
import { SOURCES, LINKS, PRICE_DATE } from './costdata.js';
import { download, fileBase } from './export.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const baht = (v, d = 0) => v.toLocaleString('th-TH', { minimumFractionDigits: d, maximumFractionDigits: d });
export const userCost = (id) => { try { return JSON.parse(localStorage.getItem(keyOf(id))) || {}; } catch { return {}; } };
const keyOf = (id) => `home_project.cost.${id}`;

export function setupCost({ dialog, toast, model, materials }) {
  let m = null, user = {}, E = null;
  const load = () => { user = userCost(m.houseId); };
  const save = () => localStorage.setItem(keyOf(m.houseId), JSON.stringify(user));
  const inp = (id, k, v, src) => `<td class="n"><input type="number" min="0" step="any" data-id="${esc(id)}" data-k="${k}" value="${v}" class="${src === 'ป' ? 'est' : src === 'ผ' ? 'own' : src === 'ร' ? 'shop' : ''}" title="${esc(SOURCES[src] || '')}" aria-label="${k}"></td>`;
  function render() {
    E = estimate(m, user);
    const sc = dialog.querySelector('.cost-scroll')?.scrollTop || 0;
    dialog.innerHTML = `<div class="imp-head"><b>ประมาณราคาค่าก่อสร้าง: ${esc(m.name)}</b><button data-x="close" title="ปิด">✕</button></div>
    <div class="cost-sum"><div><span>ค่างานต้นทุน</span><b>${baht(E.direct)}</b></div><div><span>Factor F</span><input type="number" step="0.0001" min="1" max="2" data-k="f" value="${E.f}"><small>${E.autoF ? 'อัตโนมัติ ว 481 รวม VAT 7%' : '<button class="link" data-x="autoF">ใช้ค่าอัตโนมัติ</button>'}</small></div>
      <div class="big"><span>ค่าก่อสร้างโดยประมาณ</span><b>${baht(E.total)} บาท</b><small>${baht(E.total / (E.floor || 1))} บาท/ตร.ม. · ${baht(E.floor, 1)} ตร.ม.</small></div>
      <div><span>ใช้ราคาประเมิน</span><b>${Math.round(E.guess * 100)}%</b><small>ช่องสีส้ม ต้องสืบราคา</small></div></div>
    ${E.missing.length ? `<p class="cost-warn">ยังไม่ได้นำเข้าข้อมูลงาน: ${E.missing.join(', ')} ราคานี้จึงยังไม่ครบ</p>` : ''}
    <div class="cost-scroll"><table><thead><tr><th>รายการ</th><th>จำนวน</th><th>หน่วย</th><th>วัสดุ/หน่วย</th><th>แรง/หน่วย</th><th>รวม (บาท)</th></tr></thead>
    ${E.groups.map((g) => `<tbody><tr class="g"><td colspan="5">${g.name}</td><td class="n">${baht(g.total)}</td></tr>${g.items.map((i) => `<tr><td>${esc(i.name)}${i.note ? `<small>${esc(i.note)}</small>` : ''}</td>${inp(i.id, 'qty', i.qty, i.qty === i.auto ? '' : 'ผ')}<td>${i.unit}</td>${inp(i.id, 'mat', i.mat, i.srcM)}${inp(i.id, 'lab', i.lab, i.srcL)}<td class="n">${baht(i.total)}</td></tr>`).join('')}</tbody>`).join('')}</table>
    <p class="note">ราคาตั้งต้น ${PRICE_DATE}: ${Object.entries(SOURCES).filter(([k]) => k !== 'ผ' && k !== 'ร').map(([, v]) => esc(v)).join(' · ')} (อ่านผ่าน <a href="${LINKS[0]}" target="_blank" rel="noopener">yotathai.com</a>)<br>${EXCLUDED}<br>เป็นการประมาณเบื้องต้น ไม่ใช่ราคากลางหรือใบเสนอราคา</p></div>
    <div class="imp-foot"><button data-x="clear">ล้างค่าที่แก้</button><button data-x="mat">เลือกวัสดุจริง</button><span class="grow"></span><button data-x="xls" class="primary">ส่งออก .xls</button></div>`;
    dialog.querySelector('.cost-scroll').scrollTop = sc;
  }
  dialog.onchange = (e) => {
    const { id, k } = e.target.dataset, v = e.target.value === '' ? null : +e.target.value; if (!k) return;
    if (v !== null && !(v >= 0 && Number.isFinite(v))) return render();
    if (k === 'f') user.f = v && v >= 1 && v <= 2 ? v : undefined;
    else if (k === 'qty') { user.qty = { ...user.qty, [id]: v }; if (v === null) delete user.qty[id]; }
    else { const p = [...(user.prices?.[id] || [null, null])]; p[k === 'mat' ? 0 : 1] = v; user.prices = { ...user.prices, [id]: p }; if (p[0] === null && p[1] === null) delete user.prices[id]; }
    save(); render();
  };
  dialog.onclick = (e) => {
    const x = e.target.closest('[data-x]')?.dataset.x;
    if (x === 'close') dialog.close();
    if (x === 'mat') { dialog.close(); materials(); }
    if (x === 'autoF') { delete user.f; save(); render(); }
    if (x === 'clear' && confirm('ล้างจำนวน ราคา และ Factor F ที่แก้ไว้ของบ้านนี้?')) { user = {}; save(); render(); }
    if (x === 'xls') { try { download(costXLS(m, user).blob, `${fileBase(m)}_ประมาณราคา.xls`); toast('ส่งออก .xls แล้ว มีแผ่น ปร.5 ปร.4 ตรวจแบบ และที่มาราคา'); } catch (err) { alert('ส่งออกไม่ได้: ' + err.message); } }
  };
  return () => { m = model(); load(); dialog.innerHTML = ''; render(); dialog.showModal(); };
}
