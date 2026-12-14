// หน้าต่าง ออกแบบ 13 หมวด: คำถามเฉพาะจุดที่จำเป็น สเปก ราคา และคลังความรู้จากแบบ
import { questions, facts, specs, boq13, elevations, cleanBrief, answerText, questionText, DEFAULTS } from './design.js';
import { estimate } from './cost.js';
import { library, summary, compare, importLibrary, forget } from './knowledge.js';
import { download, fileBase } from './export.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const baht = (v) => Math.round(v).toLocaleString('th-TH'), NAME = { roof: 'หลังคา', struct: 'โครงสร้าง', elec: 'ไฟฟ้าและแอร์', san: 'สุขาภิบาล' };
const TABS = [['ask', 'คำถาม'], ['spec', 'สเปก 13 หมวด'], ['boq', 'ราคา 13 หมวด'], ['know', 'ความรู้จากแบบ']];

// model() · user() · editing() · apply(คำตอบ) -> true เมื่อใช้แล้ว · clearAuto()
export function setupDesign({ dialog, toast, model, user, editing, startEdit, apply, clearAuto, missing }) {
  let tab = 'ask', ans = null;
  const $ = (s) => dialog.querySelector(s);
  const badge = (s) => `<span class="src ${s === 'จากแบบ' ? 'ok' : s === 'แบบไม่มี' ? 'no' : 'auto'}">${s}</span>`;

  function askHTML(m) {
    const f = facts(m), q = questions(m, f), miss = missing(), auto = [...f.auto]; ans ||= structuredClone(q.answers);
    const row = (x) => `<fieldset class="dq"><legend>${esc(x.text)} <small>หมวด ${x.cat} · ${esc(x.why)}</small></legend>${x.opts.map(([v, l]) => `<label><input type="${x.multi ? 'checkbox' : 'radio'}" name="q_${x.id}" data-q="${x.id}" value="${v}" ${(x.multi ? ans[x.id].includes(v) : ans[x.id] === v) ? 'checked' : ''}> ${esc(l)}${[].concat(DEFAULTS[x.id]).includes(v) ? ' <small>(ค่ามาตรฐาน)</small>' : ''}</label>`).join('')}</fieldset>`;
    return `<p class="note">เลือกค่ามาตรฐานไว้ให้แล้ว ถ้าไม่แน่ใจกดใช้ได้เลย ถามเฉพาะจุดที่แบบไม่บอก ครั้งละไม่เกิน 7 ข้อ</p>
      ${miss.length ? `<p class="cost-warn">แบบนี้ยังไม่มีงาน: ${miss.map((p) => NAME[p]).join(', ')} โปรแกรมจะเติมให้จากค่ามาตรฐานและการคำนวณเบื้องต้น</p>` : auto.length ? `<p class="cost-warn">งานที่โปรแกรมเติมให้: ${auto.map((p) => NAME[p]).join(', ')} เมื่อเปลี่ยนคำตอบ งานเหล่านี้จะสร้างใหม่ ส่วนที่แก้เองในงานนั้นจะถูกแทน</p>` : '<p class="note">แบบนี้มีข้อมูลครบทุกงาน คำตอบจะใช้กับวัสดุ ราคา และสวนเท่านั้น ไม่แก้โครงสร้างในแบบ</p>'}
      ${q.ask.map(row).join('')}${q.rest.length ? `<details><summary>อีก ${q.rest.length} ข้อ ใช้ค่ามาตรฐานไปก่อน</summary>${q.rest.map(row).join('')}</details>` : ''}
      <div class="row"><button data-x="apply" class="primary">${miss.length ? 'ใช้คำตอบและเติมส่วนที่ขาด' : 'ใช้คำตอบ'}</button>${auto.length ? '<button data-x="unauto" class="danger">เอาส่วนที่โปรแกรมเติมออก</button>' : ''}${editing() ? '' : '<span class="note">กดแล้วจะเปิดโหมดแก้ไขให้</span>'}</div>`;
  }
  const specHTML = (m) => `<p class="note">ป้ายบอกที่มา: จากแบบ = อ่านจากแบบที่นำเข้า · โปรแกรมเติมให้ = ค่ามาตรฐานหรือคำนวณเบื้องต้น ต้องให้ผู้ประกอบวิชาชีพตรวจและลงนาม</p>${specs(m).map((s) => `<section class="sp"><h4>${s.no}. ${s.name} ${badge(s.source)}</h4><ul>${s.lines.slice(0, 14).map((l) => `<li>${esc(l)}</li>`).join('')}${s.lines.length > 14 ? `<li>และอีก ${s.lines.length - 14} รายการ ดูในชุดแบบ A3</li>` : ''}</ul></section>`).join('')}<section class="sp"><h4>รูปด้าน 4 ด้าน</h4><ul>${elevations(m).map((e) => `<li><b>${e.name}</b> ${esc(e.text)}</li>`).join('')}</ul><p class="note">รูปด้านเขียนตามมาตราส่วนอยู่ในชุดแบบก่อสร้าง A3</p></section>`;
  function boqHTML(m) {
    const E = estimate(m, user()), L = boq13(m, E);
    return `<div class="cost-sum"><div><span>ค่างานต้นทุน</span><b>${baht(E.direct)}</b></div><div class="big"><span>ค่าก่อสร้างโดยประมาณ รวม Factor F ${E.f}</span><b>${baht(E.total)} บาท</b><small>ใช้ราคาประเมิน ${Math.round(E.guess * 100)}% ต้องสืบราคา</small></div></div>${m.brief ? '' : '<p class="cost-warn">ยังไม่ได้ใช้คำตอบในแท็บคำถาม ราคานี้จึงยังไม่รวมงานสวน เสาเอ็น ฉนวน และงานเพิ่มอื่น</p>'}
    ${L.map((c) => `<details class="b13"><summary><span>${c.no}. ${c.name} ${badge(c.source)}</span><b>${baht(c.total)}</b></summary><table>${c.items.map((i) => `<tr><td>${esc(i.name)}</td><td class="n">${i.qty.toLocaleString('th-TH', { maximumFractionDigits: 2 })}</td><td>${i.unit}</td><td class="n">${baht(i.total)}</td></tr>`).join('') || '<tr><td>ยังไม่มีรายการ</td></tr>'}</table></details>`).join('')}<p class="note">แก้จำนวนและราคาได้ในหน้า ประมาณราคา ไฟล์ .xls มีแผ่น 13 หมวด พร้อมสูตร</p>`;
  }
  function knowHTML(m) {
    const lib = library(), S = summary(lib), diff = compare(m);
    return `<p class="note">โปรแกรมเก็บตัวเลขสำคัญของบ้านทุกหลังที่เปิดหรือนำเข้า แล้วสรุปเป็นช่วงค่าที่แบบจริงใช้ เก็บเฉพาะส่วนที่อ่านจากแบบ ยิ่งนำเข้าหลายแบบ ช่วงค่ายิ่งน่าเชื่อถือ</p>
      <h4>บ้านหลังนี้เทียบกับแบบอื่น</h4>${diff.length ? `<ul>${diff.map((d) => `<li>${esc(d.text)}</li>`).join('')}</ul>` : `<p class="note">${lib.filter((r) => r.id !== m.houseId).length < 2 ? 'ต้องมีแบบอื่นอย่างน้อย 2 หลังจึงเทียบได้' : 'ไม่พบค่าที่ผิดไปจากแบบอื่น'}</p>`}
      <h4>สรุปจาก ${lib.length} แบบ</h4><div class="tbl"><table><thead><tr><th>รายการ</th><th>หมวด</th><th>ต่ำสุด</th><th>กลาง</th><th>สูงสุด</th><th>หน่วย</th><th>จากกี่แบบ</th></tr></thead>${Object.values(S).sort((a, b) => a.no - b.no).map((s) => `<tr><td>${s.name}</td><td class="n">${s.no}</td><td class="n">${s.min}</td><td class="n"><b>${s.mid}</b></td><td class="n">${s.max}</td><td>${s.unit}</td><td class="n">${s.houses}</td></tr>`).join('')}</table></div>
      <h4>แบบที่เก็บไว้</h4><ul class="lib">${lib.map((r) => `<li>${esc(r.name)} <small>${r.area} ตร.ม. · ${r.rooms.length} ห้อง · ${r.at}</small> <button data-x="forget" data-id="${esc(r.id)}" title="เอาออกจากคลังความรู้">✕</button></li>`).join('')}</ul>
      <div class="row"><button data-x="exknow">ส่งออกคลังความรู้</button><button data-x="inknow">นำเข้าคลังความรู้</button><input type="file" id="knowFile" accept=".json,application/json" hidden></div>`;
  }
  function render() {
    const m = model(), top = $('.d-body')?.scrollTop || 0, same = dialog.dataset.tab === tab; dialog.dataset.tab = tab;
    dialog.innerHTML = `<div class="imp-head"><b>ออกแบบ 13 หมวด: ${esc(m.name)}</b><button data-x="close" title="ปิด" aria-label="ปิด">✕</button></div><div class="imp-tabs" role="tablist">${TABS.map(([k, l]) => `<button role="tab" data-tab="${k}" aria-selected="${k === tab}">${l}</button>`).join('')}</div><div class="d-body">${{ ask: askHTML, spec: specHTML, boq: boqHTML, know: knowHTML }[tab](m)}</div><div class="imp-foot"><span class="note">ใช้ประกอบการออกแบบเบื้องต้น ไม่แทนการคำนวณของวิศวกร</span><span class="grow"></span><button data-x="report">พิมพ์รายงาน</button></div>`;
    if (same) $('.d-body').scrollTop = top;
  }
  function report() {
    const m = model(), w = window.open('', '_blank'); if (!w) { alert('เบราว์เซอร์บล็อกหน้าต่างใหม่ กรุณาอนุญาต pop-up แล้วลองอีกครั้ง'); return; }
    const A = m.brief, q = questions(m), used = A ? [...q.ask, ...q.rest].map((x) => `<li>${esc(questionText(x.id))}: ${esc(answerText(x.id, A[x.id]))}</li>`).join('') : '<li>ยังไม่ได้ตอบ ใช้ค่าจากแบบ</li>';
    w.document.write(`<!DOCTYPE html><html lang="th"><meta charset="utf-8"><title>${esc(m.name)} รายงาน 13 หมวด</title><style>body{font:14px/1.5 Sarabun,Tahoma,sans-serif;max-width:900px;margin:24px auto;padding:0 16px;color:#1f2933}h1{font-size:22px}h2{font-size:18px;border-bottom:2px solid #1f6f5c;margin-top:28px}h4{margin:12px 0 2px}ul{margin:0}table{border-collapse:collapse;width:100%;font-size:13px}td,th{border-bottom:1px solid #dde3e8;padding:3px 6px;text-align:left}.n{text-align:right}.src{font-size:11px;font-weight:400;border:1px solid #98a4ae;border-radius:8px;padding:0 6px}details summary{display:flex;justify-content:space-between;font-weight:600;margin-top:8px}.note,.cost-warn{color:#5b6671}.cost-sum div{margin:4px 0}@media print{button{display:none}}</style><button onclick="print()">พิมพ์ / บันทึก PDF</button><h1>${esc(m.name)}</h1><p>รายงานออกแบบเบื้องต้น 13 หมวด · ${new Date().toLocaleDateString('th-TH', { dateStyle: 'long' })}</p><h2>เงื่อนไขที่ใช้</h2><ul>${used}</ul><h2>1. สเปกทางเทคนิคและรูปด้าน</h2>${specHTML(m)}<h2>2. ประมาณการวัสดุและราคา</h2>${boqHTML(m).replace(/<details class="b13">/g, '<details class="b13" open>')}</html>`); w.document.close();
  }
  dialog.onchange = async (e) => {
    const k = e.target.dataset.q; if (k) { if (Array.isArray(ans[k])) ans[k] = [...dialog.querySelectorAll(`[data-q="${k}"]:checked`)].map((x) => x.value); else ans[k] = e.target.value; return; }
    if (e.target.id === 'knowFile') { const f = e.target.files[0]; if (!f) return; try { if (f.size > 5e6) throw new Error('ไฟล์ใหญ่เกิน 5 MB'); toast(`เพิ่มความรู้ ${importLibrary(await f.text())} แบบ`); render(); } catch (err) { toast('นำเข้าไม่ได้: ' + err.message); } }
  };
  dialog.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return; if (b.dataset.tab) { tab = b.dataset.tab; render(); return; } const x = b.dataset.x;
    if (x === 'close') dialog.close();
    if (x === 'apply') { startEdit(); if (apply(cleanBrief(ans))) { ans = null; tab = 'spec'; render(); } }
    if (x === 'unauto' && confirm('เอางานที่โปรแกรมเติมให้ออกทั้งหมด? กดเลิกทำเพื่อย้อนกลับได้')) { startEdit(); clearAuto(); ans = null; render(); }
    if (x === 'report') report();
    if (x === 'forget') { forget(b.dataset.id); render(); }
    if (x === 'exknow') download(new Blob([JSON.stringify({ format: 'home_project/knowledge', houses: library() }, null, 1)], { type: 'application/json' }), `${fileBase({ name: 'คลังความรู้แบบบ้าน' })}.json`);
    if (x === 'inknow') $('#knowFile').click();
  };
  return (t) => { ans = null; tab = t || 'ask'; render(); if (!dialog.open) dialog.showModal(); };
}
