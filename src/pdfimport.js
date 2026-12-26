// เปิด PDF แบบบ้านในเบราว์เซอร์: ภาพย่อ เลือกแผ่นของแต่ละงาน หมุนแผ่น และแยกเฉพาะแผ่นที่ต้องใช้ ไฟล์ไม่ถูกส่งออกจากเครื่อง
import { PART } from './importer.js';

export const CDN = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/';
const IDS = Object.keys(PART);
const SHORT = { arch: 'สถาปัตย์', roof: 'หลังคา', struct: 'โครงสร้าง', elec: 'ไฟฟ้า', san: 'สุขาฯ' };
const EDGE = 2576, PATCHES = 4784, THUMB = 1000; // ขนาดภาพใหญ่สุดที่ AI อ่านโดยไม่ย่อซ้ำ · ภาพย่อใช้ให้ AI คัดแผ่นด้วย
// ใช้ได้เฉพาะ PDF ที่มีตัวอักษรจริง หลายไฟล์แปลงตัวอักษรเป็นเส้นแล้ว
const WORDS = {
  arch: /แปลนพื้น|รูปด้าน|รูปตัด|ผังบริเวณ|รายการประตู|ขยายประตู|ขยายหน้าต่าง/, roof: /แปลนหลังคา|โครงหลังคา/, struct: /แปลนฐานราก|แปลนเสา|แปลนคาน|ขยายฐานราก|ขยายคาน|ผังคาน/,
  elec: /ไฟฟ้าแสงสว่าง|ผังไฟฟ้า|แปลนไฟฟ้า|เต้ารับ/, san: /สุขาภิบาล|ประปา/,
};

export async function pdfLib() {
  const lib = await import(`${CDN}build/pdf.min.mjs`).catch(() => { throw new Error('โหลดตัวอ่าน PDF ไม่ได้ ต้องต่ออินเทอร์เน็ต'); });
  lib.GlobalWorkerOptions.workerSrc = `${CDN}build/pdf.worker.min.mjs`; return lib;
}
export const parseRange = (s, n) => {
  const out = new Set();
  for (const t of String(s).split(/[,\s]+/)) { const m = t.match(/^(\d+)(?:[-–](\d+))?$/); if (m) for (let i = +m[1], b = Math.min(n, +(m[2] || m[1])); i <= b; i++) if (i >= 1) out.add(i); }
  return [...out].sort((a, b) => a - b);
};
export const showRange = (l) => { const out = []; for (let i = 0; i < l.length;) { let j = i; while (l[j + 1] === l[j] + 1) j++; out.push(i === j ? l[i] : `${l[i]}-${l[j]}`); i = j + 1; } return out.join(','); };

// รวมภาพ JPEG เป็น PDF ขนาด A3
export function jpegPDF(images) {
  const enc = new TextEncoder(), parts = [], at = []; let len = 0;
  const put = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
  const obj = (n, head, body) => { at[n] = len; put(`${n} 0 obj\n${head}`); if (body) { put('\nstream\n'); put(body); put('\nendstream'); } put('\nendobj\n'); };
  put('%PDF-1.4\n');
  obj(1, '<</Type/Catalog/Pages 2 0 R>>'); obj(2, `<</Type/Pages/Count ${images.length}/Kids[${images.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}]>>`);
  images.forEach(({ bytes, w, h }, i) => {
    const k = 1190.55 / Math.max(w, h), W = (w * k).toFixed(2), H = (h * k).toFixed(2), n = 3 + i * 3, c = enc.encode(`q ${W} 0 0 ${H} 0 0 cm /I Do Q`);
    obj(n, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]/Contents ${n + 1} 0 R/Resources<</XObject<</I ${n + 2} 0 R>>>>>>`);
    obj(n + 1, `<</Length ${c.length}>>`, c);
    obj(n + 2, `<</Type/XObject/Subtype/Image/Width ${w}/Height ${h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${bytes.length}>>`, bytes);
  });
  const x = len, n = at.length;
  put(`xref\n0 ${n}\n0000000000 65535 f \n${at.slice(1).map((v) => `${String(v).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<</Size ${n}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`);
  return new Blob(parts, { type: 'application/pdf' });
}

// ภาพแปลน (JPG PNG WebP) หลายไฟล์ -> PDF หนึ่งเล่ม แล้วใช้ขั้นตอนเดียวกับ PDF
const isImage = (f) => /^image\/(jpeg|png|webp)$/.test(f.type) || /\.(jpe?g|png|webp)$/i.test(f.name);
export async function imagesToPDF(files) {
  const out = [];
  for (const f of files) {
    const img = await createImageBitmap(f, { imageOrientation: 'from-image' }).catch(() => { throw new Error(`เปิดภาพ ${f.name} ไม่ได้`); }), k = Math.min(1, 4000 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    const g = c.getContext('2d', { alpha: false }); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height); img.close();
    const b = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.92)); out.push({ bytes: new Uint8Array(await b.arrayBuffer()), w: c.width, h: c.height });
  }
  return new File([jpegPDF(out)], `${files[0].name.replace(/\.\w+$/, '')}.pdf`, { type: 'application/pdf' });
}

export function setupPages({ root, toast, onChange }) {
  root.innerHTML = '<div class="pg-empty"><p><b>ลากไฟล์ PDF หรือภาพแปลนบ้านมาวางที่นี่</b></p><p class="note">หรือกดปุ่ม เปิดไฟล์แบบ ใช้ PDF ทั้งเล่ม หรือภาพ JPG PNG หลายภาพพร้อมกันก็ได้ ไฟล์เปิดอยู่ในเครื่องของคุณ</p></div>';
  let pdf = null, pages = [], name = '', token = 0, source = null;
  const limit = (w, h) => { let k = Math.min(1, EDGE / Math.max(w, h)); while (Math.ceil((w * k) / 28) * Math.ceil((h * k) / 28) > PATCHES) k *= 0.995; return k; };

  async function render(i, edge) {
    const P = pages[i - 1], page = await pdf.getPage(i), rotation = (page.rotate + P.rot) % 360, v1 = page.getViewport({ scale: 1, rotation });
    let s = edge / Math.max(v1.width, v1.height); s *= limit(v1.width * s, v1.height * s);
    const vp = page.getViewport({ scale: s, rotation }), c = document.createElement('canvas'); c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
    const ctx = c.getContext('2d', { alpha: false }); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: ctx, viewport: vp, intent: 'print' }).promise; // print = ทำงานต่อได้แม้สลับไปแท็บอื่น
    const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', edge > THUMB ? 0.88 : 0.8)), r = { blob, w: c.width, h: c.height };
    c.width = 0; page.cleanup();
    return r;
  }
  const tile = (i) => root.querySelector(`[data-pg="${i}"]`);
  const paint = (i) => { const t = tile(i), P = pages[i - 1]; if (!t) return; t.classList.toggle('on', P.parts.size > 0); t.querySelectorAll('[data-d]').forEach((b) => b.setAttribute('aria-pressed', P.parts.has(b.dataset.d))); if (P.url) t.querySelector('img').src = P.url; t.querySelector('small').textContent = P.title || ''; };
  async function thumb(i) {
    const P = pages[i - 1], rot = P.rot, r = await render(i, THUMB);
    if (pages[i - 1] !== P || P.rot !== rot) return;
    if (P.url) URL.revokeObjectURL(P.url);
    P.img = r; P.url = URL.createObjectURL(r.blob); paint(i);
  }
  const grid = () => { root.innerHTML = `<div class="pg-view" hidden></div><div class="pg-grid">${pages.map((_, k) => `<div class="pg" data-pg="${k + 1}"><button class="pg-img" data-g="view" title="ดูแผ่นขนาดใหญ่"><img alt="แผ่น ${k + 1}"></button><div class="pg-bar"><b>${k + 1}</b><small></small><button data-g="rot" title="หมุนแผ่น">⟳</button></div><div class="pg-chips">${IDS.map((d) => `<button data-d="${d}" aria-pressed="false">${SHORT[d]}</button>`).join('')}</div></div>`).join('')}</div>`; };

  async function open(files) {
    const list = [].concat(files), pics = list.filter(isImage), my = ++token; let file = list[0];
    if (pics.length) { if (pics.length > 30) { toast('ใช้ภาพได้ครั้งละไม่เกิน 30 ภาพ'); return false; } file = await imagesToPDF(pics); if (my !== token) return false; }
    if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') { toast('ใช้ได้เฉพาะ PDF หรือภาพ JPG PNG WebP'); return false; }
    const lib = await pdfLib();
    let doc;
    try { doc = await lib.getDocument({ data: await file.arrayBuffer(), cMapUrl: `${CDN}cmaps/`, cMapPacked: true, standardFontDataUrl: `${CDN}standard_fonts/`, isEvalSupported: false }).promise; } catch (e) { throw new Error(e?.name === 'PasswordException' ? 'PDF นี้ตั้งรหัสผ่านไว้ บันทึกเป็นไฟล์ที่ไม่มีรหัสก่อน' : 'เปิด PDF ไม่ได้ ไฟล์อาจเสียหาย'); }
    if (my !== token) { doc.destroy(); return false; }
    pages.forEach((p) => p.url && URL.revokeObjectURL(p.url)); pdf?.destroy();
    pdf = doc; source = file; name = file.name.replace(/\.pdf$/i, ''); pages = Array.from({ length: doc.numPages }, () => ({ parts: new Set(), rot: 0, title: '' }));
    grid(); if (pics.length && pics.length <= 3) pages.forEach((p, k) => { p.parts.add('arch'); p.title = 'แปลนพื้น'; paint(k + 1); }); // ภาพไม่กี่ภาพ = แปลนพื้น
    onChange();
    (async () => {
      const hits = [], left = new Set(pages.map((_, k) => k + 1)); let done = 0;
      // เปิดแผ่นที่กำลังมองเห็นก่อน
      const next = () => { const y = root.getBoundingClientRect().top; for (const i of left) if ((tile(i)?.getBoundingClientRect().bottom ?? 0) > y) return i; return [...left][0]; };
      while (left.size && my === token) {
        const i = next(); left.delete(i); done++;
        try {
          if (!pages[i - 1].img) await thumb(i);
          if (my !== token) return;
          const t = (await (await pdf.getPage(i)).getTextContent()).items.map((x) => x.str).join(' '), hit = IDS.filter((d) => WORDS[d].test(t));
          if (hit.length && hit.length <= 2 && /1\s*:\s*\d{2}|มาตราส่วน/.test(t)) hits.push([i, hit]);
        } catch (e) { if (my === token) console.warn('อ่านแผ่นไม่ได้', i, e.message); }
        if (my === token && (done % 5 === 0 || !left.size)) onChange();
      }
      // เลือกให้เฉพาะเมื่อชื่อแผ่นอ่านได้ครบพอ และผู้ใช้ยังไม่ได้เลือกเอง มิฉะนั้นให้ AI คัดแผ่น
      const seen = new Set(hits.flatMap(([, h]) => h));
      if (my !== token || !seen.has('arch') || seen.size < 3 || pages.some((p) => p.parts.size)) return;
      for (const [i, h] of hits) { h.forEach((d) => pages[i - 1].parts.add(d)); paint(i); }
      onChange(); toast(`เลือกแผ่นให้แล้ว ${hits.length} แผ่นจากชื่อในแบบ ตรวจอีกครั้งก่อนใช้`);
    })();
    return true;
  }

  root.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.g === 'back') { const v = root.querySelector('.pg-view'); v.hidden = true; URL.revokeObjectURL(v.querySelector('img')?.src); v.innerHTML = ''; root.querySelector('.pg-grid').hidden = false; tile(+b.dataset.n)?.scrollIntoView({ block: 'center' }); return; }
    const i = +b.closest('[data-pg]')?.dataset.pg, P = pages[i - 1]; if (!P) return;
    if (b.dataset.d) { P.parts.has(b.dataset.d) ? P.parts.delete(b.dataset.d) : P.parts.add(b.dataset.d); paint(i); onChange(); }
    if (b.dataset.g === 'rot') { P.rot = (P.rot + 90) % 360; thumb(i); }
    if (b.dataset.g === 'view') { const v = root.querySelector('.pg-view'); root.querySelector('.pg-grid').hidden = true; v.hidden = false; v.innerHTML = `<div class="pg-vbar"><button data-g="back" data-n="${i}">← กลับ</button> <b>แผ่น ${i}</b></div><p class="note">กำลังเปิดแผ่น</p>`; const my = token, r = await render(i, EDGE); if (my === token && !v.hidden) v.querySelector('p').outerHTML = `<img alt="แผ่น ${i}" src="${URL.createObjectURL(r.blob)}">`; }
  });
  const list = (d) => pages.flatMap((p, k) => (p.parts.has(d) ? [k + 1] : []));
  return {
    open, list, get count() { return pages.length; }, get name() { return name; }, get file() { return source; }, get titles() { return pages.map((p) => p.title || ''); }, get ready() { return pages.filter((p) => p.img).length; },
    set(d, l) { pages.forEach((p, k) => { l.includes(k + 1) ? p.parts.add(d) : p.parts.delete(d); paint(k + 1); }); },
    title(i, t) { if (pages[i - 1]) { pages[i - 1].title = t; paint(i); } },
    async small(i) { if (!pages[i - 1].img) await thumb(i); return pages[i - 1].img; },
    full: (i) => render(i, EDGE),
    async pdfOf(d) { const out = []; for (const i of list(d)) { const r = await render(i, EDGE); out.push({ bytes: new Uint8Array(await r.blob.arrayBuffer()), w: r.w, h: r.h }); } return jpegPDF(out); },
  };
}
