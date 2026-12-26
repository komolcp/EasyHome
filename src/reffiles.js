// ไฟล์แบบจริง (PDF) ที่ใช้เทียบกับแบบในโปรแกรม: อยู่ในเครื่องผู้ใช้เท่านั้น ไม่ถูกส่งออกไปที่ใด
// จำโฟลเดอร์แบบบ้านและไฟล์ที่เลือกไว้ใน IndexedDB ของเบราว์เซอร์นี้
import { REF_PAGES } from './refpages.js';
import { pdfLib, CDN } from './pdfimport.js';

const open = () => new Promise((ok, no) => { const q = indexedDB.open('easyhome-ref', 1); q.onupgradeneeded = () => q.result.createObjectStore('kv'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
const run = async (mode, f) => { const db = await open(); try { return await new Promise((ok, no) => { const t = db.transaction('kv', mode), q = f(t.objectStore('kv')); t.oncomplete = () => ok(q.result); t.onabort = t.onerror = () => no(t.error || q.error); }); } finally { db.close(); } };
const get = (k) => run('readonly', (s) => s.get(k)).catch(() => undefined), put = (k, v) => run('readwrite', (s) => s.put(v, k));

// ชื่อไฟล์เทียบโดยไม่สนช่องว่าง ขีด และวิธีเก็บสระอำ
const norm = (s) => s.normalize('NFC').replace(/\u0E4D\u0E32/g, '\u0E33').replace(/[\s\-_]+/g, '').toLowerCase();
export const refOf = (id) => REF_PAGES[id];
let session = null; // ไฟล์จากโฟลเดอร์ที่เลือกแบบชั่วคราว (เบราว์เซอร์ที่จำโฟลเดอร์ไม่ได้)

async function walk(dir, want, depth = 0) {
  const sub = [];
  for await (const h of dir.values()) { if (h.kind === 'file') { if (norm(h.name) === want) return h.getFile(); } else if (depth < 2) sub.push(h); }
  for (const d of sub) { const f = await walk(d, want, depth + 1); if (f) return f; }
  return null;
}
// คืน { file } · { ask: true } = มีโฟลเดอร์แล้วแต่ต้องกดอนุญาตอีกครั้ง · { none } = ยังไม่มี · { missing } = ไม่พบไฟล์ในโฟลเดอร์
export async function findRef(id, ask = false) {
  const own = await get(`file:${id}`); if (own) return { file: own, own: true };
  const name = refOf(id)?.[0]; if (!name) return { none: true };
  const want = norm(name), here = session?.find((f) => norm(f.name) === want); if (here) return { file: here };
  const dir = await get('dir'); if (!dir) return session ? { missing: true } : { none: true };
  let p = await dir.queryPermission({ mode: 'read' }).catch(() => 'denied');
  if (p !== 'granted' && ask) p = await dir.requestPermission({ mode: 'read' }).catch(() => 'denied');
  if (p !== 'granted') return { ask: true };
  try { const f = await walk(dir, want); return f ? { file: f } : { missing: true }; } catch { return { missing: true }; }
}
export const canRemember = () => 'showDirectoryPicker' in window;
export async function pickFolder() { await put('dir', await window.showDirectoryPicker({ id: 'easyhome-ref', mode: 'read' })); session = null; }
export const useFiles = (list) => { session = [...list].filter((f) => /\.pdf$/i.test(f.name)); return session.length; };
export const saveRef = (id, file) => put(`file:${id}`, file);
export const dropRef = (id) => run('readwrite', (s) => s.delete(`file:${id}`)).catch(() => {});

export async function openRef(file) {
  const lib = await pdfLib();
  return lib.getDocument({ data: await file.arrayBuffer(), cMapUrl: `${CDN}cmaps/`, cMapPacked: true, standardFontDataUrl: `${CDN}standard_fonts/`, isEvalSupported: false }).promise;
}
// ภาพของหน้า n หมุน rot องศา ด้านยาว edge พิกเซล
export async function pageImage(doc, n, rot, edge) {
  const page = await doc.getPage(n), rotation = (page.rotate + rot) % 360, v = page.getViewport({ scale: 1, rotation }), vp = page.getViewport({ scale: edge / Math.max(v.width, v.height), rotation });
  const c = document.createElement('canvas'); c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
  const g = c.getContext('2d', { alpha: false }); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  await page.render({ canvasContext: g, viewport: vp, intent: 'print' }).promise;
  const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.9)), r = { url: URL.createObjectURL(blob), w: c.width, h: c.height }; c.width = 0; page.cleanup(); return r;
}
