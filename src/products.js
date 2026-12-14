// สินค้าจริงจากร้าน: แปลงข้อมูลหน้าสินค้า คิดราคาต่อหน่วยงาน และจับคู่กับรายการในบ้าน
// m.products = { ช่อง: สินค้า } ช่อง = รหัสรายการประมาณราคา ยกเว้นประตูหน้าต่างใช้ op_รหัส (เช่น op_D1)
import { SHOP_ROWS, SHOP_DATE } from './shopdata.js';

export const VAT = 1.07; // ราคาหน้าร้านรวม VAT แต่ Factor F บวก VAT ให้แล้ว จึงต้องหักออกก่อน
// หมวดสินค้า: [ชื่อ, หน่วยงาน, สิ่งที่ราคาสินค้ายังไม่รวม, คำที่ใช้เดาหมวดจากชื่อสินค้า] เรียงจากเฉพาะเจาะจงไปทั่วไป
export const KINDS = {
  septic: ['ถังบำบัดน้ำเสีย', 'ชุด', '', /ถังบำบัด|ถังแซท/], box: ['ถังดักไขมัน', 'ชุด', '', /ดักไขมัน/], tank: ['ถังเก็บน้ำ', 'ชุด', 'ฐานและข้อต่อ', /ถังเก็บน้ำ|แท้งค์น้ำ/], pump: ['เครื่องสูบน้ำ', 'ชุด', '', /ปั๊มน้ำ|ปั้มน้ำ/],
  wc: ['โถส้วม', 'ชุด', 'สายชำระ', /สุขภัณฑ์|ชักโครก|โถส้วม/], sh: ['ฝักบัว', 'ชุด', '', /ฝักบัว/], tap: ['ก๊อกน้ำ', 'ชุด', '', /ก๊อก(?!.*อ่าง)/], lav: ['อ่างล้างหน้า', 'ชุด', 'ก๊อกและท่อน้ำทิ้ง', /อ่างล้างหน้า/], sink: ['อ่างล้างจาน', 'ชุด', 'ก๊อกและท่อน้ำทิ้ง', /อ่างล้างจาน|ซิงค์/],
  gutter: ['รางน้ำฝน', 'ม.', 'ตะขอ ข้อต่อ และท่อลง', /รางน้ำฝน/], fascia: ['เชิงชาย ปั้นลม', 'ม.', 'ไม้ทับเชิงชาย (แบบคิด 2 ชั้น) และสกรู', /เชิงชาย|ปั้นลม/], siding: ['ผนังไม้ฝา', 'ตร.ม.', 'โครงคร่าวและสกรู', /ไม้ฝา/],
  slide: ['ประตูบานเลื่อน', 'ชุด', '', /ประตู.*เลื่อน/], window: ['หน้าต่าง', 'ชุด', '', /หน้าต่าง/], door: ['ประตูบานเปิด', 'ชุด', 'วงกบ บานพับ และลูกบิด', /ประตู/],
  tileRoof: ['กระเบื้องหลังคาคอนกรีต', 'ตร.ม.', 'สกรูยึดกระเบื้อง', /หลังคาคอนกรีต|กระเบื้องคอนกรีต/], fibreRoof: ['กระเบื้องลอนคู่', 'ตร.ม.', 'สกรูยึดกระเบื้อง', /ลอนคู่/], metalRoof: ['หลังคาเหล็กรีดลอน', 'ตร.ม.', 'สกรูและแผ่นปิดรอยต่อ', /เมทัลชีท|แผ่นหลังคา/],
  ceil: ['ฝ้าเพดาน', 'ตร.ม.', 'โครงคร่าว', /ยิปซัม|ยิบซั่ม|ฝ้า/], brick: ['ผนังก่ออิฐ', 'ตร.ม.', 'ปูนก่อ', /อิฐ/],
  fl_vinyl: ['พื้นกระเบื้องยาง', 'ตร.ม.', 'กาวหรือแผ่นรอง', /กระเบื้องยาง|SPC|ไวนิล.*พื้น/i], fl_wood: ['พื้นไม้/ลามิเนต', 'ตร.ม.', 'แผ่นรองและตัวจบ', /ลามิเนต|พื้นไม้/], wallTile: ['กระเบื้องผนัง', 'ตร.ม.', 'กาวซีเมนต์และยาแนว', /บุผนัง|กระเบื้องผนัง/], fl_tile: ['กระเบื้องพื้น', 'ตร.ม.', 'กาวซีเมนต์และยาแนว', /กระเบื้อง|แกรนิต/], fl_wet: ['กระเบื้องพื้นห้องน้ำ', 'ตร.ม.', 'กาวซีเมนต์และยาแนว', null],
  paintOut: ['สีทาภายนอก', 'ตร.ม.', 'สีรองพื้น', /สี.*ภายนอก/], paintIn: ['สีทาภายใน', 'ตร.ม.', 'สีรองพื้น', /สี.*ภายใน|สีน้ำ/],
  ac: ['เครื่องปรับอากาศ', 'ชุด', 'ท่อน้ำยาและอุปกรณ์ติดตั้ง', /เครื่องปรับอากาศ|แอร์/], down: ['ดาวน์ไลท์', 'ชุด', '', /ดาวน์ไลท์/], batten: ['โคมหลอดยาว', 'ชุด', '', /ชุดราง|LED.*T[58]/i], wall: ['โคมติดผนัง', 'ชุด', '', /โคม.*ผนัง/], outlet: ['เต้ารับไฟฟ้า', 'จุด', 'กล่องและฝาครอบ', /เต้ารับ/], sw: ['สวิตช์ไฟฟ้า', 'จุด', 'กล่องและฝาครอบ', /สวิตช์/], cable: ['สายไฟ', 'ม.', '', /สายไฟ/],
};
const SAME = { fl_wet: ['fl_tile'], fl_tile: ['fl_wet'], wallTile: ['fl_wet'], wp: ['outlet'], brick2: ['brick'], tileRoof: ['fibreRoof', 'metalRoof'], fibreRoof: ['tileRoof', 'metalRoof'], metalRoof: ['tileRoof', 'fibreRoof'] };
export const fits = (product, key) => product.key === key || !!SAME[key]?.includes(product.key);

const num = (v, lo, hi, d) => { const n = +v; return Number.isFinite(n) && n >= lo && n <= hi ? n : d; };
const txt = (v, n) => String(v ?? '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const link = (v) => { try { const u = new URL(String(v)); return /^https?:$/.test(u.protocol) ? u.href.slice(0, 1500) : ''; } catch { return ''; } };
// ข้อมูลสินค้ามาจากเว็บหรือไฟล์ภายนอก: รับเฉพาะช่องที่รู้จักและค่าที่สมเหตุผล
export function cleanProduct(p) {
  if (!p || typeof p !== 'object') return null;
  const name = txt(p.name, 200), price = num(p.price, 0.01, 1e7, 0); if (!name || !price) return null;
  const size = Array.isArray(p.size) && p.size.length === 2 && p.size.every((v) => num(v, 0.1, 2000, 0)) ? p.size.map(Number) : null;
  return { name, price, unit: txt(p.unit, 20) || 'ชิ้น', key: Object.hasOwn(KINDS, p.key) ? p.key : 'door', cover: num(p.cover, 1e-4, 1e5, 1), waste: num(p.waste, 0, 100, 0), extra: num(p.extra, 0, 1e6, 0), color: /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : '', size, sku: txt(p.sku, 40), brand: txt(p.brand, 60), shop: txt(p.shop, 60), url: link(p.url), date: /^\d{4}-\d\d-\d\d$/.test(p.date) ? p.date : '', est: !!p.est };
}
export function cleanProducts(o) {
  const r = {}; if (o && typeof o === 'object') for (const [k, v] of Object.entries(o).slice(0, 200)) { const p = /^[\w.\- "/ก-๙]{1,60}$/.test(k) && k !== '__proto__' && cleanProduct(v); if (p) r[k] = p; }
  return r;
}

// ค่าวัสดุต่อหน่วยงาน (ไม่รวม VAT) และจำนวนที่ต้องซื้อ
export const unitCost = (p) => Math.round(((p.price / VAT) * (1 + p.waste / 100) / p.cover + p.extra) * 100) / 100;
export const buyCount = (p, qty) => Math.ceil((qty * (1 + p.waste / 100)) / p.cover - 1e-6);
export const lacks = (p, key = p.key) => (p.extra > 0 ? '' : KINDS[KINDS[key] ? key : p.key]?.[2] || '');
// ขนาดสินค้าไม่ตรงกับช่องเปิดในแบบ
export const sizeGap = (p, o) => (p.size && (Math.abs(p.size[0] - o.w * 100) > 2.5 || Math.abs(p.size[1] - o.h * 100) > 2.5) ? `ขนาดสินค้า ${p.size[0]}×${p.size[1]} ซม. ไม่ตรงกับแบบ ${Math.round(o.w * 100)}×${Math.round(o.h * 100)} ซม.` : '');

// ---------- เดาข้อมูลจากชื่อสินค้า ----------
const COLORS = [[/โอ๊ค|โอ๊ก|\bOAK\b/i, '#a98258'], [/วอลนัท|WALNUT/i, '#5f4330'], [/สัก/, '#9a6a3a'], [/เชอร์?รี่|CHERRY/i, '#7a3b25'], [/มะฮอกกานี/, '#6b3424'], [/ขาว|ไวท์|WHITE/i, '#f4f4f1'], [/ครีม|เบจ|งา|เนื้อ|CREAM|BEIGE/i, '#e5d8bf'], [/เทาเข้ม|ชาร์โคล/, '#55595c'], [/เทา|เกรย์|ซีเมนต์|GR[AE]Y/i, '#a0a4a6'], [/ดำ|BLACK/i, '#2b2b2b'], [/น้ำตาล|สีชา|BROWN/i, '#6b4a35'], [/แดง|ส้ม|อิฐ/, '#9a4632'], [/น้ำเงิน/, '#2d4f86'], [/ฟ้า/, '#6ea3c8'], [/เขียว/, '#5d8060'], [/เหลือง|ทอง/, '#d8b45a']];
export const guessColor = (s) => COLORS.find(([r]) => r.test(s))?.[1] || '';
export const guessKey = (s) => Object.entries(KINDS).find(([, v]) => v[3]?.test(s))?.[0] || 'fl_tile';
const CM = { มม: 0.1, mm: 0.1, นิ้ว: 2.54, ม: 100, เมตร: 100, m: 100 };
export function guessSize(s) { // 'ขนาด 3.5x80x200 ซม.' -> [80,200]
  const t = s.match(/(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)(?:\s*[x×*]\s*(\d+(?:\.\d+)?))?\s*-?\s*(ซม|cm|มม|mm|นิ้ว|เมตร|ม\.|m\b)?/i); if (!t) return null;
  const k = CM[(t[4] || '').toLowerCase().replace('.', '')] || 1; let v = [t[1], t[2], t[3]].filter(Boolean).map((x) => Math.round(x * k * 100) / 100);
  if (v.length === 3) v.splice(v.indexOf(Math.min(...v)), 1);
  return v.every((x) => x > 0 && x <= 2000) ? v : null;
}
export function guessCover(s, key, size) { // 1 หน่วยขายใช้ได้กี่หน่วยงาน · est = ต้องตรวจ
  const unit = KINDS[key]?.[1];
  if (unit === 'ตร.ม.') {
    const a = s.match(/(\d+(?:\.\d+)?)\s*(?:ตร\.?\s*ม|ตารางเมตร|sq\.?\s*m)/i); if (a && +a[1] > 0) return { cover: +a[1], est: false };
    if (/^paint/.test(key)) { const g = s.match(/(\d+(?:\.\d+)?)\s*(?:แกลลอน|กล\b|กล\.|GL)/i), l = s.match(/(\d+(?:\.\d+)?)\s*(?:ลิตร|L\b)/i); return { cover: Math.round((g ? g[1] * 3.785 : l ? +l[1] : 3.785) * 4.5), est: true }; } // ราว 9 ตร.ม./ลิตร ทา 2 เที่ยว
    if (size) return { cover: Math.round(size[0] * size[1]) / 1e4 || 1, est: /Roof|siding/.test(key) };
    return { cover: 1, est: true };
  }
  if (unit === 'ม.') { const l = s.match(/(\d+(?:\.\d+)?)\s*(?:เมตร|ม\.(?!ม)|m\b)/i); return l && +l[1] > 0 ? { cover: +l[1], est: false } : size ? { cover: Math.max(...size) / 100, est: false } : { cover: 1, est: true }; }
  return { cover: 1, est: false };
}
const wasteOf = (key) => ({ 'ตร.ม.': 5, 'ม.': 5 })[KINDS[key]?.[1]] || 0;
export function refine(p) { // เติมช่องที่เดาได้จากชื่อ
  const key = p.key || guessKey(p.name), size = guessSize(p.name), c = guessCover(p.name, key, size);
  return { ...p, key, size, ...c, waste: wasteOf(key), color: guessColor(p.name) };
}
const slugName = (url) => { try { const m = decodeURIComponent(new URL(url).pathname).match(/\/product\/(.+?)-i\.([\w-]+)$/); return m ? { name: m[1].replace(/-+/g, ' ').trim(), sku: m[2] } : null; } catch { return null; } };
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
// ข้อมูลดิบจากปุ่มเก็บสินค้า หรือจากลิงก์ที่วาง -> ร่างสินค้าให้ผู้ใช้ตรวจ
export function draftProduct(raw) {
  const url = link(raw.url), s = slugName(url) || {}, host = url ? new URL(url).hostname.replace(/^www\./, '') : '';
  const name = txt(s.name || raw.name, 200), cat = txt(raw.cat, 200);
  const d = refine({ name, key: guessKey(KINDS && Object.values(KINDS).some((v) => v[3]?.test(name)) ? name : `${name} ${cat}`) });
  return { ...d, price: num(raw.price, 0.01, 1e7, ''), unit: txt(raw.unit, 20) || 'ชิ้น', sku: txt(raw.sku || s.sku, 40), brand: txt(raw.brand, 60), color: d.color || guessColor(txt(raw.color, 60)), shop: host === 'globalhouse.co.th' ? 'โกลบอลเฮ้าส์' : host, url, date: today(), extra: 0 };
}

// ---------- คลังสินค้า ----------
export const STARTER = SHOP_ROWS.map(([key, slug, price, unit, cover, waste, color, size, est]) => {
  const url = `https://globalhouse.co.th/product/${encodeURIComponent(slug)}`, s = slugName(url);
  return cleanProduct({ key, ...s, price, unit, cover, waste, color, size, est, url, shop: 'โกลบอลเฮ้าส์', date: SHOP_DATE });
}).filter(Boolean);
const LIB = 'home_project.products';
export const myProducts = () => { try { const l = JSON.parse(localStorage.getItem(LIB)); return Array.isArray(l) ? l.map(cleanProduct).filter(Boolean) : []; } catch { return []; } };
export const sameProduct = (a, b) => (a.sku && b.sku ? a.sku === b.sku && a.shop === b.shop : a.name === b.name) && a.key === b.key;
export const saveProduct = (p) => localStorage.setItem(LIB, JSON.stringify([p, ...myProducts().filter((x) => !sameProduct(x, p))].slice(0, 500)));
export const dropProduct = (p) => localStorage.setItem(LIB, JSON.stringify(myProducts().filter((x) => !sameProduct(x, p))));

// ปุ่มบนแถบบุ๊กมาร์ก: อ่านข้อมูลสินค้ามาตรฐาน (schema.org) จากหน้าที่ผู้ใช้เปิดอยู่ แล้วส่งมาที่โปรแกรมนี้
export function bookmarklet(app) {
  const f = function (APP) {
    let p, c = ''; const one = (v) => [].concat(v)[0];
    for (const s of document.querySelectorAll('script[type="application/ld+json"]')) try { const d = JSON.parse(s.textContent); for (const g of [].concat(d['@graph'] || d)) { const t = [].concat(g['@type']); if (t.includes('Product')) p = g; if (t.includes('BreadcrumbList')) c = g.itemListElement.map((x) => x.name || (x.item && x.item.name) || '').join(' '); } } catch (e) { /* ข้าม */ }
    if (!p) return alert('ไม่พบข้อมูลสินค้าในหน้านี้ เปิดหน้าสินค้าทีละชิ้น แล้วกดใหม่');
    const id = location.pathname.match(/-i\.(\w+)$/); if (id && p.sku && id[1] !== String(p.sku)) return alert('กด F5 หน้าสินค้าก่อน แล้วกดใหม่');
    const o = one(p.offers) || {}, a = {}; for (const x of p.additionalProperty || []) a[x.name] = x.value;
    const q = { name: p.name, sku: p.sku, price: o.price || o.lowPrice || (one(o.priceSpecification) || {}).price, unit: a['หน่วยนับ'], brand: (p.brand && p.brand.name) || p.brand, color: p.color || a['สี'], cat: c, url: location.origin + location.pathname };
    window.open(`${APP}#mat=${encodeURIComponent(JSON.stringify(q))}`, '_blank');
  };
  return `javascript:(${f.toString().replace(/\/\*.*?\*\//g, '').replace(/\s+/g, ' ')})(${JSON.stringify(app)})`;
}

// สีจริงของสินค้าในภาพ 3 มิติ
export const SLOT_MAT = { tileRoof: 'roofTile', fibreRoof: 'roofTile', metalRoof: 'roof', siding: 'siding', paintOut: 'wallExt', paintIn: 'wallInt' };
