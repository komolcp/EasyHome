// หน้าต่างเลือกวัสดุจริง: ซ้าย = รายการในบ้าน · ขวา = สินค้าจากร้านให้เลือก และเพิ่มสินค้าเอง
import { estimate } from './cost.js';
import { KINDS, STARTER, VAT, myProducts, saveProduct, dropProduct, sameProduct, cleanProduct, draftProduct, guessCover, guessSize, unitCost, buyCount, lacks, sizeGap, fits, bookmarklet } from './products.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const baht = (v, d = 2) => (+v).toLocaleString('th-TH', { minimumFractionDigits: 0, maximumFractionDigits: d });
const day = (s) => (s ? new Date(`${s}T00:00`).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' }) : '');
const FIELDS = ['name', 'key', 'price', 'unit', 'cover', 'waste', 'extra', 'color', 'url'];

// model() · user() = ราคาที่ผู้ใช้แก้ในหน้าประมาณราคา · choose(ช่อง, สินค้า|null, ชื่อรายการ, รหัสรายการ[])
export function setupMaterials({ dialog, toast, model, user, choose }) {
  let slot = null, all = false, draft = null, word = '';
  const $ = (s) => dialog.querySelector(s);
  const slots = () => { // ประตูหน้าต่างรหัสเดียวกันรวมเป็นช่องเดียว
    const r = []; for (const g of estimate(model(), user()).groups) for (const i of g.items) { if (!i.base) continue; const o = r.find((x) => x.slot === i.slot); if (o) { o.qty += i.qty; o.ids.push(i.id); } else r.push({ ...i, group: g.name, ids: [i.id] }); }
    return [...r.filter((s) => !s.group.includes('โครงสร้าง')), ...r.filter((s) => s.group.includes('โครงสร้าง'))]; // งานที่เลือกสินค้าบ่อยขึ้นก่อน
  };
  const opening = (s) => (s.slot.startsWith('op_') ? model().openings.find((o) => `op_${o.tag}` === s.slot) : null);
  const buy = (p, s) => `ซื้อ ${baht(buyCount(p, s.qty), 0)} ${esc(p.unit)} ราว ${baht(buyCount(p, s.qty) * p.price, 0)} บาท`;
  const sw = (c) => `<i class="sw" style="${c ? `background:${c}` : ''}"></i>`;

  function sideHTML(L) {
    let g = ''; return L.map((s) => `${s.group !== g ? `<h4>${(g = s.group)}</h4>` : ''}<button class="mat-slot ${s.slot === slot ? 'on' : ''}" data-slot="${esc(s.slot)}">${s.product ? sw(s.product.color) : ''}<span><b>${esc(s.name)}</b><small>${baht(s.qty)} ${s.unit} · ${s.product ? `<u>${esc(s.product.name)}</u>` : 'ราคากลาง'}</small></span></button>`).join('');
  }
  function cardHTML(p, s, mine) {
    const on = s.product && sameProduct(p, s.product), o = opening(s), gap = o && sizeGap(p, o), no = lacks(p, s.key);
    return `<div class="mat-card ${on ? 'on' : ''}">${sw(p.color)}<div><b>${esc(p.name)}</b>
      <small>${baht(p.price)} บาท/${esc(p.unit)} รวม VAT · ${esc(p.shop || 'ใส่เอง')}${p.date ? ` · ราคา ${day(p.date)}` : ''}${p.url ? ` · <a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">เปิดหน้าสินค้า</a>` : ''}</small>
      <small>ค่าวัสดุ <b>${baht(unitCost(p))} บาท/${s.unit}</b> ก่อน VAT · ${buy(p, s)}${p.est ? ' · ปริมาณใช้เป็นค่าประมาณ' : ''}</small>
      ${no ? `<small class="w">ยังไม่รวม: ${esc(no)}</small>` : ''}${gap ? `<small class="w">${gap}</small>` : ''}</div>
      <div class="mat-act"><button data-x="${on ? 'clear' : 'use'}" data-p="${mine ? 'm' : 's'}${(mine ? myProducts() : STARTER).findIndex((x) => sameProduct(x, p))}" class="${on ? '' : 'primary'}">${on ? 'เลิกใช้' : 'ใช้'}</button><button data-x="edit" data-p="${mine ? 'm' : 's'}${(mine ? myProducts() : STARTER).findIndex((x) => sameProduct(x, p))}">ปรับ</button>${mine ? `<button data-x="drop" data-p="m${myProducts().findIndex((x) => sameProduct(x, p))}" class="danger" title="เอาออกจากคลัง">✕</button>` : ''}</div></div>`;
  }
  function listHTML(s) {
    const mine = myProducts(), ok = (p) => (s.product && sameProduct(p, s.product)) || (all || fits(p, s.key)) && (!word || `${p.name} ${p.brand} ${p.sku}`.toLowerCase().includes(word.toLowerCase()));
    const o = opening(s), rank = (p) => (s.product && sameProduct(p, s.product) ? 0 : o && sizeGap(p, o) ? 2 : 1), sort = (l) => l.sort((a, b) => rank(a) - rank(b)); // ขนาดตรงขึ้นก่อน
    const M = sort(mine.filter(ok)), T = sort(STARTER.filter((p) => ok(p) && !mine.some((x) => sameProduct(x, p)))), used = s.product && ![...mine, ...STARTER].some((p) => sameProduct(p, s.product));
    return `${used ? `<div class="mat-card on">${sw(s.product.color)}<div><b>${esc(s.product.name)}</b><small>สินค้าที่ใช้อยู่ (มากับไฟล์งาน) · ${baht(unitCost(s.product))} บาท/${s.unit}</small></div><div class="mat-act"><button data-x="clear">เลิกใช้</button></div></div>` : ''}
      ${M.length ? `<h4>สินค้าที่คุณเก็บไว้</h4>${M.map((p) => cardHTML(p, s, true)).join('')}` : ''}${T.length ? `<h4>สินค้าตั้งต้นจากโกลบอลเฮ้าส์</h4>${T.map((p) => cardHTML(p, s, false)).join('')}` : ''}
      ${M.length || T.length ? '' : '<p class="note">ยังไม่มีสินค้าหมวดนี้ กด "เพิ่มสินค้า" หรือเก็บจากหน้าเว็บร้าน</p>'}`;
  }
  function formHTML() {
    const d = draft, f = (k, l, t, o = '') => `<label class="f"><span>${l}</span><input data-d="${k}" type="${t}" value="${esc(d[k])}" ${o}></label>`, u = KINDS[d.key]?.[1] || 'หน่วย';
    return `<h3>${d.edit ? 'ปรับข้อมูลสินค้า' : 'เพิ่มสินค้า'}</h3>${d.blank ? `<p class="note">วางลิงก์หน้าสินค้า โปรแกรมจะเดาชื่อ ขนาด และหมวดให้ แล้วใส่ราคาเอง</p>` : '<p class="note">ตรวจข้อมูลกับหน้าสินค้าก่อนเก็บ โดยเฉพาะหมวด ราคา และปริมาณที่ใช้ได้</p>'}
      ${f('url', 'ลิงก์สินค้า', 'url', 'placeholder="https://globalhouse.co.th/product/..."')}${f('name', 'ชื่อสินค้า', 'text', 'maxlength="200"')}
      <label class="f"><span>หมวด</span><select data-d="key">${Object.entries(KINDS).map(([k, v]) => `<option value="${k}" ${k === d.key ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></label>
      ${f('price', 'ราคาต่อหน่วยขาย (บาท รวม VAT)', 'number', 'min="0" step="any"')}${f('unit', 'หน่วยขาย', 'text', 'maxlength="20"')}
      ${f('cover', `1 ${esc(d.unit || 'หน่วยขาย')} ใช้ได้กี่ ${u}${d.est ? ' (ค่าประมาณ ตรวจก่อน)' : ''}`, 'number', 'min="0" step="any"')}${f('waste', 'เผื่อเศษ (%)', 'number', 'min="0" max="100" step="any"')}
      ${f('extra', `ของประกอบที่สินค้ายังไม่รวม (บาท/${u})`, 'number', 'min="0" step="any"')}${KINDS[d.key]?.[2] ? `<p class="note">หมวดนี้มักยังไม่รวม ${KINDS[d.key][2]}</p>` : ''}
      <label class="f"><span>สีในภาพ 3 มิติ</span><span><input data-d="color" type="color" value="${d.color || '#cccccc'}"> <label><input type="checkbox" id="matNoCol" ${d.color ? '' : 'checked'}> ไม่เปลี่ยนสี</label></span></label>
      <p id="matCalc" class="note"></p><div class="row"><button data-x="save" class="primary">เก็บเข้าคลัง</button>${slot ? `<button data-x="saveuse">เก็บและใช้กับ ${esc(slots().find((s) => s.slot === slot)?.name)}</button>` : ''}<button data-x="cancel">ยกเลิก</button></div>`;
  }
  const product = () => cleanProduct({ ...draft, color: $('#matNoCol')?.checked ? '' : draft.color || '#cccccc', est: draft.est });
  const calc = () => { const p = product(), e = $('#matCalc'); if (e) e.textContent = p ? `ค่าวัสดุ ${baht(unitCost(p))} บาท/${KINDS[p.key][1]} ก่อน VAT = ราคา ÷ ${VAT} ÷ ${p.cover} + เผื่อเศษ ${p.waste}% + ของประกอบ ${baht(p.extra)}` : 'ใส่ชื่อและราคาให้ครบ'; };
  function render() {
    const L = slots(); if (!L.some((s) => s.slot === slot)) slot = L.find((s) => /^fl_/.test(s.slot))?.slot || L[0]?.slot || null;
    const s = L.find((x) => x.slot === slot), n = L.filter((x) => x.product), top = [$('.mat-side')?.scrollTop || 0, $('.mat-main')?.scrollTop || 0], same = dialog.dataset.slot === slot;
    dialog.innerHTML = `<div class="imp-head"><b>เลือกวัสดุจริง: ${esc(model().name)}</b><button data-x="close" title="ปิด" aria-label="ปิด">✕</button></div>
      <div class="imp-body"><div class="imp-side mat-side"><p class="note">เลือกรายการ แล้วเลือกสินค้าทางขวา · ใช้สินค้าจริงแล้ว ${n.length} จาก ${L.length} รายการ</p>${sideHTML(L)}</div>
      <div class="mat-main">${draft ? formHTML() : s ? `<div class="mat-top"><h3>${esc(s.name)}</h3><button data-x="new">+ เพิ่มสินค้า</button></div><p class="note">ต้องใช้ ${baht(s.qty)} ${s.unit} · ราคากลางค่าวัสดุ ${baht(s.baseMat)} บาท/${s.unit}${s.product && s.srcM === 'ผ' ? ' · <b>ราคาที่แก้เองในหน้าประมาณราคาใช้แทนราคาสินค้าอยู่</b>' : ''}</p>
        <div class="row"><input type="search" id="matFind" placeholder="ค้นในคลัง" value="${esc(word)}"><label><input type="checkbox" id="matAll" ${all ? 'checked' : ''}> แสดงทุกหมวด</label><a href="https://globalhouse.co.th/search?keyword=${encodeURIComponent(KINDS[s.key]?.[0] || s.name.split(/ [Ø\d]/)[0])}" target="_blank" rel="noopener noreferrer">ค้นในเว็บโกลบอลเฮ้าส์ ↗</a></div><div id="matList">${listHTML(s)}</div>` : '<p>บ้านนี้ยังไม่มีรายการวัสดุ</p>'}
        <details class="mat-how" ${draft ? 'hidden' : ''}><summary>เก็บสินค้าจากหน้าเว็บร้านด้วยปุ่มเดียว</summary><ol><li>ลากปุ่มนี้ไปวางบนแถบบุ๊กมาร์กของเบราว์เซอร์ (ทำครั้งเดียว) <a class="mark" href="${esc(bookmarklet(location.origin + location.pathname))}" data-x="mark">เก็บวัสดุเข้า EasyHome</a></li><li>เปิดหน้าสินค้าที่ต้องการใน globalhouse.co.th แล้วกดปุ่มนั้น</li><li>โปรแกรมเปิดพร้อมชื่อ ราคา และขนาด ตรวจแล้วกดเก็บ</li></ol><p class="note">ปุ่มอ่านเฉพาะหน้าสินค้าที่เปิดอยู่ตอนกด เว็บร้านอื่นใช้ได้ถ้าหน้านั้นมีข้อมูลสินค้ามาตรฐาน ในมือถือให้ใช้ "เพิ่มสินค้า" แล้ววางลิงก์แทน</p></details>
      </div></div>`;
    $('.mat-side').scrollTop = top[0]; if (same) $('.mat-main').scrollTop = draft ? 0 : top[1]; dialog.dataset.slot = slot || ''; if (draft) calc();
  }
  const refreshList = () => { const s = slots().find((x) => x.slot === slot); if (s) $('#matList').innerHTML = listHTML(s); };
  const use = (p) => { const s = slots().find((x) => x.slot === slot); choose(s.slot, p, s.slot.startsWith('op_') ? s.slot.slice(3) : s.name, s.ids); };

  dialog.oninput = (e) => {
    if (e.target.id === 'matFind') { word = e.target.value; refreshList(); return; }
    const k = e.target.dataset.d; if (!k || !draft) return;
    draft[k] = e.target.value; if (k === 'cover') draft.est = false; if (k === 'color') $('#matNoCol').checked = false; calc();
  };
  dialog.onchange = (e) => {
    if (e.target.id === 'matAll') { all = e.target.checked; refreshList(); return; }
    if (e.target.id === 'matNoCol') { calc(); return; }
    const k = e.target.dataset.d; if (!draft || !k) return;
    if (k === 'url' && draft.blank && draft.url) { const r = draftProduct({ url: draft.url, name: draft.name }); if (r.name) { draft = { ...r, price: draft.price, blank: true }; render(); $('[data-d=price]').focus(); } else toast('อ่านชื่อจากลิงก์นี้ไม่ได้ ใส่ชื่อสินค้าเอง'); }
    if (k === 'key') { draft.size = draft.size || guessSize(draft.name); Object.assign(draft, guessCover(draft.name, draft.key, draft.size)); if (KINDS[draft.key][1] !== 'ตร.ม.' && KINDS[draft.key][1] !== 'ม.') draft.waste = 0; render(); }
    if (k === 'unit') render();
  };
  dialog.onclick = (e) => {
    const b = e.target.closest('[data-slot], [data-x]'); if (!b) return;
    if (b.dataset.slot) { slot = b.dataset.slot; draft = null; word = ''; render(); return; }
    const x = b.dataset.x, P = b.dataset.p && (b.dataset.p[0] === 'm' ? myProducts() : STARTER)[+b.dataset.p.slice(1)];
    if (x === 'close') dialog.close();
    if (x === 'mark') { e.preventDefault(); toast('ลากปุ่มนี้ไปวางบนแถบบุ๊กมาร์ก แล้วไปกดที่หน้าสินค้า'); }
    if (x === 'use' && P) { use(P); render(); }
    if (x === 'clear') { use(null); render(); }
    if (x === 'edit' && P) { draft = { ...P, edit: P }; render(); }
    if (x === 'drop' && P) { dropProduct(P); render(); toast('เอาออกจากคลังแล้ว บ้านที่ใช้สินค้านี้ไม่เปลี่ยน'); }
    if (x === 'new') { const key = slots().find((s) => s.slot === slot)?.key; draft = { blank: true, url: '', name: '', key: KINDS[key] ? key : 'fl_tile', price: '', unit: 'ชิ้น', cover: 1, waste: 0, extra: 0, color: '', est: true }; render(); }
    if (x === 'cancel') { draft = null; render(); }
    if (x === 'save' || x === 'saveuse') {
      const bad = FIELDS.filter((k) => ['price', 'cover'].includes(k) && !(+draft[k] > 0)), p = product();
      if (!p || bad.length) { toast(bad.includes('cover') ? 'ใส่จำนวนที่ 1 หน่วยขายใช้ได้' : 'ใส่ชื่อและราคาสินค้า'); return; }
      if (draft.edit) dropProduct(draft.edit);
      try { saveProduct(p); } catch { toast('พื้นที่เก็บของเบราว์เซอร์เต็ม'); return; }
      draft = null; if (x === 'saveuse') use(p); else { const s = slots().find((i) => fits(p, i.key)); if (s && !fits(p, slots().find((i) => i.slot === slot)?.key)) slot = s.slot; toast('เก็บเข้าคลังแล้ว'); }
      render();
    }
  };
  // raw = ข้อมูลจากปุ่มเก็บสินค้า
  return (raw) => {
    draft = null; word = '';
    if (raw) { draft = draftProduct(raw); const s = slots().find((i) => fits(draft, i.key)); if (s) slot = s.slot; }
    render(); if (!dialog.open) dialog.showModal();
  };
}
