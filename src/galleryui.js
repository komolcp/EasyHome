// คลังแบบบ้านมีภาพ: เห็นบ้านจริงขนาดเล็กก่อนเลือก กดดูแปลนทุกชั้นและข้อมูลได้
import { HOUSES, defaultHouse, isCustomId } from './catalog.js';
import { planMarkup } from './plan2d.js';
import { eachStorey, wallInfo, polyArea, pt, OUTDOOR } from './model.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const byName = new Intl.Collator('th', { numeric: true }).compare;
const facts = new Map(), pics = new Map();
export const planSVG = (v, opts = {}) => { const { markup, G } = planMarkup(v, { roof: false, dims: false, ...opts }), f = G.frame; return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f.x0} ${-f.y1} ${f.x1 - f.x0} ${f.y1 - f.y0}">${markup}</svg>`; };

export function factsOf(id) {
  if (facts.has(id)) return facts.get(id);
  const m = defaultHouse(id), label = HOUSES[id].label || '', num = (re) => +(label.match(re)?.[1] || 0), xs = [], ys = [];
  for (const w of m.walls) if (w.kind === 'ext') { const I = wallInfo(m, w); xs.push(I.ax, I.bx); ys.push(I.ay, I.by); }
  const span = (l) => (l.length ? Math.max(...l) - Math.min(...l) : 0), beds = m.rooms.filter((r) => /นอน/.test(r.name) && !/ห้องน้ำ|โถง|คนใช้|แม่บ้าน/.test(r.name)).length;
  const f = { model: m, floors: 1 + (m.upper?.length || 0), beds: num(/(\d+) ห้องนอน/) || beds, baths: num(/(\d+) ห้องน้ำ/) || m.rooms.filter((r) => /ห้องน้ำ|ส้วม/.test(r.name)).length, car: m.rooms.some((r) => /จอดรถ/.test(r.name)) || /จอดรถ/.test(label), area: m.rooms.reduce((a, r) => a + polyArea(r.poly.map((p) => pt(m, p))), 0), inside: m.rooms.filter((r) => !OUTDOOR.test(r.name) && !/จอดรถ/.test(r.name)).reduce((a, r) => a + polyArea(r.poly.map((p) => pt(m, p))), 0), w: span(xs), d: span(ys) };
  facts.set(id, f); return f;
}

// ภาพของบ้าน: ใช้ไฟล์ใน assets/thumbs ก่อน ถ้าไม่มี (บ้านที่นำเข้าเอง) เรนเดอร์จากโมเดล
export function renderThumb(three, m, w = 480, h = 320) {
  const O = three.opts, T = three.sunTime, now = three.model;
  try {
    three.opts = { ...O, arch: 'solid', showRoof: true, cut: false, struct: false, steel: false, elec: false, san: false, hvac: false, real: true, garden: true, furn: false, nature: true, storey: 1 };
    three.sunTime = { date: '2026-03-21', hour: 9 }; three.build(m, null);
    return three.perspective(w, h, [-0.62, 0.3, 0.85], 0.98);
  } finally { three.opts = O; three.sunTime = T; if (now) three.build(now, null); }
}

export function setupGallery({ dialog, three, current, edited, open }) {
  let queue = [], busy = false;
  const work = () => { if (busy || !queue.length) return; busy = true; setTimeout(() => { const [id, img] = queue.shift(); try { if (!pics.has(id)) pics.set(id, renderThumb(three, defaultHouse(id))); img.src = pics.get(id); } catch (e) { console.warn('สร้างภาพตัวอย่างไม่ได้', id, e.message); } busy = false; if (dialog.open) work(); else queue = []; }, 30); };
  const missing = (id, img) => { img.onerror = null; if (pics.has(id)) { img.src = pics.get(id); return; } img.removeAttribute('src'); queue.push([id, img]); work(); };
  const src = (id) => pics.get(id) || (isCustomId(id) ? '' : `assets/thumbs/${id}.jpg`);
  const fill = (root) => { for (const i of root.querySelectorAll('img[data-id]')) { const id = i.dataset.id, u = src(id); i.onerror = () => missing(id, i); if (u) i.src = u; else missing(id, i); } };
  const line = (f) => `${f.floors} ชั้น · ${f.beds} นอน · ${f.baths} น้ำ${f.car ? ' · ที่จอดรถ' : ''}`, dims = (f) => `กว้าง ${f.w.toFixed(1)} × ลึก ${f.d.toFixed(1)} ม. · ใช้สอย ${f.area.toFixed(0)} ตร.ม.`;
  const F = { q: '', floors: '', beds: '', size: '', group: '' };
  const ids = () => Object.keys(HOUSES).filter((id) => {
    const f = factsOf(id), h = HOUSES[id];
    return (!F.q || `${h.label} ${h.name}`.toLowerCase().includes(F.q.toLowerCase())) && (!F.floors || f.floors === +F.floors) && (!F.beds || (F.beds === '4' ? f.beds >= 4 : f.beds === +F.beds)) && (!F.group || (F.group === 'diy') === (h.group === 'diy')) && (!F.size || (F.size === 's' ? f.area < 100 : F.size === 'm' ? f.area >= 100 && f.area < 180 : f.area >= 180));
  }).sort((a, b) => isCustomId(b) - isCustomId(a) || byName(HOUSES[a].label, HOUSES[b].label));
  const cards = () => {
    const l = ids(); dialog.querySelector('.gn').textContent = `${l.length} แบบ`; const el = dialog.querySelector('.gl');
    el.innerHTML = l.map((id) => { const f = factsOf(id), n = edited(id); return `<button class="gc ${id === current() ? 'now' : ''}" data-id="${esc(id)}"><span class="gi"><img data-id="${esc(id)}" alt="" loading="lazy" decoding="async"></span><b>${esc(HOUSES[id].label.split(' (')[0])}</b><small>${line(f)}</small><small>${dims(f)}</small>${id === current() ? '<em>เปิดอยู่</em>' : isCustomId(id) ? '<em>แบบของฉัน</em>' : HOUSES[id].group === 'diy' ? '<em>ออกแบบเอง</em>' : ''}${n ? `<em class="ed">แก้ไว้ ${n} รายการ</em>` : ''}</button>`; }).join('') || '<p class="note">ไม่พบแบบตามเงื่อนไข ลองลดตัวกรอง</p>';
    queue = []; fill(el);
  };
  const detail = (id) => {
    const f = factsOf(id), V = eachStorey(f.model), el = dialog.querySelector('.gd');
    el.hidden = false; dialog.classList.add('has');
    el.innerHTML = `<div class="gdh"><button data-back>← กลับไปดูทุกแบบ</button><button class="primary" data-open="${esc(id)}">ใช้แบบนี้</button></div><h3>${esc(HOUSES[id].label.split(' (')[0])}</h3><p>${line(f)}<br>${dims(f)}<br>ภายในบ้าน ${f.inside.toFixed(0)} ตร.ม.</p>
      <img class="big" data-id="${esc(id)}" alt="ภาพ 3 มิติของบ้าน"><div class="gp">${V.map(([v, k]) => `<figure>${planSVG(v)}<figcaption>แปลนชั้น ${k}</figcaption></figure>`).join('')}</div>`;
    fill(el); el.scrollTop = 0;
    for (const c of dialog.querySelectorAll('.gc')) c.classList.toggle('sel', c.dataset.id === id);
  };
  const sel = (k, l, o) => `<label>${l} <select data-k="${k}"><option value="">ทั้งหมด</option>${o.map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select></label>`;
  return () => {
    Object.assign(F, { q: '', floors: '', beds: '', size: '', group: '' });
    dialog.className = 'dlg-g';
    dialog.innerHTML = `<div class="xh"><b>คลังแบบบ้าน</b><span class="gn"></span><button data-x aria-label="ปิด">✕</button></div>
      <div class="gf"><input type="search" data-k="q" placeholder="ค้นหาชื่อแบบ" aria-label="ค้นหาชื่อแบบ">${sel('group', 'กลุ่ม', [['diy', 'ออกแบบเอง'], ['std', 'แบบมาตรฐาน']])}${sel('floors', 'ชั้น', [[1, '1 ชั้น'], [2, '2 ชั้น']])}${sel('beds', 'ห้องนอน', [[1, '1'], [2, '2'], [3, '3'], [4, '4 ขึ้นไป']])}${sel('size', 'พื้นที่', [['s', 'ไม่ถึง 100 ตร.ม.'], ['m', '100–180 ตร.ม.'], ['l', '180 ตร.ม. ขึ้นไป']])}</div>
      <div class="gb"><div class="gl"></div><aside class="gd" hidden></aside></div>`;
    dialog.oninput = (e) => { if (e.target.dataset.k) { F[e.target.dataset.k] = e.target.value.trim(); cards(); } };
    dialog.onclick = (e) => {
      if (e.target.closest('[data-x]')) return dialog.close();
      const go = e.target.closest('[data-open]'); if (go) { dialog.close(); return open(go.dataset.open); }
      if (e.target.closest('[data-back]')) { dialog.querySelector('.gd').hidden = true; dialog.classList.remove('has'); return; }
      const c = e.target.closest('.gc'); if (c) detail(c.dataset.id);
    };
    dialog.ondblclick = (e) => { const c = e.target.closest('.gc'); if (c) { dialog.close(); open(c.dataset.id); } };
    dialog.showModal(); cards(); dialog.querySelector('.now')?.scrollIntoView({ block: 'center' });
  };
}
