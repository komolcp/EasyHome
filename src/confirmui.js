// แก้แบบหลักในคลัง: แสดงแบบต้นฉบับเทียบกับแบบที่แก้ ให้ยืนยันอีกครั้งก่อนใช้
import { eachStorey, wallInfo, polyArea, pt, fmt } from './model.js';
import { planSVG } from './galleryui.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const box = (m, w) => { const I = wallInfo(m, w); return [I.ax, I.ay, I.bx, I.by, w.t].map((v) => v.toFixed(3)).join(); };
const sig = {
  wall: (m) => new Map(m.walls.map((w) => [w.id, box(m, w) + (w.kind || '')])),
  opening: (m) => new Map(m.openings.map((o) => { const w = m.walls.find((q) => q.id === o.wall); if (!w) return [o.id, '']; const I = wallInfo(m, w); return [o.id, [I.ax + I.ux * o.at, I.ay + I.uy * o.at, o.w, o.h, o.sill].map((v) => (+v).toFixed(3)).join() + o.kind + o.tag]; })),
  room: (m) => new Map(m.rooms.map((r) => [r.id, r.poly.map((p) => pt(m, p).map((v) => v.toFixed(3))).join() + r.name + r.level + r.finish])),
};
// ชิ้นที่ต่างกัน: { a: เฉพาะต้นฉบับหรือถูกแก้, b: ใหม่หรือถูกแก้ }
export function compare(A, B) {
  const a = new Set(), b = new Set(), n = {};
  for (const k of Object.keys(sig)) { const x = sig[k](A), y = sig[k](B), c = { add: 0, del: 0, mod: 0 }; for (const [id, s] of x) if (!y.has(id)) { a.add(`${k}:${id}`); c.del++; } else if (y.get(id) !== s) { a.add(`${k}:${id}`); b.add(`${k}:${id}`); c.mod++; } for (const id of y.keys()) if (!x.has(id)) { b.add(`${k}:${id}`); c.add++; } n[k] = c; }
  return { a, b, n };
}
const area = (m) => m.rooms.reduce((s, r) => s + polyArea(r.poly.map((p) => pt(m, p))), 0);
const size = (m) => { const x = [], y = []; for (const w of m.walls) if (w.kind === 'ext') { const I = wallInfo(m, w); x.push(I.ax, I.bx); y.push(I.ay, I.by); } const s = (l) => (l.length ? Math.max(...l) - Math.min(...l) : 0); return [s(x), s(y)]; };

// คืนค่า 'keep' | 'copy' | 'revert' | null (กลับไปแก้ต่อ)
export function reviewOriginal({ dialog, orig, now, log, canCopy, structural }) {
  const C = compare(orig, now), VA = eachStorey(orig), VB = eachStorey(now), LAB = { wall: 'ผนัง', opening: 'ประตูหน้าต่าง', room: 'ห้อง' }, sa = size(orig), sb = size(now), row = (n, a, b) => `<tr ${a !== b ? 'class="chg"' : ''}><td>${n}</td><td>${a}</td><td>${b}</td></tr>`;
  let f = VB.find(([v]) => [...v.walls.map((w) => `wall:${w.id}`), ...v.openings.map((o) => `opening:${o.id}`), ...v.rooms.map((r) => `room:${r.id}`)].some((k) => C.b.has(k)))?.[1] || 1;
  dialog.className = 'dlg-c';
  dialog.innerHTML = `<div class="xh"><b>ยืนยันการแก้แบบหลัก: ${esc(orig.name)}</b><button data-r="" aria-label="กลับไปแก้ต่อ">✕</button></div>
    <p class="ci">แบบนี้เป็นแบบในคลัง ตรวจเทียบกับต้นฉบับอีกครั้งก่อนใช้ สีส้มคือส่วนของต้นฉบับที่ถูกแก้หรือลบ สีน้ำเงินคือส่วนที่แก้หรือเพิ่มใหม่</p>
    ${VA.length > 1 ? `<div class="xp">${VA.map(([, k]) => `<button data-f="${k}">ชั้น ${k}</button>`).join('')}</div>` : ''}
    <div class="cc"><figure class="ca"><figcaption>แบบต้นฉบับ</figcaption><div></div></figure><figure class="cb"><figcaption>แบบที่แก้</figcaption><div></div></figure>
    <div class="cs"><table><tr><th></th><th>ต้นฉบับ</th><th>ที่แก้</th></tr>${row('พื้นที่รวม (ตร.ม.)', area(orig).toFixed(2), area(now).toFixed(2))}${row('กว้างรวม (ม.)', sa[0].toFixed(3), sb[0].toFixed(3))}${row('ลึกรวม (ม.)', sa[1].toFixed(3), sb[1].toFixed(3))}${row('ระดับพื้นชั้นล่าง', fmt(orig.floorLevel), fmt(now.floorLevel))}</table>
    <p>${Object.entries(C.n).map(([k, c]) => `${LAB[k]}: แก้ ${c.mod} เพิ่ม ${c.add} ลบ ${c.del}`).join('<br>')}</p>${structural ? `<p class="chk bad">โครงสร้างต่างจากแบบต้นฉบับ ${structural} จุด ต้องให้วิศวกรตรวจ</p>` : ''}
    <b>รายการแก้ (${log.length})</b><ol>${log.slice(-60).map((l) => `<li>${esc(l.desc)}</li>`).join('')}</ol></div></div>
    <div class="xf"><button data-r="revert" class="danger">คืนเป็นแบบก่อนแก้รอบนี้</button><span class="xn"></span><button data-r="">กลับไปแก้ต่อ</button>${canCopy ? '<button data-r="copy">บันทึกเป็นแบบใหม่ของฉัน</button>' : ''}<button data-r="keep" class="primary">ยืนยันใช้แบบที่แก้</button></div>`;
  const draw = () => {
    const mark = (el, set) => { for (const g of el.querySelectorAll('[data-kind][data-id]')) if (set.has(`${g.dataset.kind}:${g.dataset.id}`)) g.classList.add('diff'); };
    const L = dialog.querySelector('.ca div'), R = dialog.querySelector('.cb div'), va = VA.find((x) => x[1] === f), vb = VB.find((x) => x[1] === f);
    L.innerHTML = va ? planSVG(va[0], { dims: true, tags: false }) : ''; R.innerHTML = vb ? planSVG(vb[0], { dims: true, tags: false }) : ''; mark(L, C.a); mark(R, C.b);
    for (const b of dialog.querySelectorAll('[data-f]')) b.classList.toggle('on', +b.dataset.f === f);
  };
  draw();
  return new Promise((done) => {
    dialog.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.f) { f = +b.dataset.f; draw(); } else if (b.dataset.r !== undefined) { dialog.returnValue = b.dataset.r; dialog.close(b.dataset.r); } };
    dialog.oncancel = () => { dialog.returnValue = ''; }; dialog.returnValue = '';
    dialog.addEventListener('close', () => done(dialog.returnValue || null), { once: true });
    dialog.showModal();
  });
}
