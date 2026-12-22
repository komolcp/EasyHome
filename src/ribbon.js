// แถบเครื่องมือแบบแท็บ และรายการมุมมอง (ซ้ายล่าง) ของหน้าหลัก ปุ่มทุกตัวใช้ id เดิม งานจริงอยู่ใน app.js
import { paintIcons, icon } from './icons.js';

const $ = (s) => document.querySelector(s);
const TAB = 'baan-ribbon-tab';
const HOME = { arch: 'arch', struct: 'floor', mep: 'light' }; // แท็บงาน: แปลนแรกที่เปิด
const TAB_OF = { arch: 'arch', garden: 'arch', interior: 'arch', found: 'struct', floor: 'struct', roofbeam: 'struct', rafter: 'struct', light: 'mep', power: 'mep', san: 'mep', hvac: 'mep' };
const ICON = { arch: 'wall', interior: 'sofa', garden: 'tree', found: 'footing', floor: 'beam', roofbeam: 'frame', rafter: 'truss', light: 'lamp', power: 'plug', san: 'pipe', hvac: 'air' };
const GROUPS = [['สถาปัตย์', ['arch', 'interior', 'garden']], ['โครงสร้าง', ['found', 'floor', 'roofbeam', 'rafter']], ['งานระบบ', ['light', 'power', 'san', 'hvac']]];

export function setupRibbon() {
  paintIcons();
  const tabs = [...document.querySelectorAll('#tabs [role=tab]')], disc = $('#disc'), storey = $('#storey');
  const fire = (el, v) => { el.value = v; el.dispatchEvent(new Event('change')); };
  const show = (k) => {
    for (const t of tabs) { const on = t.dataset.tab === k; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; if (on) t.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
    for (const p of document.querySelectorAll('.rpanel')) p.hidden = p.dataset.panel !== k;
    try { localStorage.setItem(TAB, k); } catch { /* ไม่จำแท็บก็ใช้งานได้ */ }
  };
  const pick = (k) => { show(k); if (HOME[k] && TAB_OF[disc.value] !== k) fire(disc, HOME[k]); };
  for (const t of tabs) t.onclick = () => pick(t.dataset.tab);
  $('#tabs').onkeydown = (e) => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return;
    const n = tabs[(tabs.indexOf(document.activeElement) + d + tabs.length) % tabs.length]; e.preventDefault(); n.focus(); pick(n.dataset.tab);
  };
  for (const b of document.querySelectorAll('[data-go]')) b.onclick = () => fire(disc, b.dataset.go);

  const tree = $('#views');
  const draw = () => {
    const has = new Map([...disc.options].filter((o) => !o.hidden).map((o) => [o.value, o.textContent])), known = GROUPS.flatMap((g) => g[1]);
    const rest = [...has.keys()].filter((k) => !known.includes(k)), groups = rest.length ? [...GROUPS, ['อื่น ๆ', rest]] : GROUPS;
    const floors = storey.hidden ? '' : `<div class="vfl" role="group" aria-label="ชั้นที่แสดง">${[...storey.options].map((o) => `<button data-fl="${o.value}" aria-pressed="${o.value === storey.value}">${o.textContent.split(' (')[0]}</button>`).join('')}</div>`;
    const html = floors + groups.map(([g, ks]) => `<div class="vg">${g}</div>${ks.filter((k) => has.has(k)).map((k) => `<button data-v="${k}" ${k === disc.value ? 'aria-current="true"' : ''}>${icon(ICON[k] || 'blueprint')}<span>${has.get(k)}</span></button>`).join('')}`).join('');
    if (tree.dataset.html !== html) { tree.innerHTML = html; tree.dataset.html = html; }
    for (const b of document.querySelectorAll('[data-go]')) { b.classList.toggle('on', b.dataset.go === disc.value); b.hidden = !has.has(b.dataset.go); }
  };
  tree.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.fl) fire(storey, b.dataset.fl); else fire(disc, b.dataset.v); };

  let saved = null;
  try { saved = localStorage.getItem(TAB); } catch { /* ใช้แท็บเริ่มต้น */ }
  show(tabs.some((t) => t.dataset.tab === saved) && !HOME[saved] ? saved : TAB_OF[disc.value] || 'arch');
  draw();
  // เรียกหลังวาดหน้าจอทุกครั้ง: ถ้าอยู่แท็บงาน ให้แท็บตามแปลนที่เปิด
  return () => {
    const cur = tabs.find((t) => t.getAttribute('aria-selected') === 'true')?.dataset.tab, want = TAB_OF[disc.value];
    if (HOME[cur] && want && want !== cur) show(want);
    draw();
  };
}
