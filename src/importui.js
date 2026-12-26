// หน้าต่างนำเข้าบ้าน: เปิด PDF → เลือกแผ่น → AI อ่าน (อัตโนมัติด้วย API key หรือคัดลอกไปถามเอง) → ตรวจ → สร้างบ้าน
import { parseHouse, tidy, PART } from './importer.js';
import { family5Text } from './houses/family5.js';
import { PROMPT_PARTS, makePrompt, makeFixPrompt } from './aiprompts.js';
import { download } from './export.js';
import { setupPages, parseRange, showRange } from './pdfimport.js';
import { MODELS, PROVIDERS, guessCost, readPDF, friendly } from './airead.js';

const DRAFT = 'home_project.importDraft';
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// build(text, id) = สร้างหรืออัปเดตบ้าน · remove(id) = เปิดหน้าลบบ้าน
export function setupImport({ dialog, toast, current, build, remove }) {
  dialog.innerHTML = `<div class="imp-head"><b id="impTitle"></b><button data-x="close" title="ปิด">✕</button></div>
  <div class="imp-body">
    <section class="imp-side">
      <h4>1. เปิดแบบบ้าน PDF หรือภาพ</h4>
      <div class="row"><button data-x="pdf" class="primary">เปิดไฟล์แบบ</button><span id="pdfName" class="note">เปิดได้ทั้งเล่ม ไฟล์ไม่ถูกส่งออกจากเครื่องจนกว่าจะสั่งให้ AI อ่าน</span></div>
      <input type="file" id="pdfFile" accept="application/pdf,.pdf,image/jpeg,image/png,image/webp" multiple hidden>
      <h4>2. ให้ AI อ่านแบบ</h4>
      <div class="row imp-ways"><label><input type="radio" name="way" value="auto" checked> อัตโนมัติ (ใช้ API key)</label><label><input type="radio" name="way" value="hand"> ใช้ AI ตัวอื่นเอง</label></div>
      <div id="wayAuto">
        <label class="f"><span>โมเดล</span><select id="aiModel">${Object.entries(MODELS).map(([k, v]) => `<option value="${k}">${v.name}</option>`).join('')}</select></label>
        <label class="f"><span id="aiKeyName"></span><input type="password" id="aiKey" autocomplete="off" spellcheck="false"></label>
        <label id="skipRow" hidden><input type="checkbox" id="aiSkip" checked> <span id="skipText"></span></label>
        <button data-x="auto" class="primary" id="autoBtn">อ่านแบบอัตโนมัติ</button> <span id="autoCost" class="note"></span>
        <p id="autoStep" class="chk" role="status" hidden></p>
        <p class="note" id="aiNote"></p>
      </div>
      <div id="wayHand" hidden><p class="note">ใช้ AI ตัวใดก็ได้ที่อ่าน PDF ได้ ทำทีละงาน: เลือกแผ่น บันทึก PDF เฉพาะแผ่น แนบไปกับคำสั่งที่คัดลอก แล้ววางคำตอบในหน้า ข้อมูลบ้าน ทำสถาปัตย์ก่อนเสมอ</p></div>
      <div id="impParts"></div>
      <button class="link" data-x="all" id="allBtn" hidden>คัดลอกคำสั่งรวมทุกงาน (สำหรับแบบที่มีไม่กี่แผ่น)</button>
      <h4>3. ตรวจและแก้</h4>
      <div id="impIssues"></div>
      <button data-x="fix">คัดลอกเฉพาะจุดที่ผิดให้ AI แก้</button>
    </section>
    <section class="imp-main">
      <div class="imp-tabs" role="tablist"><button data-tab="pages" role="tab">แผ่นแบบ</button><button data-tab="data" role="tab">ข้อมูลบ้าน</button></div>
      <div id="impPages"></div>
      <div class="imp-ed"><pre id="impNo" aria-hidden="true"></pre><textarea id="impText" spellcheck="false" wrap="off" aria-label="ข้อมูลบ้าน" placeholder="วางคำตอบจาก AI ที่นี่ วางต่อท้ายได้ งานเดียวกันที่วางใหม่จะแทนของเดิม"></textarea></div>
      <div class="imp-foot"><span id="impSum"></span><span class="grow"></span>
        <button data-x="sample">ตัวอย่างครบทุกงาน</button><button data-x="sample2">ตัวอย่างแปลนพื้นอย่างเดียว</button><button data-x="sample3">ตัวอย่างบ้าน 2 ชั้น</button><button data-x="open">เปิดไฟล์</button><button data-x="save">บันทึก .txt</button><button data-x="del" class="danger">ลบบ้านนี้</button><button data-x="build" class="primary"></button>
        <input type="file" id="impFile" accept=".txt,.md,.js,text/plain" hidden></div>
    </section>
  </div>`;
  const $ = (s) => dialog.querySelector(s), ta = $('#impText');
  let editing = null, res = null, timer, way = 'auto', job = null, by = '', seen = null; // seen = ไฟล์แบบที่ผูกกับบ้านหลังก่อนไปแล้ว
  const keys = {}; // key ของแต่ละค่าย อยู่ในหน่วยความจำเท่านั้น
  const provider = () => {
    const p = MODELS[$('#aiModel').value].by, k = $('#aiKey'); if (p === by) return;
    if (by) keys[by] = k.value;
    by = p; k.value = keys[p] || ''; k.placeholder = PROVIDERS[p].hold; $('#aiKeyName').textContent = `${PROVIDERS[p].name} key`; $('#aiNote').innerHTML = `ถ้ายังไม่เลือกแผ่น AI จะคัดแผ่นให้ ${PROVIDERS[p].note} โปรแกรมไม่บันทึก key ปิดหน้านี้แล้วหายไป`;
  };
  const doneParts = () => PROMPT_PARTS.map((p) => p.id).filter((d) => res?.parts[d]);
  const pages = setupPages({ root: $('#impPages'), toast, onChange: () => showParts() });
  const tab = (t) => { dialog.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === t)); $('#impPages').hidden = t !== 'pages'; $('.imp-ed').hidden = t !== 'data'; };
  // รายการงานทั้งห้า: แผ่นที่เลือก สถานะ และปุ่มสำหรับใช้ AI ตัวอื่น
  function showParts() {
    const n = pages.count;
    $('#impParts').innerHTML = PROMPT_PARTS.map((p, i) => { const l = pages.list(p.id); return `<div class="imp-part ${res?.parts[p.id] ? 'done' : ''}"><div><b>${i + 1}. ${PART[p.id]}</b> ${res?.parts[p.id] ? '✓' : ''}<br><span class="note">${n ? `<label>แผ่น <input data-range="${p.id}" value="${showRange(l)}" placeholder="เช่น 8-10,12"></label>` : p.pages}</span></div>${way === 'hand' ? `<span class="col"><button data-part="${p.id}">คัดลอกคำสั่ง</button>${l.length ? `<button data-sub="${p.id}">บันทึก PDF ${l.length} แผ่น</button>` : ''}</span>` : ''}</div>`; }).join('');
    if (n) $('#pdfName').textContent = `${pages.name} · ${n} แผ่น${pages.ready < n ? ` · เปิดภาพแล้ว ${pages.ready}` : ''}`;
    $('#autoBtn').disabled = !n && !job;
    const dn = doneParts(); $('#skipRow').hidden = !dn.length; $('#skipText').textContent = `ข้ามงานที่มีข้อมูลแล้ว (${res?.model?.name || 'ข้อมูลเดิม'}: ${dn.map((d) => PART[d]).join(', ')})`;
    if (!job) $('#autoCost').textContent = n && by === 'gemini' ? 'ใช้โควตาฟรีได้' : n ? `ประมาณ $${guessCost($('#aiModel').value, n, Object.fromEntries(PROMPT_PARTS.map((p) => [p.id, pages.list(p.id)]))).toFixed(2)}` : '';
  }
  const openPDF = async (f) => { if (!f) return; if (job) { toast('กำลังอ่านแบบอยู่ กดหยุดก่อนเปิดไฟล์ใหม่'); return; } $('#pdfName').textContent = 'กำลังเปิดไฟล์'; try { const had = pages.count; if (await pages.open(f)) { if (had) $('#aiSkip').checked = false; tab('pages'); } else if (!pages.count) $('#pdfName').textContent = 'เปิดได้เฉพาะไฟล์ PDF'; } catch (e) { $('#pdfName').textContent = e.message; } showParts(); };
  async function auto() {
    if (job) { job.abort(); return; }
    const key = $('#aiKey').value.trim(), model = $('#aiModel').value, st = $('#autoStep');
    if (!key) { toast('ใส่ API key ก่อน หรือเลือก ใช้ AI ตัวอื่นเอง'); $('#aiKey').focus(); return; }
    if (PROVIDERS[by].bad.test(key)) { toast(`key นี้ไม่ใช่ของ ${PROVIDERS[by].name} ตรวจโมเดลที่เลือก`); return; }
    const skip = $('#aiSkip').checked ? doneParts() : [], picked = PROMPT_PARTS.map((p) => p.id).filter((d) => pages.list(d).length);
    if (skip.length && (picked.length ? picked : PROMPT_PARTS.map((p) => p.id)).every((d) => skip.includes(d))) { toast('งานที่เลือกมีข้อมูลครบแล้ว เอาเครื่องหมาย ข้าม ออกถ้าต้องการอ่านใหม่'); return; }
    if (doneParts().length > skip.length && !confirm('งานที่อ่านใหม่จะแทนข้อมูลงานเดียวกันที่มีอยู่ ทำต่อหรือไม่?')) return;
    job = new AbortController(); $('#autoBtn').textContent = 'หยุด'; st.hidden = false; st.className = 'chk'; let usd = 0, A = null;
    try {
      await readPDF({ key, model, pages, skip, signal: job.signal, get: () => ta.value, put: (t) => { ta.value = `${ta.value.trimEnd()}\n\n${t}`; run(true); }, step: (s) => { st.textContent = s; }, spend: (v) => { usd = v; $('#autoCost').textContent = `ใช้ไปราว $${v.toFixed(2)}`; }, onSorted: showParts, sdk: (x) => { A = x; } });
      st.className = 'chk ok'; st.textContent = `✓ อ่านครบแล้ว${usd ? ` ใช้ไปราว $${usd.toFixed(2)}` : ''} ตรวจตัวเลขกับแบบก่อนสร้างบ้าน`; tab('data');
    } catch (e) { st.className = 'chk bad'; st.textContent = `${job.signal.aborted ? 'หยุดแล้ว ข้อมูลที่อ่านเสร็จยังอยู่' : friendly(e, A)}${usd ? ` · ใช้ไปราว $${usd.toFixed(2)}` : ''}`; }
    job = null; $('#autoBtn').textContent = 'อ่านแบบอัตโนมัติ'; showParts(); if (usd) $('#autoCost').textContent = '';
  }
  const close = () => { if (job && !confirm('กำลังให้ AI อ่านแบบอยู่ หยุดและปิดหน้าต่าง?')) return; job?.abort(); dialog.close(); };

  const copy = async (text, msg) => {
    try { await navigator.clipboard.writeText(text); } catch {
      const t = document.createElement('textarea'); t.value = text; dialog.append(t); t.select(); const ok = document.execCommand('copy'); t.remove();
      if (!ok) { download(new Blob([text], { type: 'text/plain' }), 'ai_prompt.txt'); toast('คัดลอกไม่ได้ จึงบันทึกเป็นไฟล์ ai_prompt.txt แทน'); return; }
    }
    toast(msg);
  };
  const gutter = () => { $('#impNo').textContent = ta.value.split('\n').map((_, i) => i + 1).join('\n'); $('#impNo').scrollTop = ta.scrollTop; };
  const goto = (n) => { const L = ta.value.split('\n'), a = L.slice(0, n - 1).reduce((s, l) => s + l.length + 1, 0); ta.focus(); ta.setSelectionRange(a, a + (L[n - 1] || '').length); ta.scrollTop = Math.max(0, (n - 6) * 18); };
  function run(clean) {
    if (clean) { const t = tidy(ta.value); if (t !== ta.value) ta.value = t; }
    if (!editing) localStorage.setItem(DRAFT, ta.value);
    gutter();
    const empty = !ta.value.trim();
    res = empty ? null : parseHouse(ta.value);
    const is = res?.issues || [], err = is.filter((x) => x.level === 'error').length, m = res?.model;
    showParts();
    $('#impIssues').innerHTML = empty ? '<p class="note">ยังไม่มีข้อมูล</p>' : is.length || res.ask.length
      ? is.map((x) => `<button class="link chk ${x.level === 'error' ? 'bad' : ''}" data-line="${x.line}">${x.level === 'error' ? '✗' : '⚠'} ${x.line ? `บรรทัด ${x.line}: ` : ''}${esc(x.msg)}</button>`).join('') + res.ask.map((s) => `<div class="chk">? AI ไม่แน่ใจ: ${esc(s)}</div>`).join('')
      : '<p class="chk ok">✓ ไม่พบข้อผิดพลาดในรูปแบบข้อมูล ยังต้องเทียบตัวเลขกับแบบจริง</p>';
    $('#impSum').textContent = empty ? '' : res.fatal || `ผนัง ${m.walls.length} · ช่องเปิด ${m.openings.length} · ห้อง ${m.rooms.length} · ฐานราก ${m.structure.footings.length} · คาน ${m.structure.beams.length} · ผิด ${err} จุด`;
    $('[data-x="build"]').disabled = !res || !!res.fatal;
    $('[data-x="fix"]').disabled = !is.length;
  }
  const buildLabel = () => { $('[data-x="build"]').textContent = editing ? 'ใช้ข้อมูลนี้กับบ้านที่เปิดอยู่' : 'สร้างบ้าน'; $('[data-x="del"]').hidden = !editing; $('#impTitle').textContent = editing ? `แก้ข้อมูลนำเข้า: ${current().name}` : 'นำเข้าแบบบ้านจาก PDF หรือภาพ'; };
  const setText = (t) => { if (ta.value.trim() && ta.value !== t && !confirm('แทนที่ข้อความที่มีอยู่?')) return; ta.value = t; run(true); };

  ta.oninput = (e) => { gutter(); clearTimeout(timer); timer = setTimeout(() => run(e.inputType === 'insertFromPaste'), 250); };
  ta.onscroll = () => { $('#impNo').scrollTop = ta.scrollTop; };
  ta.onkeydown = (e) => e.stopPropagation();
  $('#impFile').onchange = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; if (f.size > 2e6) { toast('ไฟล์ใหญ่เกิน 2 MB'); return; } setText(await f.text()); tab('data'); };
  $('#pdfFile').onchange = (e) => { const f = [...e.target.files]; e.target.value = ''; if (f.length) openPDF(f); };
  dialog.ondragover = (e) => { if ([...e.dataTransfer.types].includes('Files')) e.preventDefault(); };
  dialog.ondrop = (e) => { const f = [...e.dataTransfer.files]; if (!f.length) return; e.preventDefault(); openPDF(f); };
  dialog.oncancel = (e) => { e.preventDefault(); close(); };
  dialog.onchange = (e) => {
    if (e.target.name === 'way') { way = e.target.value; $('#wayAuto').hidden = way !== 'auto'; $('#wayHand').hidden = $('#allBtn').hidden = way !== 'hand'; showParts(); }
    if (e.target.dataset.range) { pages.set(e.target.dataset.range, parseRange(e.target.value, pages.count)); showParts(); }
    if (e.target.id === 'aiModel') { provider(); showParts(); }
  };
  dialog.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.tab) return tab(b.dataset.tab);
    if (b.dataset.sub) { const d = b.dataset.sub; b.disabled = true; b.textContent = 'กำลังสร้าง'; try { download(await pages.pdfOf(d), `${pages.name}_${d}.pdf`); toast('บันทึก PDF เฉพาะแผ่นแล้ว แนบไปกับคำสั่งที่คัดลอก'); } catch (err) { toast('สร้าง PDF ไม่ได้: ' + err.message); } showParts(); return; }
    if (b.dataset.part) return copy(makePrompt(b.dataset.part, ta.value), `คัดลอกคำสั่งงาน${PART[b.dataset.part]}แล้ว วางใน AI พร้อมแนบแผ่นแบบ`);
    if (b.dataset.line !== undefined) { tab('data'); if (+b.dataset.line) goto(+b.dataset.line); return; }
    const x = b.dataset.x;
    if (x === 'close') close();
    if (x === 'pdf') $('#pdfFile').click();
    if (x === 'auto') auto();
    if (x === 'all') copy(makePrompt('all'), 'คัดลอกคำสั่งรวมแล้ว');
    if (x === 'fix') { run(true); copy(makeFixPrompt(ta.value, res.issues), 'คัดลอกจุดที่ผิดแล้ว วางในแชตเดิมของ AI แล้วนำคำตอบมาวางต่อท้าย'); }
    if (x === 'sample3') { setText(family5Text); tab('data'); }
    if (x === 'sample' || x === 'sample2') { const r = await fetch(x === 'sample' ? 'samples/thai5.txt' : 'samples/plan-only.txt'); r.ok ? (setText(await r.text()), tab('data')) : toast('เปิดตัวอย่างไม่ได้'); }
    if (x === 'open') $('#impFile').click();
    if (x === 'save') download(new Blob([ta.value], { type: 'text/plain;charset=utf-8' }), `${(res?.model.name || 'house').replace(/[\\/:*?"<>|\s]+/g, '_')}.txt`);
    if (x === 'del') { close(); if (!dialog.open) remove(editing); }
    if (x === 'build') {
      if (job) { toast('รอ AI อ่านให้จบ หรือกดหยุดก่อน'); return; }
      run(true); if (!res || res.fatal) return;
      const err = res.issues.filter((i) => i.level === 'error').length;
      if (err && !confirm(`มี ${err} รายการที่อ่านไม่ได้ และจะไม่อยู่ในบ้าน สร้างต่อหรือไม่?`)) return;
      if (build(ta.value, editing, pages.file !== seen ? pages : null)) { seen = pages.file; if (!editing) localStorage.removeItem(DRAFT); dialog.close(); }
    }
  };
  return (edit) => { editing = edit ? current().id : null; if (edit) seen = pages.file; ta.value = edit ? current().text : localStorage.getItem(DRAFT) || ''; buildLabel(); provider(); tab(ta.value.trim() && !pages.count ? 'data' : 'pages'); if (!dialog.open) dialog.showModal(); run(true); };
}
