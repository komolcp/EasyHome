// แผงควบคุมตัวอย่างสร้างบ้านทีละขั้นตอน
import { playBuild, recordBuild } from './build4d.js';
import { recordClip, videoType } from './tour.js';
import { procurement } from './procure.js';
import { userCost } from './costui.js';
import { download, fileBase } from './export.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const B = (v) => Math.round(v).toLocaleString('th-TH');

export function setupBuild({ three, model: now, busy, toast, done, need }) {
  const box = document.querySelector('#b4Box'), btn = document.querySelector('#b4Go'), fadeEl = document.querySelector('#tourFade'); let P = null, keep = null;
  const $ = (s) => box.querySelector(s);
  const close = () => { fadeEl.style.opacity = 0; box.hidden = true; btn.disabled = false; for (const id of ['tourGo', 'tourRec']) document.getElementById(id).disabled = false; document.body.classList.remove('building'); Object.assign(three.opts, keep); P = null; done(); };
  let shown = null; const model = () => shown || now(); // shown = โครงสร้างที่เสนอไว้ ยังไม่บันทึกในแบบ
  function start(record) {
    const m = model(); if (P || busy()) return; if (!m.structure?.posts?.length) { need(); return; }
    keep = { ...three.opts }; Object.assign(three.opts, { openDoors: false, cut: false, showRoof: true, arch: 'solid', struct: false, steel: false, elec: false, san: false, hvac: false, real: true, nature: true, furn: true, garden: true });
    three.build(m, null); let cost = {}; try { for (const p of procurement(m, userCost(m.houseId)).phases) cost[p.id] = p; } catch { /* ไม่มีราคา: แสดงขั้นตอนอย่างเดียว */ }
    box.hidden = false; btn.disabled = true; document.querySelector('#view3d').scrollIntoView({ block: 'center' }); for (const id of ['tourGo', 'tourRec']) document.getElementById(id).disabled = true; document.body.classList.add('building');
    box.innerHTML = `<div class="b4-list" role="listbox" aria-label="ขั้นตอนก่อสร้าง"></div><div class="b4-main"><div class="b4-cap"><b></b><span></span><small></small></div><div class="b4-ctl"><button data-b="prev" title="ขั้นก่อนหน้า">◀ ก่อนหน้า</button><button data-b="play" class="primary">⏸ หยุด</button><button data-b="next" title="ขั้นถัดไป">ถัดไป ▶</button><input type="range" min="0" max="1000" value="0" aria-label="เลื่อนเวลา"><select aria-label="ความเร็ว" title="ความเร็ว"><option value="0.6">ช้า</option><option value="1" selected>ปกติ</option><option value="2">เร็ว</option></select><button data-b="cam" hidden>กล้องอัตโนมัติ</button><button data-b="rec">● บันทึกคลิป</button><button data-b="close">✕ ปิด</button></div></div>`;
    const list = $('.b4-list'), range = $('input'), play = $('[data-b=play]'), camB = $('[data-b=cam]');
    const show = (s, stages) => {
      if (!list.children.length) list.innerHTML = stages.map((x, i) => `<button role="option" data-n="${i}"><i>${i + 1}</i>${esc(x.name)}</button>`).join('');
      [...list.children].forEach((x, i) => { x.classList.toggle('on', i === s.no - 1); x.classList.toggle('ok', i < s.no - 1); x.setAttribute('aria-selected', i === s.no - 1); }); const on = list.children[s.no - 1]; list.scrollTo({ top: on.offsetTop - list.clientHeight / 2 + 14, left: on.offsetLeft - list.clientWidth / 2 + on.clientWidth / 2, behavior: 'smooth' });
      $('.b4-cap b').textContent = `${s.no}. ${s.name}`; $('.b4-cap span').textContent = s.desc; const p = cost[s.phase]; $('.b4-cap small').textContent = p ? `ช่วง ${p.no} ${p.name}: ราว ${p.days} วันทำงาน · วัสดุ ${B(p.money)} บาท · ค่าแรง ${B(p.labour)} บาท` : '';
    };
    const sync = () => { play.textContent = P?.paused ? '▶ เล่น' : '⏸ หยุด'; };
    const o = { onLabel: show, onProgress: (u) => { if (document.activeElement !== range || !P?.paused) range.value = u * 1000; camB.hidden = !P?.free; if (!record && u >= 1 && P && !P.paused) { P.pause(true); sync(); } }, onFade: (v) => { fadeEl.style.opacity = v; } };
    const stop = () => { const q = P; if (!q) return; q.stop(); close(); };
    box.onclick = (e) => {
      const n = e.target.closest('[data-n]')?.dataset.n, b = e.target.closest('[data-b]')?.dataset.b; if (b === 'close') return stop(); if (record || !P) return;
      if (n) P.go(+n); if (b === 'prev') P.go(P.at() - 1); if (b === 'next') P.go(P.at() + 1); if (b === 'cam') P.auto();
      if (b === 'play') { if (P.paused && +range.value > 998) P.seek(0); P.pause(); sync(); }
      if (b === 'rec') { if (!videoType()) return toast('เบราว์เซอร์นี้บันทึกวิดีโอไม่ได้ ลองใช้ Chrome หรือ Edge'); stop(); start(true); }
    };
    range.oninput = () => { if (P && !record) { P.pause(true); P.seek((range.value / 1000) * P.total); sync(); } };
    $('select').onchange = (e) => { if (P) P.speed = +e.target.value; };
    if (!record) { P = playBuild(three, m, o); sync(); return; }
    box.classList.add('rec'); for (const x of box.querySelectorAll('[data-b]:not([data-b=close]),input,select')) x.disabled = true; $('[data-b=rec]').textContent = '● กำลังบันทึก อย่าสลับแท็บ';
    const done1 = () => { box.classList.remove('rec'); if (P) close(); };
    recordBuild(three, m, { ...o, title: m.name }).then(({ blob, ext }) => { download(blob, `${fileBase(m)}_ขั้นตอนก่อสร้าง.${ext}`); toast(`บันทึกคลิปแล้ว (${(blob.size / 1e6).toFixed(1)} MB)`); done1(); }).catch((e) => { toast(e.message); done1(); });
    P = recordClip.current?.tour; if (P) P.stop = recordClip.current.stop;
  }
  btn.onclick = () => { shown = null; start(false); };
  return (m) => { shown = m; start(false); };
}
